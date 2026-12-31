document.addEventListener("DOMContentLoaded", function () {
  var canvas = document.getElementById("clockCanvas");
  if (!canvas || !canvas.getContext) return;

  var ctx = canvas.getContext("2d");
  var centerX = canvas.width / 2;
  var centerY = canvas.height / 2;

  var clockRadius = 240;
  var hourNumbers = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

  var hourHandLength = 120;
  var minuteHandLength = 170;
  var secondHandLength = 200;

  // Describe the visitor's resolved time zone for screen readers.
  try {
    var timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (timeZone) {
      canvas.setAttribute("aria-label", "Analog clock showing local time (" + timeZone + ")");
    }
  } catch (_err) {
    // Keep the default aria-label from HTML if Intl is unavailable.
  }

  function drawClock() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Date getters use the visitor's local time zone automatically.
    var now = new Date();
    var hours = now.getHours() % 12;
    var minutes = now.getMinutes();
    var seconds = now.getSeconds();

    ctx.beginPath();
    ctx.arc(centerX, centerY, clockRadius, 0, 2 * Math.PI);
    ctx.fillStyle = "yellow";
    ctx.fill();
    ctx.lineWidth = 20;
    ctx.strokeStyle = "orange";
    ctx.stroke();

    drawHourMarkers();
    drawHourHand(hours, minutes);
    drawMinuteHand(minutes, seconds);

    ctx.beginPath();
    ctx.arc(centerX, centerY, 12, 0, 2 * Math.PI);
    ctx.fillStyle = "blue";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(centerX, centerY, 5, 0, 2 * Math.PI);
    ctx.fillStyle = "red";
    ctx.fill();
    drawSecondHand(seconds);
  }

  function drawHourMarkers() {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "black";
    ctx.font = "32px Arial";

    hourNumbers.forEach(function (num, i) {
      var angle = (i * Math.PI / 6) - Math.PI / 2;
      var x = centerX + (clockRadius - 40) * Math.cos(angle);
      var y = centerY + (clockRadius - 40) * Math.sin(angle);

      ctx.fillText(num, x, y);

      var outerX1 = centerX + (clockRadius - 10) * Math.cos(angle);
      var outerY1 = centerY + (clockRadius - 10) * Math.sin(angle);
      var outerX2 = centerX + (clockRadius + 10) * Math.cos(angle);
      var outerY2 = centerY + (clockRadius + 10) * Math.sin(angle);

      ctx.beginPath();
      ctx.moveTo(outerX1, outerY1);
      ctx.lineTo(outerX2, outerY2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = "brown";
      ctx.stroke();
    });
  }

  function drawHourHand(hours, minutes) {
    var angle = (hours * Math.PI / 6) + (minutes * Math.PI / (6 * 60)) - Math.PI / 2;
    var x = centerX + hourHandLength * Math.cos(angle);
    var y = centerY + hourHandLength * Math.sin(angle);

    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(x, y);
    ctx.lineWidth = 12;
    ctx.strokeStyle = "black";
    ctx.stroke();
  }

  function drawMinuteHand(minutes, seconds) {
    var angle = (minutes * Math.PI / 30) + (seconds * Math.PI / (30 * 60)) - Math.PI / 2;
    var x = centerX + minuteHandLength * Math.cos(angle);
    var y = centerY + minuteHandLength * Math.sin(angle);

    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(x, y);
    ctx.lineWidth = 8;
    ctx.strokeStyle = "purple";
    ctx.stroke();
  }

  function drawSecondHand(seconds) {
    var angle = (seconds * Math.PI / 30) - Math.PI / 2;
    var x = centerX + secondHandLength * Math.cos(angle);
    var y = centerY + secondHandLength * Math.sin(angle);

    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(x, y);
    ctx.lineWidth = 5;
    ctx.strokeStyle = "red";
    ctx.stroke();
  }

  setInterval(drawClock, 1000);
  drawClock();
});
