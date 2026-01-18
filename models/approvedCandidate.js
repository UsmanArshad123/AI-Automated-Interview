const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const approvedCandidateSchema = new Schema(
  {
    // Links to the approved CV
    cvId: {
      type: Schema.Types.ObjectId,
      ref: "CV",
      required: true,
    },

    // Links to the position
    positionId: {
      type: Schema.Types.ObjectId,
      ref: "Position",
      required: true,
    },

    // Links to the HR who approved this candidate
    hrId: {
      type: Schema.Types.ObjectId,
      ref: "HR",
      required: true,
    },

    // Candidate information (extracted from CV)
    candidateName: {
      type: String,
      required: true,
    },

    candidateEmail: {
      type: String,
      required: true,
    },

    candidatePhone: {
      type: String,
      required: true,
    },

    // Unique interview link token (not the full URL)
    interviewToken: {
      type: String,
      unique: true,
      required: true,
    },

    // Link expiration date
    linkExpiration: {
      type: Date,
      required: true,
    },

    // Status tracking
    status: {
      type: String,
      enum: [
        "link_generated",
        "user_registered",
        "test_started",
        "test_completed",
        "expired",
      ],
      default: "link_generated",
    },

    // When was the link generated
    linkGeneratedAt: {
      type: Date,
      default: Date.now,
    },

    // Links to the actual user account (when they register)
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null, // Will be set when user registers via the link
    },

    // If/when the candidate registered and started
    userRegisteredAt: {
      type: Date,
    },

    testStartedAt: {
      type: Date,
    },

    // If/when they completed the test
    testCompletedAt: {
      type: Date,
    },

    // Notes from HR
    hrNotes: {
      type: String,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for faster queries
approvedCandidateSchema.index({ hrId: 1, positionId: 1 });
approvedCandidateSchema.index({ userId: 1 });

module.exports = mongoose.model("ApprovedCandidate", approvedCandidateSchema);
