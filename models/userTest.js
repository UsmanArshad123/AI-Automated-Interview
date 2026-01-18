const mongoose = require("mongoose");
const Schema = mongoose.Schema;


/*    UserTest exists to track:
  1. ✅ Session state (where is candidate in the interview?)
  2. ✅ Answers (what did they say?)
  3. ✅ Violations (did they cheat?)
  4. ✅ Timing (when did they start/finish?)
  5. ✅ Outcome (completed, terminated, or in-progress?)
  6. ✅ Historical record (for analytics, audits, retries)
*/
  // Answer schema for storing user's spoken responses
const answerSchema = new Schema({
  questionId: {
    type: Schema.Types.Mixed, // ✅ FIX: Allow both ObjectId (HR questions) and String (AI follow-ups)
    required: false, // ✅ FIX: Not required for AI-generated follow-up questions
  },
  questionText: {
    type: String,
    required: true,
  },
  // Audio/Video recordings
  audioRecordingPath: {
    type: String, // Path to audio file
  },
  videoRecordingPath: {
    type: String, // Path to video file
  },
  // Transcribed text from speech-to-text
  transcribedText: {
    type: String,
  },
  // AI evaluation of this answer
  aiEvaluation: {
    technicalScore: {
      type: Number, // 0-100
      default: 0,
    },
    communicationScore: {
      type: Number, // 0-100
      default: 0,
    },
    confidenceLevel: {
      type: Number, // AI's confidence in its evaluation (0-100)
      default: 0,
    },
    detectedKeywords: [String],
    feedback: String, // AI-generated feedback for this answer
  },
  // Timing information
  responseStartTime: Date,
  responseEndTime: Date,
  responseDuration: {
    type: Number, // seconds
    default: 0,
  },
  // Cheating detection for this question
  suspiciousActivities: [
    {
      type: {
        type: String,
        enum: [
          "looking_away",
          "multiple_faces",
          "no_face",
          "suspicious_audio",
          "unusual_pause",
        ],
      },
      timestamp: Date,
      confidence: Number, // 0-100
      screenshotPath: String, // Path to captured screenshot
      description: String,
    },
  ],
});

const userTestSchema = new Schema(
  {
    // Links to test template
    testId: {
      type: Schema.Types.ObjectId,
      ref: "Test",
      required: true,
    },

    // Links to the user taking the test
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Links to approved candidate record
    approvedCandidateId: {
      type: Schema.Types.ObjectId,
      ref: "ApprovedCandidate",
      required: true,
    },

    // Links to position
    positionId: {
      type: Schema.Types.ObjectId,
      ref: "Position",
      required: true,
    },

    // Test session details
    sessionId: {
      type: String,
      unique: true,
      required: true,
    },

    startedAt: {
      type: Date,
    },

    completedAt: {
      type: Date,
    },

    submittedAt: {
      type: Date,
    },

    terminatedAt: {
      type: Date,
    },

    terminationReason: {
      type: String,
    },

    // Test status
    status: {
      type: String,
      enum: [
        "scheduled",
        "in_progress",
        "completed",
        "expired",
        "flagged",
        "terminated",
      ],
      default: "scheduled",
    },

    // Full-screen lockdown violations
    violations: [
      {
        type: {
          type: String,
          enum: [
            "fullscreen_exit",
            "tab_switch",
            "window_blur",
            "face_detection",
            "multiple_faces",
            "no_face",
            "gaze_violation",          // Gaze tracking (looking away from screen)
            "posture_violation",       // Posture monitoring (leaning, turning)
            "head_pose_violation",     // Head pose (head turned left/right/down/up)
            "hand_violation",          // Hand detector (typing, holding phone)
            "object_violation",        // Object detector (phones, books, laptops)
          ],
        },
        severity: {
          type: String,
          enum: ["critical", "high", "medium", "low", "warning"],
        },
        message: String,
        timestamp: Date,
      },
    ],

    // User's answers
    answers: [answerSchema],

    // GPT-4 Conversation State (for hybrid interview mode)
    conversationState: {
      type: Schema.Types.Mixed,  // Flexible JSON structure for conversation history
    },

    // Overall timing information
    totalTimeSpent: {
      type: Number, // total seconds
      default: 0,
    },

    timeRemaining: {
      type: Number, // seconds left when submitted
    },

    // Proctoring setup verification
    cameraEnabled: {
      type: Boolean,
      default: false,
    },

    microphoneEnabled: {
      type: Boolean,
      default: false,
    },

    environmentChecked: {
      type: Boolean,
      default: false,
    },

    // Photo verification (3-angle earpiece detection)
    verificationPhotos: {
      frontPhoto: String,      // Path to front-facing photo
      leftPhoto: String,       // Path to left 45° angle photo
      rightPhoto: String,      // Path to right 45° angle photo
    },

    photoVerificationCompleted: {
      type: Boolean,
      default: false,
    },

    photoVerificationTimestamp: {
      type: Date,
    },

    earphoneDetectionResult: {
      detected: {
        type: Boolean,
        default: false,
      },
      confidence: Number,      // 0-100 from OpenAI Vision
      aiAnalysis: String,      // Detailed analysis from OpenAI
      timestamp: Date,
    },

    // Baseline position (recorded after photo verification, before questions)
    baselinePosition: {
      faceBoundingBox: {
        x: Number,             // Face center X coordinate (normalized 0-1)
        y: Number,             // Face center Y coordinate (normalized 0-1)
        width: Number,         // Face width (normalized 0-1)
        height: Number,        // Face height (normalized 0-1)
      },
      faceSize: Number,        // Estimated distance from camera (larger = closer)
      recordedAt: Date,
      detectionConfidence: Number, // MediaPipe detection confidence (0-1)
    },

    baselineRecorded: {
      type: Boolean,
      default: false,
    },

    // Overall suspicious activity summary
    totalSuspiciousActivities: {
      type: Number,
      default: 0,
    },

    overallTrustScore: {
      type: Number, // 0-100, starts at 100, decreases with suspicious activity
      default: 100,
    },

    // AI analysis results (populated after completion)
    finalScores: {
      technicalKnowledge: {
        type: Number, // 0-100
        default: 0,
      },
      communicationSkills: {
        type: Number, // 0-100
        default: 0,
      },
      integrityScore: {
        type: Number, // 0-100
        default: 100,
      },
    },

    // Overall assessment
    overallScore: {
      type: Number, // Average of the three scores
      default: 0,
    },

    passed: {
      type: Boolean,
      default: false,
    },

    // AI-generated summary
    aiSummary: {
      strengths: [String],
      weaknesses: [String],
      recommendation: {
        type: String,
        enum: [
          "strongly_recommend",
          "recommend",
          "consider",
          "do_not_recommend",
        ],
      },
      detailedFeedback: String,
    },

    // Technical metadata
    browserInfo: String,
    ipAddress: String,
    deviceType: String,

    // Admin notes or flags
    adminNotes: String,
    flaggedReason: String,

    // ═══════════════════════════════════════════════════════════════
    // AUTO-APPROVAL SYSTEM (Added: 2025-12-10)
    // ═══════════════════════════════════════════════════════════════
    // These fields track whether HR needs to manually review the candidate
    // or if they're automatically approved/rejected based on their score

    // Auto-approval status: Shows if candidate needs manual review
    autoApprovalStatus: {
      type: String,
      enum: [
        'auto_approved',    // Score 90+ (Strongly Recommend) - Can proceed automatically
        'pending_review',   // Score 65-89 (Recommend/Consider) - HR must review manually
        'auto_rejected'     // Score <65 OR critical violation - Automatically rejected
      ],
      default: 'pending_review'  // Default: all candidates need HR review until system decides
    },

    // Reason for auto-approval/rejection: Human-readable explanation
    autoApprovalReason: {
      type: String,
      default: null,
      // Examples of what this field will contain:
      // "Score 92 (Strongly Recommend) - Auto-approved for next round"
      // "Score 78 (Recommend) - Pending HR manual review"
      // "Score 45 (Do Not Recommend) - Auto-rejected"
      // "Critical violation: Earpieces detected - Auto-rejected"
      // "Interview terminated: Full-screen exited - Auto-rejected"
    },

    // Integrity Score: How honest/rule-following the candidate was
    integrityScore: {
      type: Number,
      min: 0,      // Worst possible integrity (many violations)
      max: 100,    // Perfect integrity (zero violations)
      default: 100 // Everyone starts with perfect score
      // Score decreases based on violations:
      // - Low violation: -1 point
      // - Medium violation: -2 points
      // - High violation: -5 points
      // - Critical violation: Interview terminated (score irrelevant)
      // Example: 3 medium violations = 100 - (3 × 2) = 94/100 integrity
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
userTestSchema.index({ userId: 1 });
userTestSchema.index({ testId: 1 });
userTestSchema.index({ approvedCandidateId: 1 });
userTestSchema.index({ positionId: 1 });
userTestSchema.index({ status: 1 });

module.exports = mongoose.model("UserTest", userTestSchema);
