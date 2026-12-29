(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const GameState = Object.freeze({
    TITLE: "TITLE",
    LEVEL_SELECT: "LEVEL_SELECT",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    LEVEL_COMPLETE: "LEVEL_COMPLETE",
    GAME_OVER: "GAME_OVER",
    VICTORY: "VICTORY",
  });

  const GateState = Object.freeze({
    LOCKED: "LOCKED",
    UNLOCKING: "UNLOCKING",
    OPENING: "OPENING",
    OPEN: "OPEN",
  });

  const RUNE_SYMBOLS = Object.freeze(["diamond", "staff", "chevron", "trident", "spiral"]);
  const DEFAULT_ORIENTATIONS = Object.freeze([0, 90, 180, 270]);

  const LEVELS = Object.freeze([
    {
      id: 1,
      name: "Outer Courtyard",
      runes: [
        { symbol: "diamond", currentOrientation: 270, targetOrientation: 0, allowedOrientations: [0, 90, 180, 270], locked: false },
        { symbol: "staff", currentOrientation: 180, targetOrientation: 0, allowedOrientations: [0, 90, 180, 270], locked: false },
        { symbol: "chevron", currentOrientation: 0, targetOrientation: 0, allowedOrientations: [0, 90, 180, 270], locked: true },
        { symbol: "trident", currentOrientation: 270, targetOrientation: 0, allowedOrientations: [0, 90, 180, 270], locked: false },
      ],
    },
    {
      id: 2,
      name: "Rune Library",
      maxCharges: 14,
      runes: [
        { symbol: "staff", currentOrientation: 180, targetOrientation: 0, allowedOrientations: [0, 90, 180, 270], locked: false },
        { symbol: "spiral", currentOrientation: 270, targetOrientation: 90, allowedOrientations: [0, 90, 180, 270], locked: false },
        { symbol: "diamond", currentOrientation: 90, targetOrientation: 0, allowedOrientations: [0, 180], locked: false },
        { symbol: "chevron", currentOrientation: 180, targetOrientation: 0, allowedOrientations: [0, 90, 180, 270], locked: false },
        { symbol: "trident", currentOrientation: 180, targetOrientation: 0, allowedOrientations: [0, 90, 180, 270], locked: true },
        { symbol: "diamond", currentOrientation: 90, targetOrientation: 180, allowedOrientations: [0, 90, 180, 270], locked: false },
      ],
      switches: [
        { id: "lvl2-switch-1", label: "Unseal Trident", targetRuneId: "lvl2-rune-5", gateRequired: false, active: false },
        { id: "lvl2-switch-2", label: "Bridge Conduit", targetRuneId: null, gateRequired: true, active: false },
      ],
    },
    {
      id: 3,
      name: "Sanctum Keep",
      runes: [
        { symbol: "trident", currentOrientation: 90, targetOrientation: 0, allowedOrientations: [0, 90, 180, 270], locked: false },
        { symbol: "chevron", currentOrientation: 270, targetOrientation: 90, allowedOrientations: [0, 90, 180, 270], locked: false },
        { symbol: "spiral", currentOrientation: 180, targetOrientation: 0, allowedOrientations: [0, 90, 180, 270], locked: false },
        { symbol: "diamond", currentOrientation: 0, targetOrientation: 0, allowedOrientations: [0, 90, 180, 270], locked: true },
        { symbol: "staff", currentOrientation: 90, targetOrientation: 180, allowedOrientations: [0, 90, 180, 270], locked: false },
        { symbol: "chevron", currentOrientation: 180, targetOrientation: 0, allowedOrientations: [0, 90, 180, 270], locked: false },
      ],
    },
  ]);

  // Reusable rune stone data factory (kept separate from rendering)
  function createRuneStone({
    id,
    x = 0,
    y = 0,
    width = 100,
    height = 100,
    symbol = "diamond",
    currentOrientation = 0,
    targetOrientation = 0,
    allowedOrientations = DEFAULT_ORIENTATIONS,
    locked = false,
  }) {
    return {
      id,
      x,
      y,
      w: width,
      h: height,
      cx: x + width * 0.5,
      cy: y + height * 0.45,
      symbol: RUNE_SYMBOLS.includes(symbol) ? symbol : "diamond",
      currentOrientation,
      displayAngle: currentOrientation,
      targetOrientation,
      allowedOrientations: [...allowedOrientations],
      locked: Boolean(locked),
    };
  }

  function getNextValidOrientation(stone) {
    if (!stone || stone.locked || stone.allowedOrientations.length === 0) return null;
    const idx = stone.allowedOrientations.indexOf(stone.currentOrientation);
    const nextIdx = idx === -1 ? 0 : (idx + 1) % stone.allowedOrientations.length;
    return stone.allowedOrientations[nextIdx];
  }

  function getShortestPositiveStep(fromDeg, toDeg) {
    const delta = ((toDeg - fromDeg) % 360 + 360) % 360;
    return delta === 0 ? 90 : delta;
  }

  function normalizeAngle(deg) {
    return ((deg % 360) + 360) % 360;
  }

  function isRuneAligned(stone) {
    return normalizeAngle(stone.currentOrientation) === normalizeAngle(stone.targetOrientation);
  }

  // Reusable interactive switch data factory & pure logic (separate from rendering)
  function createLevelSwitch({ id, label = "Seal Switch", targetRuneId = null, gateRequired = false, active = false }) {
    return {
      id,
      label,
      targetRuneId,
      gateRequired: Boolean(gateRequired),
      active: Boolean(active),
      x: 0,
      y: 0,
      w: 164,
      h: 34,
    };
  }

  function toggleSwitchState(sw, stones) {
    if (!sw) return false;
    sw.active = !sw.active;
    if (sw.targetRuneId) {
      const target = stones.find((s) => s.id === sw.targetRuneId);
      if (target) {
        target.locked = !sw.active;
      }
    }
    return sw.active;
  }

  // Combined validation of rune orientations + environmental switch dependencies (data only)
  function validateLevelConditions(stones, switches = []) {
    const runeResult = validatePuzzleArrangement(stones);
    const pendingSwitchIds = switches
      .filter((sw) => sw.gateRequired && !sw.active)
      .map((sw) => sw.id);
    const requiredSwitchesMet = pendingSwitchIds.length === 0;

    return {
      ...runeResult,
      requiredSwitchesMet,
      pendingSwitchIds,
      isSolved: runeResult.isSolved && requiredSwitchesMet,
    };
  }

  // Puzzle rule validation using pure game data (never sprite/displayAngle appearance)
  function validatePuzzleArrangement(stones) {
    const misalignedIds = [];
    let alignedCount = 0;

    for (const stone of stones) {
      if (isRuneAligned(stone)) {
        alignedCount += 1;
      } else {
        misalignedIds.push(stone.id);
      }
    }

    return {
      total: stones.length,
      alignedCount,
      misalignedIds,
      isSolved: stones.length > 0 && misalignedIds.length === 0,
    };
  }

  const PALETTE = {
    skyTop: "#090d1a",
    skyMid: "#131c36",
    skyHorizon: "#232f4f",
    moonCore: "#f5e6c8",
    moonHalo: "rgba(130, 198, 255, 0.22)",
    mountainFar: "#121a30",
    mountainNear: "#0f1526",
    mist: "rgba(120, 155, 210, 0.12)",
    stoneDark: "#161b29",
    stoneMid: "#242c40",
    stoneLight: "#36415c",
    stoneEdge: "#4c5b7d",
    platformTop: "#2c354b",
    platformFace: "#1a2030",
  };

  // UI references
  const hud = document.getElementById("hud");
  const hudLevel = document.getElementById("hudLevel");
  const hudTimer = document.getElementById("hudTimer");
  const hudMoves = document.getElementById("hudMoves");
  const hudCharges = document.getElementById("hudCharges");
  const hudSelection = document.getElementById("hudSelection");
  const hudScore = document.getElementById("hudScore");
  const controlHint = document.getElementById("controlHint");
  const pauseButton = document.getElementById("pauseButton");
  const soundToggleButton = document.getElementById("soundToggleButton");
  const replayTutorialButton = document.getElementById("replayTutorialButton");
  const tutorialPanel = document.getElementById("tutorialPanel");
  const dismissTutorialButton = document.getElementById("dismissTutorialButton");
  const dismissTutorialConfirm = document.getElementById("dismissTutorialConfirm");
  const replayTutorialConfirm = document.getElementById("replayTutorialConfirm");
  const startButton = document.getElementById("startButton");
  const openLevelSelectButton = document.getElementById("openLevelSelectButton");
  const resumeButton = document.getElementById("resumeButton");
  const restartLevelButton = document.getElementById("restartLevelButton");
  const nextLevelButton = document.getElementById("nextLevelButton");
  const retryButton = document.getElementById("retryButton");
  const pausedLevelText = document.getElementById("pausedLevelText");
  const levelCompleteText = document.getElementById("levelCompleteText");
  const levelCompleteScore = document.getElementById("levelCompleteScore");
  const victoryScore = document.getElementById("victoryScore");
  const gameOverText = document.getElementById("gameOverText");

  const screens = {
    [GameState.TITLE]: document.getElementById("titleScreen"),
    [GameState.LEVEL_SELECT]: document.getElementById("levelSelectScreen"),
    [GameState.PAUSED]: document.getElementById("pausedScreen"),
    [GameState.LEVEL_COMPLETE]: document.getElementById("levelCompleteScreen"),
    [GameState.GAME_OVER]: document.getElementById("gameOverScreen"),
    [GameState.VICTORY]: document.getElementById("victoryScreen"),
  };

  let currentState = GameState.TITLE;
  let currentLevel = 1;
  let totalScore = 0;
  let levelMoves = 0;
  let levelElapsedSeconds = 0;
  let lastLevelReward = 0;
  let lastLevelRating = "";
  let levelScoreAwarded = false;
  let hintUsedThisLevel = false;
  let maxCharges = null;
  let remainingCharges = null;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let time = 0;
  let lastTimestamp = 0;
  let rafId = null;
  let isLoopRunning = false;
  const MAX_DT = 0.05;

  let stars = [];
  let clouds = [];
  let particles = [];
  let runeSlots = [];
  let levelSwitches = [];
  let hoveredSwitchIndex = -1;
  let focusedSlotIndex = 0;
  let hoveredSlotIndex = -1;
  let selectedSlotIndex = -1;
  let pointerPos = { x: -999, y: -999, active: false };
  let selectFlashTimer = 0;
  let activeRotation = null;
  const ROTATION_DURATION = 0.22; // seconds for smooth 90-degree turn

  let gateState = GateState.LOCKED;
  let gateTimer = 0;
  let gateOpenProgress = 0; // 0 = closed, 1 = fully open
  let tutorialDismissed = false;
  let tutorialVisible = false;
  let transitionFade = 0; // 0 = clear, 1 = dark fade on state switch
  let pulseEffects = [];
  let gateParticles = [];

  function spawnPulse(x, y, color = "#6cf2cc", maxR = 46) {
    pulseEffects.push({ x, y, r: 8, maxR, alpha: 0.75, color });
  }

  function spawnGateBurst(count = 18) {
    const centerX = width * 0.5;
    const baseY = height * 0.83;
    const scale = Math.min(width / 960, height / 640, 1.25);
    const gx = centerX;
    const gy = baseY - 64 * scale;

    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * Math.random();
      const speed = 28 + Math.random() * 58;
      gateParticles.push({
        x: gx + (Math.random() - 0.5) * 32 * scale,
        y: gy + (Math.random() - 0.5) * 20 * scale,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 18,
        r: 1.5 + Math.random() * 2.2,
        life: 0,
        maxLife: 0.7 + Math.random() * 0.55,
        color: i % 2 === 0 ? "#6cf2cc" : "#ffd98a",
      });
    }
  }

  // Optional procedural Web Audio sound system (respects autoplay & works muted)
  let soundEnabled = true;
  let audioCtx = null;

  function ensureAudioContext() {
    if (!soundEnabled) return null;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      if (!audioCtx) {
        audioCtx = new AudioContextClass();
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function playTone(freq, duration, type = "sine", volume = 0.08, delay = 0, endFreq = null) {
    if (!soundEnabled) return;
    const ctxAudio = ensureAudioContext();
    if (!ctxAudio) return;

    try {
      const now = ctxAudio.currentTime + delay;
      const osc = ctxAudio.createOscillator();
      const gain = ctxAudio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctxAudio.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore audio errors so gameplay never breaks
    }
  }

  function playSound(effect) {
    if (!soundEnabled) return;
    switch (effect) {
      case "select":
        playTone(520, 0.08, "sine", 0.05);
        break;
      case "rotate":
        playTone(220, 0.14, "triangle", 0.07, 0, 140);
        break;
      case "aligned":
        playTone(587.33, 0.18, "sine", 0.07, 0);
        playTone(880, 0.24, "sine", 0.06, 0.07);
        break;
      case "invalid":
        playTone(130, 0.16, "sawtooth", 0.05, 0, 95);
        break;
      case "gateOpen":
        playTone(220, 0.55, "triangle", 0.07, 0, 330);
        playTone(440, 0.65, "sine", 0.06, 0.12, 660);
        break;
      case "win":
        playTone(523.25, 0.22, "sine", 0.07, 0);
        playTone(659.25, 0.22, "sine", 0.07, 0.1);
        playTone(783.99, 0.36, "sine", 0.08, 0.2);
        break;
      case "close":
        playTone(320, 0.24, "triangle", 0.06, 0, 180);
        break;
      default:
        break;
    }
  }

  function toggleSound() {
    soundEnabled = !soundEnabled;
    if (soundToggleButton) {
      soundToggleButton.textContent = soundEnabled ? "Sound: On" : "Sound: Off";
      soundToggleButton.setAttribute("aria-pressed", String(soundEnabled));
    }
    if (soundEnabled) {
      ensureAudioContext();
      playSound("select");
    }
  }

  function getLevelMeta(levelId) {
    return LEVELS.find((lvl) => lvl.id === levelId) || LEVELS[0];
  }

  function buildRuneStonesForLevel(levelId) {
    const meta = getLevelMeta(levelId);
    runeSlots = meta.runes.map((def, idx) =>
      createRuneStone({
        id: `lvl${meta.id}-rune-${idx + 1}`,
        symbol: def.symbol,
        currentOrientation: def.currentOrientation,
        targetOrientation: def.targetOrientation,
        allowedOrientations: def.allowedOrientations,
        locked: def.locked,
      })
    );
    levelSwitches = (meta.switches || []).map((sw) => createLevelSwitch(sw));
    hoveredSwitchIndex = -1;
    focusedSlotIndex = 0;
    selectedSlotIndex = -1;
    hoveredSlotIndex = -1;
    activeRotation = null;
    layoutRuneStones();
  }

  function layoutRuneStones() {
    if (runeSlots.length === 0) return;
    const platH = Math.max(84, Math.min(132, height * 0.17));
    const platTopY = height - platH;
    const platW = Math.min(width * 0.92, 1080);
    const platX = (width - platW) * 0.5;
    const innerX = platX + 12;
    const innerY = platTopY + 18;
    const innerH = platH - 18;
    const blockW = (platW - 24) / runeSlots.length;

    runeSlots.forEach((stone, i) => {
      stone.x = innerX + i * blockW;
      stone.y = innerY;
      stone.w = blockW;
      stone.h = innerH;
      stone.cx = stone.x + blockW * 0.5;
      stone.cy = stone.y + innerH * 0.48;
    });

    // Position level switches cleanly above the rune platform
    levelSwitches.forEach((sw, i) => {
      sw.w = 176;
      sw.h = 34;
      const totalW = levelSwitches.length * sw.w + (levelSwitches.length - 1) * 16;
      sw.x = (width - totalW) * 0.5 + i * (sw.w + 16);
      sw.y = platTopY - 48;
    });
  }

  function formatElapsedTime(seconds) {
    const whole = Math.max(0, Math.floor(seconds));
    const mins = String(Math.floor(whole / 60)).padStart(2, "0");
    const secs = String(whole % 60).padStart(2, "0");
    return `${mins}:${secs}`;
  }

  function updateHudSelection() {
    if (!hudSelection) return;
    const stone = runeSlots[focusedSlotIndex];
    if (!stone) return;
    const result = validatePuzzleArrangement(runeSlots);
    const remaining = result.total - result.alignedCount;
    const stateLabel = stone.locked
      ? "Locked"
      : isRuneAligned(stone)
        ? "Aligned"
        : "Misaligned";
    hudSelection.textContent = `${remaining} Left • ${stone.id} (${stateLabel})`;
    if (hudMoves) {
      hudMoves.textContent = `Moves: ${levelMoves}`;
    }
    if (hudCharges) {
      if (maxCharges !== null && remainingCharges !== null) {
        hudCharges.classList.remove("hidden");
        hudCharges.textContent = `Charges: ${remainingCharges}/${maxCharges}`;
      } else {
        hudCharges.classList.add("hidden");
      }
    }
    if (hudTimer) {
      hudTimer.textContent = formatElapsedTime(levelElapsedSeconds);
    }
  }

  function setState(nextState) {
    if (!Object.values(GameState).includes(nextState)) return;
    currentState = nextState;

    // Hide all overlays
    Object.values(screens).forEach((el) => el.classList.add("hidden"));

    // Show overlay matching the new state
    if (screens[nextState]) {
      screens[nextState].classList.remove("hidden");
    }

    // HUD and control hints are only shown during active play
    const isPlaying = nextState === GameState.PLAYING;
    hud.classList.toggle("hidden", !isPlaying);
    controlHint.classList.toggle("hidden", !isPlaying);
    if (tutorialPanel) {
      tutorialPanel.classList.toggle("hidden", !(isPlaying && tutorialVisible));
    }

    const meta = getLevelMeta(currentLevel);
    hudLevel.textContent = `Level ${meta.id}: ${meta.name}`;
    pausedLevelText.textContent = `Level ${meta.id} — ${meta.name}`;
    levelCompleteText.textContent = `Cleared Level ${meta.id}: ${meta.name} in ${levelMoves} move${levelMoves === 1 ? "" : "s"}.`;
    if (levelCompleteScore) {
      levelCompleteScore.textContent = `${lastLevelRating} • +${lastLevelReward} pts • Total Score: ${totalScore}`;
    }
    if (victoryScore) {
      victoryScore.textContent = `${lastLevelRating} • Final Total Score: ${totalScore}`;
    }
    if (nextLevelButton) {
      const nextLvl = currentLevel + 1;
      nextLevelButton.textContent = nextLvl <= LEVELS.length ? `Continue to Level ${nextLvl}` : "Victory";
    }
    if (hudScore) {
      hudScore.textContent = `Score: ${totalScore}`;
    }
    updateHudSelection();

    // Reset timestamp so resuming never causes a large delta jump
    lastTimestamp = 0;
    transitionFade = 0.35;
    ensureLoopRunning();
  }

  function showTutorial() {
    tutorialVisible = true;
    hintUsedThisLevel = true;
    if (tutorialPanel && currentState === GameState.PLAYING) {
      tutorialPanel.classList.remove("hidden");
    }
  }

  function dismissTutorial() {
    tutorialDismissed = true;
    tutorialVisible = false;
    if (tutorialPanel) {
      tutorialPanel.classList.add("hidden");
    }
  }

  function computeLevelPerformance() {
    const base = 500;
    const timeBonus = Math.max(0, 300 - Math.floor(levelElapsedSeconds) * 4);
    const resourceBonus =
      remainingCharges !== null
        ? remainingCharges * 40
        : Math.max(0, 200 - levelMoves * 20);
    const hintPenalty = hintUsedThisLevel ? -50 : 0;
    const reward = Math.max(100, base + timeBonus + resourceBonus + hintPenalty);
    const rating =
      reward >= 850 ? "★★★ Master" : reward >= 650 ? "★★ Adept" : "★ Initiate";
    return { reward, rating };
  }

  function startLevel(levelId) {
    currentLevel = Math.max(1, Math.min(LEVELS.length, levelId));
    const meta = getLevelMeta(currentLevel);
    maxCharges = typeof meta.maxCharges === "number" ? meta.maxCharges : null;
    remainingCharges = maxCharges;
    gateState = GateState.LOCKED;
    gateTimer = 0;
    gateOpenProgress = 0;
    levelMoves = 0;
    levelElapsedSeconds = 0;
    lastLevelReward = 0;
    lastLevelRating = "";
    levelScoreAwarded = false;
    hintUsedThisLevel = false;
    pulseEffects = [];
    gateParticles = [];
    tutorialVisible = currentLevel === 1 && !tutorialDismissed;
    buildRuneStonesForLevel(currentLevel);
    setState(GameState.PLAYING);
  }

  function restartCurrentLevel() {
    if (levelScoreAwarded && lastLevelReward > 0) {
      totalScore = Math.max(0, totalScore - lastLevelReward);
    }
    startLevel(currentLevel);
  }

  function completeCurrentLevel() {
    if (!levelScoreAwarded) {
      const { reward, rating } = computeLevelPerformance();
      lastLevelReward = reward;
      lastLevelRating = rating;
      totalScore += reward;
      levelScoreAwarded = true;
    }
    playSound("win");
    if (currentLevel >= LEVELS.length) {
      setState(GameState.VICTORY);
    } else {
      setState(GameState.LEVEL_COMPLETE);
    }
  }

  function resizeCanvas() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    initSceneObjects();
    layoutRuneStones();
  }

  function initSceneObjects() {
    const starCount = Math.max(40, Math.min(120, Math.floor((width * height) / 14000)));
    stars = Array.from({ length: starCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height * 0.62,
      r: 0.7 + Math.random() * 1.4,
      twinkleSpeed: 1 + Math.random() * 2.5,
      phase: Math.random() * Math.PI * 2,
    }));

    clouds = Array.from({ length: 6 }, (_, i) => ({
      x: (i / 6) * width + Math.random() * 120,
      y: height * (0.14 + Math.random() * 0.24),
      w: 160 + Math.random() * 180,
      h: 26 + Math.random() * 24,
      speed: 6 + Math.random() * 8,
      alpha: 0.06 + Math.random() * 0.06,
    }));

    const particleCount = Math.max(28, Math.min(72, Math.floor((width * height) / 20000)));
    particles = Array.from({ length: particleCount }, () => {
      const isRuneMote = Math.random() > 0.3;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r: isRuneMote ? 1.2 + Math.random() * 2.2 : 0.8 + Math.random() * 1.6,
        speedY: isRuneMote ? 16 + Math.random() * 28 : 6 + Math.random() * 12,
        drift: (Math.random() - 0.5) * 18,
        phase: Math.random() * Math.PI * 2,
        kind: isRuneMote ? "rune" : "ember",
      };
    });
  }

  function update(dt) {
    // Pause background simulation when in PAUSED state
    if (currentState === GameState.PAUSED) return;

    time += dt;
    if (currentState === GameState.PLAYING && gateState === GateState.LOCKED) {
      levelElapsedSeconds += dt;
      if (hudTimer) {
        hudTimer.textContent = formatElapsedTime(levelElapsedSeconds);
      }
    }
    if (selectFlashTimer > 0) {
      selectFlashTimer = Math.max(0, selectFlashTimer - dt);
    }
    if (transitionFade > 0) {
      transitionFade = Math.max(0, transitionFade - dt * 1.4);
    }

    // Update activation pulse rings
    for (let i = pulseEffects.length - 1; i >= 0; i--) {
      const fx = pulseEffects[i];
      fx.r += 110 * dt;
      fx.alpha = Math.max(0, fx.alpha - dt * 1.6);
      if (fx.alpha <= 0 || fx.r >= fx.maxR) {
        pulseEffects.splice(i, 1);
      }
    }

    // Update gate burst particles
    for (let i = gateParticles.length - 1; i >= 0; i--) {
      const gp = gateParticles[i];
      gp.life += dt;
      gp.x += gp.vx * dt;
      gp.y += gp.vy * dt;
      if (gp.life >= gp.maxLife) {
        gateParticles.splice(i, 1);
      }
    }

    // Smoothly animate active rune rotation and snap to exact valid orientation
    if (activeRotation) {
      activeRotation.elapsed += dt;
      const t = Math.min(activeRotation.elapsed / activeRotation.duration, 1);
      const eased = 1 - Math.pow(1 - t, 3); // ease-out cubic
      const stone = runeSlots[activeRotation.index];
      if (stone) {
        stone.displayAngle =
          activeRotation.startAngle + (activeRotation.endAngle - activeRotation.startAngle) * eased;
      }
      if (t >= 1) {
        if (stone) {
          stone.currentOrientation = activeRotation.targetOrientation;
          stone.displayAngle = activeRotation.targetOrientation;
          if (isRuneAligned(stone)) {
            playSound("aligned");
            spawnPulse(stone.cx, stone.cy, "#6cf2cc", Math.min(stone.w, stone.h) * 0.65);
          } else {
            spawnPulse(stone.cx, stone.cy, "#e5b869", Math.min(stone.w, stone.h) * 0.45);
          }
        }
        activeRotation = null;
        updateHudSelection();

        const validation = validateLevelConditions(runeSlots, levelSwitches);
        if (validation.isSolved && currentState === GameState.PLAYING && gateState === GateState.LOCKED) {
          gateState = GateState.UNLOCKING;
          gateTimer = 0;
          gateOpenProgress = 0;
          spawnGateBurst(22);
          playSound("gateOpen");
          updateHudSelection();
        } else if (
          remainingCharges !== null &&
          remainingCharges <= 0 &&
          currentState === GameState.PLAYING &&
          gateState === GateState.LOCKED
        ) {
          playSound("close");
          if (gameOverText) {
            gameOverText.textContent = "Out of rune energy charges. Try again!";
          }
          setState(GameState.GAME_OVER);
        }
      }
    }

    // Gate state machine animation: LOCKED -> UNLOCKING -> OPENING -> OPEN
    if (currentState === GameState.PLAYING) {
      if (gateState === GateState.UNLOCKING) {
        gateTimer += dt;
        if (gateTimer >= 0.55) {
          gateState = GateState.OPENING;
          gateTimer = 0;
        }
      } else if (gateState === GateState.OPENING) {
        gateTimer += dt;
        const p = Math.min(gateTimer / 1.05, 1);
        gateOpenProgress = 1 - Math.pow(1 - p, 2);
        if (p >= 1) {
          gateState = GateState.OPEN;
          gateTimer = 0;
        }
      } else if (gateState === GateState.OPEN) {
        gateTimer += dt;
        if (gateTimer >= 0.45) {
          gateTimer = 0;
          completeCurrentLevel();
        }
      }
    }

    for (const c of clouds) {
      c.x += c.speed * dt;
      if (c.x - c.w > width + 40) {
        c.x = -c.w - 40;
      }
    }

    for (const p of particles) {
      p.y -= p.speedY * dt;
      p.x += (p.drift + Math.sin(time * 1.1 + p.phase) * 10) * dt;

      if (p.y < -12) {
        p.y = height + 10;
        p.x = Math.random() * width;
      }
      if (p.x < -12) p.x = width + 12;
      if (p.x > width + 12) p.x = -12;
    }
  }

  function drawSky() {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(0.5, PALETTE.skyMid);
    grad.addColorStop(0.82, PALETTE.skyHorizon);
    grad.addColorStop(1, "#0d1220");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    for (const s of stars) {
      const a = 0.25 + (Math.sin(time * s.twinkleSpeed + s.phase) + 1) * 0.35;
      ctx.fillStyle = `rgba(235, 244, 255, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const moonX = width * 0.5;
    const moonY = height * 0.24;
    const moonR = Math.max(28, Math.min(width, height) * 0.065);

    const halo = ctx.createRadialGradient(moonX, moonY, moonR * 0.5, moonX, moonY, moonR * 5.2);
    halo.addColorStop(0, PALETTE.moonHalo);
    halo.addColorStop(0.45, "rgba(229, 184, 105, 0.08)");
    halo.addColorStop(1, "rgba(13, 18, 32, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR * 5.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.moonCore;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fill();

    for (const c of clouds) {
      ctx.fillStyle = `rgba(170, 200, 240, ${c.alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.w * 0.5, c.h * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawMountains() {
    ctx.fillStyle = PALETTE.mountainFar;
    ctx.beginPath();
    ctx.moveTo(0, height);
    ctx.lineTo(0, height * 0.68);
    ctx.lineTo(width * 0.16, height * 0.56);
    ctx.lineTo(width * 0.34, height * 0.65);
    ctx.lineTo(width * 0.52, height * 0.53);
    ctx.lineTo(width * 0.72, height * 0.63);
    ctx.lineTo(width * 0.88, height * 0.55);
    ctx.lineTo(width, height * 0.66);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    const mistGrad = ctx.createLinearGradient(0, height * 0.55, 0, height * 0.84);
    mistGrad.addColorStop(0, "rgba(120, 155, 210, 0)");
    mistGrad.addColorStop(0.5, PALETTE.mist);
    mistGrad.addColorStop(1, "rgba(13, 18, 32, 0)");
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, height * 0.55, width, height * 0.29);

    ctx.fillStyle = PALETTE.mountainNear;
    ctx.beginPath();
    ctx.moveTo(0, height);
    ctx.lineTo(0, height * 0.75);
    ctx.lineTo(width * 0.22, height * 0.66);
    ctx.lineTo(width * 0.48, height * 0.72);
    ctx.lineTo(width * 0.78, height * 0.64);
    ctx.lineTo(width, height * 0.74);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
  }

  function drawStoneBlock(x, y, w, h, color, borderColor) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    if (borderColor) {
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    }
  }

  function drawCastleBackdrop() {
    const centerX = width * 0.5;
    const baseY = height * 0.83;
    const scale = Math.min(width / 960, height / 640, 1.25);

    ctx.save();
    ctx.translate(centerX, baseY);
    ctx.scale(scale, scale);

    ctx.fillStyle = PALETTE.stoneDark;
    ctx.beginPath();
    ctx.moveTo(-320, 0);
    ctx.lineTo(-270, -34);
    ctx.lineTo(270, -34);
    ctx.lineTo(320, 0);
    ctx.closePath();
    ctx.fill();

    drawStoneBlock(-260, -185, 58, 155, PALETTE.stoneDark, "rgba(76, 91, 125, 0.25)");
    drawStoneBlock(202, -185, 58, 155, PALETTE.stoneDark, "rgba(76, 91, 125, 0.25)");
    drawStoneBlock(-202, -145, 76, 115, PALETTE.stoneMid, "rgba(76, 91, 125, 0.28)");
    drawStoneBlock(126, -145, 76, 115, PALETTE.stoneMid, "rgba(76, 91, 125, 0.28)");
    drawStoneBlock(-186, -245, 76, 215, PALETTE.stoneMid, "rgba(76, 91, 125, 0.32)");
    drawStoneBlock(110, -245, 76, 215, PALETTE.stoneMid, "rgba(76, 91, 125, 0.32)");
    drawStoneBlock(-112, -285, 224, 255, PALETTE.stoneLight, "rgba(96, 116, 158, 0.35)");

    ctx.strokeStyle = "rgba(12, 16, 28, 0.35)";
    ctx.lineWidth = 1;
    for (let y = -255; y < -40; y += 26) {
      ctx.beginPath();
      ctx.moveTo(-112, y);
      ctx.lineTo(112, y);
      ctx.stroke();
    }

    for (let x = -112; x <= 94; x += 28) {
      drawStoneBlock(x, -304, 18, 20, PALETTE.stoneLight, "rgba(96, 116, 158, 0.35)");
    }

    ctx.fillStyle = "#111728";
    const drawSpire = (cx, topY, baseW, h) => {
      ctx.beginPath();
      ctx.moveTo(cx - baseW / 2, topY + h);
      ctx.lineTo(cx, topY);
      ctx.lineTo(cx + baseW / 2, topY + h);
      ctx.closePath();
      ctx.fill();
    };
    drawSpire(-148, -328, 88, 84);
    drawSpire(148, -328, 88, 84);
    drawSpire(-231, -238, 68, 54);
    drawSpire(231, -238, 68, 54);

    // Animated arched castle gate (LOCKED / UNLOCKING / OPENING / OPEN)
    const gatePulse = 0.5 + Math.sin(time * 1.6) * 0.14;
    const isUnlocking = gateState === GateState.UNLOCKING;
    const openOffset = gateOpenProgress * 24;

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, -82, 26, Math.PI, 0);
    ctx.lineTo(26, -30);
    ctx.lineTo(-26, -30);
    ctx.closePath();
    ctx.clip();

    // Inner portal light behind the doors
    const innerGlow = ctx.createRadialGradient(0, -56, 4, 0, -56, 36);
    if (gateState === GateState.LOCKED) {
      innerGlow.addColorStop(0, `rgba(100, 210, 255, ${gatePulse * 0.7})`);
      innerGlow.addColorStop(1, "#0b0f1c");
    } else {
      innerGlow.addColorStop(0, "#fff2c6");
      innerGlow.addColorStop(0.55, "rgba(108, 242, 204, 0.9)");
      innerGlow.addColorStop(1, "rgba(100, 210, 255, 0.35)");
    }
    ctx.fillStyle = innerGlow;
    ctx.fillRect(-28, -110, 56, 82);

    // Sliding stone/iron gate doors
    ctx.fillStyle = isUnlocking ? "#2a3b5c" : "#121829";
    ctx.fillRect(-26 - openOffset, -108, 26, 78);
    ctx.fillRect(openOffset, -108, 26, 78);

    // Gate seam & rune lock sigil
    if (gateState === GateState.LOCKED || isUnlocking) {
      ctx.strokeStyle = isUnlocking ? "#6cf2cc" : `rgba(229, 184, 105, ${0.65 + Math.sin(time * 3) * 0.2})`;
      ctx.lineWidth = isUnlocking ? 3 : 2;
      ctx.beginPath();
      ctx.arc(0, -64, isUnlocking ? 9 + Math.sin(time * 18) * 2 : 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    const drawWindow = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fill();
    };

    const warmAlpha = 0.72 + Math.sin(time * 2.1) * 0.12;
    drawWindow(-14, -232, 28, 46, `rgba(255, 217, 138, ${warmAlpha})`);
    drawWindow(-74, -210, 18, 32, `rgba(255, 217, 138, ${warmAlpha * 0.8})`);
    drawWindow(56, -210, 18, 32, `rgba(255, 217, 138, ${warmAlpha * 0.8})`);
    drawWindow(-156, -195, 16, 28, `rgba(100, 210, 255, ${gatePulse + 0.15})`);
    drawWindow(140, -195, 16, 28, `rgba(100, 210, 255, ${gatePulse + 0.15})`);

    ctx.restore();
  }

  function drawRuneSymbol(symbol, size) {
    ctx.beginPath();
    switch (symbol) {
      case "diamond":
        ctx.moveTo(0, -size);
        ctx.lineTo(size * 0.72, 0);
        ctx.lineTo(0, size);
        ctx.lineTo(-size * 0.72, 0);
        ctx.closePath();
        ctx.moveTo(0, -size * 0.45);
        ctx.lineTo(0, size * 0.45);
        break;
      case "staff":
        ctx.moveTo(0, -size);
        ctx.lineTo(0, size);
        ctx.moveTo(-size * 0.58, -size * 0.25);
        ctx.lineTo(0, -size * 0.85);
        ctx.lineTo(size * 0.58, -size * 0.25);
        ctx.moveTo(-size * 0.42, size * 0.35);
        ctx.lineTo(size * 0.42, size * 0.35);
        break;
      case "chevron":
        ctx.moveTo(-size * 0.62, -size * 0.72);
        ctx.lineTo(size * 0.62, size * 0.72);
        ctx.moveTo(size * 0.62, -size * 0.72);
        ctx.lineTo(-size * 0.62, size * 0.72);
        ctx.moveTo(-size * 0.38, -size * 0.85);
        ctx.lineTo(size * 0.38, -size * 0.85);
        break;
      case "trident":
        ctx.moveTo(0, -size);
        ctx.lineTo(0, size);
        ctx.moveTo(-size * 0.6, -size * 0.35);
        ctx.lineTo(-size * 0.6, size * 0.05);
        ctx.lineTo(size * 0.6, size * 0.05);
        ctx.lineTo(size * 0.6, -size * 0.35);
        break;
      case "spiral":
        ctx.arc(0, 0, size * 0.72, -Math.PI * 0.5, Math.PI * 1.15);
        ctx.moveTo(0, -size * 0.95);
        ctx.lineTo(0, -size * 0.45);
        ctx.moveTo(-size * 0.32, 0);
        ctx.lineTo(size * 0.32, 0);
        break;
      default:
        ctx.arc(0, 0, size * 0.55, 0, Math.PI * 2);
        break;
    }
    ctx.stroke();
  }

  function drawRuneStone(stone, index, runePulse) {
    const isFocused = currentState === GameState.PLAYING && index === focusedSlotIndex;
    const isHovered = currentState === GameState.PLAYING && index === hoveredSlotIndex;
    const isSelected = currentState === GameState.PLAYING && index === selectedSlotIndex;
    const aligned = isRuneAligned(stone);

    // Feedback fills: selected (gold), correct/aligned (emerald-cyan), incorrect (subtle amber-coral)
    ctx.fillStyle = isSelected
      ? "rgba(229, 184, 105, 0.24)"
      : aligned
        ? "rgba(72, 219, 178, 0.16)"
        : isHovered || isFocused
          ? "rgba(100, 210, 255, 0.14)"
          : "rgba(217, 104, 104, 0.08)";
    ctx.fillRect(stone.x + 2, stone.y + 2, stone.w - 4, stone.h - 4);

    ctx.strokeStyle = isSelected
      ? "rgba(229, 184, 105, 0.95)"
      : aligned
        ? "rgba(72, 219, 178, 0.85)"
        : isFocused || isHovered
          ? "rgba(100, 210, 255, 0.85)"
          : "rgba(217, 104, 104, 0.45)";
    ctx.lineWidth = isSelected || isFocused || isHovered || aligned ? 2.5 : 2;
    ctx.strokeRect(stone.x, stone.y, stone.w, stone.h);

    const size = Math.min(14, stone.w * 0.16, stone.h * 0.26);
    ctx.save();
    ctx.translate(stone.cx, stone.cy);
    ctx.rotate((stone.displayAngle * Math.PI) / 180);

    ctx.strokeStyle = isSelected
      ? "#ffd98a"
      : aligned
        ? "#6cf2cc"
        : stone.locked
          ? "#9aa7c2"
          : isFocused || isHovered
            ? "#8be3ff"
            : `rgba(235, 165, 145, ${Math.min(0.95, runePulse + 0.15).toFixed(3)})`;
    ctx.lineWidth = isSelected || isFocused || isHovered || aligned ? 2.4 : 1.7;
    drawRuneSymbol(stone.symbol, size);
    ctx.restore();

    // Status dot at bottom-center: emerald-cyan when aligned, coral when misaligned
    ctx.save();
    ctx.fillStyle = aligned ? "#6cf2cc" : "rgba(235, 120, 120, 0.8)";
    ctx.beginPath();
    ctx.arc(stone.cx, stone.y + stone.h - 10, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Small lock indicator badge for locked stones
    if (stone.locked) {
      ctx.save();
      ctx.fillStyle = "rgba(229, 184, 105, 0.85)";
      ctx.fillRect(stone.x + stone.w - 16, stone.y + 8, 8, 7);
      ctx.strokeStyle = "rgba(229, 184, 105, 0.85)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(stone.x + stone.w - 12, stone.y + 8, 3, Math.PI, 0);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawRunePlatform() {
    const platH = Math.max(84, Math.min(132, height * 0.17));
    const platTopY = height - platH;
    const platW = Math.min(width * 0.92, 1080);
    const platX = (width - platW) * 0.5;

    const aura = ctx.createLinearGradient(0, platTopY - 46, 0, platTopY + 12);
    aura.addColorStop(0, "rgba(100, 210, 255, 0)");
    aura.addColorStop(1, "rgba(100, 210, 255, 0.16)");
    ctx.fillStyle = aura;
    ctx.fillRect(platX, platTopY - 46, platW, 58);

    ctx.fillStyle = PALETTE.platformTop;
    ctx.fillRect(platX, platTopY, platW, 18);
    ctx.fillStyle = PALETTE.stoneEdge;
    ctx.fillRect(platX, platTopY, platW, 3);

    ctx.fillStyle = PALETTE.platformFace;
    ctx.fillRect(platX + 12, platTopY + 18, platW - 24, platH - 18);

    const runePulse = 0.55 + Math.sin(time * 2.4) * 0.3;
    runeSlots.forEach((stone, i) => drawRuneStone(stone, i, runePulse));

    if (focusedSlotIndex >= runeSlots.length && runeSlots.length > 0) {
      focusedSlotIndex = runeSlots.length - 1;
    }
  }

  function drawSelectionIndicator() {
    if (currentState !== GameState.PLAYING || runeSlots.length === 0) return;

    const slot = runeSlots[focusedSlotIndex] || runeSlots[0];
    const bob = Math.sin(time * 4.2) * 5;
    const tipY = slot.y - 16 + bob;
    const flash = selectFlashTimer > 0 ? 1 + selectFlashTimer * 0.8 : 1;

    ctx.save();
    ctx.translate(slot.cx, tipY);
    ctx.scale(flash, flash);

    // Soft halo above focused rune
    const glow = ctx.createRadialGradient(0, -10, 2, 0, -10, 28);
    glow.addColorStop(0, "rgba(229, 184, 105, 0.45)");
    glow.addColorStop(1, "rgba(229, 184, 105, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -10, 28, 0, Math.PI * 2);
    ctx.fill();

    // Crisp diamond pointer / rune cursor
    ctx.fillStyle = "#e5b869";
    ctx.strokeStyle = "#fff5dc";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-9, -14);
    ctx.lineTo(0, -24);
    ctx.lineTo(9, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Subtle pointer ring for mouse/touch feedback
    if (pointerPos.active) {
      ctx.save();
      ctx.strokeStyle = "rgba(100, 210, 255, 0.65)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pointerPos.x, pointerPos.y, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawParticles() {
    for (const p of particles) {
      const alpha = 0.25 + (Math.sin(time * 2 + p.phase) + 1) * 0.32;
      ctx.fillStyle =
        p.kind === "rune"
          ? `rgba(100, 210, 255, ${alpha.toFixed(3)})`
          : `rgba(229, 184, 105, ${(alpha * 0.85).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawLevelSwitches() {
    if (currentState !== GameState.PLAYING || levelSwitches.length === 0) return;

    levelSwitches.forEach((sw, i) => {
      const hovered = i === hoveredSwitchIndex;
      const target = runeSlots.find((s) => s.id === sw.targetRuneId);

      // Subtle glowing tether to target rune when active
      if (sw.active && target) {
        ctx.save();
        ctx.strokeStyle = "rgba(108, 242, 204, 0.55)";
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(sw.x + sw.w * 0.5, sw.y + sw.h);
        ctx.lineTo(target.cx, target.y);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.fillStyle = sw.active
        ? "rgba(72, 219, 178, 0.22)"
        : hovered
          ? "rgba(229, 184, 105, 0.24)"
          : "rgba(15, 21, 38, 0.85)";
      ctx.strokeStyle = sw.active
        ? "#6cf2cc"
        : hovered
          ? "#ffd98a"
          : "rgba(229, 184, 105, 0.7)";
      ctx.lineWidth = hovered || sw.active ? 2 : 1.5;

      ctx.beginPath();
      ctx.roundRect(sw.x, sw.y, sw.w, sw.h, 999);
      ctx.fill();
      ctx.stroke();

      // Switch knob dot
      const knobX = sw.active ? sw.x + sw.w - 18 : sw.x + 18;
      const knobY = sw.y + sw.h * 0.5;
      ctx.fillStyle = sw.active ? "#6cf2cc" : "#e5b869";
      ctx.beginPath();
      ctx.arc(knobX, knobY, 6, 0, Math.PI * 2);
      ctx.fill();

      // Label
      ctx.fillStyle = "#f4f1ea";
      ctx.font = "600 12px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const text = sw.active ? "Seal Open" : sw.label;
      ctx.fillText(text, sw.x + sw.w * 0.5, sw.y + sw.h * 0.5 + 0.5);
      ctx.restore();
    });
  }

  function drawEffects() {
    for (const fx of pulseEffects) {
      ctx.save();
      ctx.globalAlpha = fx.alpha;
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, fx.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const gp of gateParticles) {
      const a = Math.max(0, 1 - gp.life / gp.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = gp.color;
      ctx.beginPath();
      ctx.arc(gp.x, gp.y, gp.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (transitionFade > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(9, 13, 26, ${transitionFade.toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }

  function render() {
    ctx.clearRect(0, 0, width, height);
    drawSky();
    drawMountains();
    drawCastleBackdrop();
    drawParticles();
    drawRunePlatform();
    drawLevelSwitches();
    drawSelectionIndicator();
    drawEffects();
  }

  function loop(timestamp) {
    if (!isLoopRunning) return;

    if (lastTimestamp === 0) {
      lastTimestamp = timestamp;
    }
    const dt = Math.min((timestamp - lastTimestamp) / 1000, MAX_DT);
    lastTimestamp = timestamp;

    update(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  function ensureLoopRunning() {
    if (isLoopRunning) return;
    isLoopRunning = true;
    lastTimestamp = 0;
    rafId = requestAnimationFrame(loop);
  }

  // Control wiring
  startButton.addEventListener("click", () => startLevel(1));
  openLevelSelectButton.addEventListener("click", () => setState(GameState.LEVEL_SELECT));
  pauseButton.addEventListener("click", () => {
    if (currentState === GameState.PLAYING) {
      playSound("close");
      setState(GameState.PAUSED);
    }
  });
  if (soundToggleButton) {
    soundToggleButton.addEventListener("click", toggleSound);
  }
  if (replayTutorialButton) {
    replayTutorialButton.addEventListener("click", showTutorial);
  }
  if (dismissTutorialButton) {
    dismissTutorialButton.addEventListener("click", dismissTutorial);
  }
  if (dismissTutorialConfirm) {
    dismissTutorialConfirm.addEventListener("click", dismissTutorial);
  }
  if (replayTutorialConfirm) {
    replayTutorialConfirm.addEventListener("click", () => {
      focusedSlotIndex = 0;
      selectedSlotIndex = -1;
      showTutorial();
      updateHudSelection();
    });
  }
  resumeButton.addEventListener("click", () => {
    if (currentState === GameState.PAUSED) setState(GameState.PLAYING);
  });
  if (restartLevelButton) {
    restartLevelButton.addEventListener("click", restartCurrentLevel);
  }
  nextLevelButton.addEventListener("click", () => startLevel(currentLevel + 1));
  retryButton.addEventListener("click", restartCurrentLevel);

  document.querySelectorAll(".level-card").forEach((card) => {
    card.addEventListener("click", () => {
      const levelId = Number(card.dataset.level) || 1;
      startLevel(levelId);
    });
  });

  document.querySelectorAll('[data-action="main-menu"]').forEach((btn) => {
    btn.addEventListener("click", () => setState(GameState.TITLE));
  });

  document.querySelectorAll('[data-action="level-select"]').forEach((btn) => {
    btn.addEventListener("click", () => setState(GameState.LEVEL_SELECT));
  });

  function selectRuneSlot(index) {
    if (activeRotation) return; // Block input during active rotation
    if (index < 0 || index >= runeSlots.length) return;
    focusedSlotIndex = index;
    selectedSlotIndex = index;
    const stone = runeSlots[index];
    const nextOrientation = getNextValidOrientation(stone);
    if (nextOrientation !== null) {
      if (remainingCharges !== null && remainingCharges <= 0) {
        playSound("invalid");
        return;
      }
      if (remainingCharges !== null) {
        remainingCharges -= 1;
      }
      levelMoves += 1;
      playSound("rotate");
      const startAngle = stone.currentOrientation;
      const step = getShortestPositiveStep(startAngle, nextOrientation);
      activeRotation = {
        index,
        startAngle,
        endAngle: startAngle + step,
        elapsed: 0,
        duration: ROTATION_DURATION,
        targetOrientation: nextOrientation,
      };
      selectFlashTimer = 0.24;
    } else {
      playSound("invalid");
    }
    updateHudSelection();
  }

  function isWithinCanvas(x, y) {
    return x >= 0 && x <= width && y >= 0 && y <= height;
  }

  function findHitIndex(items, x, y, pad = 0) {
    let bestIdx = -1;
    let bestDistSq = Infinity;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (
        x >= item.x - pad &&
        x <= item.x + item.w + pad &&
        y >= item.y - pad &&
        y <= item.y + item.h + pad
      ) {
        const cx = item.x + item.w * 0.5;
        const cy = item.y + item.h * 0.5;
        const distSq = (x - cx) * (x - cx) + (y - cy) * (y - cy);
        if (distSq < bestDistSq) {
          bestDistSq = distSq;
          bestIdx = i;
        }
      }
    }
    return bestIdx;
  }

  function getSlotAt(x, y, isTouch = false) {
    if (!isWithinCanvas(x, y)) return -1;
    return findHitIndex(runeSlots, x, y, isTouch ? 10 : 0);
  }

  function getSwitchAt(x, y, isTouch = false) {
    if (!isWithinCanvas(x, y)) return -1;
    return findHitIndex(levelSwitches, x, y, isTouch ? 10 : 2);
  }

  // Pointer (mouse + touch) navigation on canvas with priority: switches > runes
  canvas.addEventListener("pointermove", (event) => {
    if (currentState !== GameState.PLAYING || activeRotation) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (!isWithinCanvas(x, y)) {
      pointerPos.active = false;
      hoveredSwitchIndex = -1;
      hoveredSlotIndex = -1;
      return;
    }
    const isTouch = event.pointerType === "touch";
    pointerPos = { x, y, active: true };

    hoveredSwitchIndex = getSwitchAt(x, y, isTouch);
    if (hoveredSwitchIndex >= 0) {
      hoveredSlotIndex = -1;
      return;
    }

    const slotIdx = getSlotAt(x, y, isTouch);
    if (slotIdx >= 0) {
      hoveredSlotIndex = slotIdx;
      focusedSlotIndex = slotIdx;
      updateHudSelection();
    } else {
      hoveredSlotIndex = -1;
    }
  });

  canvas.addEventListener("pointerleave", () => {
    pointerPos.active = false;
    hoveredSlotIndex = -1;
    hoveredSwitchIndex = -1;
  });

  canvas.addEventListener("pointerdown", (event) => {
    if (currentState !== GameState.PLAYING || activeRotation) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (!isWithinCanvas(x, y)) return;
    const isTouch = event.pointerType === "touch";
    pointerPos = { x, y, active: true };

    const swIdx = getSwitchAt(x, y, isTouch);
    if (swIdx >= 0) {
      const activated = toggleSwitchState(levelSwitches[swIdx], runeSlots);
      playSound(activated ? "aligned" : "rotate");
      updateHudSelection();
      const validation = validateLevelConditions(runeSlots, levelSwitches);
      if (validation.isSolved && gateState === GateState.LOCKED) {
        gateState = GateState.UNLOCKING;
        gateTimer = 0;
        gateOpenProgress = 0;
        playSound("gateOpen");
      }
      return;
    }

    const slotIdx = getSlotAt(x, y, isTouch);
    if (slotIdx >= 0) {
      selectRuneSlot(slotIdx);
    }
  });

  // Keyboard shortcuts for pause/resume and rune navigation
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" || event.key === "p" || event.key === "P") {
      if (currentState === GameState.PLAYING) {
        setState(GameState.PAUSED);
      } else if (currentState === GameState.PAUSED) {
        setState(GameState.PLAYING);
      }
      return;
    }

    if (currentState !== GameState.PLAYING || runeSlots.length === 0 || activeRotation) return;

    if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") {
      focusedSlotIndex = (focusedSlotIndex - 1 + runeSlots.length) % runeSlots.length;
      updateHudSelection();
    } else if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") {
      focusedSlotIndex = (focusedSlotIndex + 1) % runeSlots.length;
      updateHudSelection();
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      selectRuneSlot(focusedSlotIndex);
    }
  });

  window.addEventListener("resize", resizeCanvas);

  // Initialize
  resizeCanvas();
  buildRuneStonesForLevel(currentLevel);
  setState(GameState.TITLE);

  // Expose minimal debug hooks for testing end-states before gameplay is added
  window.RuneCastle = {
    GameState,
    setState,
    startLevel,
    completeCurrentLevel,
    getState: () => currentState,
    getRafId: () => rafId,
  };
})();
