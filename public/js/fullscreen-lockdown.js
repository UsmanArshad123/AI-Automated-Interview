class FullScreenLockdown {
  // constructor
  constructor(sessionId, onTerminate) {
    this.sessionId = sessionId;
    this.onTerminate = onTerminate;
    this.isLocked = false;
    this.violationCount = 0;
    this.maxViolations = 1;
    this.violations = [];
    this.fullScreenElement = document.documentElement;

    // bind methods
    this.handleFullScreenChange = this.handleFullScreenChange.bind(this);
    this.handleVisibilityChange = this.handleVisibilityChange.bind(this);
    this.handleWindowBlur = this.handleWindowBlur.bind(this);
    this.handleKeyDown = this.handleKeyDown.bind(this);
  }

  // enable lockdown
  async enable() {
    try {
      console.log("Enabling full-screen lockdown...");

      // enter fullscreen
      await this.enterFullScreen();

      // add event listeners
      this.addEventListeners();

      this.isLocked = true;
      console.log("Full-screen lockdown enabled");

      return true;
    } catch (error) {
      console.error("Failed to enable lockdown:", error);
      throw new Error(
        "Full-screen mode is required for this interview. Please allow full-screen access."
      );
    }
  }

  // enter fullscreen
  async enterFullScreen() {
    if (!document.fullscreenElement) {
      try {
        if (this.fullScreenElement.requestFullscreen) {
          await this.fullScreenElement.requestFullscreen();
        } else if (this.fullScreenElement.webkitRequestFullscreen) {
          // safari
          await this.fullScreenElement.webkitRequestFullscreen();
        } else if (this.fullScreenElement.msRequestFullscreen) {
          // ie11
          await this.fullScreenElement.msRequestFullscreen();
        }
      } catch (error) {
        throw new Error("Failed to enter full-screen mode: " + error.message);
      }
    }
  }

  // add event listeners
  addEventListeners() {
    // fullscreen exit detection
    document.addEventListener("fullscreenchange", this.handleFullScreenChange);
    document.addEventListener(
      "webkitfullscreenchange",
      this.handleFullScreenChange
    );
    document.addEventListener(
      "msfullscreenchange",
      this.handleFullScreenChange
    );

    // tab switching detection
    document.addEventListener("visibilitychange", this.handleVisibilityChange);

    // window blur detection
    window.addEventListener("blur", this.handleWindowBlur);

    // prevent escape key
    document.addEventListener("keydown", this.handleKeyDown);

    console.log("Violation detection listeners added");
  }

  // event handlers

  handleKeyDown(event) {
    if (event.key === "F11") {
      event.preventDefault();
      console.warn("F11 key blocked");
    }

    if (event.key === "Escape" && this.isLocked) {
      console.warn("ESC key pressed - full-screen exit attempt");
    }

    if (
      (event.altKey && event.key === "Tab") ||
      (event.ctrlKey && event.key === "Tab") ||
      (event.metaKey && event.key === "Tab")
    ) {
      event.preventDefault();
      console.warn("Tab switching shortcut blocked");
    }
  }

  // handle fullscreen change
  async handleFullScreenChange() {
    const isFullScreen = !!(
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.msFullscreenElement
    );

    if (!isFullScreen && this.isLocked) {
      console.warn("VIOLATION: User exited full-screen mode");

      await this.logViolation({
        type: "fullscreen_exit",
        severity: "critical",
        message: "Exited full-screen mode",
        timestamp: new Date(),
      });

      // critical violation
      this.terminateInterview(
        "You exited full-screen mode. The interview has been terminated."
      );
    }
  }

  // handle visibility change
  async handleVisibilityChange() {
    if (document.hidden && this.isLocked) {
      console.warn("VIOLATION: User switched tabs or minimized window");

      await this.logViolation({
        type: "tab_switch",
        severity: "critical",
        message: "Switched tabs or minimized window",
        timestamp: new Date(),
      });

      // critical violation
      this.terminateInterview(
        "You switched tabs or minimized the window. The interview has been terminated."
      );
    }
  }

  // handle window blur
  async handleWindowBlur() {
    if (this.isLocked) {
      console.warn("VIOLATION: Window lost focus (app switch detected)");

      await this.logViolation({
        type: "window_blur",
        severity: "critical",
        message: "Window lost focus - likely switched applications",
        timestamp: new Date(),
      });

      // critical violation
      this.terminateInterview(
        "You switched to another application or window. The interview has been terminated."
      );
    }
  }

  // log violation
  async logViolation(violation) {
    this.violations.push(violation);

    if (violation.severity === "critical") {
      this.violationCount++;
    }

    try {
      const response = await fetch("/api/interview/violation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: this.sessionId,
          violation: violation,
          totalViolations: this.violationCount,
        }),
      });

      if (!response.ok) {
        console.error("Failed to log violation to server");
      }

      console.log(
        `Violation logged: ${violation.type} (${violation.severity})`
      );
    } catch (error) {
      console.error("Error logging violation:", error);
    }

    return violation;
  }

  // terminate interview
  async terminateInterview(reason) {
    console.error("TERMINATING INTERVIEW:", reason);

    this.isLocked = false;
    this.removeEventListeners();

    try {
      // notify server
      await fetch("/api/interview/terminate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: this.sessionId,
          reason: reason,
          violations: this.violations,
          terminatedAt: new Date(),
        }),
      });
    } catch (error) {
      console.error("Error notifying server of termination:", error);
    }

    // call callback
    if (this.onTerminate) {
      this.onTerminate(reason);
    }

    // show screen
    this.showTerminationScreen(reason);
  }

  // remove event listeners
  removeEventListeners() {
    document.removeEventListener(
      "fullscreenchange",
      this.handleFullScreenChange
    );
    document.removeEventListener(
      "webkitfullscreenchange",
      this.handleFullScreenChange
    );
    document.removeEventListener(
      "msfullscreenchange",
      this.handleFullScreenChange
    );
    document.removeEventListener(
      "visibilitychange",
      this.handleVisibilityChange
    );
    window.removeEventListener("blur", this.handleWindowBlur);
    document.removeEventListener("keydown", this.handleKeyDown);
  }

  // show termination screen
  showTerminationScreen(reason) {
    // hide content
    document.querySelector(".interview-container").style.display = "none";

    // create screen
    const terminationScreen = document.createElement("div");
    terminationScreen.className = "termination-screen";
    terminationScreen.innerHTML = `
      <div class="termination-content">
        <div class="termination-icon">TERMINATED</div>
        <h1>Interview Terminated</h1>
        <p class="termination-reason">${reason}</p>
        <div class="termination-details">
          <p><strong>What happened?</strong></p>
          <p>You violated the interview rules. This interview has been marked as incomplete and the HR team has been notified.</p>
          <p><strong>Total violations:</strong> ${this.violationCount}</p>
          <p><strong>Violation limit:</strong> ${this.maxViolations}</p>
        </div>
        <div class="termination-actions">
          <a href="/tests" class="btn btn-primary">Return to Dashboard</a>
        </div>
      </div>
    `;

    document.body.appendChild(terminationScreen);

    // exit fullscreen
    if (document.exitFullscreen) {
      document.exitFullscreen();
    } else if (document.webkitExitFullscreen) {
      document.webkitExitFullscreen();
    } else if (document.msExitFullscreen) {
      document.msExitFullscreen();
    }
  }

  // disable lockdown
  disable() {
    console.log("Disabling full-screen lockdown...");
    this.isLocked = false;
    this.removeEventListeners();

    // exit fullscreen
    if (document.fullscreenElement) {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      } else if (document.msExitFullscreen) {
        document.msExitFullscreen();
      }
    }

    console.log("Full-screen lockdown disabled");
  }

  // get violation summary
  getViolationSummary() {
    return {
      total: this.violationCount,
      max: this.maxViolations,
      violations: this.violations,
      remaining: Math.max(0, this.maxViolations - this.violationCount),
    };
  }
}

// export class
window.FullScreenLockdown = FullScreenLockdown;
