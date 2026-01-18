class BaselineRecorder {
  constructor(videoElement, sessionId) {
    this.videoElement = videoElement;
    this.sessionId = sessionId;
    this.faceDetection = null;
    this.baselineData = null;
    this.isInitialized = false;
  }

  // setup baseline recorder
  async initialize() {
    console.log('Initializing baseline recorder (TensorFlow.js BlazeFace)...');

    try {
      // check library loaded
      if (typeof blazeface === 'undefined') {
        throw new Error('TensorFlow.js BlazeFace library not loaded.');
      }

      // load model
      console.log('Loading BlazeFace model...');
      this.faceDetection = await blazeface.load();

      this.isInitialized = true;
      console.log('Baseline recorder initialized with TensorFlow.js BlazeFace');

    } catch (error) {
      console.error('Failed to initialize baseline recorder:', error);
      throw error;
    }
  }

  // capture baseline
  async captureBaseline() {
    console.log('Capturing baseline position...');

    if (!this.isInitialized) {
      throw new Error('Baseline recorder not initialized');
    }

    try {
      // wait for video metadata
      if (this.videoElement.videoWidth === 0 || this.videoElement.videoHeight === 0) {
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => {
            reject(new Error('Video metadata failed to load within 5 seconds'));
          }, 5000);

          this.videoElement.addEventListener('loadedmetadata', () => {
            clearTimeout(timeout);
            resolve();
          }, { once: true });

          // resolve if already loaded
          if (this.videoElement.videoWidth > 0 && this.videoElement.videoHeight > 0) {
            clearTimeout(timeout);
            resolve();
          }
        });
      }

      const videoWidth = this.videoElement.videoWidth;
      const videoHeight = this.videoElement.videoHeight;

      // detect faces
      const predictions = await this.detectFace();
      if (!predictions || predictions.length === 0) {
        throw new Error('No face detected. Please position yourself in front of the camera.');
      }
      if (predictions.length > 1) {
        throw new Error('Multiple faces detected. Please ensure you are alone.');
      }

      // extract face data
      const prediction = predictions[0];

      const [x1, y1] = prediction.topLeft;
      const [x2, y2] = prediction.bottomRight;

      // calculate dimensions
      const width = x2 - x1;
      const height = y2 - y1;
      const centerX = x1 + width / 2;
      const centerY = y1 + height / 2;

      // normalize coordinates
      const normalizedX = centerX / videoWidth;
      const normalizedY = centerY / videoHeight;
      const normalizedWidth = width / videoWidth;
      const normalizedHeight = height / videoHeight;

      const confidence = prediction.probability ? prediction.probability[0] : 0.9;

      // store baseline data
      this.baselineData = {
        faceBoundingBox: {
          x: normalizedX,
          y: normalizedY,
          width: normalizedWidth,
          height: normalizedHeight
        },
        faceSize: normalizedWidth * normalizedHeight,
        detectionConfidence: confidence,
        recordedAt: new Date().toISOString()
      };

      console.log('Baseline captured:', this.baselineData);
      return this.baselineData;

    } catch (error) {
      console.error('Failed to capture baseline:', error);
      throw error;
    }
  }

  // detect face
  async detectFace() {
    try {
      const predictions = await this.faceDetection.estimateFaces(this.videoElement, false);

      return predictions;

    } catch (error) {
      console.error('BlazeFace detection failed:', error);
      throw error;
    }
  }

  // upload baseline
  async uploadBaseline() {
    console.log('Uploading baseline data...');

    if (!this.baselineData) {
      throw new Error('No baseline data to upload');
    }

    try {
      const response = await fetch('/api/interview/save-baseline', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          sessionId: this.sessionId,
          baselineData: this.baselineData
        })
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to upload baseline');
      }

      const result = await response.json();
      console.log('Baseline uploaded successfully:', result);

      return result;

    } catch (error) {
      console.error('Failed to upload baseline:', error);
      throw error;
    }
  }

  // get baseline data
  getBaselineData() {
    return this.baselineData;
  }

  // cleanup
  cleanup() {
    if (this.faceDetection) {
      this.faceDetection = null;
    }
    this.isInitialized = false;
    console.log('Baseline recorder cleaned up');
  }
}

// export class
window.BaselineRecorder = BaselineRecorder;
