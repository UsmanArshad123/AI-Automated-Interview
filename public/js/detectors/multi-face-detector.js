// detects multiple people in frame using blazeface model

class MultiFaceDetector {
  constructor() {
    this.model = null;
    this.isInitialized = false;
    this.multiFaceViolationCount = 0;
    this.lastDetectedFaceCount = 0;
    this.multipleFacesStartTime = null;

    // settings
    this.config = {
      maxFaces: 10,
      minConfidence: 0.5,
      multipleFacesDuration: 0,      // INSTANT termination (no delay)
      detectionInterval: 500,        // Check every 0.5s
    };
  }

  // load blazeface model
  async initialize() {
    try {
      console.log('Initializing Multiple Face detector (TensorFlow.js BlazeFace)...');

      // load model
      this.model = await blazeface.load({
        maxFaces: this.config.maxFaces,
        iouThreshold: 0.3,
        scoreThreshold: this.config.minConfidence
      });

      this.isInitialized = true;
      console.log('Multiple Face detector initialized (TensorFlow.js)');
      return true;

    } catch (error) {
      console.error('Failed to initialize Multiple Face detector:', error);
      return false;
    }
  }

  // detect multiple faces
  async detectMultipleFaces(videoElement) {
    if (!this.isInitialized || !this.model || !videoElement) {
      console.warn('Multi-face detector not ready:', {
        isInitialized: this.isInitialized,
        hasModel: !!this.model,
        hasVideo: !!videoElement
      });
      return null;
    }

    try {
      // run face detection
      const predictions = await this.model.estimateFaces(videoElement, false);

      const faceCount = predictions.length;
      this.lastDetectedFaceCount = faceCount;

      // Debug log every detection
      console.log(`[Multi-Face] Detected ${faceCount} face(s)`);
      if (faceCount > 0) {
        predictions.forEach((pred, idx) => {
          const confidence = Array.isArray(pred.probability) ? pred.probability[0] : pred.probability;
          console.log(`  Face ${idx + 1}: confidence ${(confidence * 100).toFixed(1)}%`);
        });
      }

      // check for violation
      const violation = this.checkMultipleFacesViolation(faceCount, predictions);

      return {
        facesDetected: faceCount,
        detections: predictions,
        violation: violation
      };

    } catch (error) {
      console.error('Error detecting multiple faces:', error);
      return null;
    }
  }

  // check for multiple faces
  checkMultipleFacesViolation(faceCount, predictions) {
    const now = Date.now();

    // multiple faces found
    if (faceCount > 1) {
      if (!this.multipleFacesStartTime) {
        this.multipleFacesStartTime = now;
        console.warn(`MULTIPLE FACES DETECTED: ${faceCount} faces in frame - starting timer`);
      }

      const duration = now - this.multipleFacesStartTime;
      console.log(`[Multi-Face] ${faceCount} faces detected for ${(duration / 1000).toFixed(1)}s (threshold: ${this.config.multipleFacesDuration / 1000}s)`);

      // check duration
      if (duration >= this.config.multipleFacesDuration) {
        this.multiFaceViolationCount++;

        // get confidence scores
        const confidences = predictions.map(pred => {
          // extract confidence
          if (Array.isArray(pred.probability)) {
            return pred.probability[0];
          }
          return pred.probability || 0;
        });

        const avgConfidence = confidences.reduce((a, b) => a + b, 0) / confidences.length;

        console.error(`MULTI-FACE VIOLATION TRIGGERED! ${faceCount} faces for ${(duration / 1000).toFixed(1)}s`);

        return {
          detected: true,
          type: 'multiple_faces',
          severity: 'critical',
          message: `${faceCount} faces detected in frame (CRITICAL)`,
          data: {
            faceCount: faceCount,
            duration: duration,
            confidences: confidences,
            avgConfidence: avgConfidence,
            detections: predictions.map(pred => ({
              topLeft: pred.topLeft,
              bottomRight: pred.bottomRight,
              landmarks: pred.landmarks,
              probability: pred.probability
            }))
          }
        };
      }
    } else {
      // reset timer
      if (this.multipleFacesStartTime !== null) {
        console.log(`[Multi-Face] Back to ${faceCount} face - resetting timer`);
      }
      this.multipleFacesStartTime = null;
    }

    return null;
  }

  // get current count
  getCurrentFaceCount() {
    return this.lastDetectedFaceCount;
  }

  // get stats
  getStats() {
    return {
      violationCount: this.multiFaceViolationCount,
      currentFaceCount: this.lastDetectedFaceCount,
      isMonitoringMultipleFaces: this.multipleFacesStartTime !== null
    };
  }

  // reset state
  reset() {
    this.multiFaceViolationCount = 0;
    this.lastDetectedFaceCount = 0;
    this.multipleFacesStartTime = null;
  }

  // cleanup
  destroy() {
    if (this.model) {
      this.model.dispose();
      this.model = null;
    }
    this.isInitialized = false;
  }
}

// export
window.MultiFaceDetector = MultiFaceDetector;
