// violation monitor - cheating detection coordinator

class ViolationMonitor {
  constructor(sessionId) {
    this.sessionId = sessionId;
    this.isMonitoring = false;
    this.detectors = {};
    this.monitoringLoops = {};

    this.processingCanvas = document.createElement('canvas');

    this.violations = [];
    this.violationCounts = {
      gaze: 0,
      posture: 0,
      headPose: 0,
      hand: 0,
      object: 0,
      multiFace: 0,
      total: 0
    };

    this.config = {
      enableGazeTracking: true,
      enableMultiFaceDetection: true,
      enableHeadPoseTracking: true,
      enablePostureMonitoring: false,
      enableHandDetection: false,
      enableObjectDetection: true,

      gazeCheckInterval: 500,
      postureCheckInterval: 1000,
      headPoseCheckInterval: 500,
      handCheckInterval: 500,
      objectCheckInterval: 1000,      
      multiFaceCheckInterval: 250,    

      terminationThreshold: 20,
      maxHighStrikes: 4,
      maxMediumStrikes: 6,
      criticalViolationTypes: ['multiple_faces'],

      warningThreshold: 18,
      finalWarningThreshold: 24,
    };

    this.severityWeights = {
      low: 1,
      medium: 2,
      high: 5,
      critical: 999
    };
  }

  // initialize detectors
  async initialize(videoElement) {
    console.log('Initializing Violation Monitor...');

    this.videoElement = videoElement;

    try {
      if (this.config.enableGazeTracking) {
        this.detectors.faceMesh = new FaceMeshDetector();
        await this.detectors.faceMesh.initialize();
      }

      if (this.config.enablePostureMonitoring) {
        this.detectors.pose = new PoseDetector();
        await this.detectors.pose.initialize();
      }

      if (this.config.enableHeadPoseTracking) {
        this.detectors.headPose = new HeadPoseDetector();
        this.detectors.headPose.initialize();
      }

      if (this.config.enableHandDetection) {
        this.detectors.hands = new HandDetector();
        await this.detectors.hands.initialize();
      }

      if (this.config.enableObjectDetection) {
        this.detectors.objects = new ObjectDetector();
        await this.detectors.objects.initialize();
      }

      if (this.config.enableMultiFaceDetection) {
        this.detectors.multiFace = new MultiFaceDetector();
        await this.detectors.multiFace.initialize();
      }

      console.log('Violation Monitor initialized successfully');
      console.log('Active detectors:', Object.keys(this.detectors));

      return true;

    } catch (error) {
      console.error('Failed to initialize Violation Monitor:', error);
      return false;
    }
  }

  // start monitoring
  startMonitoring() {
    if (this.isMonitoring) {
      console.warn('Monitoring already active');
      return;
    }

    console.log('Starting violation monitoring...');
    this.isMonitoring = true;

    if (this.detectors.faceMesh) {
      this.startGazeMonitoring();
    }

    if (this.detectors.pose) {
      this.startPostureMonitoring();
    }

    if (this.detectors.headPose) {
      this.startHeadPoseMonitoring();
    }

    if (this.detectors.hands) {
      this.startHandMonitoring();
    }

    if (this.detectors.objects) {
      this.startObjectMonitoring();
    }

    if (this.detectors.multiFace) {
      this.startMultiFaceMonitoring();
    }

    console.log('All monitoring loops started');
  }

  // stop monitoring
  stopMonitoring() {
    console.log('Stopping violation monitoring...');
    this.isMonitoring = false;

    for (const loopId in this.monitoringLoops) {
      clearInterval(this.monitoringLoops[loopId]);
    }

    this.monitoringLoops = {};
    console.log('Monitoring stopped');
  }

  // start gaze monitoring
  startGazeMonitoring() {
    this.monitoringLoops.gaze = setInterval(async () => {
      if (!this.isMonitoring) return;

      try {
        const result = await this.detectors.faceMesh.detectGaze(
          this.videoElement,
          this.processingCanvas
        );

        if (result && result.violation) {
          this.handleViolation(result.violation);
        }

        if (this.detectors.headPose && result && result.landmarks) {
          const headPoseResult = await this.detectors.headPose.detectHeadPose(
            result.landmarks,
            this.videoElement.videoWidth,
            this.videoElement.videoHeight
          );

          if (headPoseResult && headPoseResult.violation) {
            this.handleViolation(headPoseResult.violation);
          }
        }
      } catch (error) {
        console.error('Error in gaze monitoring:', error);
      }
    }, this.config.gazeCheckInterval);
  }

  // start posture monitoring
  startPostureMonitoring() {
    this.monitoringLoops.posture = setInterval(async () => {
      if (!this.isMonitoring) return;

      try {
        const result = await this.detectors.pose.detectPosture(
          this.videoElement,
          this.processingCanvas
        );

        if (result && result.violation) {
          this.handleViolation(result.violation);
        }
      } catch (error) {
        console.error('Error in posture monitoring:', error);
      }
    }, this.config.postureCheckInterval);
  }

  // head pose integrated with gaze
  startHeadPoseMonitoring() {
    console.log('Head pose monitoring integrated with gaze detection loop');
  }

  // start hand monitoring
  startHandMonitoring() {
    this.monitoringLoops.hands = setInterval(async () => {
      if (!this.isMonitoring) return;

      try {
        const result = await this.detectors.hands.detectHands(
          this.videoElement,
          this.processingCanvas
        );

        if (result && result.violation) {
          this.handleViolation(result.violation);
        }
      } catch (error) {
        console.error('Error in hand monitoring:', error);
      }
    }, this.config.handCheckInterval);
  }

  // start object monitoring
  startObjectMonitoring() {
    this.monitoringLoops.objects = setInterval(async () => {
      if (!this.isMonitoring) return;

      try {
        const result = await this.detectors.objects.detectObjects(this.videoElement);

        if (result && result.violation) {
          this.handleViolation(result.violation);
        }
      } catch (error) {
        console.error('Error in object monitoring:', error);
      }
    }, this.config.objectCheckInterval);
  }

  // start multif face monitoring
  startMultiFaceMonitoring() {
    this.monitoringLoops.multiFace = setInterval(async () => {
      if (!this.isMonitoring) return;

      try {
        const result = await this.detectors.multiFace.detectMultipleFaces(this.videoElement);

        if (result && result.violation) {
          this.handleViolation(result.violation);
        }
      } catch (error) {
        console.error('Error in multi-face monitoring:', error);
      }
    }, this.config.multiFaceCheckInterval);
  }

  // handles violation
  async handleViolation(violation) {
    if (!violation || !violation.detected) return;

    violation.timestamp = new Date();

    this.violations.push(violation);

    let violationType = violation.type.replace('_violation', '');
    violationType = violationType.replace(/_([a-z])/g, (match, letter) => letter.toUpperCase());

    if (this.violationCounts.hasOwnProperty(violationType)) {
      this.violationCounts[violationType]++;
    }
    this.violationCounts.total++;

    const severityScore = this.severityWeights[violation.severity] || 1;
    const totalPoints = this.calculateViolationPoints();

    if (totalPoints === this.config.warningThreshold) {
      console.warn(`WARNING: You have ${totalPoints} violation points (threshold: ${this.config.terminationThreshold})`);
    } else if (totalPoints === this.config.finalWarningThreshold) {
      console.error(`FINAL WARNING: You have ${totalPoints} violation points (threshold: ${this.config.terminationThreshold})`);
    }

    console.warn(`VIOLATION DETECTED [${violation.severity.toUpperCase()}]: ${violation.message}`);
    console.log(`Points: +${severityScore} | Total: ${totalPoints}/${this.config.terminationThreshold} points | Violations: ${this.violationCounts.total}`, this.violationCounts);

    await this.logViolationToServer(violation);

    if (this.shouldTerminateInterview()) {
      await this.terminateInterview();
    }

    window.dispatchEvent(new CustomEvent('violationDetected', {
      detail: {
        violation,
        totalCount: this.violationCounts.total,
        counts: this.violationCounts,
        points: totalPoints,
        pointsAdded: severityScore,
        threshold: this.config.terminationThreshold
      }
    }));
  }

  // log violation to server
  async logViolationToServer(violation) {
    try {
      const response = await fetch('/api/interview/violation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: this.sessionId,
          violation: {
            type: violation.type,
            severity: violation.severity,
            message: violation.message,
            timestamp: violation.timestamp,
            data: violation.data
          }
        })
      });

      if (!response.ok) {
        console.error('Failed to log violation to server');
      }
    } catch (error) {
      console.error('Error logging violation:', error);
    }
  }

  // calculate points
  calculateViolationPoints() {
    let totalPoints = 0;

    for (const violation of this.violations) {
      const weight = this.severityWeights[violation.severity] || 1;
      totalPoints += weight;
    }

    return totalPoints;
  }

  // check termination
  shouldTerminateInterview() {
    for (const violation of this.violations) {
      if (violation.severity === 'critical') {
        console.log('CRITICAL VIOLATION - Instant termination');
        return true;
      }
      if (this.config.criticalViolationTypes.includes(violation.type)) {
        console.log('CRITICAL VIOLATION TYPE - Instant termination');
        return true;
      }
    }

    const points = this.calculateViolationPoints();
    console.log(`Current violation points: ${points}/${this.config.terminationThreshold}`);

    if (points >= this.config.terminationThreshold) {
      console.log(`TERMINATION THRESHOLD REACHED (${points} points)`);
      return true;
    }

    if (this.violationCounts.high >= this.config.maxHighStrikes) {
      console.log(`MAX HIGH STRIKES REACHED (${this.violationCounts.high} high violations)`);
      return true;
    }

    return false;
  }

  // terminate interview
  async terminateInterview() {
    console.error('TERMINATING INTERVIEW - Too many violations');

    this.stopMonitoring();

    const totalPoints = this.calculateViolationPoints();
    const reason = `Excessive violations detected: ${totalPoints} points accumulated (threshold: ${this.config.terminationThreshold})`;

    window.dispatchEvent(new CustomEvent('interviewTerminate', {
      detail: {
        reason: reason,
        violations: this.violations,
        violationCounts: this.violationCounts,
        totalPoints: totalPoints,
        threshold: this.config.terminationThreshold
      }
    }));
  }

  // get stats
  getStats() {
    const stats = {
      violationCounts: { ...this.violationCounts },
      violations: this.violations,
      isMonitoring: this.isMonitoring,
      detectorStats: {}
    };

    for (const [name, detector] of Object.entries(this.detectors)) {
      if (detector && detector.getStats) {
        stats.detectorStats[name] = detector.getStats();
      }
    }

    return stats;
  }

  // reset detectors
  reset() {
    for (const detector of Object.values(this.detectors)) {
      if (detector && detector.reset) {
        detector.reset();
      }
    }

    this.violations = [];
    this.violationCounts = {
      gaze: 0,
      posture: 0,
      headPose: 0,
      hand: 0,
      object: 0,
      face: 0,
      total: 0
    };
  }

  // cleanup
  destroy() {
    this.stopMonitoring();

    for (const detector of Object.values(this.detectors)) {
      if (detector && detector.destroy) {
        detector.destroy();
      }
    }

    this.detectors = {};
  }
}

// export class
window.ViolationMonitor = ViolationMonitor;
