const path = require("path");
const express = require("express");
const candidController = require("../controllers/candidate");
const interviewController = require("../controllers/interview"); // Interview controller
const { audioUpload, photoUpload } = require("../config/multer"); // Audio and photo upload middleware
const router = express.Router();

const isCandidAuth = (req, res, next) => {
  if (!req.session.isUserLoggedIn) {
    return res.redirect("/login");
  }
  next();
};

// Interview link access (token-based)
// Link: Interview invitation link sent by HR
router.get("/interview-signup/:token", candidController.getInterviewSignup);

// Form submit | Page: interview-signup.ejs
router.post("/interview-signup/:token", candidController.postInterviewSignup);

// Link: "Already have account? Login" | Page: interview-signup.ejs
router.get("/interview-login/:token", candidController.getInterviewLogin);

// Form submit | Page: interview-login.ejs
router.post("/interview-login/:token", candidController.postInterviewLogin);

// Candidate dashboard
router.get("/tests", isCandidAuth, candidController.getTests);

// View interview results
router.post("/view-results", isCandidAuth, candidController.getInterviewResults);

// ===== INTERVIEW ROUTES =====

// Button: "Start Interview" | Page: tests.ejs
router.post("/start-interview", isCandidAuth, interviewController.postStartInterview);

// API: Update environment check (camera, microphone)
router.post("/api/interview/environment-check", isCandidAuth, interviewController.updateEnvironmentCheck);

// API: Start interview session (mark as in_progress)
router.post("/api/interview/start-session", isCandidAuth, interviewController.startSession);

// API: Log violation during interview
router.post("/api/interview/violation", isCandidAuth, interviewController.logViolation);

// API: Terminate interview due to violations
router.post("/api/interview/terminate", isCandidAuth, interviewController.terminateInterview);

// API: Upload audio recording (uses multer middleware for file upload)
router.post("/api/interview/upload-audio", isCandidAuth, audioUpload.single('audio'), interviewController.uploadAudio);

// API: Upload verification photos (3-angle earpiece detection)
router.post("/api/interview/upload-photos", isCandidAuth, photoUpload.fields([
  { name: 'frontPhoto', maxCount: 1 },
  { name: 'leftPhoto', maxCount: 1 },
  { name: 'rightPhoto', maxCount: 1 }
]), interviewController.uploadPhotos);

// API: Save baseline position (face position before interview starts)
router.post("/api/interview/save-baseline", isCandidAuth, interviewController.saveBaseline);

// API: Generate TTS audio for interview question using OpenAI TTS
router.post("/api/interview/generate-speech", isCandidAuth, interviewController.generateSpeech);

// API: Start HYBRID conversation (HR questions + AI follow-ups)
router.post("/api/interview/conversation/start-hybrid", isCandidAuth, interviewController.startHybridConversation);

// API: Get next HYBRID question (AI decides: follow-up or next HR question) - Week 5
router.post("/api/interview/conversation/next-hybrid", isCandidAuth, interviewController.getNextHybridQuestion);

// API: Get transcript for a specific question (polling endpoint)
router.get("/api/interview/get-transcript", isCandidAuth, interviewController.getTranscript);

module.exports = router;
