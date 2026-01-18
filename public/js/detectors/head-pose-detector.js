// detects head rotation using facial landmarks

class HeadPoseDetector {
  constructor() {
    this.isInitialized = false;
    this.headPoseViolationCount = 0;
    this.lastViolationTime = 0;
    this.suspiciousDirectionTime = {};

    // settings
    this.config = {
      yawThreshold: 35,
      pitchThreshold: 25,
      rollThreshold: 20,
      suspiciousLookDuration: 3000,
      violationCooldown: 3000,
    };

    // 3d face model points
    this.modelPoints = [
      [0.0, 0.0, 0.0],
      [0.0, -63.6, -12.5],
      [-43.3, 32.7, -26.0],
      [43.3, 32.7, -26.0],
      [-28.9, -28.9, -24.1],
      [28.9, -28.9, -24.1]
    ];

    // camera settings
    this.focalLength = 1.0;
    this.cameraMatrix = null;
    this.distCoeffs = [0, 0, 0, 0];
  }

  // initialize detector
  initialize() {
    this.isInitialized = true;
    console.log('Head Pose detector initialized');
    return true;
  }

  // calculate head pose
  calculateHeadPose(landmarks, imageWidth, imageHeight) {
    if (!landmarks || landmarks.length < 468) {
      return null;
    }

    // update camera matrix
    if (!this.cameraMatrix || this.imageWidth !== imageWidth) {
      this.imageWidth = imageWidth;
      this.imageHeight = imageHeight;
      this.focalLength = imageWidth;
      const center = [imageWidth / 2, imageHeight / 2];
      this.cameraMatrix = [
        [this.focalLength, 0, center[0]],
        [0, this.focalLength, center[1]],
        [0, 0, 1]
      ];
    }

    // extract landmarks
    const imagePoints = [
      [landmarks[1].x * imageWidth, landmarks[1].y * imageHeight],
      [landmarks[152].x * imageWidth, landmarks[152].y * imageHeight],
      [landmarks[33].x * imageWidth, landmarks[33].y * imageHeight],
      [landmarks[263].x * imageWidth, landmarks[263].y * imageHeight],
      [landmarks[61].x * imageWidth, landmarks[61].y * imageHeight],
      [landmarks[291].x * imageWidth, landmarks[291].y * imageHeight]
    ];

    // solve pnp
    const { rvec, tvec } = this.solvePnP(this.modelPoints, imagePoints);

    // convert to euler angles
    const eulerAngles = this.rotationVectorToEulerAngles(rvec);

    return {
      pitch: eulerAngles.pitch,
      yaw: eulerAngles.yaw,
      roll: eulerAngles.roll,
      rvec,
      tvec
    };
  }

  // solve pnp algorithm
  solvePnP(objectPoints, imagePoints) {
    // initialize rotation and translation
    let rvec = [0, 0, 0];
    let tvec = [0, 0, 300];

    // iterative refinement
    const iterations = 10;
    for (let i = 0; i < iterations; i++) {
      // project 3d to 2d
      const projectedPoints = this.projectPoints(objectPoints, rvec, tvec);

      // calculate error
      let error = 0;
      for (let j = 0; j < imagePoints.length; j++) {
        const dx = projectedPoints[j][0] - imagePoints[j][0];
        const dy = projectedPoints[j][1] - imagePoints[j][1];
        error += Math.sqrt(dx * dx + dy * dy);
      }

      // adjust rotation
      const avgImageX = imagePoints.reduce((sum, p) => sum + p[0], 0) / imagePoints.length;
      const avgImageY = imagePoints.reduce((sum, p) => sum + p[1], 0) / imagePoints.length;

      const centerX = this.imageWidth / 2;
      const centerY = this.imageHeight / 2;

      // update rotation
      rvec[1] = ((avgImageX - centerX) / this.imageWidth) * 60;
      rvec[0] = ((avgImageY - centerY) / this.imageHeight) * 60;

      // calculate roll
      const eyeDY = imagePoints[3][1] - imagePoints[2][1];
      const eyeDX = imagePoints[3][0] - imagePoints[2][0];
      rvec[2] = -Math.atan2(eyeDY, eyeDX) * (180 / Math.PI);
    }

    return { rvec, tvec };
  }

  // project 3d to 2d
  projectPoints(objectPoints, rvec, tvec) {
    return objectPoints.map(point => {
      // apply transformation
      const x = point[0] + tvec[0];
      const y = point[1] + tvec[1];
      const z = point[2] + tvec[2];

      // project to 2d
      const px = (x * this.focalLength / z) + this.cameraMatrix[0][2];
      const py = (y * this.focalLength / z) + this.cameraMatrix[1][2];

      return [px, py];
    });
  }

  // convert to euler angles
  rotationVectorToEulerAngles(rvec) {
    return {
      pitch: rvec[0],
      yaw: rvec[1],
      roll: rvec[2]
    };
  }

  // check for violation
  checkHeadPoseViolation(headPose) {
    if (!headPose) return null;

    const now = Date.now();
    let violation = null;

    // determine direction
    let suspiciousDirection = null;

    if (Math.abs(headPose.yaw) > this.config.yawThreshold) {
      suspiciousDirection = headPose.yaw > 0 ? 'right' : 'left';
    } else if (Math.abs(headPose.pitch) > this.config.pitchThreshold) {
      suspiciousDirection = headPose.pitch > 0 ? 'down' : 'up';
    }

    // track duration
    if (suspiciousDirection) {
      if (!this.suspiciousDirectionTime[suspiciousDirection]) {
        this.suspiciousDirectionTime[suspiciousDirection] = now;
      }

      const lookingDuration = now - this.suspiciousDirectionTime[suspiciousDirection];

      // check duration
      if (lookingDuration > this.config.suspiciousLookDuration) {
        if (now - this.lastViolationTime > this.config.violationCooldown) {
          this.lastViolationTime = now;
          this.headPoseViolationCount++;

          violation = {
            detected: true,
            type: 'head_pose_violation',
            severity: 'high',
            message: `Head turned ${suspiciousDirection} for ${Math.round(lookingDuration / 1000)}s`,
            data: {
              direction: suspiciousDirection,
              duration: lookingDuration,
              pitch: headPose.pitch,
              yaw: headPose.yaw,
              roll: headPose.roll
            }
          };
        }
      }
    } else {
      // reset timers
      this.suspiciousDirectionTime = {};
    }

    return violation;
  }

  // detect head pose
  async detectHeadPose(landmarks, imageWidth, imageHeight) {
    if (!this.isInitialized || !landmarks) {
      return null;
    }

    try {
      const headPose = this.calculateHeadPose(landmarks, imageWidth, imageHeight);

      if (!headPose) {
        return { headPoseDetected: false };
      }

      // log angles
      console.log(`Head pose: yaw=${headPose.yaw.toFixed(1)}° pitch=${headPose.pitch.toFixed(1)}° roll=${headPose.roll.toFixed(1)}°`);

      const violation = this.checkHeadPoseViolation(headPose);

      return {
        headPoseDetected: true,
        headPose: headPose,
        violation: violation
      };

    } catch (error) {
      console.error('Error detecting head pose:', error);
      return null;
    }
  }

  // get stats
  getStats() {
    return {
      violationCount: this.headPoseViolationCount,
      currentSuspiciousDirections: Object.keys(this.suspiciousDirectionTime)
    };
  }

  // reset state
  reset() {
    this.headPoseViolationCount = 0;
    this.lastViolationTime = 0;
    this.suspiciousDirectionTime = {};
  }

  // cleanup
  destroy() {
    this.isInitialized = false;
  }
}

// export
window.HeadPoseDetector = HeadPoseDetector;
