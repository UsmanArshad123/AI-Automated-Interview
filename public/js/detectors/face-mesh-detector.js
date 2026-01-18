// tracks eye gaze using mediapipe face mesh model

class FaceMeshDetector {
  constructor() {
    this.faceMesh = null;
    this.isInitialized = false;
    this.gazeViolationCount = 0;
    this.lookingAwayStartTime = null;
    this.detectionAttempts = 0;
    this.successfulDetections = 0;
    this.lastResults = null;

    // settings
    this.config = {
      maxLookAwayDuration: 1500,
      gazeThreshold: 0.12,
      violationCooldown: 3000,
      detectionInterval: 500,
      minConfidence: 0.5,
    };

    this.lastViolationTime = 0;
  }

  // load face mesh model
  async initialize() {
    try {
      console.log('Initializing Face Mesh detector (MediaPipe)...');

      // check library loaded
      if (typeof FaceMesh === 'undefined') {
        throw new Error('MediaPipe Face Mesh library not loaded');
      }

      // create instance
      this.faceMesh = new FaceMesh({
        locateFile: (file) => {
          // force non-simd version
          const fileMap = {
            'face_mesh_solution_simd_wasm_bin.wasm': 'face_mesh_solution_wasm_bin.wasm',
            'face_mesh_solution_simd_wasm_bin.js': 'face_mesh_solution_wasm_bin.js'
          };

          const mappedFile = fileMap[file] || file;
          return `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${mappedFile}`;
        }
      });

      // configure options
      this.faceMesh.setOptions({
        maxNumFaces: 1,
        refineLandmarks: true,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5
      });

      // setup callback
      this.faceMesh.onResults((results) => {
        this.lastResults = results;
      });

      this.isInitialized = true;
      console.log('Face Mesh detector initialized (MediaPipe)');
      console.log('Face Mesh ready - non-SIMD version loaded for stability');

      return true;

    } catch (error) {
      console.error('Failed to initialize Face Mesh detector:', error);
      return false;
    }
  }

  // detect gaze direction
  async detectGaze(videoElement, canvasElement) {
    if (!this.isInitialized || !this.faceMesh || !videoElement) {
      return null;
    }

    try {
      this.detectionAttempts++;

      // check video state
      if (videoElement.videoWidth === 0 || videoElement.videoHeight === 0) {
        return null;
      }

      if (videoElement.paused || videoElement.ended) {
        return null;
      }

      // send frame to model
      await this.faceMesh.send({ image: videoElement });

      // check results
      if (!this.lastResults || !this.lastResults.multiFaceLandmarks || this.lastResults.multiFaceLandmarks.length === 0) {
        return { gazeDetected: false };
      }

      this.successfulDetections++;
      const landmarks = this.lastResults.multiFaceLandmarks[0];

      // calculate gaze
      const gazeData = this.calculateGazeDirection(landmarks);

      // log gaze data
      console.log(`Gaze: ${gazeData.direction} | Deviation: ${gazeData.deviation.toFixed(2)} | Looking at screen: ${gazeData.lookingAtScreen}`);

      // check for violations
      const violation = this.checkGazeViolation(gazeData);

      return {
        gazeDetected: true,
        gazeDirection: gazeData.direction,
        gazeDeviation: gazeData.deviation,
        lookingAtScreen: gazeData.lookingAtScreen,
        violation: violation,
        landmarks: landmarks
      };

    } catch (error) {
      console.error('Error detecting gaze:', error);
      return null;
    }
  }

  // calculate gaze direction
  calculateGazeDirection(landmarks) {
    // get iris landmarks
    const leftIris = landmarks[468];
    const rightIris = landmarks[473];

    // get eye corners
    const leftEyeLeft = landmarks[33];
    const leftEyeRight = landmarks[133];
    const rightEyeLeft = landmarks[362];
    const rightEyeRight = landmarks[263];

    // calculate iris position
    const leftEyeWidth = Math.abs(leftEyeRight.x - leftEyeLeft.x);
    const rightEyeWidth = Math.abs(rightEyeRight.x - rightEyeLeft.x);

    const leftIrisOffset = (leftIris.x - leftEyeLeft.x) / leftEyeWidth - 0.5;
    const rightIrisOffset = (rightIris.x - rightEyeLeft.x) / rightEyeWidth - 0.5;

    // calculate horizontal gaze
    const horizontalGaze = (leftIrisOffset + rightIrisOffset) / 2;

    // calculate vertical gaze
    const leftEyeTop = landmarks[159];
    const leftEyeBottom = landmarks[145];
    const eyeHeight = Math.abs(leftEyeBottom.y - leftEyeTop.y);
    const verticalGaze = (leftIris.y - leftEyeTop.y) / eyeHeight - 0.5;

    // calculate deviation
    const deviation = Math.sqrt(horizontalGaze ** 2 + verticalGaze ** 2);

    // determine direction
    let direction = 'center';
    if (Math.abs(horizontalGaze) > Math.abs(verticalGaze)) {
      direction = horizontalGaze > this.config.gazeThreshold ? 'right' :
                  horizontalGaze < -this.config.gazeThreshold ? 'left' : 'center';
    } else {
      direction = verticalGaze > this.config.gazeThreshold ? 'down' :
                  verticalGaze < -this.config.gazeThreshold ? 'up' : 'center';
    }

    const lookingAtScreen = deviation < this.config.gazeThreshold;

    return {
      horizontalGaze,
      verticalGaze,
      deviation,
      direction,
      lookingAtScreen
    };
  }

  // check for violation
  checkGazeViolation(gazeData) {
    const now = Date.now();

    // check if looking away
    if (!gazeData.lookingAtScreen) {
      if (!this.lookingAwayStartTime) {
        this.lookingAwayStartTime = now;
      }

      const lookingAwayDuration = now - this.lookingAwayStartTime;

      // check duration
      if (lookingAwayDuration > this.config.maxLookAwayDuration) {
        if (now - this.lastViolationTime > this.config.violationCooldown) {
          this.lastViolationTime = now;
          this.gazeViolationCount++;

          return {
            detected: true,
            type: 'gaze_violation',
            severity: 'medium',
            message: `Candidate looking ${gazeData.direction} for ${Math.round(lookingAwayDuration / 1000)}s`,
            data: {
              direction: gazeData.direction,
              duration: lookingAwayDuration,
              deviation: gazeData.deviation
            }
          };
        }
      }
    } else {
      // reset timer
      this.lookingAwayStartTime = null;
    }

    return null;
  }

  // get stats
  getStats() {
    return {
      violationCount: this.gazeViolationCount,
      isLookingAway: this.lookingAwayStartTime !== null,
      lookingAwayDuration: this.lookingAwayStartTime ? Date.now() - this.lookingAwayStartTime : 0,
      detectionAttempts: this.detectionAttempts,
      successfulDetections: this.successfulDetections,
      successRate: this.detectionAttempts > 0 ? ((this.successfulDetections / this.detectionAttempts) * 100).toFixed(1) + '%' : '0%'
    };
  }

  // reset state
  reset() {
    this.gazeViolationCount = 0;
    this.lookingAwayStartTime = null;
    this.lastViolationTime = 0;
    this.detectionAttempts = 0;
    this.successfulDetections = 0;
  }

  // cleanup
  destroy() {
    if (this.faceMesh) {
      this.faceMesh.close();
      this.faceMesh = null;
    }
    this.isInitialized = false;
    console.log('Face Mesh detector cleaned up');
  }
}

// export
window.FaceMeshDetector = FaceMeshDetector;
