const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const cvSchema = new Schema({
  positionId: {
    type: Schema.Types.ObjectId,
    ref: "Position",
    required: true,
  },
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
  filePath: {
    type: String, // Path to uploaded CV file
    required: true,
  },
  originalFileName: {
    type: String, // Original filename for HR reference
  },
  extractedText: {
    type: String, // NEW: Store extracted text content
  },
  parsedData: {
    // NEW: Store parsed information
    skills: [String],
    experience: String,
    education: String,
    jobTitles: [String],
  },
  filteringScore: {
    type: Number, // NEW: Store matching score (0-100)
    default: 0,
  },
  filteringReason: {
    type: String, // NEW: Store why approved/rejected
  },
  status: {
    type: String,
    enum: ["pending", "approved", "rejected"],
    default: "pending",
  },
  submittedAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model("CV", cvSchema);
