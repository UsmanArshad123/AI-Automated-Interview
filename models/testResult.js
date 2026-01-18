const mongoose = require("mongoose");
const Schema = mongoose.Schema;

// Question-wise breakdown
const questionResultSchema = new Schema({
  questionId: {
    type: Schema.Types.ObjectId,
    required: true,
  },
  questionText: {
    type: String,
    required: true,
  },
  questionType: {
    type: String,
    enum: ["technical", "behavioral", "experience"],
    required: true,
  },
  // Scores for this specific question
  technicalScore: {
    type: Number, // 0-100
    default: 0,
  },
  communicationScore: {
    type: Number, // 0-100
    default: 0,
  },
  // Time spent on this question
  timeSpent: {
    type: Number, // seconds
    default: 0,
  },
  // AI analysis
  keywordsDetected: [String],
  sentimentScore: {
    type: Number, // -1 to 1 (negative to positive)
    default: 0,
  },
  confidenceLevel: {
    type: Number, // 0-100
    default: 0,
  },
  feedback: String,
});

// Cheating incident details
const cheatingIncidentSchema = new Schema({
  type: {
    type: String,
    enum: [
      "looking_away",
      "multiple_faces",
      "no_face",
      "suspicious_audio",
      "unusual_pause",
      "tab_switch",
    ],
    required: true,
  },
  timestamp: {
    type: Date,
    required: true,
  },
  duration: {
    type: Number, // seconds
    default: 0,
  },
  severity: {
    type: String,
    enum: ["low", "medium", "high"],
    default: "medium",
  },
  confidence: {
    type: Number, // 0-100
    default: 0,
  },
  screenshotPath: String,
  description: String,
  questionNumber: Number, // Which question was being answered
});

const testResultSchema = new Schema(
  {
    // Links
    userTestId: {
      type: Schema.Types.ObjectId,
      ref: "UserTest",
      required: true,
      unique: true, // One result per test attempt
    },
    testId: {
      type: Schema.Types.ObjectId,
      ref: "Test",
      required: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    positionId: {
      type: Schema.Types.ObjectId,
      ref: "Position",
      required: true,
    },

    // Final Scores (each out of 100)
    finalScores: {
      technicalKnowledge: {
        score: {
          type: Number,
          required: true,
          min: 0,
          max: 100,
        },
        breakdown: {
          contentAccuracy: Number, // 0-40
          depthOfUnderstanding: Number, // 0-30
          technicalVocabulary: Number, // 0-20
          problemSolvingApproach: Number, // 0-10
        },
      },
      communicationSkills: {
        score: {
          type: Number,
          required: true,
          min: 0,
          max: 100,
        },
        breakdown: {
          clarityArticulation: Number, // 0-30
          structureOrganization: Number, // 0-25
          confidenceLevel: Number, // 0-25
          professionalLanguage: Number, // 0-20
        },
      },
      integrityScore: {
        score: {
          type: Number,
          required: true,
          min: 0,
          max: 100,
        },
        breakdown: {
          visualBehavior: Number, // 0-40
          audioAuthenticity: Number, // 0-35
          responseAuthenticity: Number, // 0-25
        },
      },
    },

    // Overall Results
    overallScore: {
      type: Number, // Average of three scores
      required: true,
      min: 0,
      max: 100,
    },

    passed: {
      type: Boolean,
      required: true,
    },

    grade: {
      type: String,
      enum: ["A", "B", "C", "D", "F"],
      required: true,
    },

    recommendation: {
      type: String,
      enum: ["strongly_recommend", "recommend", "consider", "do_not_recommend"],
      required: true,
    },

    // Detailed Analytics
    questionResults: [questionResultSchema],

    // Timing Analytics
    timeAnalytics: {
      totalDuration: Number, // seconds
      averageResponseTime: Number, // seconds per question
      fastestResponse: Number,
      slowestResponse: Number,
      timeEfficiency: Number, // 0-100
    },

    // Cheating Detection Results
    cheatingAnalysis: {
      totalIncidents: {
        type: Number,
        default: 0,
      },
      incidentsByType: {
        lookingAway: { type: Number, default: 0 },
        multipleFaces: { type: Number, default: 0 },
        noFace: { type: Number, default: 0 },
        suspiciousAudio: { type: Number, default: 0 },
        unusualPauses: { type: Number, default: 0 },
      },
      incidents: [cheatingIncidentSchema],
      overallTrustScore: {
        type: Number,
        min: 0,
        max: 100,
        default: 100,
      },
    },

    // AI Analysis Summary
    aiAnalysis: {
      strengths: [String],
      weaknesses: [String],
      keyInsights: [String],
      improvementAreas: [String],
      confidenceInAssessment: {
        type: Number, // 0-100
        default: 0,
      },
    },

    // HR-facing summary
    hrSummary: {
      oneLineSummary: String,
      detailedAssessment: String,
      hiringRecommendation: String,
      redFlags: [String],
      positiveIndicators: [String],
    },

    // Metadata
    completedAt: {
      type: Date,
      required: true,
    },
    processedAt: {
      type: Date,
      default: Date.now,
    },
    processingVersion: {
      type: String,
      default: "1.0", // For tracking AI model versions
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
testResultSchema.index({ userId: 1 });
testResultSchema.index({ testId: 1 });
testResultSchema.index({ positionId: 1 });
testResultSchema.index({ "finalScores.technicalKnowledge.score": -1 });
testResultSchema.index({ "finalScores.communicationSkills.score": -1 });
testResultSchema.index({ "finalScores.integrityScore.score": -1 });
testResultSchema.index({ overallScore: -1 });
testResultSchema.index({ recommendation: 1 });

module.exports = mongoose.model("TestResult", testResultSchema);
