const mongoose = require("mongoose");
const Schema = mongoose.Schema;

// Individual question schema for spoken interviews
const questionSchema = new Schema({
  questionText: {
    type: String,
    required: true,
  },
  questionType: {
    type: String,
    enum: ["technical", "behavioral", "experience"],
    required: true,
  },
});

const testSchema = new Schema(
  {
    // Which position this test is for
    positionId: {
      type: Schema.Types.ObjectId,
      ref: "Position",
      required: true,
    },

    // HR who created this test
    hrId: {
      type: Schema.Types.ObjectId,
      ref: "HR",
      required: true,
    },

    // Test details
    title: {
      type: String,
      required: true,
    },

    description: {
      type: String,
      required: true,
    },

    // Questions array
    questions: [questionSchema],
  },
  {
    timestamps: true,
  }
);

// Indexes for performance
testSchema.index({ positionId: 1 });
testSchema.index({ hrId: 1 });

module.exports = mongoose.model("Test", testSchema);
