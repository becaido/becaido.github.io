(function () {
  "use strict";

  function initBubbles() {
    if (!window.requestAnimationFrame) return;

    var desktopQuery = window.matchMedia
      ? window.matchMedia("(hover: hover) and (pointer: fine) and (min-width: 701px)")
      : null;

    var BASE_RADIUS = 12;
    var MAX_SPLIT_LEVEL = 2;

    // Cursor repulsion (desktop only).
    var CURSOR_G = 12000;
    var MOUSE_MASS = 1000;
    var CURSOR_SOFTENING = 26;
    var CURSOR_DETECT_RADIUS = 120;
    var CURSOR_DETECT_RADIUS_SQ = CURSOR_DETECT_RADIUS * CURSOR_DETECT_RADIUS;

    // Bubble-to-bubble repulsion (stronger on mobile without cursor repulsion).
    var BUBBLE_REPEL_DESKTOP = 1400000;
    var BUBBLE_SOFTENING_DESKTOP = 18;
    var BUBBLE_DETECT_RADIUS_DESKTOP = 110;
    var BUBBLE_DETECT_RADIUS_DESKTOP_SQ =
      BUBBLE_DETECT_RADIUS_DESKTOP * BUBBLE_DETECT_RADIUS_DESKTOP;

    var BUBBLE_REPEL_MOBILE = 5000000;
    var BUBBLE_SOFTENING_MOBILE = 20;
    var BUBBLE_DETECT_RADIUS_MOBILE = 200;
    var BUBBLE_DETECT_RADIUS_MOBILE_SQ =
      BUBBLE_DETECT_RADIUS_MOBILE * BUBBLE_DETECT_RADIUS_MOBILE;

    // Braking and viewport bounce.
    var DAMPING = 6.5;
    var FRICTION_DECEL = 200;
    var MAX_SPEED = 1100;
    var RESTITUTION = 0.45;

    var STORAGE_KEY = "becaido_bubbles_state";
    var SAVE_INTERVAL_MS = 200;

    var bubbles = [];
    var rafId = null;
    var lastTime = 0;
    var lastSaveTime = 0;
    var isDesktop = desktopQuery ? desktopQuery.matches : false;
    var pointerActive = false;
    var mouseX = 0;
    var mouseY = 0;

    function clamp(value, min, max) {
      return Math.max(min, Math.min(max, value));
    }

    function radiusForLevel(level) {
      return BASE_RADIUS / Math.pow(Math.SQRT2, level);
    }

    function saveState() {
      var data = [];
      for (var i = 0; i < bubbles.length; i++) {
        data.push({
          x: Math.round(bubbles[i].x),
          y: Math.round(bubbles[i].y),
          level: bubbles[i].level
        });
      }
      try {
        window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data));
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

    function loadSavedState(ignoreNavCheck) {
      if (!ignoreNavCheck && !isSameTabNavigation()) {
        return null;
      }

      try {
        var raw = window.sessionStorage.getItem(STORAGE_KEY);
        if (raw === null) return null;
        var parsed = JSON.parse(raw);
        if (!Array.isArray(parsed) || parsed.length > 4) {
          return null;
        }

        var result = [];
        for (var i = 0; i < parsed.length; i++) {
          var item = parsed[i];
          if (
            !item ||
            typeof item.x !== "number" ||
            typeof item.y !== "number" ||
            !isFinite(item.x) ||
            !isFinite(item.y) ||
            typeof item.level !== "number" ||
            item.level !== Math.floor(item.level) ||
            item.level < 0 ||
            item.level > MAX_SPLIT_LEVEL
          ) {
            return null;
          }
          result.push({ x: item.x, y: item.y, level: item.level });
        }
        return result;
      } catch (_err) {
        return null;
      }
    }

    function clampBubble(b) {
      var maxX = Math.max(b.radius, window.innerWidth - b.radius);
      var maxY = Math.max(b.radius, window.innerHeight - b.radius);
      b.x = clamp(b.x, b.radius, maxX);
      b.y = clamp(b.y, b.radius, maxY);
    }

    function renderBubble(b) {
      b.el.style.transform =
        "translate3d(" + (b.x - b.radius) + "px, " + (b.y - b.radius) + "px, 0)";
    }

    function removeBubble(target) {
      var idx = bubbles.indexOf(target);
      if (idx !== -1) {
        bubbles.splice(idx, 1);
      }
      if (target.el && target.el.parentNode) {
        target.el.parentNode.removeChild(target.el);
      }
    }

    function resolveCollisions(applyImpulse) {
      var count = bubbles.length;
      if (count < 2) return;

      for (var iter = 0; iter < 3; iter++) {
        for (var i = 0; i < count; i++) {
          for (var j = i + 1; j < count; j++) {
            var bi = bubbles[i];
            var bj = bubbles[j];
            var dx = bj.x - bi.x;
            var dy = bj.y - bi.y;
            var minDist = bi.radius + bj.radius;
            var distSq = dx * dx + dy * dy;

            if (distSq < minDist * minDist) {
              var dist = Math.sqrt(distSq);
              var nx = dist > 0.0001 ? dx / dist : 1;
              var ny = dist > 0.0001 ? dy / dist : 0;
              var overlap = minDist - dist;
              var push = overlap * 0.5;

              bi.x -= nx * push;
              bi.y -= ny * push;
              bj.x += nx * push;
              bj.y += ny * push;

              if (applyImpulse) {
                var rvx = bj.vx - bi.vx;
                var rvy = bj.vy - bi.vy;
                var velAlongNormal = rvx * nx + rvy * ny;
                if (velAlongNormal < 0) {
                  var impulse = -(1 + RESTITUTION) * velAlongNormal * 0.5;
                  bi.vx -= impulse * nx;
                  bi.vy -= impulse * ny;
                  bj.vx += impulse * nx;
                  bj.vy += impulse * ny;
                }
              }
            }
          }
        }

        for (var k = 0; k < count; k++) {
          clampBubble(bubbles[k]);
        }
      }
    }

    function renderAllBubbles() {
      for (var i = 0; i < bubbles.length; i++) {
        renderBubble(bubbles[i]);
      }
    }

    function ensureLoop() {
      if (!rafId && bubbles.length > 0) {
        lastTime = 0;
        rafId = window.requestAnimationFrame(step);
      }
    }

    function handleBubbleClick(target) {
      if (bubbles.indexOf(target) === -1) return;

      var x = target.x;
      var y = target.y;
      var vx = target.vx;
      var vy = target.vy;
      var level = target.level;

      removeBubble(target);

      if (level >= MAX_SPLIT_LEVEL) {
        saveState();
        if (bubbles.length > 0) {
          ensureLoop();
        }
        return;
      }

      var nextLevel = level + 1;
      var childR = radiusForLevel(nextLevel);
      var angle = Math.random() * Math.PI * 2;
      var cos = Math.cos(angle);
      var sin = Math.sin(angle);
      var offset = childR;
      var initSpeed = isDesktop ? 90 : 170;

      createBubble(
        x + cos * offset,
        y + sin * offset,
        nextLevel,
        vx * 0.5 + cos * initSpeed,
        vy * 0.5 + sin * initSpeed
      );
      createBubble(
        x - cos * offset,
        y - sin * offset,
        nextLevel,
        vx * 0.5 - cos * initSpeed,
        vy * 0.5 - sin * initSpeed
      );

      resolveCollisions(false);
      renderAllBubbles();
      saveState();
      ensureLoop();
    }

    function createBubble(x, y, level, vx, vy) {
      var radius = radiusForLevel(level);
      var el = document.createElement("div");
      el.className = "cursor-bubble is-visible";
      el.setAttribute("aria-hidden", "true");
      el.style.width = radius * 2 + "px";
      el.style.height = radius * 2 + "px";

      var bubbleObj = {
        el: el,
        x: x,
        y: y,
        vx: vx || 0,
        vy: vy || 0,
        level: level,
        radius: radius
      };

      clampBubble(bubbleObj);
      renderBubble(bubbleObj);

      el.addEventListener("pointerdown", function (event) {
        if (event.pointerType === "mouse" && event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        handleBubbleClick(bubbleObj);
      });

      document.body.appendChild(el);
      bubbles.push(bubbleObj);
      return bubbleObj;
    }

    function syncBubblesFromList(list) {
      while (bubbles.length > 0) {
        removeBubble(bubbles[0]);
      }
      for (var i = 0; i < list.length; i++) {
        createBubble(list[i].x, list[i].y, list[i].level, 0, 0);
      }
      resolveCollisions(false);
      renderAllBubbles();
    }

    function step(now) {
      if (bubbles.length === 0) {
        rafId = null;
        lastTime = 0;
        return;
      }

      if (!lastTime) {
        lastTime = now;
      }
      var dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      var count = bubbles.length;
      var ax = new Array(count);
      var ay = new Array(count);
      var i;
      var j;

      for (i = 0; i < count; i++) {
        ax[i] = 0;
        ay[i] = 0;
      }

      // 1. Cursor repulsion (desktop only).
      if (isDesktop && pointerActive) {
        for (i = 0; i < count; i++) {
          var b = bubbles[i];
          var cdx = b.x - mouseX;
          var cdy = b.y - mouseY;
          var cDistSq = cdx * cdx + cdy * cdy;

          if (cDistSq < CURSOR_DETECT_RADIUS_SQ) {
            if (cdx === 0 && cdy === 0) {
              cdx = 1;
              cDistSq = 1;
            }
            var cSoftSq = cDistSq + CURSOR_SOFTENING * CURSOR_SOFTENING;
            var cAccel = (CURSOR_G * MOUSE_MASS) / cSoftSq;
            var cDist = Math.sqrt(cSoftSq);
            ax[i] += cAccel * (cdx / cDist);
            ay[i] += cAccel * (cdy / cDist);
          }
        }
      }

      // 2. Bubble-to-bubble repulsion.
      var repelK = isDesktop ? BUBBLE_REPEL_DESKTOP : BUBBLE_REPEL_MOBILE;
      var bSoft = isDesktop ? BUBBLE_SOFTENING_DESKTOP : BUBBLE_SOFTENING_MOBILE;
      var bSoftSq = bSoft * bSoft;
      var bDetectSq = isDesktop
        ? BUBBLE_DETECT_RADIUS_DESKTOP_SQ
        : BUBBLE_DETECT_RADIUS_MOBILE_SQ;

      for (i = 0; i < count; i++) {
        for (j = i + 1; j < count; j++) {
          var bi = bubbles[i];
          var bj = bubbles[j];
          var bdx = bj.x - bi.x;
          var bdy = bj.y - bi.y;
          var bDistSq = bdx * bdx + bdy * bdy;

          if (bDistSq < bDetectSq) {
            if (bdx === 0 && bdy === 0) {
              bdx = 1;
              bDistSq = 1;
            }
            var softSq = bDistSq + bSoftSq;
            var bAccel = repelK / softSq;
            var bDist = Math.sqrt(softSq);
            var ux = bdx / bDist;
            var uy = bdy / bDist;

            ax[i] -= bAccel * ux;
            ay[i] -= bAccel * uy;
            ax[j] += bAccel * ux;
            ay[j] += bAccel * uy;
          }
        }
      }

      // 3. Integrate motion with damping, dry friction, and edge bounce.
      var decay = Math.exp(-DAMPING * dt);
      var frictionStep = FRICTION_DECEL * dt;
      var anyActive = false;
      var anyMoving = false;

      for (i = 0; i < count; i++) {
        var cur = bubbles[i];
        var aMag = Math.sqrt(ax[i] * ax[i] + ay[i] * ay[i]);
        var speed = Math.sqrt(cur.vx * cur.vx + cur.vy * cur.vy);

        if (!(speed < 0.5 && aMag <= FRICTION_DECEL)) {
          cur.vx += ax[i] * dt;
          cur.vy += ay[i] * dt;
          if (aMag > 0) {
            anyActive = true;
          }
        }

        cur.vx *= decay;
        cur.vy *= decay;

        speed = Math.sqrt(cur.vx * cur.vx + cur.vy * cur.vy);
        if (speed <= frictionStep) {
          cur.vx = 0;
          cur.vy = 0;
          speed = 0;
        } else {
          var frictionScale = (speed - frictionStep) / speed;
          cur.vx *= frictionScale;
          cur.vy *= frictionScale;
          speed *= frictionScale;
        }

        if (speed > MAX_SPEED) {
          var speedScale = MAX_SPEED / speed;
          cur.vx *= speedScale;
          cur.vy *= speedScale;
        }

        cur.x += cur.vx * dt;
        cur.y += cur.vy * dt;

        var minX = cur.radius;
        var maxX = Math.max(cur.radius, window.innerWidth - cur.radius);
        var minY = cur.radius;
        var maxY = Math.max(cur.radius, window.innerHeight - cur.radius);

        if (cur.x < minX) {
          cur.x = minX;
          cur.vx = Math.abs(cur.vx) * RESTITUTION;
        } else if (cur.x > maxX) {
          cur.x = maxX;
          cur.vx = -Math.abs(cur.vx) * RESTITUTION;
        }

        if (cur.y < minY) {
          cur.y = minY;
          cur.vy = Math.abs(cur.vy) * RESTITUTION;
        } else if (cur.y > maxY) {
          cur.y = maxY;
          cur.vy = -Math.abs(cur.vy) * RESTITUTION;
        }
      }

      resolveCollisions(true);

      for (i = 0; i < count; i++) {
        var resolved = bubbles[i];
        if (resolved.vx !== 0 || resolved.vy !== 0) {
          anyMoving = true;
        }
        renderBubble(resolved);
      }

      if (!anyMoving) {
        saveState();
        lastSaveTime = now;
      } else if (now - lastSaveTime >= SAVE_INTERVAL_MS) {
        saveState();
        lastSaveTime = now;
      }

      if (!anyActive && !anyMoving) {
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
      ensureLoop();
    }

    function onMouseLeave() {
      pointerActive = false;
    }

    function onResize() {
      for (var i = 0; i < bubbles.length; i++) {
        clampBubble(bubbles[i]);
      }
      resolveCollisions(false);
      renderAllBubbles();
      saveState();
    }

    function onPageShow(event) {
      if (!event.persisted) return;
      var saved = loadSavedState(true);
      if (saved === null) return;
      syncBubblesFromList(saved);
    }

    function syncDesktopMode(matches) {
      isDesktop = Boolean(matches);
      if (isDesktop) {
        document.addEventListener("mousemove", onMouseMove);
        document.addEventListener("mouseleave", onMouseLeave);
      } else {
        pointerActive = false;
        document.removeEventListener("mousemove", onMouseMove);
        document.removeEventListener("mouseleave", onMouseLeave);
      }
    }

    var initial = loadSavedState(false);
    if (initial !== null) {
      syncBubblesFromList(initial);
    } else {
      var startX = isDesktop
        ? window.innerWidth * 0.72
        : window.innerWidth - 32;
      var startY = isDesktop
        ? window.innerHeight * 0.35
        : window.innerHeight - 36;
      createBubble(startX, startY, 0, 0, 0);
      saveState();
    }

    syncDesktopMode(isDesktop);

    if (desktopQuery) {
      var onQueryChange = function (event) {
        syncDesktopMode(event.matches);
        if (bubbles.length > 1) {
          ensureLoop();
        }
      };
      if (desktopQuery.addEventListener) {
        desktopQuery.addEventListener("change", onQueryChange);
      } else if (desktopQuery.addListener) {
        desktopQuery.addListener(onQueryChange);
      }
    }

    window.addEventListener("resize", onResize);
    window.addEventListener("pagehide", saveState);
    window.addEventListener("beforeunload", saveState);
    window.addEventListener("pageshow", onPageShow);

    if (bubbles.length > 1) {
      ensureLoop();
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    var yearEl = document.getElementById("year");
    if (yearEl) {
      yearEl.textContent = String(new Date().getFullYear());
    }

    initBubbles();
  });
})();
