const interviewService = require('../services/interviewService');
const textToSpeechService = require('../services/textToSpeech');
const speechToTextService = require('../services/speechToText');
const conversationEngine = require('../services/conversationEngine');

//start-interview - Initialize and show the active interview page with session data
exports.postStartInterview = async (req, res, next) => {
  try {
    // Get approvedCandidateId from form submission
    const { approvedCandidateId } = req.body;

    // Load interview session data via service
    const sessionData = await interviewService.loadInterviewSession(req.user._id, approvedCandidateId);

    // Render the active interview page with session data
    res.render('interview-active', {
      user: req.user,
      sessionData: sessionData,
      userProfilePic: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s"
    });
  } catch (error) {
    console.error('Error starting interview:', error);
    res.status(500).render('error', {
      message: error.message || 'Failed to start interview',
      userProfilePic: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRHEEL8c4mrWvRc9tGKhouKgjJVaqQd9v7JTLgs8t-7IIvynrnED49M9cE&s"
    });
  }
};

// POST /api/interview/environment-check - Update camera/microphone/environment flags in UserTest
exports.updateEnvironmentCheck = async (req, res, next) => {
  try {
    const { sessionId, cameraEnabled, microphoneEnabled, environmentChecked } = req.body;

    await interviewService.updateEnvironmentChecks(sessionId, {
      cameraEnabled,
      microphoneEnabled,
      environmentChecked
    });

    res.json({ success: true });
  } catch (error) {
    console.error('Error updating environment check:', error);
    res.status(500).json({ error: 'Failed to update environment check' });
  }
};

// POST /api/interview/start-session - Mark interview as started (status='in_progress', set startedAt timestamp)
exports.startSession = async (req, res, next) => {
  try {
    const { sessionId } = req.body;

    const userTest = await interviewService.startInterviewSession(sessionId);

    res.json({
      success: true,
      startedAt: userTest.startedAt
    });
  } catch (error) {
    console.error('Error starting session:', error);
    res.status(500).json({ error: 'Failed to start session' });
  }
};

// POST /api/interview/violation logs violation to UserTest.violations[] array
exports.logViolation = async (req, res, next) => {
  try {
    const { sessionId, violation } = req.body;

    await interviewService.logViolation(sessionId, violation);

    res.json({ success: true });
  } catch (error) {
    console.error('Error logging violation:', error);
    res.status(500).json({ error: 'Failed to log violation' });
  }
};

// POST /api/interview/terminate - Terminate interview session (set status='terminated' with reason)
exports.terminateInterview = async (req, res, next) => {
  try {
    const { sessionId, reason, violations } = req.body;

    const userTest = await interviewService.terminateInterviewSession(
      sessionId,
      reason,
      violations
    );

    res.json({
      success: true,
      terminatedAt: userTest.terminatedAt,
      status: userTest.status
    });
  } catch (error) {
    console.error('Error terminating interview:', error);
    res.status(500).json({ error: 'Failed to terminate interview' });
  }
};

// POST /api/interview/upload-audio - Save audio recording to database via multer upload
exports.uploadAudio = async (req, res, next) => {
  try {
    // Check if file was uploaded
    if (!req.file) {
      return res.status(400).json({ error: 'No audio file uploaded' });
    }

    const { sessionId, questionIndex, questionId, duration, questionText } = req.body;

    // Validate required fields
    if (!sessionId || questionIndex === undefined || !questionId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Get audio file path
    const audioPath = req.file.path;

    // Save to database (pass questionText if provided, for AI follow-ups)
    await interviewService.saveAudioRecording(
      sessionId,
      parseInt(questionIndex),
      questionId,
      audioPath,
      parseInt(duration) || 0,
      questionText || null // ✅ FIX: Pass question text for AI follow-ups
    );

    // Trigger transcription in background (async, non-blocking)
    console.log(`🎤 Triggering background transcription for session ${sessionId}, question ${questionIndex}...`);
    speechToTextService.transcribeAudio(audioPath)
      .then(result => {
        const transcriptPreview = result.transcript ? String(result.transcript).substring(0, 100) : 'empty';
        console.log(`✅ Background transcription complete: ${transcriptPreview}...`);
        console.log(`📝 FULL TRANSCRIPT (${result.transcript ? result.transcript.length : 0} chars):`);
        console.log(`"${result.transcript || 'empty'}"`);
        console.log(`📊 Confidence: ${result.confidence}`);

        // Save transcript to database
        return interviewService.saveTranscript(
          sessionId,
          parseInt(questionIndex),
          result.transcript || '',
          result.confidence,
          result.words
        );
      })
      .then(() => {
        console.log(`✅ Transcript saved for session ${sessionId}, question ${questionIndex}`);
      })
      .catch(error => {
        console.error(`❌ Background transcription failed for session ${sessionId}, question ${questionIndex}:`, error.message);
      });

    res.json({
      success: true,
      audioPath: audioPath,
      filename: req.file.filename,
      size: req.file.size,
      message: 'Audio uploaded successfully. Transcription in progress...'
    });

  } catch (error) {
    console.error('Error uploading audio:', error);
    res.status(500).json({ error: 'Failed to upload audio' });
  }
};

// POST /api/interview/upload-photos - Save verification photos (3-angle earpiece detection) via multer upload
exports.uploadPhotos = async (req, res, next) => {
  try {
    // Check if all 3 photos were uploaded
    if (!req.files || !req.files.frontPhoto || !req.files.leftPhoto || !req.files.rightPhoto) {
      return res.status(400).json({ error: 'All 3 photos (front, left, right) are required' });
    }

    const { sessionId } = req.body;

    // Validate sessionId
    if (!sessionId) {
      return res.status(400).json({ error: 'Missing sessionId' });
    }

    // Extract photo paths
    const photoPaths = {
      frontPhoto: req.files.frontPhoto[0].path,
      leftPhoto: req.files.leftPhoto[0].path,
      rightPhoto: req.files.rightPhoto[0].path,
    };

    // Save to database
    await interviewService.saveVerificationPhotos(sessionId, photoPaths);

    // BLOCKING earphone detection - wait for OpenAI Vision analysis
    console.log(`🔍 Starting BLOCKING earphone detection for session ${sessionId}...`);
    console.log(`⏳ Waiting for OpenAI Vision API (this may take 2-5 seconds)...`);

    const detectionResult = await interviewService.performEarphoneDetection(sessionId);

    console.log(`✅ Earphone detection complete:`, {
      detected: detectionResult.detected,
      confidence: detectionResult.confidence
    });

    // Check if earphones were detected OR confidence is below 70%
    const CONFIDENCE_THRESHOLD = 70;

    if (detectionResult.detected) {
      // Earphones detected - reject interview
      console.warn(`❌ EARPHONES DETECTED in session ${sessionId}! Confidence: ${detectionResult.confidence}%`);
      console.warn(`🚫 Interview REJECTED - Candidate must remove earphones`);

      return res.status(403).json({
        error: 'Earphones detected',
        detected: true,
        confidence: detectionResult.confidence,
        analysis: detectionResult.analysis,
        earDetails: detectionResult.earDetails,
        message: 'Earphones or ear devices were detected in your verification photos. Please remove them and try again.'
      });
    }

    if (detectionResult.confidence < CONFIDENCE_THRESHOLD) {
      // Confidence too low - cannot verify ears are clear
      console.warn(`⚠️ LOW CONFIDENCE in session ${sessionId}! Confidence: ${detectionResult.confidence}% (threshold: ${CONFIDENCE_THRESHOLD}%)`);
      console.warn(`🚫 Interview REJECTED - Cannot verify ears are clear`);

      return res.status(403).json({
        error: 'Cannot verify ear areas',
        detected: false,
        confidence: detectionResult.confidence,
        analysis: detectionResult.analysis,
        message: `We could not clearly see your ear areas (confidence: ${detectionResult.confidence}%). Please ensure good lighting and clear visibility of both ears, then try again.`
      });
    }

    // Verification passed - allow interview to proceed
    console.log(`✅ VERIFICATION PASSED for session ${sessionId}`);
    console.log(`   - No earphones detected`);
    console.log(`   - Confidence: ${detectionResult.confidence}% (>= ${CONFIDENCE_THRESHOLD}%)`);

    res.json({
      success: true,
      verified: true,
      detected: false,
      confidence: detectionResult.confidence,
      photos: {
        front: req.files.frontPhoto[0].filename,
        left: req.files.leftPhoto[0].filename,
        right: req.files.rightPhoto[0].filename,
      },
      totalSize: req.files.frontPhoto[0].size + req.files.leftPhoto[0].size + req.files.rightPhoto[0].size,
      message: `Verification successful! No earphones detected (${detectionResult.confidence}% confidence).`
    });

  } catch (error) {
    console.error('Error uploading photos:', error);
    res.status(500).json({
      error: 'Failed to upload photos',
      details: error.message
    });
  }
};

// POST /api/interview/save-baseline - Save baseline position data (face position before interview)
exports.saveBaseline = async (req, res, next) => {
  try {
    const { sessionId, baselineData } = req.body;

    // Validate required fields
    if (!sessionId || !baselineData) {
      return res.status(400).json({ error: 'Missing sessionId or baselineData' });
    }

    // Validate baseline data structure
    if (!baselineData.faceBoundingBox || !baselineData.faceSize) {
      return res.status(400).json({ error: 'Invalid baseline data structure' });
    }

    // Save to database
    await interviewService.saveBaselinePosition(sessionId, baselineData);

    res.json({
      success: true,
      message: 'Baseline position saved successfully'
    });

  } catch (error) {
    console.error('Error saving baseline:', error);
    res.status(500).json({ error: 'Failed to save baseline' });
  }
};

// POST /api/interview/generate-speech - Generate TTS audio for interview question
exports.generateSpeech = async (req, res, next) => {
  try {
    const { text, sessionId, questionIndex } = req.body;

    // Validate required fields
    if (!text || !sessionId || questionIndex === undefined) {
      return res.status(400).json({ error: 'Missing required fields: text, sessionId, questionIndex' });
    }

    console.log(`Generating speech for session ${sessionId}, question ${questionIndex}`);

    // Generate speech using OpenAI TTS
    const audioPath = await textToSpeechService.generateSpeech(text, sessionId, questionIndex);

    // Extract filename from path
    const filename = audioPath.split(/[\\/]/).pop();

    res.json({
      success: true,
      audioUrl: `/uploads/tts-audio/${filename}`,
      filename: filename
    });

  } catch (error) {
    console.error('Error generating speech:', error);
    res.status(500).json({
      error: 'Failed to generate speech',
      details: error.message
    });
  }
};

// GET /api/interview/get-transcript - Poll for transcript completion
exports.getTranscript = async (req, res, next) => {
  try {
    const { sessionId, questionIndex } = req.query;

    // Validate required fields
    if (!sessionId || questionIndex === undefined) {
      return res.status(400).json({ error: 'Missing required fields: sessionId, questionIndex' });
    }

    // Get transcript from database
    const transcript = await interviewService.getTranscript(sessionId, parseInt(questionIndex));

    if (transcript) {
      res.json({
        success: true,
        transcript: transcript.transcript,  // Extract just the text string
        confidence: transcript.confidence,
        found: true
      });
    } else {
      // Transcript not ready yet
      res.json({
        success: true,
        transcript: null,
        found: false
      });
    }

  } catch (error) {
    console.error('Error getting transcript:', error);
    res.status(500).json({
      error: 'Failed to get transcript',
      details: error.message
    });
  }
};

// Hybrid mode: HR provides base questions + AI generates intelligent follow-ups

// POST /api/interview/conversation/start-hybrid - Start hybrid interview with HR's predefined questions
exports.startHybridConversation = async (req, res, next) => {
  try {
    const { sessionId, positionTitle, hrQuestions } = req.body;

    // Validate required fields
    if (!sessionId || !positionTitle || !hrQuestions || !Array.isArray(hrQuestions)) {
      return res.status(400).json({ error: 'Missing required fields: sessionId, positionTitle, hrQuestions (array)' });
    }

    if (hrQuestions.length === 0) {
      return res.status(400).json({ error: 'hrQuestions array cannot be empty' });
    }

    console.log(`Starting HYBRID conversation for session ${sessionId} with ${hrQuestions.length} HR questions...`);

    // Initialize hybrid conversation state
    const conversationState = conversationEngine.initializeHybridConversation(
      positionTitle,
      hrQuestions
    );

    // Get first HR question
    const firstQuestion = hrQuestions[0];

    // Add first question to conversation history
    conversationState.conversationHistory.push({
      role: "assistant",
      content: firstQuestion.questionText
    });

    conversationState.totalQuestionsAsked = 1;

    // Save conversation state to database
    await interviewService.saveConversationState(sessionId, conversationState);

    res.json({
      success: true,
      question: firstQuestion.questionText,
      questionId: firstQuestion._id,
      questionType: 'hr_predefined',
      difficulty: 'unknown',
      questionNumber: 1,
      totalHRQuestions: hrQuestions.length,
      mode: 'hybrid'
    });

  } catch (error) {
    console.error('Error starting hybrid conversation:', error);
    res.status(500).json({
      error: 'Failed to start hybrid conversation',
      details: error.message
    });
  }
};

// POST /api/interview/conversation/next-hybrid - Get next question (AI follow-up or next HR question)
exports.getNextHybridQuestion = async (req, res, next) => {
  try {
    const { sessionId, candidateAnswer, currentQuestion } = req.body;

    // Validate required fields
    if (!sessionId || !candidateAnswer || !currentQuestion) {
      return res.status(400).json({ error: 'Missing required fields: sessionId, candidateAnswer, currentQuestion' });
    }

    console.log(`🤖 Getting next hybrid question for session ${sessionId}...`);
    console.log(`📝 Candidate answer: "${candidateAnswer.substring(0, 100)}..."`);
    console.log(`❓ Current question: "${currentQuestion.substring(0, 100)}..."`);

    // Load conversation state from database
    console.log(`📂 Loading conversation state...`);
    const conversationState = await interviewService.getConversationState(sessionId);

    if (!conversationState) {
      console.error(`❌ Conversation state not found for session ${sessionId}`);
      return res.status(404).json({ error: 'Conversation state not found' });
    }

    console.log(`✅ Conversation state loaded: mode=${conversationState.mode}, hrIndex=${conversationState.currentHRQuestionIndex}`);

    // Validate this is hybrid mode
    if (conversationState.mode !== 'hybrid') {
      console.error(`❌ Session is not in hybrid mode: ${conversationState.mode}`);
      return res.status(400).json({ error: 'Session is not in hybrid mode' });
    }

    // Get next question (AI decides: follow-up or next HR question)
    console.log(`🔍 Calling conversationEngine.getNextHybridQuestion()...`);
    const result = await conversationEngine.getNextHybridQuestion(
      conversationState,
      candidateAnswer,
      currentQuestion
    );
    console.log(`✅ conversationEngine returned: action=${result.action}`);

    // Check if interview is complete
    if (result.action === 'complete') {
      console.log('✅ All HR questions completed - analyzing performance...');

      // Analyze final performance
      const analysis = await conversationEngine.analyzeFinalPerformance(conversationState);

      // Save final analysis
      await interviewService.saveFinalAnalysis(sessionId, analysis);

      return res.json({
        success: true,
        isComplete: true,
        analysis: analysis,
        totalQuestionsAsked: conversationState.totalQuestionsAsked
      });
    }

    // Save updated conversation state
    await interviewService.saveConversationState(sessionId, conversationState);

    // Prepare response based on action type
    const response = {
      success: true,
      action: result.action,  // 'followUp' or 'nextHR'
      question: result.question.question,
      questionType: result.question.questionType,
      difficulty: result.question.difficulty,
      isComplete: false,
      totalQuestionsAsked: conversationState.totalQuestionsAsked,
      currentHRQuestionIndex: conversationState.currentHRQuestionIndex,
      totalHRQuestions: conversationState.hrQuestions.length,
    };

    // Add evaluation details if available
    if (result.evaluation) {
      response.evaluation = {
        quality: result.evaluation.quality,
        reasoning: result.evaluation.reasoning
      };
    }

    // Add questionId for HR questions
    if (result.question.questionId) {
      response.questionId = result.question.questionId;
    }

    console.log(`✅ Next action: ${result.action} - Question: ${result.question.question.substring(0, 80)}...`);

    res.json(response);

  } catch (error) {
    console.error('❌ ERROR in getNextHybridQuestion:');
    console.error('Error name:', error.name);
    console.error('Error message:', error.message);
    console.error('Full error:', error);
    console.error('Stack trace:', error.stack);
    res.status(500).json({
      error: 'Failed to get next hybrid question',
      details: error.message
    });
  }
};
