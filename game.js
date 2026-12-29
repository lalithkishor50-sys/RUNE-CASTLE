(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const startButton = document.getElementById("startButton");
  const statusText = document.getElementById("statusText");

  let width = 0;
  let height = 0;
  let dpr = 1;
  let particles = [];
  let time = 0;
  let lastTimestamp = 0;
  const MAX_DT = 0.05; // Clamp delta time to 50ms to avoid large jumps on tab switch

  function resizeCanvas() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    initParticles();
  }

  function initParticles() {
    const count = Math.max(24, Math.min(70, Math.floor((width * height) / 22000)));
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: 1 + Math.random() * 2.2,
      speedY: 12 + Math.random() * 26, // pixels per second
      drift: (Math.random() - 0.5) * 16, // pixels per second
      phase: Math.random() * Math.PI * 2,
    }));
  }

  function update(dt) {
    time += dt;

    for (const p of particles) {
      p.y -= p.speedY * dt;
      p.x += (p.drift + Math.sin(time + p.phase) * 9) * dt;

      if (p.y < -10) {
        p.y = height + 10;
        p.x = Math.random() * width;
      }
      if (p.x < -10) p.x = width + 10;
      if (p.x > width + 10) p.x = -10;
    }
  }

  function drawSky() {
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, "#0b0f1c");
    gradient.addColorStop(0.55, "#151d36");
    gradient.addColorStop(1, "#0d111d");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    // Subtle moon glow
    const moonX = width * 0.5;
    const moonY = height * 0.28;
    const moonRadius = Math.min(width, height) * 0.18;
    const moonGlow = ctx.createRadialGradient(
      moonX,
      moonY,
      moonRadius * 0.1,
      moonX,
      moonY,
      moonRadius * 2.2
    );
    moonGlow.addColorStop(0, "rgba(100, 210, 255, 0.18)");
    moonGlow.addColorStop(0.5, "rgba(229, 184, 105, 0.06)");
    moonGlow.addColorStop(1, "rgba(11, 15, 28, 0)");
    ctx.fillStyle = moonGlow;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonRadius * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCastleSilhouette() {
    const baseY = height;
    const centerX = width * 0.5;
    const scale = Math.min(width / 900, height / 620, 1.3);

    ctx.save();
    ctx.translate(centerX, baseY);
    ctx.scale(scale, scale);

    ctx.fillStyle = "#090c14";

    // Outer ground hill
    ctx.beginPath();
    ctx.moveTo(-520, 0);
    ctx.quadraticCurveTo(0, -140, 520, 0);
    ctx.closePath();
    ctx.fill();

    // Main keep
    ctx.fillRect(-110, -250, 220, 250);

    // Left and right towers
    ctx.fillRect(-190, -210, 72, 210);
    ctx.fillRect(118, -210, 72, 210);

    // Far outer turrets
    ctx.fillRect(-248, -150, 48, 150);
    ctx.fillRect(200, -150, 48, 150);

    // Battlements on main keep
    for (let x = -110; x <= 92; x += 28) {
      ctx.fillRect(x, -268, 18, 18);
    }

    // Tower spires
    ctx.beginPath();
    ctx.moveTo(-196, -210);
    ctx.lineTo(-154, -290);
    ctx.lineTo(-112, -210);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(112, -210);
    ctx.lineTo(154, -290);
    ctx.lineTo(196, -210);
    ctx.closePath();
    ctx.fill();

    // Glowing rune windows
    const pulse = 0.55 + Math.sin(time * 2) * 0.2;
    ctx.fillStyle = `rgba(100, 210, 255, ${pulse})`;
    ctx.fillRect(-12, -205, 24, 38);
    ctx.fillRect(-162, -165, 16, 26);
    ctx.fillRect(146, -165, 16, 26);

    ctx.restore();
  }

  function drawParticles() {
    for (const p of particles) {
      const alpha = 0.25 + (Math.sin(time * 1.8 + p.phase) + 1) * 0.3;
      ctx.fillStyle = `rgba(100, 210, 255, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function render() {
    ctx.clearRect(0, 0, width, height);
    drawSky();
    drawParticles();
    drawCastleSilhouette();
  }

  function loop(timestamp) {
    if (lastTimestamp === 0) {
      lastTimestamp = timestamp;
    }
    const dt = Math.min((timestamp - lastTimestamp) / 1000, MAX_DT);
    lastTimestamp = timestamp;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  startButton.addEventListener("click", () => {
    statusText.textContent = "Title screen ready — gameplay systems not yet implemented.";
  });

  window.addEventListener("resize", resizeCanvas);

  resizeCanvas();
  requestAnimationFrame(loop);
})();
