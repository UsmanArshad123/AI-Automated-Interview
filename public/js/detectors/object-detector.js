// detects phones, books, and other banned objects using yolo model

class ObjectDetector {
  constructor() {
    this.model = null;
    this.isInitialized = false;
    this.objectViolationCount = 0;
    this.lastViolationTime = 0;
    this.detectedObjects = {};

    // detection settings
    this.config = {
      prohibitedObjects: [
        'cell phone',
        'phone',         // COCO-SSD sometimes uses just "phone"
        'book',
        'laptop',
        'keyboard',     // external keyboard
        'mouse',        // external mouse
        'remote',       // remote control
        'cup',          // might hide phone/notes
      ],
      detectionConfidenceThreshold: 0.35,  // 35% confidence (lowered from 40%)
      objectPersistenceDuration: 1500,     // must be visible for 1.5 seconds (lowered from 2s)
      violationCooldown: 3000,             // 3 seconds between violations
      detectionInterval: 2000,             // check every 2 seconds
      bboxTolerancePx: 100,                // allow 100px movement
      debugMode: true,                     // ENABLE DEBUG LOGS
    };
  }

  // load yolo model
  async initialize() {
    try {
      console.log('Initializing YOLO Object detector...');

      // load model (coco-ssd as yolo alternative for browser)
      if (typeof cocoSsd === 'undefined') {
        console.error('COCO-SSD library not loaded. Please include TensorFlow.js and COCO-SSD scripts.');
        return false;
      }

      // load model with lite mobilenet v2 for better phone detection
      this.model = await cocoSsd.load({
        base: 'lite_mobilenet_v2'  // better at detecting phones from angles
      });

      this.isInitialized = true;
      console.log('YOLO-style Object detector initialized (COCO-SSD backend)');
      console.log('Detector can identify 80 object classes including prohibited items');
      console.log('Monitoring for:', this.config.prohibitedObjects);
      return true;

    } catch (error) {
      console.error('Failed to initialize Object detector:', error);
      return false;
    }
  }

  // check video for banned objects
  async detectObjects(videoElement) {
    if (!this.isInitialized || !this.model || !videoElement) {
      return null;
    }

    try {
      // run detection on video
      const predictions = await this.model.detect(videoElement);

      // log all detected objects
      if (predictions.length > 0) {
        const allObjects = predictions.map(p => `${p.class}(${(p.score * 100).toFixed(0)}%)`).join(', ');
        console.log(`YOLO detected objects: ${allObjects}`);

        // show detailed logs in debug mode
        if (this.config.debugMode) {
          predictions.forEach((pred, idx) => {
            const bbox = pred.bbox;
            const size = `${Math.round(bbox[2])}x${Math.round(bbox[3])}px`;
            const pos = `(${Math.round(bbox[0])}, ${Math.round(bbox[1])})`;
            console.log(`  [${idx}] ${pred.class}: ${(pred.score * 100).toFixed(1)}% confidence, size=${size}, position=${pos}`);
          });
        }

        // log phone detections
        const phoneRelated = predictions.filter(p =>
          p.class.toLowerCase().includes('phone') ||
          p.class.toLowerCase().includes('cell') ||
          p.class.toLowerCase().includes('mobile')
        );
        if (phoneRelated.length > 0) {
          console.log(`PHONE DETECTIONS (any confidence): ${phoneRelated.map(p => `${p.class}(${(p.score * 100).toFixed(1)}%) at [${p.bbox.map(n => Math.round(n)).join(',')}]`).join(', ')}`);
        }

      }

      // filter for banned objects only
      const prohibitedDetections = predictions.filter(pred =>
        this.config.prohibitedObjects.includes(pred.class.toLowerCase()) &&
        pred.score >= this.config.detectionConfidenceThreshold
      );

      // log banned objects found
      if (prohibitedDetections.length > 0) {
        const prohibited = prohibitedDetections.map(p => `${p.class}(${(p.score * 100).toFixed(0)}%)`).join(', ');
        console.log(`PROHIBITED objects: ${prohibited}`);
      }

      // analyze detections
      const analysisResult = this.analyzeDetections(prohibitedDetections);

      // log objects that stay visible
      if (analysisResult.persistentObjects.length > 0) {
        const persistent = analysisResult.persistentObjects.map(obj =>
          `${obj.class}(seen for ${((Date.now() - obj.firstSeen) / 1000).toFixed(1)}s)`
        ).join(', ');
        console.log(`PERSISTENT prohibited objects: ${persistent}`);
      }

      // check if this is a violation
      const violation = this.checkObjectViolation(analysisResult);

      return {
        objectsDetected: prohibitedDetections.length > 0,
        prohibitedCount: prohibitedDetections.length,
        detections: prohibitedDetections,
        analysis: analysisResult,
        violation: violation,
        allPredictions: predictions  // all objects for debugging
      };

    } catch (error) {
      console.error('Error detecting objects:', error);
      return null;
    }
  }

  // track object persistence
  analyzeDetections(detections) {
    const now = Date.now();
    const currentObjects = {};

    // process detections
    for (const detection of detections) {
      // group nearby objects
      const regionX = Math.round(detection.bbox[0] / this.config.bboxTolerancePx);
      const regionY = Math.round(detection.bbox[1] / this.config.bboxTolerancePx);
      const objectKey = `${detection.class}_${regionX}_${regionY}`;

      // track object over time
      if (!this.detectedObjects[objectKey]) {
        this.detectedObjects[objectKey] = {
          class: detection.class,
          firstSeen: now,
          lastSeen: now,
          confidence: detection.score,
          bbox: detection.bbox,
          count: 1
        };
        console.log(`New object tracked: ${detection.class} at region (${regionX}, ${regionY}) with ${(detection.score * 100).toFixed(0)}% confidence`);
      } else {
        this.detectedObjects[objectKey].lastSeen = now;
        this.detectedObjects[objectKey].count++;
        this.detectedObjects[objectKey].confidence = Math.max(
          this.detectedObjects[objectKey].confidence,
          detection.score
        );
        const duration = ((now - this.detectedObjects[objectKey].firstSeen) / 1000).toFixed(1);
        console.log(`Object still tracked: ${detection.class} (${duration}s) - confidence: ${(detection.score * 100).toFixed(0)}%`);
      }

      currentObjects[objectKey] = this.detectedObjects[objectKey];
    }

    // remove old detections
    for (const key in this.detectedObjects) {
      if (now - this.detectedObjects[key].lastSeen > 5000) {
        delete this.detectedObjects[key];
      }
    }

    // find persistent objects
    const persistentObjects = Object.values(currentObjects).filter(obj =>
      (obj.lastSeen - obj.firstSeen) >= this.config.objectPersistenceDuration
    );

    return {
      totalDetected: detections.length,
      currentObjects: Object.values(currentObjects),
      persistentObjects: persistentObjects,
      objectSummary: this.summarizeObjects(persistentObjects)
    };
  }

  // group objects by type
  summarizeObjects(objects) {
    const summary = {};

    for (const obj of objects) {
      if (!summary[obj.class]) {
        summary[obj.class] = {
          count: 0,
          highestConfidence: 0,
          firstSeen: obj.firstSeen,
          duration: 0
        };
      }

      summary[obj.class].count++;
      summary[obj.class].highestConfidence = Math.max(
        summary[obj.class].highestConfidence,
        obj.confidence
      );
      summary[obj.class].duration = Date.now() - summary[obj.class].firstSeen;
    }

    return summary;
  }

  // check for violations
  checkObjectViolation(analysisResult) {
    const now = Date.now();

    // check persistent objects
    if (analysisResult.persistentObjects.length > 0) {
      const objectClasses = analysisResult.persistentObjects.map(obj => obj.class);
      const uniqueClasses = [...new Set(objectClasses)];

      // check cooldown
      let canReportViolation = false;
      for (const objClass of uniqueClasses) {
        const lastReported = this.lastViolationTime;
        if (now - lastReported > this.config.violationCooldown) {
          canReportViolation = true;
          break;
        }
      }

      if (canReportViolation) {
        this.lastViolationTime = now;
        this.objectViolationCount++;

        const primaryObject = analysisResult.persistentObjects[0];
        const duration = now - primaryObject.firstSeen;

        console.log(`VIOLATION TRIGGERED: ${uniqueClasses.join(', ')} detected for ${(duration/1000).toFixed(1)}s`);

        return {
          detected: true,
          type: 'object_violation',
          severity: this.getSeverityForObject(primaryObject.class),
          message: `Prohibited object detected: ${uniqueClasses.join(', ')}`,
          data: {
            objects: uniqueClasses,
            count: analysisResult.persistentObjects.length,
            duration: duration,
            confidence: primaryObject.confidence,
            summary: analysisResult.objectSummary
          }
        };
      } else {
        console.log(`Violation not reported yet (cooldown active or object not persistent enough)`);
      }
    }

    return null;
  }

  // get severity level
  getSeverityForObject(objectClass) {
    const highSeverityObjects = ['cell phone', 'laptop', 'book'];
    const mediumSeverityObjects = ['keyboard', 'mouse', 'remote'];

    if (highSeverityObjects.includes(objectClass.toLowerCase())) {
      return 'high';
    } else if (mediumSeverityObjects.includes(objectClass.toLowerCase())) {
      return 'medium';
    } else {
      return 'low';
    }
  }

  // get stats
  getStats() {
    return {
      violationCount: this.objectViolationCount,
      currentlyTrackedObjects: Object.keys(this.detectedObjects).length,
      trackedObjectTypes: [...new Set(Object.values(this.detectedObjects).map(obj => obj.class))]
    };
  }

  // reset state
  reset() {
    this.objectViolationCount = 0;
    this.lastViolationTime = 0;
    this.detectedObjects = {};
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
window.ObjectDetector = ObjectDetector;
