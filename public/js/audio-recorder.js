class AudioRecorder {
  constructor(stream, sessionId) {
    this.stream = stream; // MediaStream from getUserMedia
    this.sessionId = sessionId;
    this.mediaRecorder = null;
    this.audioChunks = [];
    this.isRecording = false;
    this.startTime = null;
    this.recordingDuration = 0;
    this.timerInterval = null;
  }

  async startRecording(questionIndex) {
    try {
      console.log(`Starting audio recording for question ${questionIndex + 1}...`);

      // stop existing recorder
      if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
        await new Promise(resolve => setTimeout(resolve, 100));
      }

      // reset chunks
      this.audioChunks = [];

      // get audio track
      const audioTrack = this.stream.getAudioTracks()[0];
      if (!audioTrack) {
        throw new Error('No audio track available');
      }

      // create audio stream
      const audioStream = new MediaStream([audioTrack]);

      // check browser support
      if (!MediaRecorder.isTypeSupported('audio/webm')) {
        if (!MediaRecorder.isTypeSupported('audio/mp4')) {
          throw new Error('Browser does not support audio recording');
        }
      }

      // create mediarecorder
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : 'audio/mp4';

      this.mediaRecorder = new MediaRecorder(audioStream, {
        mimeType: mimeType,
        audioBitsPerSecond: 128000
      });

      // data available event
      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.audioChunks.push(event.data);
        }
      };

      // recording stopped event
      this.mediaRecorder.onstop = () => {
        this.stopTimer();
      };

      // error event
      this.mediaRecorder.onerror = (event) => {
        console.error('MediaRecorder error:', event.error);
        this.isRecording = false;
        this.stopTimer();
      };

      // start recording
      this.mediaRecorder.start(1000);
      this.isRecording = true;
      this.startTime = Date.now();

      // start timer
      this.startTimer();

      console.log(`Recording started (${mimeType})`);
      return true;

    } catch (error) {
      console.error('Failed to start recording:', error);
      this.isRecording = false;
      throw error;
    }
  }

  // stop recording
  async stopRecording() {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder || !this.isRecording) {
        reject(new Error('No active recording'));
        return;
      }

      // check recorder state
      if (this.mediaRecorder.state === 'inactive') {
        reject(new Error('Recording already stopped'));
        return;
      }

      // handle stop event
      this.mediaRecorder.onstop = () => {
        // create blob
        const mimeType = this.mediaRecorder.mimeType;
        const audioBlob = new Blob(this.audioChunks, { type: mimeType });

        this.isRecording = false;
        this.stopTimer();

        console.log(`Recording stopped. Size: ${audioBlob.size} bytes, Type: ${mimeType}`);

        resolve(audioBlob);
      };

      // stop recorder
      this.mediaRecorder.stop();
    });
  }

  async uploadAudio(audioBlob, questionIndex, questionId, questionText = null) {
    try {
      console.log(`Uploading audio for question ${questionIndex + 1}...`);

      // create form data
      const formData = new FormData();

      // generate filename
      const timestamp = Date.now();
      const extension = audioBlob.type.includes('webm') ? 'webm' : 'mp4';
      const filename = `${this.sessionId}_q${questionIndex}_${timestamp}.${extension}`;

      // append data
      formData.append('audio', audioBlob, filename);
      formData.append('sessionId', this.sessionId);
      formData.append('questionIndex', questionIndex);
      formData.append('questionId', questionId);
      formData.append('duration', this.recordingDuration);

      // include question text
      if (questionText) {
        formData.append('questionText', questionText);
      }

      // upload
      const response = await fetch('/api/interview/upload-audio', {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Upload failed');
      }

      const result = await response.json();
      console.log('Audio uploaded successfully:', result.audioPath);

      return result;

    } catch (error) {
      console.error('Upload failed:', error);
      throw error;
    }
  }

  startTimer() {
    this.timerInterval = setInterval(() => {
      this.recordingDuration = Math.floor((Date.now() - this.startTime) / 1000);

      // update ui
      if (this.onTimerUpdate) {
        this.onTimerUpdate(this.recordingDuration);
      }
    }, 1000);
  }

  stopTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  getDuration() {
    return this.recordingDuration;
  }

  isCurrentlyRecording() {
    return this.isRecording;
  }

  static formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  cleanup() {
    this.stopTimer();
    if (this.mediaRecorder && this.isRecording) {
      this.mediaRecorder.stop();
    }
    this.audioChunks = [];
    this.isRecording = false;
  }
}

// export class
window.AudioRecorder = AudioRecorder;
