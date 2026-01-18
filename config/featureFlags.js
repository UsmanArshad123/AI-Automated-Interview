/**
 * Feature Flags Configuration
 *
 * Control which features are enabled/disabled in the application
 */

module.exports = {
  // Interview Features
  ENABLE_NEXT_QUESTION: false,  // ❌ DISABLED - Interview stops after first question

  // Other feature flags can be added here
  ENABLE_VIOLATION_DETECTION: true,
  ENABLE_PHOTO_VERIFICATION: true,
  ENABLE_EARPHONE_DETECTION: true,
};
