(function () {
  "use strict";

  function initCursorBubble() {
    if (!window.matchMedia || !window.requestAnimationFrame) return;

    var desktopQuery = window.matchMedia(
      "(hover: hover) and (pointer: fine) and (min-width: 701px)"
    );

    // Inverse-square repulsion and strong braking parameters in pixel units.
    var G = 12000;
    var MOUSE_MASS = 1000;
    var BUBBLE_MASS = 1;
    var SOFTENING = 26;
    var DETECT_RADIUS = 120;
    var DETECT_RADIUS_SQ = DETECT_RADIUS * DETECT_RADIUS;
    var DAMPING = 6.5;
    var FRICTION_DECEL = 200;
    var MAX_SPEED = 1100;
    var RESTITUTION = 0.45;
    var RADIUS = 12;
    var STORAGE_KEY = "becaido_bubble_pos";
    var SAVE_INTERVAL_MS = 200;

    var bubble = null;
    var rafId = null;
    var lastTime = 0;
    var lastSaveTime = 0;
    var active = false;
    var pointerActive = false;

    var x = 0;
    var y = 0;
    var vx = 0;
    var vy = 0;
    var mouseX = 0;
    var mouseY = 0;

    function clamp(value, min, max) {
      return Math.max(min, Math.min(max, value));
    }

    function savePosition() {
      try {
        window.sessionStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ x: Math.round(x), y: Math.round(y) })
        );
      } catch (_err) {
        // Ignore storage errors in restricted contexts.
      }
    }

    function isSameTabNavigation() {
      var navType = "";
      try {
        if (window.performance && window.performance.getEntriesByType) {
          var entries = window.performance.getEntriesByType("navigation");
          if (entries && entries.length && entries[0].type) {
            navType = entries[0].type;
          }
        }
      } catch (_err) {
        navType = "";
      }

      if (navType === "reload" || navType === "back_forward") {
        return true;
      }

      return window.history && window.history.length > 1;
    }

    function loadSavedPosition(ignoreNavCheck) {
      if (!ignoreNavCheck && !isSameTabNavigation()) {
        return null;
      }

      try {
        var raw = window.sessionStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        var parsed = JSON.parse(raw);
        if (
          !parsed ||
          typeof parsed.x !== "number" ||
          typeof parsed.y !== "number" ||
          !isFinite(parsed.x) ||
          !isFinite(parsed.y)
        ) {
          return null;
        }
        return { x: parsed.x, y: parsed.y };
      } catch (_err) {
        return null;
      }
    }

    function render() {
      if (!bubble) return;
      bubble.style.transform =
        "translate3d(" + (x - RADIUS) + "px, " + (y - RADIUS) + "px, 0)";
    }

    function clampToViewport() {
      var maxX = Math.max(RADIUS, window.innerWidth - RADIUS);
      var maxY = Math.max(RADIUS, window.innerHeight - RADIUS);
      x = clamp(x, RADIUS, maxX);
      y = clamp(y, RADIUS, maxY);
    }

    function step(now) {
      if (!active) {
        rafId = null;
        return;
      }

      if (!lastTime) {
        lastTime = now;
      }
      var dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      var speed = Math.sqrt(vx * vx + vy * vy);
      var appliedForce = false;

      if (pointerActive) {
        var dx = x - mouseX;
        var dy = y - mouseY;
        var distSq = dx * dx + dy * dy;

        if (distSq < DETECT_RADIUS_SQ) {
          if (dx === 0 && dy === 0) {
            dx = 1;
            distSq = 1;
          }
          var softenedDistSq = distSq + SOFTENING * SOFTENING;
          var force = (G * MOUSE_MASS * BUBBLE_MASS) / softenedDistSq;
          var accel = force / BUBBLE_MASS;

          if (!(speed < 0.5 && accel <= FRICTION_DECEL)) {
            var dist = Math.sqrt(softenedDistSq);
            vx += accel * (dx / dist) * dt;
            vy += accel * (dy / dist) * dt;
            appliedForce = true;
          }
        }
      }

      // Strong viscous damping.
      var decay = Math.exp(-DAMPING * dt);
      vx *= decay;
      vy *= decay;

      // Dry friction stops residual drift completely.
      speed = Math.sqrt(vx * vx + vy * vy);
      var frictionStep = FRICTION_DECEL * dt;
      if (speed <= frictionStep) {
        vx = 0;
        vy = 0;
        speed = 0;
      } else {
        var frictionScale = (speed - frictionStep) / speed;
        vx *= frictionScale;
        vy *= frictionScale;
        speed *= frictionScale;
      }

      if (speed > MAX_SPEED) {
        var speedScale = MAX_SPEED / speed;
        vx *= speedScale;
        vy *= speedScale;
      }

      x += vx * dt;
      y += vy * dt;

      var minX = RADIUS;
      var maxX = Math.max(RADIUS, window.innerWidth - RADIUS);
      var minY = RADIUS;
      var maxY = Math.max(RADIUS, window.innerHeight - RADIUS);

      if (x < minX) {
        x = minX;
        vx = Math.abs(vx) * RESTITUTION;
      } else if (x > maxX) {
        x = maxX;
        vx = -Math.abs(vx) * RESTITUTION;
      }

      if (y < minY) {
        y = minY;
        vy = Math.abs(vy) * RESTITUTION;
      } else if (y > maxY) {
        y = maxY;
        vy = -Math.abs(vy) * RESTITUTION;
      }

      render();

      if (vx === 0 && vy === 0) {
        savePosition();
        lastSaveTime = now;
      } else if (now - lastSaveTime >= SAVE_INTERVAL_MS) {
        savePosition();
        lastSaveTime = now;
      }

      if (!appliedForce && vx === 0 && vy === 0) {
        rafId = null;
        lastTime = 0;
        return;
      }

      rafId = window.requestAnimationFrame(step);
    }

    function onMouseMove(event) {
      mouseX = event.clientX;
      mouseY = event.clientY;
      pointerActive = true;

      if (!rafId) {
        lastTime = 0;
        rafId = window.requestAnimationFrame(step);
      }
    }

    function onMouseLeave() {
      pointerActive = false;
    }

    function onResize() {
      clampToViewport();
      render();
      savePosition();
    }

    function onPageShow(event) {
      if (!event.persisted) return;
      var saved = loadSavedPosition(true);
      if (!saved) return;
      x = saved.x;
      y = saved.y;
      vx = 0;
      vy = 0;
      clampToViewport();
      render();
    }

    function enable() {
      if (active) return;
      active = true;

      if (!bubble) {
        bubble = document.createElement("div");
        bubble.className = "cursor-bubble";
        bubble.setAttribute("aria-hidden", "true");
        document.body.appendChild(bubble);
      }

      var saved = loadSavedPosition(false);
      if (saved) {
        x = saved.x;
        y = saved.y;
      } else {
        x = window.innerWidth * 0.72;
        y = window.innerHeight * 0.35;
      }
      clampToViewport();
      vx = 0;
      vy = 0;
      render();
      savePosition();
      bubble.classList.add("is-visible");

      document.addEventListener("mousemove", onMouseMove);
      document.addEventListener("mouseleave", onMouseLeave);
      window.addEventListener("resize", onResize);
      window.addEventListener("pagehide", savePosition);
      window.addEventListener("beforeunload", savePosition);
      window.addEventListener("pageshow", onPageShow);
    }

    function disable() {
      if (!active) return;
      active = false;
      pointerActive = false;

      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }

      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseleave", onMouseLeave);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pagehide", savePosition);
      window.removeEventListener("beforeunload", savePosition);
      window.removeEventListener("pageshow", onPageShow);

      if (bubble) {
        bubble.classList.remove("is-visible");
      }
    }

    function syncDesktopState(event) {
      if (event.matches) {
        enable();
      } else {
        disable();
      }
    }

    syncDesktopState(desktopQuery);

    if (desktopQuery.addEventListener) {
      desktopQuery.addEventListener("change", syncDesktopState);
    } else if (desktopQuery.addListener) {
      desktopQuery.addListener(syncDesktopState);
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    var yearEl = document.getElementById("year");
    if (yearEl) {
      yearEl.textContent = String(new Date().getFullYear());
    }

    initCursorBubble();
  });
})();
