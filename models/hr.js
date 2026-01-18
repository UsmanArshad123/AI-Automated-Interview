const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const hrSchema = new Schema({
  email: {
    type: String,
    required: true,
  },
  companyName: {
    type: String,
    required: true,
  },
  password: {
    type: String,
    required: true,
  },
  approvedUsers: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User', // Reference to the User model (approved CVs)
    }
  ],
  positions: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Position', // Positions posted by the HR
    }
  ],
});

module.exports = mongoose.model('HR', hrSchema);
