const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const positionSchema = new Schema(
  {
    hrId: {
      type: Schema.Types.ObjectId,
      ref: "HR",
      required: true,
    },
    title: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      required: true,
    },
    requirements: {
      type: String,
      required: true,
    },
    location: {
      type: String,
      required: true,
    },
    jobType: {
      type: String,
      enum: ["full-time", "part-time", "contract", "internship"],
      required: true,
    },
    experienceRequired: {
      type: Number,
      required: true,
      min: 0,
    },
    skillsRequired: [
      {
        type: String,
      },
    ],
    status: {
      type: String,
      enum: ["active", "closed", "draft"],
      default: "active",
    },
    applicationDeadline: {
      type: Date,
      required: true,
    },
    totalCVs: {
      type: Number,
      default: 0,
    },
    approvedCandidates: {
      type: Number,
      default: 0,
    },

    // Filtering criteria - HR-configurable thresholds
    filteringCriteria: {
      autoApprovalThreshold: {
        type: Number,
        default: 80,
      },
      autoRejectionThreshold: {
        type: Number,
        default: 60,
      },
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Position", positionSchema);
