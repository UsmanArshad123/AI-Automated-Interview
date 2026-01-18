// interview state
const interviewState = {
  currentQuestion: 0,
  totalQuestions: 0,
  questions: [],
  answers: [],
  sessionId: null,
  testId: null,
  startTime: null,
  isRecording: false,
  stream: null,
  lockdown: null,
  audioRecorder: null,
  photoCapture: null,
  baselineRecorder: null,
  violationMonitor: null,
  conversationMode: false,
  currentQuestionText: null,
  currentQuestionId: null,
  interviewMode: 'hybrid',
  questionTimerInterval: null,
  questionTimeRemaining: 0
};

// update transcript safely
function updateLiveTranscript(text) {
  const element = document.getElementById('live-transcript');
  if (element) {
    element.textContent = text;
  }
}

// page load handler
document.addEventListener('DOMContentLoaded', () => {
  console.log('Interview page loaded');
  console.log('Session data:', SESSION_DATA);

  const beginBtn = document.getElementById('begin-interview-btn');
  if (beginBtn) {
    beginBtn.addEventListener('click', startInterview);
  }
});

// start interview
async function startInterview() {
  console.log('Starting interview...');

  const beginBtn = document.getElementById('begin-interview-btn');
  beginBtn.disabled = true;
  beginBtn.textContent = 'Initializing...';

  try {
    await initializeInterview();
    await requestPermissions();
    await enableFullScreenLockdown();
    await showInterviewGuidelines();
    await captureVerificationPhotos();

    // show interview container
    document.getElementById('start-screen').style.display = 'none';
    document.getElementById('interview-container').style.display = 'block';

    console.log('Step 6: Recording baseline position...');
    await recordBaselinePosition();
    console.log('Step 6 complete');

    console.log('Step 7: Initializing violation monitor...');
    await initializeViolationMonitor();
    console.log('Step 7 complete');

    console.log('Step 8: Starting violation monitoring...');
    startViolationMonitoring();
    console.log('Step 8 complete');

    console.log('Step 9: Initializing audio recorder...');
    initializeAudioRecorder();
    console.log('Step 9 complete');

    updateStatus('ready', 'Ready to begin');

    await startConversation();

  } catch (error) {
    console.error('Initialization error:', error);
    console.error('Error name:', error.name);
    console.error('Error message:', error.message);
    console.error('Error stack:', error.stack);

    beginBtn.disabled = false;
    beginBtn.textContent = 'Begin Interview';

    let errorMsg = error.message;
    if (error.name === 'NotAllowedError') {
      errorMsg = 'Camera/microphone permission denied. Please allow access and try again.';
    } else if (errorMsg.includes('full-screen')) {
      errorMsg = 'Full-screen mode is required. Please allow full-screen and try again.';
    }

    alert('Failed to start interview:\n\n' + errorMsg + '\n\nPlease refresh the page and try again.');
  }
}

// initialize interview data
async function initializeInterview() {
  interviewState.sessionId = SESSION_DATA.sessionId;
  interviewState.testId = SESSION_DATA.testId;
  interviewState.questions = SESSION_DATA.questions;
  interviewState.totalQuestions = SESSION_DATA.questions.length;
  interviewState.startTime = new Date();

  console.log(`Loaded ${interviewState.totalQuestions} questions`);

  startTimer();
}

// request permissions
async function requestPermissions() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true
    });

    interviewState.stream = stream;

    // set preview
    const videoElement = document.getElementById('webcam-preview');
    videoElement.srcObject = stream;

    // update environment check
    await fetch('/api/interview/environment-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: interviewState.sessionId,
        cameraEnabled: true,
        microphoneEnabled: true,
        environmentChecked: true
      })
    });

    console.log('Camera and microphone access granted');

    // mark interview started
    await fetch('/api/interview/start-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: interviewState.sessionId
      })
    });

  } catch (error) {
    console.error('Permission denied:', error);
    throw new Error('Webcam and microphone access is required for this interview');
  }
}

// enable lockdown
async function enableFullScreenLockdown() {
  try {
    console.log('Initializing full-screen lockdown...');

    interviewState.lockdown = new FullScreenLockdown(
      interviewState.sessionId,
      handleInterviewTermination
    );

    await interviewState.lockdown.enable();

    console.log('Full-screen lockdown enabled');
  } catch (error) {
    console.error('Failed to enable lockdown:', error);
    throw error;
  }
}

async function showInterviewGuidelines() {
  return new Promise((resolve) => {
    console.log('Showing interview guidelines screen...');

    // hide start screen, show guidelines
    document.getElementById('start-screen').style.display = 'none';
    document.getElementById('guidelines-screen').style.display = 'flex';

    // setup "I Understand" button handler
    const understoodBtn = document.getElementById('understood-btn');
    understoodBtn.onclick = () => {
      console.log('Candidate acknowledged guidelines');

      // hide guidelines screen
      document.getElementById('guidelines-screen').style.display = 'none';

      resolve();
    };
  });
}

// capture photos
async function captureVerificationPhotos() {
  return new Promise((resolve, reject) => {
    console.log('Starting photo capture process...');

    // show photo screen (guidelines already hidden)
    document.getElementById('photo-capture-screen').style.display = 'flex';

    interviewState.photoCapture = new PhotoCapture(
      interviewState.stream,
      interviewState.sessionId
    );

    interviewState.photoCapture.initialize().catch(reject);

    const photoVideo = document.getElementById('photo-webcam-preview');
    photoVideo.srcObject = interviewState.stream;

    let currentAngle = 'front';

    // update ui
    function updateUIForAngle(angle) {
      currentAngle = angle;

      document.querySelectorAll('.photo-step').forEach(step => {
        step.classList.remove('active', 'completed');
      });

      if (angle === 'front') {
        document.getElementById('step-front').classList.add('active');
        document.getElementById('instruction-text').textContent = 'Position your face in the center and look directly at the camera';
        document.getElementById('photo-progress-text').textContent = 'Photo 1 of 3';
      } else if (angle === 'left') {
        document.getElementById('step-front').classList.add('completed');
        document.getElementById('step-left').classList.add('active');
        document.getElementById('instruction-text').textContent = 'Turn your head 45° to the LEFT';
        document.getElementById('photo-progress-text').textContent = 'Photo 2 of 3';
      } else if (angle === 'right') {
        document.getElementById('step-front').classList.add('completed');
        document.getElementById('step-left').classList.add('completed');
        document.getElementById('step-right').classList.add('active');
        document.getElementById('instruction-text').textContent = 'Turn your head 45° to the RIGHT';
        document.getElementById('photo-progress-text').textContent = 'Photo 3 of 3';
      }
    }

    updateUIForAngle('front');

    const captureBtn = document.getElementById('capture-photo-btn');
    captureBtn.onclick = async () => {
      try {
        captureBtn.disabled = true;

        await interviewState.photoCapture.takePhoto(currentAngle);

        const previewUrl = interviewState.photoCapture.getPreviewUrl(currentAngle);
        document.getElementById(`preview-${currentAngle}`).src = previewUrl;
        document.getElementById(`thumbnail-${currentAngle}`).style.opacity = '1';

        document.getElementById('photo-thumbnails').style.display = 'flex';

        if (currentAngle === 'front') {
          updateUIForAngle('left');
          captureBtn.disabled = false;
        } else if (currentAngle === 'left') {
          updateUIForAngle('right');
          captureBtn.disabled = false;
        } else if (currentAngle === 'right') {
          document.getElementById('step-right').classList.add('completed');
          captureBtn.style.display = 'none';
          document.getElementById('submit-photos-btn').style.display = 'inline-block';
          document.getElementById('instruction-text').textContent = 'All photos captured! Click Submit to continue.';
          document.getElementById('photo-progress-text').textContent = 'All photos captured';
        }

      } catch (error) {
        console.error('Failed to capture photo:', error);
        alert('Failed to capture photo: ' + error.message);
        captureBtn.disabled = false;
      }
    };

    const submitBtn = document.getElementById('submit-photos-btn');
    submitBtn.onclick = async () => {
      try {
        console.log('Uploading photos...');

        submitBtn.disabled = true;
        submitBtn.textContent = 'Analyzing photos...';

        const result = await interviewState.photoCapture.uploadPhotos();

        console.log('Photos uploaded successfully:', result);

        document.getElementById('photo-capture-screen').style.display = 'none';

        resolve();

      } catch (error) {
        console.error('Failed to upload photos:', error);

        // Handle earphone detection failure
        if (error.isVerificationFailure) {
          console.error('VERIFICATION FAILED - Earphone detected or low confidence');

          // Disable lockdown if it was enabled
          if (interviewState.lockdown) {
            interviewState.lockdown.disable();
          }

          // Stop camera stream
          if (interviewState.stream) {
            interviewState.stream.getTracks().forEach(track => track.stop());
          }

          // Build detailed error message
          let errorDetails = error.message + '\n\n';

          if (error.detected) {
            errorDetails += `Detection Details:\n`;
            errorDetails += `• Earphones/devices detected: Yes\n`;
            errorDetails += `• Confidence: ${error.confidence}%\n`;
            if (error.analysis) {
              errorDetails += `• Analysis: ${error.analysis}\n`;
            }
            errorDetails += `\nPlease remove all ear devices and return to the dashboard to try again.`;
          } else {
            errorDetails += `Detection Details:\n`;
            errorDetails += `• Confidence: ${error.confidence}% (required: ≥70%)\n`;
            errorDetails += `\nPlease ensure:\n`;
            errorDetails += `• Good lighting on your face and ears\n`;
            errorDetails += `• Both ears are clearly visible\n`;
            errorDetails += `• Camera is positioned properly\n`;
            errorDetails += `\nReturn to the dashboard and try again with better conditions.`;
          }

          // Show alert
          alert(errorDetails);

          // Redirect to dashboard
          console.log('Redirecting to dashboard...');
          window.location.href = '/tests';
          return;
        }

        // Other upload errors
        alert('Failed to upload photos: ' + error.message);
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit & Continue';
        reject(error);
      }
    };
  });
}

// record baseline
async function recordBaselinePosition() {
  console.log('Recording baseline position...');

  try {
    const videoElement = document.getElementById('webcam-preview');
    if (!videoElement.srcObject) {
      videoElement.srcObject = interviewState.stream;
    }
    if (videoElement.paused) {
      await videoElement.play();
    }

    interviewState.baselineRecorder = new BaselineRecorder(
      videoElement,
      interviewState.sessionId
    );
    await interviewState.baselineRecorder.initialize();

    // wait for video to settle
    await new Promise(resolve => setTimeout(resolve, 3000));

    const statusIndicator = document.getElementById('status-indicator');
    const statusText = document.getElementById('status-text');
    if (statusIndicator && statusText) {
      statusText.textContent = 'Recording baseline position...';
    }

    const baselineData = await interviewState.baselineRecorder.captureBaseline();

    console.log('Baseline captured:', baselineData);

    await interviewState.baselineRecorder.uploadBaseline();

    console.log('Baseline uploaded successfully');

  } catch (error) {
    console.error('Failed to record baseline:', error);

    console.warn('Continuing interview without baseline (will affect monitoring accuracy)');

    alert('Warning: Failed to capture baseline position. Interview will continue but monitoring may be less accurate.\n\n' + error.message);
  }
}

// handle termination
function handleInterviewTermination(reason) {
  console.log('Interview terminated:', reason);

  if (interviewState.stream) {
    interviewState.stream.getTracks().forEach(track => track.stop());
  }

  updateStatus('error', 'Interview Terminated');
}

// display question
async function displayQuestion(index) {
  if (index >= interviewState.totalQuestions) {
    // Interview complete
    completeInterview();
    return;
  }

  const question = interviewState.questions[index];
  interviewState.currentQuestion = index;

  // update ui
  document.getElementById('question-number').textContent =
    `Question ${index + 1} of ${interviewState.totalQuestions}`;

  document.getElementById('question-text').textContent = question.questionText;

  document.getElementById('question-type').textContent = capitalizeFirst(question.questionType);

  // Set initial timer display (will start countdown when recording begins)
  document.getElementById('question-timer').innerHTML =
    `Time remaining: <strong>Ready...</strong>`;

  updateLiveTranscript('AI is speaking the question...');

  console.log(`Displaying question ${index + 1}: ${question.questionText.substring(0, 50)}...`);

  // play tts audio
  try {
    await playQuestionAudio(question.questionText, index);

    updateLiveTranscript('Recording will start automatically...');

  } catch (error) {
    console.error('TTS failed:', error);
    updateLiveTranscript('Recording will start automatically...');
  }
}

// play question audio
async function playQuestionAudio(text, questionIndex) {
  console.log(`Generating TTS audio for question ${questionIndex + 1}...`);

  try {
    const response = await fetch('/api/interview/generate-speech', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        text: text,
        sessionId: interviewState.sessionId,
        questionIndex: questionIndex
      })
    });

    if (!response.ok) {
      throw new Error('Failed to generate speech');
    }

    const result = await response.json();
    console.log(`TTS audio generated: ${result.audioUrl}`);

    // play audio
    return new Promise((resolve, reject) => {
      const audio = new Audio(result.audioUrl);

      audio.onended = () => {
        console.log('TTS playback finished');
        resolve();
      };

      audio.onerror = (error) => {
        console.error('Audio playback failed:', error);
        reject(error);
      };

      audio.play()
        .then(() => {
          console.log('Playing TTS audio...');
        })
        .catch(reject);
    });

  } catch (error) {
    console.error('TTS generation/playback failed:', error);
    throw error;
  }
}

// start hybrid conversation
async function startConversation() {
  console.log('Starting HYBRID conversation');
//startHybridConversation
  try {
    const response = await fetch('/api/interview/conversation/start-hybrid', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        sessionId: interviewState.sessionId,
        positionTitle: SESSION_DATA.testTitle || 'Software Developer',
        hrQuestions: interviewState.questions
      })
    });

    if (!response.ok) {
      throw new Error('Failed to start hybrid conversation');
    }

    const result = await response.json();
    interviewState.conversationMode = true;
    interviewState.currentQuestionNumber = result.questionNumber;
    interviewState.totalQuestions = result.totalHRQuestions;
    interviewState.currentQuestionText = result.question;
    interviewState.currentQuestionId = result.questionId || null;

    // display first question
    await displayConversationQuestion(result);

  } catch (error) {
    console.error('Failed to start hybrid conversation:', error);
    throw error;
  }
}

// get next question
async function requestNextQuestion(transcript) {
  console.log('Requesting next question from AI (evaluating answer quality)...');

  updateLiveTranscript('AI is analyzing your answer and deciding next question...');

  try {
    const response = await fetch('/api/interview/conversation/next-hybrid', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        sessionId: interviewState.sessionId,
        candidateAnswer: transcript,
        currentQuestion: interviewState.currentQuestionText
      })
    });

    if (!response.ok) {
      throw new Error('Failed to get next hybrid question');
    }

    const result = await response.json();

    if (result.isComplete) {
      console.log('All HR questions completed! Showing final analysis...');
      showFinalAnalysis(result.analysis);
      return;
    }

    if (result.action === 'followUp') {
      console.log(`AI decided: FOLLOW-UP question (quality: ${result.evaluation.quality})`);
      console.log(`Answer quality score: ${(result.evaluation.quality * 100).toFixed(0)}% - ${result.evaluation.reasoning}`);
    } else {
      console.log('AI decided: Move to NEXT HR question');
      console.log(`Answer quality score: ${(result.evaluation.quality * 100).toFixed(0)}% - ${result.evaluation.reasoning}`);
    }

    interviewState.currentQuestionText = result.question;

    await displayConversationQuestion(result);

  } catch (error) {
    console.error('Failed to get next hybrid question:', error);
    updateLiveTranscript('Failed to get next question. Please contact support.');
  }
}

// display conversation question
async function displayConversationQuestion(questionData) {
  interviewState.currentQuestionText = questionData.question;
  interviewState.currentQuestionId = questionData.questionId || null;

  // updated ui
  document.getElementById('question-number').textContent =
    `Question ${questionData.questionNumber} of ${questionData.totalQuestions}`;

  document.getElementById('question-text').textContent = questionData.question;

  document.getElementById('question-type').textContent =
    questionData.questionType ? capitalizeFirst(questionData.questionType) : 'Conversation';

  document.getElementById('question-timer').innerHTML =
    `Time remaining: <strong>Ready...</strong>`;

  // show indicator
  updateRecordingIndicator('waiting', 'AI is speaking the question...');
  updateLiveTranscript('AI is speaking the question...');

  // play tts
  try {
    await playQuestionAudio(questionData.question, questionData.questionNumber - 1);

    console.log('TTS finished - auto-starting recording in 1 second...');

    setTimeout(() => {
      autoStartRecording();
    }, 1000);

  } catch (error) {
    console.error('TTS failed:', error);
    updateRecordingIndicator('waiting', 'TTS failed, starting recording...');
    setTimeout(() => {
      autoStartRecording();
    }, 1000);
  }
}

// show final analysis
function showFinalAnalysis(analysis) {
  console.log('Showing final analysis:', analysis);

  updateStatus('complete', 'Interview Complete!');

  const analysisHTML = `
    <div style="text-align: left; padding: 20px;">
      <h2>Interview Complete!</h2>

      <h3>Performance Assessment</h3>
      <p><strong>Overall Score:</strong> ${analysis.overallScore}/100</p>
      <p><strong>Recommendation:</strong> ${analysis.recommendation.toUpperCase()}</p>

      <h4>Strengths:</h4>
      <ul>
        ${analysis.strengths.map(s => `<li>${s}</li>`).join('')}
      </ul>

      <h4>Areas for Improvement:</h4>
      <ul>
        ${analysis.weaknesses.map(w => `<li>${w}</li>`).join('')}
      </ul>

      <h4>Summary:</h4>
      <p>${analysis.summary}</p>

      <p style="margin-top: 20px; color: #666;">
        Thank you for completing the interview! Your responses have been recorded and will be reviewed by the HR team.
      </p>
    </div>
  `;

  document.getElementById('question-text').innerHTML = analysisHTML;
  document.getElementById('question-number').textContent = 'Interview Complete';
  document.getElementById('question-type').style.display = 'none';

  document.querySelector('.controls-section').style.display = 'none';

  if (interviewState.lockdown) {
    interviewState.lockdown.disable();
  }
}

// wait for transcript
async function waitForTranscript(sessionId, questionIndex) {
  console.log(`Waiting for transcript for session ${sessionId}, question ${questionIndex}...`);

  const maxAttempts = 30;
  let attempts = 0;

  while (attempts < maxAttempts) {
    try {
      const response = await fetch(`/api/interview/get-transcript?sessionId=${sessionId}&questionIndex=${questionIndex}`);

      if (response.ok) {
        const result = await response.json();

        if (result.transcript) {
          return result.transcript;
        }
      }

      await new Promise(resolve => setTimeout(resolve, 1000));
      attempts++;

      if (attempts % 5 === 0) {
        updateLiveTranscript(`Still transcribing... (${attempts}s)`);
      }

    } catch (error) {
      console.error('Error polling for transcript:', error);
      await new Promise(resolve => setTimeout(resolve, 1000));
      attempts++;
    }
  }

  console.error('Transcript polling timed out after 30 seconds');
  return null;
}

// complete interview
function completeInterview() {
  updateStatus('complete', 'Interview Complete!');

  document.getElementById('question-text').textContent =
    'Thank you for completing the interview! Your responses have been recorded and will be reviewed by the HR team.';

  document.getElementById('question-number').textContent = 'Interview Complete';
  document.getElementById('question-type').style.display = 'none';

  document.querySelector('.controls-section').style.display = 'none';

  if (interviewState.lockdown) {
    interviewState.lockdown.disable();
  }

  console.log('Interview completed successfully');
}

// initialize audio recorder
function initializeAudioRecorder() {
  if (!interviewState.stream) {
    throw new Error('Media stream not available');
  }

  interviewState.audioRecorder = new AudioRecorder(
    interviewState.stream,
    interviewState.sessionId
  );

  interviewState.audioRecorder.onTimerUpdate = (seconds) => {
    const formattedTime = AudioRecorder.formatTime(seconds);
    updateLiveTranscript(`Recording: ${formattedTime}`);
  };

  console.log('Audio recorder initialized');
}

// auto-recording state
const autoRecordingState = {
  isRecording: false,
  silenceTimer: null,
  maxDurationTimer: null,
  audioContext: null,
  analyser: null,
  silenceThreshold: -85,
  silenceDuration: 10000,
  gracePeriod: 20000,
  maxDuration: 600000,
  lastSoundTime: Date.now(),
  recordingStartTime: null
};

// initialize audio analyzer
async function initializeAudioAnalyzer() {
  if (!interviewState.stream) {
    console.error('No audio stream available');
    return false;
  }

  try {
    autoRecordingState.audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const source = autoRecordingState.audioContext.createMediaStreamSource(interviewState.stream);
    autoRecordingState.analyser = autoRecordingState.audioContext.createAnalyser();
    autoRecordingState.analyser.fftSize = 2048;
    source.connect(autoRecordingState.analyser);

    console.log('Audio analyzer initialized for silence detection');
    return true;
  } catch (error) {
    console.error('Failed to initialize audio analyzer:', error);
    return false;
  }
}

// get audio level
function getAudioLevel() {
  if (!autoRecordingState.analyser) return -100;

  const bufferLength = autoRecordingState.analyser.frequencyBinCount;
  const dataArray = new Uint8Array(bufferLength);
  autoRecordingState.analyser.getByteFrequencyData(dataArray);

  let sum = 0;
  for (let i = 0; i < bufferLength; i++) {
    sum += dataArray[i];
  }
  const average = sum / bufferLength;

  const dB = (average / 255) * 100 - 100;
  return dB;
}

// start silence monitoring
function startSilenceMonitoring() {
  console.log('Starting silence monitoring...');

  let debugCounter = 0;
  const checkSilence = () => {
    if (!autoRecordingState.isRecording) return;

    const audioLevel = getAudioLevel();
    const timeSinceStart = Date.now() - autoRecordingState.recordingStartTime;
    const silenceDuration = Date.now() - autoRecordingState.lastSoundTime;
    const inGracePeriod = timeSinceStart < autoRecordingState.gracePeriod;

    debugCounter++;
    if (debugCounter % 10 === 0) {
      if (inGracePeriod) {
        console.log(`Grace period: ${((autoRecordingState.gracePeriod - timeSinceStart)/1000).toFixed(1)}s remaining | Audio: ${audioLevel.toFixed(1)} dB`);
      } else {
        console.log(`Audio: ${audioLevel.toFixed(1)} dB | Silence: ${(silenceDuration/1000).toFixed(1)}s | Threshold: ${autoRecordingState.silenceThreshold} dB`);
      }
    }

    if (audioLevel > autoRecordingState.silenceThreshold) {
      autoRecordingState.lastSoundTime = Date.now();
    } else if (!inGracePeriod) {
      if (silenceDuration >= autoRecordingState.silenceDuration) {
        console.log(`${autoRecordingState.silenceDuration / 1000}s of silence detected - auto-stopping...`);
        autoStopRecording('silence');
        return;
      }
    }

    autoRecordingState.silenceTimer = setTimeout(checkSilence, 100);
  };

  checkSilence();
}

// update recording indicator
function updateRecordingIndicator(status, message) {
  const recordingDot = document.querySelector('.recording-dot');
  const recordingText = document.getElementById('recording-text');
  const recordingHint = document.getElementById('recording-hint');

  if (recordingDot) {
    recordingDot.className = 'recording-dot' + (status === 'recording' ? ' active' : '');
  }

  if (recordingText) {
    recordingText.textContent = message;
    recordingText.className = 'recording-text' + (status === 'recording' ? ' recording' : status === 'listening' ? ' listening' : '');
  }

  if (recordingHint) {
    if (status === 'recording') {
      recordingHint.textContent = 'Speak clearly. Recording will stop automatically after silence or 10 minutes.';
    } else if (status === 'waiting') {
      recordingHint.textContent = 'Recording will start automatically after the question is read aloud';
    } else {
      recordingHint.textContent = '';
    }
  }
}

// start question timer countdown
function startQuestionTimer(maxTimeSeconds) {
  // Stop any existing timer
  stopQuestionTimer();

  interviewState.questionTimeRemaining = maxTimeSeconds;

  // Update immediately
  updateQuestionTimerDisplay();

  // Start countdown
  interviewState.questionTimerInterval = setInterval(() => {
    interviewState.questionTimeRemaining--;

    updateQuestionTimerDisplay();

    // Optional: warn when time is running out
    if (interviewState.questionTimeRemaining === 30) {
      console.warn('30 seconds remaining for this question');
    }

    // Optional: auto-stop if time runs out (currently recording stops based on silence)
    if (interviewState.questionTimeRemaining <= 0) {
      console.warn('Time limit reached for question');
      stopQuestionTimer();
    }
  }, 1000);
}

// stop question timer
function stopQuestionTimer() {
  if (interviewState.questionTimerInterval) {
    clearInterval(interviewState.questionTimerInterval);
    interviewState.questionTimerInterval = null;
  }
}

// update question timer display
function updateQuestionTimerDisplay() {
  const timerElement = document.getElementById('question-timer');
  if (timerElement) {
    const timeString = formatTime(interviewState.questionTimeRemaining);

    // Change color based on time remaining
    let colorClass = '';
    if (interviewState.questionTimeRemaining <= 30) {
      colorClass = 'style="color: #dc3545;"'; // Red for last 30 seconds
    } else if (interviewState.questionTimeRemaining <= 60) {
      colorClass = 'style="color: #ffc107;"'; // Yellow for last minute
    }

    timerElement.innerHTML = `Time remaining: <strong ${colorClass}>${timeString}</strong>`;
  }
}

// auto-start recording
async function autoStartRecording() {
  console.log('Auto-starting recording...');

  try {
    if (!autoRecordingState.audioContext) {
      const initialized = await initializeAudioAnalyzer();
      if (!initialized) {
        throw new Error('Failed to initialize audio analyzer');
      }
    }

    updateRecordingIndicator('recording', 'Recording your answer...');
    updateStatus('recording', 'Recording...');

    console.log(`Starting recording for question index: ${interviewState.currentQuestion}`);
    await interviewState.audioRecorder.startRecording(interviewState.currentQuestion);

    autoRecordingState.isRecording = true;
    autoRecordingState.recordingStartTime = Date.now();
    autoRecordingState.lastSoundTime = Date.now();

    const maxTime = 600; // 10 minutes max recording time
    startQuestionTimer(maxTime);

    startSilenceMonitoring();

    autoRecordingState.maxDurationTimer = setTimeout(() => {
      console.log('Max recording time (10 minutes) reached - auto-stopping...');
      autoStopRecording('max_duration');
    }, autoRecordingState.maxDuration);

    console.log('Auto-recording started successfully');

  } catch (error) {
    console.error('Failed to auto-start recording:', error);
    alert('Failed to start recording: ' + error.message);
    updateRecordingIndicator('waiting', 'Failed to start recording');
  }
}

// auto-stop recording
async function autoStopRecording(reason) {
  if (!autoRecordingState.isRecording) {
    console.warn('Auto-stop called but not recording');
    return;
  }

  console.log(`Auto-stopping recording (reason: ${reason})...`);

  // Stop question timer
  stopQuestionTimer();

  if (autoRecordingState.silenceTimer) {
    clearTimeout(autoRecordingState.silenceTimer);
    autoRecordingState.silenceTimer = null;
  }
  if (autoRecordingState.maxDurationTimer) {
    clearTimeout(autoRecordingState.maxDurationTimer);
    autoRecordingState.maxDurationTimer = null;
  }

  autoRecordingState.isRecording = false;

  try {
    updateRecordingIndicator('waiting', 'Processing your answer...');
    updateStatus('ready', 'Saving answer...');
    updateLiveTranscript('Uploading audio...');

    const audioBlob = await interviewState.audioRecorder.stopRecording();

    console.log(`Audio blob received: ${audioBlob.size} bytes (stopped due to ${reason})`);
    console.log(`Current question index: ${interviewState.currentQuestion}`);

    let questionId;
    if (interviewState.conversationMode) {
      questionId = interviewState.currentQuestionId;
      console.log(`Using stored question ID: ${questionId || 'AI follow-up (no ID)'}`);

      if (!questionId) {
        questionId = `ai-followup-${Date.now()}`;
        console.log(`Generated placeholder ID for AI follow-up: ${questionId}`);
      }
    } else {
      const currentQuestion = interviewState.questions[interviewState.currentQuestion];
      questionId = currentQuestion._id;
    }

    const uploadResult = await interviewState.audioRecorder.uploadAudio(
      audioBlob,
      interviewState.currentQuestion,
      questionId,
      interviewState.currentQuestionText
    );

    console.log('Audio uploaded:', uploadResult);

    updateStatus('ready', 'Answer submitted');
    interviewState.isRecording = false;

    interviewState.answers.push({
      questionIndex: interviewState.currentQuestion,
      questionId: questionId,
      audioPath: uploadResult.audioPath,
      timestamp: new Date()
    });

    if (interviewState.conversationMode) {
      updateRecordingIndicator('waiting', 'Transcribing your answer...');
      updateLiveTranscript('Transcribing your answer...');

      const transcript = await waitForTranscript(interviewState.sessionId, interviewState.currentQuestion);

      if (transcript) {
        console.log('Transcript received:', transcript ? String(transcript).substring(0, 100) + '...' : 'empty');

        const previousQuestionIndex = interviewState.currentQuestion;
        interviewState.currentQuestion++;
        console.log(`Question index incremented: ${previousQuestionIndex} → ${interviewState.currentQuestion}`);

        updateRecordingIndicator('waiting', 'AI is preparing next question...');
        await requestNextQuestion(transcript);
      } else {
        console.error('Transcription failed or timed out');
        updateLiveTranscript('Transcription failed. Please try again.');
        updateRecordingIndicator('waiting', 'Transcription failed');
      }
    } else {
      updateLiveTranscript(`Answer saved (${(audioBlob.size / 1024).toFixed(1)} KB)`);
      setTimeout(() => {
        interviewState.currentQuestion++;
        displayQuestion(interviewState.currentQuestion);
      }, 1500);
    }

  } catch (error) {
    console.error('Failed to stop/upload recording:', error);
    alert('Failed to save your answer: ' + error.message + '\n\nPlease try again.');
    updateRecordingIndicator('waiting', 'Failed to save answer');
    updateStatus('error', 'Upload failed');
  }
}

// update status
function updateStatus(type, text) {
  const indicator = document.getElementById('status-indicator');
  const statusText = document.getElementById('status-text');

  indicator.classList.remove('ready', 'recording');

  if (type !== 'loading' && type !== 'error') {
    indicator.classList.add(type);
  }

  statusText.textContent = text;
}

// start timer
function startTimer() {
  const timerElement = document.getElementById('timer');
  const startTime = new Date();

  setInterval(() => {
    const elapsed = Math.floor((new Date() - startTime) / 1000);
    const minutes = Math.floor(elapsed / 60);
    const seconds = elapsed % 60;
    timerElement.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }, 1000);
}

// format time
function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

// capitalize first
function capitalizeFirst(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// show warning
function showWarning(message) {
  const warningSection = document.getElementById('warning-section');
  warningSection.innerHTML = `WARNING: ${message}`;
  warningSection.classList.add('show');

  setTimeout(() => {
    warningSection.classList.remove('show');
  }, 5000);
}

// initialize violation monitor
async function initializeViolationMonitor() {
  try {
    const videoElement = document.getElementById('webcam-preview');

    if (!videoElement) {
      throw new Error('Video element not found');
    }

    interviewState.violationMonitor = new ViolationMonitor(interviewState.sessionId);

    const success = await interviewState.violationMonitor.initialize(videoElement);

    if (!success) {
      throw new Error('Failed to initialize violation monitor');
    }

    window.addEventListener('violationDetected', handleViolationEvent);
    window.addEventListener('interviewTerminate', handleViolationTermination);

    console.log('Violation monitor initialized and event listeners added');

  } catch (error) {
    console.error('Failed to initialize violation monitor:', error);
    showWarning('Monitoring system initialization failed. Interview will continue.');
  }
}

// start violation monitoring
function startViolationMonitoring() {
  if (!interviewState.violationMonitor) {
    console.warn('Violation monitor not initialized');
    return;
  }

  try {
    interviewState.violationMonitor.startMonitoring();
    console.log('Violation monitoring started - all detectors active');

    updateStatus('ready', 'Interview active - Monitoring enabled');

  } catch (error) {
    console.error('Failed to start violation monitoring:', error);
    showWarning('Failed to start monitoring system');
  }
}

// handle violation event
function handleViolationEvent(event) {
  const { violation, totalCount, counts, points, pointsAdded, threshold } = event.detail;

  console.warn(`VIOLATION #${totalCount}:`, violation);

  const pointsDisplay = `Points: +${pointsAdded} | Total: ${points}/${threshold}`;
  showWarning(`${violation.message} (${pointsDisplay})`);

  console.log(`Violation counts:`, counts);
  console.log(`Points: +${pointsAdded} | Total: ${points}/${threshold} points`);
}

// handle termination
function handleViolationTermination(event) {
  const { reason, violations, totalPoints, threshold } = event.detail;

  console.error(`Interview terminating: ${totalPoints}/${threshold} points reached`);
  console.log('Final violation summary:', event.detail);

  if (interviewState.lockdown) {
    interviewState.lockdown.terminateInterview(reason);
  } else {
    console.error('TERMINATING INTERVIEW:', reason);
    alert(`Interview terminated: ${reason}`);
    window.location.href = '/tests';
  }
}

window.interviewState = interviewState;
window.showWarning = showWarning;
window.updateStatus = updateStatus;
