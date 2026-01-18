// monitors body posture using movenet model

class PoseDetector {
  constructor() {
    this.detector = null;
    this.isInitialized = false;
    this.baselinePose = null;
    this.postureViolationCount = 0;
    this.lastViolationTime = 0;

    // settings
    this.config = {
      shoulderDeviationThreshold: 0.5,
      leanThreshold: 1.5,
      violationCooldown: 3000,
      detectionInterval: 1000,
      minConfidence: 0.3,
    };
  }

  // load movenet model
  async initialize() {
    try {
      console.log('Initializing Pose detector (TensorFlow.js MoveNet Thunder)...');

      // load model config
      const detectorConfig = {
        modelType: poseDetection.movenet.modelType.SINGLEPOSE_THUNDER,
        minPoseScore: this.config.minConfidence,
        multiPoseMaxDimension: 256,
      };

      this.detector = await poseDetection.createDetector(
        poseDetection.SupportedModels.MoveNet,
        detectorConfig
      );

      this.isInitialized = true;
      console.log('Pose detector initialized (TensorFlow.js MoveNet Thunder - stable keypoints)');
      return true;

    } catch (error) {
      console.error('Failed to initialize Pose detector:', error);
      return false;
    }
  }

  // set baseline posture
  setBaselinePose(keypoints) {
    if (!keypoints || keypoints.length === 0) return;

    // get keypoints
    const leftShoulder = keypoints.find(kp => kp.name === 'left_shoulder');
    const rightShoulder = keypoints.find(kp => kp.name === 'right_shoulder');
    const nose = keypoints.find(kp => kp.name === 'nose');

    if (!leftShoulder || !rightShoulder || !nose) {
      console.warn('Could not find required keypoints for baseline');
      return;
    }

    this.baselinePose = {
      leftShoulder: { x: leftShoulder.x, y: leftShoulder.y },
      rightShoulder: { x: rightShoulder.x, y: rightShoulder.y },
      nose: { x: nose.x, y: nose.y },
      shoulderWidth: this.calculateDistance(leftShoulder, rightShoulder),
      shoulderAngle: this.calculateShoulderAngle(leftShoulder, rightShoulder)
    };
  }

  // detect posture changes
  async detectPosture(videoElement, canvasElement) {
    if (!this.isInitialized || !this.detector || !videoElement) {
      return null;
    }

    try {
      // run pose detection
      const poses = await this.detector.estimatePoses(videoElement);

      if (!poses || poses.length === 0 || !poses[0].keypoints) {
        return { poseDetected: false };
      }

      const keypoints = poses[0].keypoints;

      // set baseline
      if (!this.baselinePose) {
        this.setBaselinePose(keypoints);
      }

      // analyze posture
      const postureData = this.analyzePosture(keypoints);

      // log posture data
      if (postureData && postureData.postureStatus !== 'insufficient_confidence') {
        const baselineAngle = this.baselinePose ? this.baselinePose.shoulderAngle.toFixed(1) : 'N/A';
        const currentAngle = postureData.currentShoulderAngle ? postureData.currentShoulderAngle.toFixed(1) : 'N/A';
        console.log(`Posture: Shoulder angle=${currentAngle}° (baseline=${baselineAngle}°) | Deviation=${(postureData.shoulderAngleDeviation).toFixed(1)}° | Lean=${(postureData.horizontalLean * 100).toFixed(1)}% | Status: ${postureData.postureStatus}`);
      }

      // check for violations
      const violation = this.checkPostureViolation(postureData);

      return {
        poseDetected: true,
        posture: postureData,
        violation: violation,
        keypoints: keypoints,
        score: poses[0].score
      };

    } catch (error) {
      console.error('Error detecting posture:', error);
      return null;
    }
  }

  // analyze posture
  analyzePosture(keypoints) {
    const leftShoulder = keypoints.find(kp => kp.name === 'left_shoulder');
    const rightShoulder = keypoints.find(kp => kp.name === 'right_shoulder');
    const nose = keypoints.find(kp => kp.name === 'nose');

    // check keypoint confidence
    if (!leftShoulder || !rightShoulder || !nose ||
        leftShoulder.score < this.config.minConfidence ||
        rightShoulder.score < this.config.minConfidence ||
        nose.score < this.config.minConfidence) {
      return {
        shoulderAngleDeviation: 0,
        shoulderWidthDeviation: 0,
        horizontalLean: 0,
        verticalLean: 0,
        isAligned: true,
        isLeaning: false,
        postureStatus: 'insufficient_confidence'
      };
    }

    const currentShoulderAngle = this.calculateShoulderAngle(leftShoulder, rightShoulder);
    const currentShoulderWidth = this.calculateDistance(leftShoulder, rightShoulder);

    // calculate deviations
    let shoulderAngleDeviation = 0;
    let shoulderWidthDeviation = 0;
    let horizontalLean = 0;
    let verticalLean = 0;

    if (this.baselinePose) {
      // normalize angle difference
      shoulderAngleDeviation = this.normalizeAngleDifference(
        currentShoulderAngle,
        this.baselinePose.shoulderAngle
      );
      shoulderWidthDeviation = Math.abs(
        (currentShoulderWidth - this.baselinePose.shoulderWidth) / this.baselinePose.shoulderWidth
      );

      // check horizontal lean
      horizontalLean = (nose.x - this.baselinePose.nose.x);

      // check vertical lean
      verticalLean = (nose.y - this.baselinePose.nose.y);
    }

    // determine status
    const isAligned = shoulderAngleDeviation < this.config.shoulderDeviationThreshold;
    const isLeaning = Math.abs(horizontalLean) > this.config.leanThreshold ||
                       Math.abs(verticalLean) > this.config.leanThreshold;

    let postureStatus = 'normal';
    if (isLeaning) {
      postureStatus = horizontalLean > 0 ? 'leaning_right' : 'leaning_left';
    } else if (!isAligned) {
      postureStatus = 'shoulders_misaligned';
    }

    return {
      shoulderAngleDeviation,
      shoulderWidthDeviation,
      horizontalLean,
      verticalLean,
      isAligned,
      isLeaning,
      postureStatus,
      currentShoulderAngle
    };
  }

  // check for violation
  checkPostureViolation(postureData) {
    const now = Date.now();

    // skip if low confidence
    if (postureData.postureStatus === 'insufficient_confidence') {
      return null;
    }

    // check posture change
    if (postureData.isLeaning || !postureData.isAligned) {
      if (now - this.lastViolationTime > this.config.violationCooldown) {
        this.lastViolationTime = now;
        this.postureViolationCount++;

        return {
          detected: true,
          type: 'posture_violation',
          severity: postureData.isLeaning ? 'high' : 'medium',
          message: `Suspicious posture: ${postureData.postureStatus}`,
          data: {
            status: postureData.postureStatus,
            shoulderDeviation: postureData.shoulderAngleDeviation,
            horizontalLean: postureData.horizontalLean,
            verticalLean: postureData.verticalLean
          }
        };
      }
    }

    return null;
  }

  // calculate distance
  calculateDistance(point1, point2) {
    const dx = point2.x - point1.x;
    const dy = point2.y - point1.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  // calculate shoulder angle
  calculateShoulderAngle(leftShoulder, rightShoulder) {
    const dy = rightShoulder.y - leftShoulder.y;
    const dx = rightShoulder.x - leftShoulder.x;
    return Math.atan2(dy, dx) * (180 / Math.PI);
  }

  // normalize angle difference
  normalizeAngleDifference(angle1, angle2) {
    let diff = angle1 - angle2;

    // wrap to valid range
    while (diff > 180) diff -= 360;
    while (diff < -180) diff += 360;

    return Math.abs(diff);
  }

  // get stats
  getStats() {
    return {
      violationCount: this.postureViolationCount,
      hasBaseline: this.baselinePose !== null
    };
  }

  // reset state
  reset() {
    this.postureViolationCount = 0;
    this.lastViolationTime = 0;
    this.baselinePose = null;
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
window.PoseDetector = PoseDetector;
