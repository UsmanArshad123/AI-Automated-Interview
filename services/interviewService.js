// handle all interview related business logic

const UserTest = require("../models/userTest");
const Test = require("../models/test");
const ApprovedCandidate = require("../models/approvedCandidate");
const Hr = require("../models/hr");
const crypto = require("crypto");
const earphoneDetection = require("./earphoneDetection");

// load interview session data for candidate
async function loadInterviewSession(userId, approvedCandidateId) {
  try {
    // finds approved candidate record
    const approvedCandidate = await ApprovedCandidate.findOne({
      _id: approvedCandidateId, // specific interview
      userId: userId, // security check: must belong to this user
      status: "user_registered",
    }).populate({
      path: "positionId",
      populate: {
        path: "hrId",
        select: "companyName"  // only get companyname field
      }
    });
    if (!approvedCandidate) {
      throw new Error(
        "Interview not found or you don't have permission to access it"
      );
    }

    // finds test for this position
    const test = await Test.findOne({
      positionId: approvedCandidate.positionId,
    });
    if (!test) {
      throw new Error("Interview test not found for this position");
    }

    // checks if usertest session already exists
    let userTest = await UserTest.findOne({
      userId: userId,
      testId: test._id,
      status: { $in: ["scheduled", "in_progress"] },
    });

    // create new session if doesnt exist
    if (!userTest) {
      userTest = await createUserTestSession(
        userId,
        test._id,
        approvedCandidate._id,
        approvedCandidate.positionId
      );
    }

    return {
      sessionId: userTest.sessionId,
      testId: test._id,
      testTitle: test.title,
      testDescription: test.description,
      totalDuration: test.totalDuration,
      questions: test.questions,
      positionTitle: approvedCandidate.positionId.title,
      companyName: approvedCandidate.positionId.hrId.companyName,
    };
  } catch (error) {
    console.error("Error loading interview session:", error);
    throw error;
  }
}

// creates usertest object
async function createUserTestSession(
  userId,
  testId,
  approvedCandidateId,
  positionId
) {
  const sessionId = crypto.randomBytes(16).toString("hex");

  const userTest = new UserTest({
    testId: testId,
    userId: userId,
    approvedCandidateId: approvedCandidateId,
    positionId: positionId,
    sessionId: sessionId,
    status: "scheduled",
    startedAt: null,
    cameraEnabled: false,
    microphoneEnabled: false,
    environmentChecked: false,
  });

  await userTest.save();
  console.log(`created new interview session: ${sessionId}`);

  return userTest;
}

// start interview session
async function startInterviewSession(sessionId) {
  const userTest = await UserTest.findOne({ sessionId });

  if (!userTest) {
    throw new Error("Interview session not found");
  }

  userTest.status = "in_progress";
  userTest.startedAt = new Date();
  await userTest.save();

  console.log(`interview started: ${sessionId}`);
  return userTest;
}

// update camera microphone permission flags
async function updateEnvironmentChecks(sessionId, checks) {
  const userTest = await UserTest.findOne({ sessionId });

  if (!userTest) {
    throw new Error("Interview session not found");
  }

  if (checks.cameraEnabled !== undefined) {
    userTest.cameraEnabled = checks.cameraEnabled;
  }
  if (checks.microphoneEnabled !== undefined) {
    userTest.microphoneEnabled = checks.microphoneEnabled;
  }
  if (checks.environmentChecked !== undefined) {
    userTest.environmentChecked = checks.environmentChecked;
  }

  await userTest.save();
  return userTest;
}

// get interview session by sessionid
async function getInterviewSession(sessionId) {
  const userTest = await UserTest.findOne({ sessionId })
    .populate("testId")
    .populate("userId")
    .populate("positionId");

  if (!userTest) {
    throw new Error("Interview session not found");
  }

  return userTest;
}

// log violation to usertest violations array
async function logViolation(sessionId, violation) {
  const userTest = await UserTest.findOne({ sessionId });

  if (!userTest) {
    throw new Error("Interview session not found");
  }

  // initialize violations array if needed
  if (!userTest.violations) {
    userTest.violations = [];
  }

  // add violation to array
  userTest.violations.push({
    type: violation.type,
    severity: violation.severity,
    message: violation.message,
    timestamp: violation.timestamp || new Date(),
  });

  await userTest.save();

  console.log(
    `violation logged for ${sessionId}: ${violation.type} (${violation.severity})`
  );
  return userTest;
}

// terminate interview session
async function terminateInterviewSession(sessionId, reason, violations) {
  const userTest = await UserTest.findOne({ sessionId });

  if (!userTest) {
    throw new Error("Interview session not found");
  }

  userTest.status = "terminated";
  userTest.terminatedAt = new Date();
  userTest.terminationReason = reason;

  // update violations if provided
  if (violations && violations.length > 0) {
    userTest.violations = violations;
  }

  await userTest.save();

  // update approvedcandidate status to test completed
  await ApprovedCandidate.findByIdAndUpdate(
    userTest.approvedCandidateId,
    {
      status: "test_completed",
      testCompletedAt: new Date()
    }
  );

  console.log(`interview terminated: ${sessionId} - reason: ${reason}`);
  console.log(`approvedcandidate status updated to test completed`);
  return userTest;
}

// save audio recording path to usertest answers array
async function saveAudioRecording(
  sessionId,
  questionIndex,
  questionId,
  audioPath,
  duration,
  questionText = null
) {
  const userTest = await UserTest.findOne({ sessionId }).populate("testId");

  if (!userTest) {
    throw new Error("Interview session not found");
  }

  // get question text if not provided
  let finalQuestionText = questionText;
  if (!finalQuestionText && userTest.testId && userTest.testId.questions) {
    const question = userTest.testId.questions.find(
      (q) => q._id.toString() === questionId
    );
    if (question) {
      finalQuestionText = question.questionText;
    }
  }

  // fallback if still no question text
  if (!finalQuestionText) {
    finalQuestionText = `Question ${questionIndex + 1}`;
  }

  // check if answer already exists for this question
  // handle both objectid and string questionids
  const existingAnswerIndex = userTest.answers.findIndex(
    (ans) => ans.questionId && ans.questionId.toString() === questionId.toString()
  );

  if (existingAnswerIndex >= 0) {
    // update existing answer
    userTest.answers[existingAnswerIndex].audioRecordingPath = audioPath;
    userTest.answers[existingAnswerIndex].responseDuration = duration;
    userTest.answers[existingAnswerIndex].responseEndTime = new Date();
    if (!userTest.answers[existingAnswerIndex].questionText) {
      userTest.answers[existingAnswerIndex].questionText = finalQuestionText;
    }
  } else {
    // create new answer entry
    userTest.answers.push({
      questionId: questionId,
      questionText: finalQuestionText,
      audioRecordingPath: audioPath,
      responseDuration: duration,
      responseStartTime: new Date(Date.now() - duration * 1000),
      responseEndTime: new Date(),
    });
  }

  await userTest.save();

  console.log(
    `audio saved for session ${sessionId}, question ${questionIndex}: ${audioPath}`
  );
  return userTest;
}

// save verification photos to usertest
async function saveVerificationPhotos(sessionId, photoPaths) {
  const userTest = await UserTest.findOne({ sessionId });

  if (!userTest) {
    throw new Error("Interview session not found");
  }

  // update verification photos
  userTest.verificationPhotos = {
    frontPhoto: photoPaths.frontPhoto,
    leftPhoto: photoPaths.leftPhoto,
    rightPhoto: photoPaths.rightPhoto,
  };

  userTest.photoVerificationCompleted = true;
  userTest.photoVerificationTimestamp = new Date();

  await userTest.save();

  console.log(`verification photos saved for session ${sessionId}`);
  return userTest;
}

// save baseline position data
async function saveBaselinePosition(sessionId, baselineData) {
  const userTest = await UserTest.findOne({ sessionId });

  if (!userTest) {
    throw new Error("Interview session not found");
  }

  // update baseline position
  userTest.baselinePosition = {
    faceBoundingBox: baselineData.faceBoundingBox,
    faceSize: baselineData.faceSize,
    recordedAt: new Date(baselineData.recordedAt),
    detectionConfidence: baselineData.detectionConfidence,
  };

  userTest.baselineRecorded = true;

  await userTest.save();

  console.log(`baseline position saved for session ${sessionId}`);
  return userTest;
}

// perform earphone detection on verification photos
async function performEarphoneDetection(sessionId) {
  const userTest = await UserTest.findOne({ sessionId });

  if (!userTest) {
    throw new Error("Interview session not found");
  }

  // check if photos exist
  if (!userTest.verificationPhotos || !userTest.verificationPhotos.frontPhoto) {
    throw new Error("Verification photos not found for this session");
  }

  // get photo paths
  const frontPhotoPath = userTest.verificationPhotos.frontPhoto;
  const leftPhotoPath = userTest.verificationPhotos.leftPhoto;
  const rightPhotoPath = userTest.verificationPhotos.rightPhoto;

  console.log(`analyzing photos for session ${sessionId}`);

  // call openai vision api to detect earphones
  const detectionResult = await earphoneDetection.detectEarphones(
    frontPhotoPath,
    leftPhotoPath,
    rightPhotoPath
  );

  // save detection result to database
  userTest.earphoneDetectionResult = {
    detected: detectionResult.detected,
    confidence: detectionResult.confidence,
    aiAnalysis: detectionResult.aiAnalysis,
    timestamp: detectionResult.timestamp,
  };

  await userTest.save();

  console.log(`earphone detection complete for session ${sessionId}:`, {
    detected: detectionResult.detected,
    confidence: detectionResult.confidence,
  });

  return {
    detected: detectionResult.detected,
    confidence: detectionResult.confidence,
    analysis: detectionResult.aiAnalysis,
    earDetails: detectionResult.earDetails,
  };
}

// save transcript to usertest answers array
async function saveTranscript(
  sessionId,
  questionIndex,
  transcript,
  confidence,
  words
) {
  const userTest = await UserTest.findOne({ sessionId });

  if (!userTest) {
    throw new Error("Interview session not found");
  }

  // find the answer by question index
  if (questionIndex >= 0 && questionIndex < userTest.answers.length) {
    // get the existing answer object
    const existingAnswer = userTest.answers[questionIndex].toObject();

    // create updated answer with transcript
    const updatedAnswer = {
      ...existingAnswer,
      transcribedText: transcript, // use correct schema field name
      transcriptConfidence: confidence,
      transcriptWords: words,
      transcribedAt: new Date(),
    };

    // replace the entire answer object
    userTest.answers[questionIndex] = updatedAnswer;
    userTest.markModified("answers");
  } else {
    console.warn(
      `Could not save transcript: question index ${questionIndex} not found in answers array`
    );
    return userTest;
  }

  try {
    const savedDoc = await userTest.save();

    // verify it was actually saved by requerying
    const verification = await UserTest.findOne({ sessionId });

    if (
      !verification ||
      !verification.answers[questionIndex] ||
      !verification.answers[questionIndex].transcribedText
    ) {
      console.error(
        `verification failed: transcript not found in database after save`
      );
    }

    return savedDoc;
  } catch (error) {
    console.error(`save failed:`, error.message);
    throw error;
  }
}

// save conversation state to usertest
async function saveConversationState(sessionId, conversationState) {
  const userTest = await UserTest.findOne({ sessionId });

  if (!userTest) {
    console.error(`usertest not found for session ${sessionId}`);
    throw new Error("Interview session not found");
  }

  // store conversation state as json
  userTest.conversationState = conversationState;

  await userTest.save();

  console.log(`conversation state saved for session ${sessionId}`);
  return userTest;
}

// get conversation state from usertest
async function getConversationState(sessionId) {
  const userTest = await UserTest.findOne({ sessionId });

  if (!userTest) {
    console.error(`usertest document not found for session ${sessionId}`);
    throw new Error("Interview session not found");
  }

  return userTest.conversationState;
}

// save final performance analysis to usertest
async function saveFinalAnalysis(sessionId, analysis) {
  const userTest = await UserTest.findOne({ sessionId });

  if (!userTest) {
    throw new Error("Interview session not found");
  }

  // step 1: calculate integrity score from violations
  let integrityScore = 100; // start with perfect score
  if (userTest.violations && userTest.violations.length > 0) {
    userTest.violations.forEach((violation) => {
      switch (violation.severity) {
        case "low":
        case "warning":
          integrityScore -= 1;
          break;
        case "medium":
          integrityScore -= 2;
          break;
        case "high":
          integrityScore -= 5;
          break;
        case "critical":
          integrityScore -= 10;
          break;
      }
    });
  }
  integrityScore = Math.max(0, integrityScore); // dont go below 0

  // step 2: determine autoapproval status
  let autoApprovalStatus = "pending_review";
  let autoApprovalReason = "";

  // check for critical violations or termination
  const hasCriticalViolation =
    userTest.violations &&
    userTest.violations.some((v) => v.severity === "critical");
  const wasTerminated = userTest.status === "terminated";

  if (wasTerminated) {
    autoApprovalStatus = "auto_rejected";
    autoApprovalReason = `Interview terminated: ${
      userTest.terminationReason || "Critical violation detected"
    }`;
  } else if (hasCriticalViolation) {
    autoApprovalStatus = "auto_rejected";
    autoApprovalReason =
      "Critical integrity violation detected during interview";
  } else if (integrityScore < 70) {
    autoApprovalStatus = "auto_rejected";
    autoApprovalReason = `Integrity score too low (${integrityScore}/100)`;
  } else if (analysis.overallScore >= 90) {
    autoApprovalStatus = "auto_approved";
    autoApprovalReason = `Score ${analysis.overallScore} (Strongly Recommend) - Auto-approved for next stage`;
  } else if (analysis.overallScore >= 65) {
    autoApprovalStatus = "pending_review";
    autoApprovalReason = `Score ${analysis.overallScore} - Pending HR manual review`;
  } else {
    autoApprovalStatus = "auto_rejected";
    autoApprovalReason = `Score ${analysis.overallScore} (Do Not Recommend) - Auto-rejected`;
  }

  // step 3: save all fields to usertest
  userTest.status = "completed";
  userTest.completedAt = new Date();
  userTest.overallScore = analysis.overallScore;
  userTest.integrityScore = integrityScore;
  userTest.autoApprovalStatus = autoApprovalStatus;
  userTest.autoApprovalReason = autoApprovalReason;

  // save to aisummary field
  userTest.aiSummary = {
    strengths: analysis.strengths,
    weaknesses: analysis.weaknesses,
    recommendation: analysis.recommendation,
    detailedFeedback: analysis.summary,
  };

  // also save to finalscores for hr dashboard use
  userTest.finalScores = {
    technicalKnowledge: analysis.technicalScore || 0,
    communicationSkills: analysis.communicationScore || 0,
    integrityScore: integrityScore,
  };

  await userTest.save();

  // step 4: update approvedcandidate status to test completed
  await ApprovedCandidate.findByIdAndUpdate(
    userTest.approvedCandidateId,
    {
      status: "test_completed",
      testCompletedAt: new Date()
    }
  );

  console.log(`final analysis saved for session ${sessionId}:`);
  console.log(
    `   score: ${analysis.overallScore}/100 (${analysis.recommendation})`
  );
  console.log(`   integrity: ${integrityScore}/100`);
  console.log(`   status: ${autoApprovalStatus}`);
  console.log(`approvedcandidate status updated to test completed`);

  return userTest;
}

// get transcript for specific question
async function getTranscript(sessionId, questionIndex) {
  const userTest = await UserTest.findOne({ sessionId });

  if (!userTest) {
    throw new Error("Interview session not found");
  }

  console.log(
    `polling for transcript: session ${sessionId}, question ${questionIndex}, answers.length=${userTest.answers.length}`
  );

  // find the answer by question index
  if (questionIndex >= 0 && questionIndex < userTest.answers.length) {
    const answer = userTest.answers[questionIndex];

    console.log(`Answer found at index ${questionIndex}:`, {
      hasAudio: !!answer.audioRecordingPath,
      hasTranscript: !!answer.transcribedText,
      transcriptLength: answer.transcribedText
        ? answer.transcribedText.length
        : 0,
      audioPath: answer.audioRecordingPath,
      transcript: answer.transcribedText
        ? answer.transcribedText.substring(0, 30)
        : null,
    });

    // return transcript if it exists
    if (answer.transcribedText) {
      console.log(
        `returning transcript: "${answer.transcribedText.substring(
          0,
          50
        )}..."`
      );
      return {
        transcript: answer.transcribedText,
        confidence: answer.transcriptConfidence,
        transcribedAt: answer.transcribedAt,
      };
    }
  } else {
    console.warn(
      `question index ${questionIndex} out of bounds (answers.length=${userTest.answers.length})`
    );
  }

  // transcript not ready yet
  console.log(`transcript not found yet for question ${questionIndex}`);
  return null;
}

module.exports = {
  loadInterviewSession,
  createUserTestSession,
  startInterviewSession,
  updateEnvironmentChecks,
  getInterviewSession,
  logViolation,
  terminateInterviewSession,
  saveAudioRecording,
  saveVerificationPhotos,
  saveBaselinePosition,
  performEarphoneDetection,
  saveTranscript,
  saveConversationState,
  getConversationState,
  saveFinalAnalysis,
  getTranscript,
};
