// detects hand movements using handpose model

class HandDetector {
  constructor() {
    this.detector = null;
    this.isInitialized = false;
    this.handViolationCount = 0;
    this.lastViolationTime = 0;
    this.typingMotionStartTime = null;
    this.suspiciousHandMotion = null;

    // settings
    this.config = {
      maxHands: 2,
      typingMotionThreshold: 0.05,
      typingDuration: 2000,
      handBelowCameraThreshold: 0.7,
      violationCooldown: 3000,
      detectionInterval: 500,
      minConfidence: 0.5,
    };

    this.previousHandPositions = { left: null, right: null };
  }

  // load handpose model
  async initialize() {
    try {
      console.log('Initializing Hand detector (TensorFlow.js HandPose)...');

      // create detector
      const detectorConfig = {
        maxHands: this.config.maxHands,
        runtime: 'tfjs',
        modelType: 'lite',
      };

      this.detector = await handPoseDetection.createDetector(
        handPoseDetection.SupportedModels.MediaPipeHands,
        detectorConfig
      );

      this.isInitialized = true;
      console.log('Hand detector initialized (TensorFlow.js)');
      return true;

    } catch (error) {
      console.error('Failed to initialize Hand detector:', error);
      return false;
    }
  }

  // detect hands
  async detectHands(videoElement, canvasElement) {
    if (!this.isInitialized || !this.detector || !videoElement) {
      return null;
    }

    try {
      const hands = await this.detector.estimateHands(videoElement);

      if (!hands || hands.length === 0) {
        return { handsDetected: false, handCount: 0 };
      }

      const handsData = this.analyzeHands(hands);
      const violation = this.checkHandViolation(handsData);

      return {
        handsDetected: true,
        handCount: hands.length,
        hands: handsData,
        violation: violation,
        rawHands: hands
      };

    } catch (error) {
      console.error('Error detecting hands:', error);
      return null;
    }
  }

  // analyze hand positions
  analyzeHands(hands) {
    const handsData = [];

    for (let i = 0; i < hands.length; i++) {
      const hand = hands[i];
      const keypoints = hand.keypoints;

      let handedness = hand.handedness;
      if (typeof handedness === 'object' && handedness !== null) {
        if (Array.isArray(handedness)) {
          handedness = handedness[0];
        }
        if (handedness.displayName) {
          handedness = handedness.displayName;
        } else if (handedness.label) {
          handedness = handedness.label;
        }
      }

      const wrist = keypoints[0];
      const indexTip = keypoints[8];
      const middleTip = keypoints[12];
      const thumbTip = keypoints[4];

      const avgY = keypoints.reduce((sum, kp) => sum + kp.y, 0) / keypoints.length;
      const isBelowCamera = avgY > this.config.handBelowCameraThreshold;

      const typingMotion = this.detectTypingMotion(keypoints, handedness);

      const holdingObject = this.detectHoldingObject(thumbTip, indexTip, middleTip);

      const movement = this.calculateHandMovement(keypoints, handedness);

      let status = 'normal';
      if (typingMotion) {
        status = 'typing';
      } else if (holdingObject) {
        status = 'holding_object';
      } else if (isBelowCamera) {
        status = 'below_camera';
      } else if (movement > 0.1) {
        status = 'moving';
      }

      handsData.push({
        handedness,
        wrist: { x: wrist.x, y: wrist.y },
        isBelowCamera,
        typingMotion,
        holdingObject,
        movement,
        status,
        keypoints
      });

      // update positions
      this.previousHandPositions[handedness.toLowerCase()] = keypoints;
    }

    return handsData;
  }

  // detect typing motion
  detectTypingMotion(keypoints, handedness) {
    const prevHand = this.previousHandPositions[handedness.toLowerCase()];
    if (!prevHand) return false;

    // calculate fingertip movement
    const fingertipIndices = [4, 8, 12, 16, 20];
    let totalMovement = 0;

    for (const idx of fingertipIndices) {
      const dx = keypoints[idx].x - prevHand[idx].x;
      const dy = keypoints[idx].y - prevHand[idx].y;
      totalMovement += Math.sqrt(dx * dx + dy * dy);
    }

    // get average movement
    const avgMovement = totalMovement / fingertipIndices.length;

    // check typing pattern
    return avgMovement > 0.01 && avgMovement < this.config.typingMotionThreshold;
  }

  // detect holding object
  detectHoldingObject(thumbTip, indexTip, middleTip) {
    // calculate distances
    const thumbIndexDist = this.calculateDistance3D(thumbTip, indexTip);
    const thumbMiddleDist = this.calculateDistance3D(thumbTip, middleTip);

    // check if holding
    return thumbIndexDist < 0.08 && thumbMiddleDist < 0.1;
  }

  // calculate 3d distance
  calculateDistance3D(point1, point2) {
    const dx = point2.x - point1.x;
    const dy = point2.y - point1.y;
    const dz = (point2.z || 0) - (point1.z || 0);
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  // calculate hand movement
  calculateHandMovement(keypoints, handedness) {
    const prevHand = this.previousHandPositions[handedness.toLowerCase()];
    if (!prevHand) return 0;

    // calculate wrist movement
    const dx = keypoints[0].x - prevHand[0].x;
    const dy = keypoints[0].y - prevHand[0].y;

    return Math.sqrt(dx * dx + dy * dy);
  }

  // check for violation
  checkHandViolation(handsData) {
    const now = Date.now();
    let violation = null;

    for (const hand of handsData) {
      // check typing
      if (hand.typingMotion) {
        if (!this.typingMotionStartTime) {
          this.typingMotionStartTime = now;
        }

        const typingDuration = now - this.typingMotionStartTime;

        if (typingDuration > this.config.typingDuration) {
          if (now - this.lastViolationTime > this.config.violationCooldown) {
            this.lastViolationTime = now;
            this.handViolationCount++;

            violation = {
              detected: true,
              type: 'hand_violation',
              severity: 'high',
              message: `Typing motion detected for ${Math.round(typingDuration / 1000)}s`,
              data: {
                behavior: 'typing',
                duration: typingDuration,
                handedness: hand.handedness
              }
            };
          }
        }
      } else {
        this.typingMotionStartTime = null;
      }

      // check holding object
      if (hand.holdingObject && hand.isBelowCamera) {
        if (now - this.lastViolationTime > this.config.violationCooldown) {
          this.lastViolationTime = now;
          this.handViolationCount++;

          violation = {
            detected: true,
            type: 'hand_violation',
            severity: 'high',
            message: `Holding object below camera (${hand.handedness} hand)`,
            data: {
              behavior: 'holding_object',
              handedness: hand.handedness,
              belowCamera: true
            }
          };
        }
      }
    }

    return violation;
  }

  // get stats
  getStats() {
    return {
      violationCount: this.handViolationCount,
      isTyping: this.typingMotionStartTime !== null,
      typingDuration: this.typingMotionStartTime ? Date.now() - this.typingMotionStartTime : 0
    };
  }

  // reset state
  reset() {
    this.handViolationCount = 0;
    this.lastViolationTime = 0;
    this.typingMotionStartTime = null;
    this.previousHandPositions = { left: null, right: null };
  }

  // cleanup
  destroy() {
    if (this.detector) {
      this.detector.dispose();
      this.detector = null;
    }
    this.isInitialized = false;
  }
}

// export
window.HandDetector = HandDetector;
