class PhotoCapture {
  constructor(stream, sessionId) {
    this.stream = stream;
    this.sessionId = sessionId;
    this.photos = {
      front: null,
      left: null,
      right: null
    };
    this.currentStep = 'front'; // front → left → right
    this.canvas = null;
    this.video = null;
  }

  // setup photo capture
  async initialize() {
    console.log('Initializing photo capture...');

    // create canvas
    this.canvas = document.createElement('canvas');
    this.canvas.width = 640;
    this.canvas.height = 280;

    // get video element
    this.video = document.getElementById('photo-webcam-preview');

    if (!this.video || !this.stream) {
      throw new Error('Camera stream not available');
    }

    console.log('Photo capture initialized');
  }

  // capture frame
  capturePhoto(angle) {
    console.log(`Capturing ${angle} photo...`);

    const ctx = this.canvas.getContext('2d');

    // draw frame to canvas
    ctx.drawImage(this.video, 0, 0, this.canvas.width, this.canvas.height);

    // convert to blob
    return new Promise((resolve, reject) => {
      this.canvas.toBlob((blob) => {
        if (blob) {
          console.log(`${angle} photo captured`);
          resolve(blob);
        } else {
          reject(new Error(`Failed to capture ${angle} photo`));
        }
      }, 'image/jpeg', 0.95);
    });
  }

  // store photo
  async takePhoto(angle) {
    const photoBlob = await this.capturePhoto(angle);
    this.photos[angle] = photoBlob;
    return photoBlob;
  }

  // upload all photos
  async uploadPhotos() {
    console.log('Uploading 3 verification photos...');

    // check all photos captured
    if (!this.photos.front || !this.photos.left || !this.photos.right) {
      throw new Error('All 3 photos must be captured before upload');
    }

    // create form data
    const formData = new FormData();
    formData.append('sessionId', this.sessionId);
    const timestamp = Date.now();
    formData.append('frontPhoto', this.photos.front, `${this.sessionId}_front_${timestamp}.jpg`);
    formData.append('leftPhoto', this.photos.left, `${this.sessionId}_left_${timestamp}.jpg`);
    formData.append('rightPhoto', this.photos.right, `${this.sessionId}_right_${timestamp}.jpg`);

    // upload
    const response = await fetch('/api/interview/upload-photos', {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      const error = await response.json();

      // Handle earphone detection rejection (403)
      if (response.status === 403) {
        console.error('Earphone verification failed:', error);

        // Create detailed error object
        const verificationError = new Error(error.message || error.error || 'Verification failed');
        verificationError.isVerificationFailure = true;
        verificationError.detected = error.detected;
        verificationError.confidence = error.confidence;
        verificationError.analysis = error.analysis;
        verificationError.earDetails = error.earDetails;

        throw verificationError;
      }

      // Other errors
      throw new Error(error.error || 'Failed to upload photos');
    }

    const result = await response.json();
    console.log('Photos uploaded successfully:', result);
    console.log(`Verification passed: ${result.message}`);

    return result;
  }

  // get preview url
  getPreviewUrl(angle) {
    if (!this.photos[angle]) {
      return null;
    }
    return URL.createObjectURL(this.photos[angle]);
  }

  // check all photos captured
  allPhotosCaptured() {
    return this.photos.front && this.photos.left && this.photos.right;
  }

  // get next step
  getNextStep() {
    if (!this.photos.front) return 'front';
    if (!this.photos.left) return 'left';
    if (!this.photos.right) return 'right';
    return 'complete';
  }

  // reset photos
  reset() {
    this.photos = {
      front: null,
      left: null,
      right: null
    };
    this.currentStep = 'front';
    console.log('Photo capture reset');
  }
}

// export class
window.PhotoCapture = PhotoCapture;
