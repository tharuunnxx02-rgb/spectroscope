(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const levelDisplay = document.getElementById("level-display");
  const levelNameEl = document.getElementById("level-name");
  const movesDisplay = document.getElementById("moves-display");
  const obelisksDisplay = document.getElementById("obelisks-display");
  const timeDisplay = document.getElementById("time-display");
  const scoreDisplay = document.getElementById("score-display");
  const victoryOverlay = document.getElementById("victory-overlay");
  const victorySubtitle = document.getElementById("victory-subtitle");
  const gameoverOverlay = document.getElementById("gameover-overlay");
  const btnRetry = document.getElementById("btn-retry");
  const startOverlay = document.getElementById("start-overlay");
  const btnStart = document.getElementById("btn-start");

  const btnPrev = document.getElementById("btn-prev");
  const btnNext = document.getElementById("btn-next");
  const btnReset = document.getElementById("btn-reset");
  const btnSound = document.getElementById("btn-sound");
  const btnReplay = document.getElementById("btn-replay");
  const btnNextLevel = document.getElementById("btn-next-level");

  // Logical coordinate space: 1000 x 600
  const WORLD_W = 1000;
  const WORLD_H = 600;
  const MAX_RAY_BOUNCES = 32;
  const MAX_RAY_DIST = 1600;

  // Color bitmask: R=1, G=2, B=4
  const COLOR_MAP = {
    1: { name: "Red", element: "Fire", hex: "#ff3b5c", rgb: "255, 59, 92" },
    2: { name: "Green", element: "Verdant", hex: "#38e56b", rgb: "56, 229, 107" },
    4: { name: "Blue", element: "Aether", hex: "#3b82ff", rgb: "59, 130, 255" },
    3: { name: "Yellow", element: "Solar", hex: "#ffe44d", rgb: "255, 228, 77" },
    6: { name: "Cyan", element: "Tide", hex: "#4deeea", rgb: "77, 238, 234" },
    5: { name: "Magenta", element: "Void", hex: "#e85dff", rgb: "232, 93, 255" },
    7: { name: "White", element: "Pure", hex: "#ffffff", rgb: "255, 255, 255" }
  };

  // --- Web Audio Synthesizer ---
  let audioCtx = null;
  let soundEnabled = true;

  function playTone(freq, duration = 0.12, type = "sine", gainVal = 0.08) {
    if (!soundEnabled) return;
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  }

  function playClick() {
    playTone(520, 0.06, "triangle", 0.06);
  }

  function playResonate() {
    playTone(660, 0.25, "sine", 0.09);
    setTimeout(() => playTone(880, 0.3, "sine", 0.07), 60);
  }

  function playVictory() {
    [440, 554.37, 659.25, 880].forEach((f, i) => {
      setTimeout(() => playTone(f, 0.45, "sine", 0.08), i * 80);
    });
  }

  // --- Level Definitions ---
  // Angles are in degrees (0 = right, 90 = down, 180 = left, 270 = up)
  const LEVELS = [
    {
      name: "Tutorial: First Alignment",
      noWind: true,
      nodes: [
        { type: "emitter", x: 150, y: 300, angle: 0, color: 7, locked: true },
        { type: "mirror", x: 420, y: 340, angle: 135, movable: true, charge: "+", rail: { x1: 420, y1: 220, x2: 420, y2: 420 } },
        { type: "mirror", x: 500, y: 180, angle: 135, movable: true, charge: "-", rail: { x1: 340, y1: 180, x2: 560, y2: 180 } },
        { type: "obelisk", x: 840, y: 180, requiredColor: 7, locked: true }
      ]
    },
    {
      name: "Twin Rails",
      nodes: [
        { type: "emitter", x: 130, y: 300, angle: 0, color: 7, locked: true },
        { type: "prism", x: 320, y: 300, angle: 0, movable: true, charge: "+", rail: { x1: 320, y1: 160, x2: 320, y2: 440 } },
        { type: "filter", x: 520, y: 202, angle: 0, filterColor: 1, movable: true, charge: "-", rail: { x1: 460, y1: 202, x2: 580, y2: 202 } },
        { type: "mirror", x: 520, y: 398, angle: 0, movable: true, charge: "+", rail: { x1: 520, y1: 320, x2: 520, y2: 480 } },
        { type: "mirror", x: 640, y: 398, angle: 45, movable: true, charge: "-", rail: { x1: 640, y1: 320, x2: 640, y2: 480 } },
        { type: "obelisk", x: 780, y: 76, requiredColor: 1, locked: true },
        { type: "obelisk", x: 780, y: 524, requiredColor: 4, locked: true }
      ]
    },
    {
      name: "Chromatic Split",
      nodes: [
        { type: "emitter", x: 140, y: 300, angle: 0, color: 7, locked: true },
        { type: "prism", x: 440, y: 300, angle: 90, movable: false },
        { type: "obelisk", x: 740, y: 160, requiredColor: 1, locked: true },
        { type: "obelisk", x: 740, y: 440, requiredColor: 4, locked: true }
      ]
    },
    {
      name: "The Tri-Obelisk",
      nodes: [
        { type: "emitter", x: 140, y: 300, angle: 0, color: 7, locked: true },
        { type: "prism", x: 380, y: 300, angle: 0, movable: false },
        { type: "mirror", x: 640, y: 160, angle: 0, movable: true },
        { type: "mirror", x: 640, y: 440, angle: 45, movable: true },
        { type: "obelisk", x: 840, y: 300, requiredColor: 2, locked: true },
        { type: "obelisk", x: 840, y: 160, requiredColor: 1, locked: true },
        { type: "obelisk", x: 840, y: 440, requiredColor: 4, locked: true }
      ]
    },
    {
      name: "Spectral Synthesis",
      nodes: [
        { type: "emitter", x: 150, y: 200, angle: 0, color: 1, locked: true },
        { type: "emitter", x: 150, y: 400, angle: 0, color: 2, locked: true },
        { type: "mirror", x: 460, y: 200, angle: 0, movable: false },
        { type: "mirror", x: 460, y: 400, angle: 0, movable: false },
        { type: "obelisk", x: 760, y: 300, requiredColor: 3, locked: true }
      ]
    },
    {
      name: "Filter Gate",
      nodes: [
        { type: "emitter", x: 140, y: 300, angle: 0, color: 7, locked: true },
        { type: "prism", x: 360, y: 300, angle: 0, movable: false },
        { type: "filter", x: 560, y: 190, angle: 0, filterColor: 1, movable: true },
        { type: "mirror", x: 560, y: 410, angle: 90, movable: true },
        { type: "obelisk", x: 820, y: 190, requiredColor: 1, locked: true },
        { type: "obelisk", x: 820, y: 410, requiredColor: 4, locked: true }
      ]
    },
    {
      name: "Obsidian Labyrinth",
      nodes: [
        { type: "emitter", x: 130, y: 140, angle: 0, color: 7, locked: true },
        { type: "splitter", x: 380, y: 140, angle: 0, movable: false },
        { type: "prism", x: 380, y: 420, angle: 45, movable: false },
        { type: "mirror", x: 680, y: 140, angle: 0, movable: true },
        { type: "mirror", x: 680, y: 420, angle: 0, movable: true },
        { type: "obelisk", x: 860, y: 140, requiredColor: 7, locked: true },
        { type: "obelisk", x: 860, y: 300, requiredColor: 1, locked: true },
        { type: "obelisk", x: 860, y: 480, requiredColor: 4, locked: true }
      ]
    }
  ];

  // --- Game State ---
  let currentLevelIdx = 0;
  let nodes = [];
  let rays = [];
  let moves = 0;
  let score = 0;
  let timeRemaining = 90;
  const activatedLocks = new Set();
  let levelSolved = false;
  let gameOver = false;
  let gameStarted = false;
  let windTimer = 0;
  let windDir = 1;
  let holdTimer = 0;
  const HOLD_DURATION = 3.0;
  let hoveredNode = null;
  let selectedNode = null;
  let draggingNode = null;
  let dragOffset = { x: 0, y: 0 };
  let didDrag = false;
  let animTime = 0;

  // Ambient dust particles
  const dust = Array.from({ length: 48 }, () => ({
    x: Math.random() * WORLD_W,
    y: Math.random() * WORLD_H,
    r: 0.8 + Math.random() * 1.6,
    vx: (Math.random() - 0.5) * 8,
    vy: (Math.random() - 0.5) * 8,
    alpha: 0.15 + Math.random() * 0.35
  }));

  function loadLevel(idx) {
    currentLevelIdx = (idx + LEVELS.length) % LEVELS.length;
    const def = LEVELS[currentLevelIdx];
    nodes = def.nodes.map((n, i) => ({
      id: i,
      ...n,
      receivedColor: 0,
      wasLit: false
    }));
    moves = 0;
    timeRemaining = 90;
    windTimer = 0;
    windDir = 1;
    holdTimer = 0;
    levelSolved = false;
    gameOver = false;
    selectedNode = nodes.find(n => !n.locked) || null;
    victoryOverlay.classList.add("hidden");
    gameoverOverlay.classList.add("hidden");
    updateRays();
    updateHUD();
  }

  function updateHUD() {
    levelDisplay.textContent = `${currentLevelIdx + 1} / ${LEVELS.length}`;
    levelNameEl.textContent = LEVELS[currentLevelIdx].name;
    movesDisplay.textContent = moves;
    const obelisks = nodes.filter(n => n.type === "obelisk");
    const litCount = obelisks.filter(o => o.receivedColor === o.requiredColor).length;
    obelisksDisplay.textContent = `${litCount} / ${obelisks.length}`;
    timeDisplay.textContent = `${Math.ceil(timeRemaining)}s`;
    timeDisplay.style.color = timeRemaining <= 15 ? "#ff5c5c" : "";
    scoreDisplay.textContent = score;
  }

  // --- Raycasting & Optics ---
  function degToRad(d) {
    return (d * Math.PI) / 180;
  }

  function normalizeAngle(d) {
    return ((d % 360) + 360) % 360;
  }

  function sameRail(r1, r2) {
    if (!r1 || !r2) return false;
    return (
      Math.hypot(r1.x1 - r2.x1, r1.y1 - r2.y1) < 5 &&
      Math.hypot(r1.x2 - r2.x2, r1.y2 - r2.y2) < 5
    );
  }

  function canMoveTo(node, nx, ny) {
    if (!node.charge || !node.rail) return true;
    for (const other of nodes) {
      if (other === node || !other.movable || !other.rail) continue;
      if (other.charge === node.charge && sameRail(node.rail, other.rail)) {
        if (Math.hypot(nx - other.x, ny - other.y) < 52) {
          return false;
        }
      }
    }
    return true;
  }

  function rayCircleIntersect(ox, oy, dx, dy, cx, cy, r) {
    const fx = ox - cx;
    const fy = oy - cy;
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - r * r;
    const disc = b * b - 4 * c;
    if (disc < 0) return null;
    const sqrtDisc = Math.sqrt(disc);
    const t1 = (-b - sqrtDisc) / 2;
    const t2 = (-b + sqrtDisc) / 2;
    if (t1 > 2) return t1;
    if (t2 > 2) return t2;
    return null;
  }

  function updateRays() {
    rays = [];
    nodes.forEach(n => {
      if (n.type === "obelisk") n.receivedColor = 0;
    });

    const queue = [];
    nodes.forEach(n => {
      if (n.type === "emitter") {
        const rad = degToRad(n.angle);
        queue.push({
          x: n.x,
          y: n.y,
          dx: Math.cos(rad),
          dy: Math.sin(rad),
          color: n.color,
          depth: 0,
          sourceId: n.id
        });
      }
    });

    while (queue.length > 0) {
      const ray = queue.shift();
      if (ray.depth > MAX_RAY_BOUNCES || ray.color === 0) continue;

      let closestT = MAX_RAY_DIST;
      let hitNode = null;

      for (const node of nodes) {
        if (node.id === ray.sourceId && ray.depth === 0) continue;
        const radius = node.type === "obelisk" ? 26 : 24;
        const t = rayCircleIntersect(ray.x, ray.y, ray.dx, ray.dy, node.x, node.y, radius);
        if (t !== null && t < closestT) {
          closestT = t;
          hitNode = node;
        }
      }

      const endX = hitNode ? hitNode.x : ray.x + ray.dx * closestT;
      const endY = hitNode ? hitNode.y : ray.y + ray.dy * closestT;

      rays.push({
        x1: ray.x,
        y1: ray.y,
        x2: endX,
        y2: endY,
        color: ray.color,
        sourceId: ray.sourceId,
        targetId: hitNode ? hitNode.id : null
      });

      if (!hitNode) continue;

      if (hitNode.type === "obelisk") {
        hitNode.receivedColor |= ray.color;
      } else if (hitNode.type === "mirror") {
        // Mirror normal is perpendicular to its surface angle
        const normalRad = degToRad(hitNode.angle + 90);
        const nx = Math.cos(normalRad);
        const ny = Math.sin(normalRad);
        const dot = ray.dx * nx + ray.dy * ny;
        const rx = ray.dx - 2 * dot * nx;
        const ry = ray.dy - 2 * dot * ny;
        queue.push({
          x: hitNode.x + rx * 2,
          y: hitNode.y + ry * 2,
          dx: rx,
          dy: ry,
          color: ray.color,
          depth: ray.depth + 1,
          sourceId: hitNode.id
        });
      } else if (hitNode.type === "splitter") {
        // Reflects AND transmits
        const normalRad = degToRad(hitNode.angle + 90);
        const nx = Math.cos(normalRad);
        const ny = Math.sin(normalRad);
        const dot = ray.dx * nx + ray.dy * ny;
        const rx = ray.dx - 2 * dot * nx;
        const ry = ray.dy - 2 * dot * ny;
        queue.push({
          x: hitNode.x + rx * 2,
          y: hitNode.y + ry * 2,
          dx: rx,
          dy: ry,
          color: ray.color,
          depth: ray.depth + 1,
          sourceId: hitNode.id
        });
        queue.push({
          x: hitNode.x + ray.dx * 26,
          y: hitNode.y + ray.dy * 26,
          dx: ray.dx,
          dy: ray.dy,
          color: ray.color,
          depth: ray.depth + 1,
          sourceId: hitNode.id
        });
      } else if (hitNode.type === "filter") {
        const filtered = ray.color & hitNode.filterColor;
        if (filtered > 0) {
          queue.push({
            x: hitNode.x + ray.dx * 26,
            y: hitNode.y + ray.dy * 26,
            dx: ray.dx,
            dy: ray.dy,
            color: filtered,
            depth: ray.depth + 1,
            sourceId: hitNode.id
          });
        }
      } else if (hitNode.type === "prism") {
        // Splits composite beam into R, G, B at -26°, 0°, +26° relative to prism orientation
        const baseAngle = Math.atan2(ray.dy, ray.dx);
        const spread = degToRad(26);
        const channels = [
          { bit: 1, offset: -spread },
          { bit: 2, offset: 0 },
          { bit: 4, offset: spread }
        ];
        channels.forEach(ch => {
          if (ray.color & ch.bit) {
            const a = baseAngle + ch.offset + degToRad(hitNode.angle) * 0.15;
            const dx = Math.cos(a);
            const dy = Math.sin(a);
            queue.push({
              x: hitNode.x + dx * 26,
              y: hitNode.y + dy * 26,
              dx,
              dy,
              color: ch.bit,
              depth: ray.depth + 1,
              sourceId: hitNode.id
            });
          }
        });
      }
    }

    // Check obelisk resonance & victory
    const obelisks = nodes.filter(n => n.type === "obelisk");
    let allLit = obelisks.length > 0;
    for (const ob of obelisks) {
      const lit = ob.receivedColor === ob.requiredColor;
      if (lit && !ob.wasLit) {
        playResonate();
        const lockKey = `${currentLevelIdx}-${ob.id}`;
        if (!activatedLocks.has(lockKey)) {
          activatedLocks.add(lockKey);
          score += 100;
        }
      }
      ob.wasLit = lit;
      ob.activated = lit;
      if (!lit) allLit = false;
    }

    if (allLit && !levelSolved && currentLevelIdx !== 1) {
      levelSolved = true;
      playVictory();
      victorySubtitle.textContent = `Chamber aligned in ${moves} move${moves === 1 ? "" : "s"}.`;
      setTimeout(() => {
        victoryOverlay.classList.remove("hidden");
      }, 350);
    }
    updateHUD();
  }

  // --- Rendering ---
  function getViewportTransform() {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / WORLD_W, rect.height / WORLD_H);
    const offsetX = (rect.width - WORLD_W * scale) / 2;
    const offsetY = (rect.height - WORLD_H * scale) / 2;
    return { scale, offsetX, offsetY, width: rect.width, height: rect.height };
  }

  function screenToWorld(sx, sy) {
    const { scale, offsetX, offsetY } = getViewportTransform();
    return {
      x: (sx - offsetX) / scale,
      y: (sy - offsetY) / scale
    };
  }

  function drawDesertBackground() {
    // Warm dusk sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    sky.addColorStop(0, "#190e0a");
    sky.addColorStop(0.55, "#3a1e12");
    sky.addColorStop(0.82, "#6e381b");
    sky.addColorStop(1, "#2a160c");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Warm sun/moon glow near horizon
    const sunGlow = ctx.createRadialGradient(500, 390, 10, 500, 390, 290);
    sunGlow.addColorStop(0, "rgba(255, 196, 102, 0.24)");
    sunGlow.addColorStop(0.5, "rgba(235, 120, 48, 0.1)");
    sunGlow.addColorStop(1, "rgba(235, 120, 48, 0)");
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Distant sandstone temples / ziggurats
    ctx.fillStyle = "rgba(58, 30, 18, 0.72)";
    // Left stepped temple
    ctx.fillRect(70, 335, 130, 90);
    ctx.fillRect(90, 310, 90, 25);
    ctx.fillRect(112, 290, 46, 20);
    // Right temple colonnade
    ctx.fillRect(770, 325, 160, 100);
    for (let i = 0; i < 5; i++) {
      ctx.fillRect(782 + i * 31, 290, 14, 35);
    }
    ctx.fillRect(775, 280, 150, 12);

    // Background glowing obelisks
    const bgObelisks = [
      { x: 255, y: 365, h: 115, w: 18 },
      { x: 710, y: 375, h: 100, w: 16 }
    ];
    for (const ob of bgObelisks) {
      const pulse = 0.45 + 0.2 * Math.sin(animTime * 2 + ob.x);
      const aura = ctx.createRadialGradient(ob.x, ob.y - ob.h * 0.7, 2, ob.x, ob.y - ob.h * 0.7, 55);
      aura.addColorStop(0, `rgba(255, 195, 85, ${pulse * 0.45})`);
      aura.addColorStop(1, "rgba(255, 160, 50, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(ob.x, ob.y - ob.h * 0.7, 55, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#4b2917";
      ctx.beginPath();
      ctx.moveTo(ob.x - ob.w / 2, ob.y);
      ctx.lineTo(ob.x - ob.w * 0.32, ob.y - ob.h * 0.84);
      ctx.lineTo(ob.x, ob.y - ob.h);
      ctx.lineTo(ob.x + ob.w * 0.32, ob.y - ob.h * 0.84);
      ctx.lineTo(ob.x + ob.w / 2, ob.y);
      ctx.closePath();
      ctx.fill();

      // Glowing rune line
      ctx.strokeStyle = `rgba(255, 206, 105, ${pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ob.x, ob.y - ob.h * 0.2);
      ctx.lineTo(ob.x, ob.y - ob.h * 0.78);
      ctx.stroke();
    }

    // Rolling sandstone dunes
    ctx.fillStyle = "rgba(86, 46, 24, 0.65)";
    ctx.beginPath();
    ctx.moveTo(0, 430);
    ctx.quadraticCurveTo(240, 375, 500, 425);
    ctx.quadraticCurveTo(760, 470, 1000, 405);
    ctx.lineTo(1000, WORLD_H);
    ctx.lineTo(0, WORLD_H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(52, 27, 15, 0.78)";
    ctx.beginPath();
    ctx.moveTo(0, 485);
    ctx.quadraticCurveTo(310, 435, 620, 490);
    ctx.quadraticCurveTo(840, 525, 1000, 475);
    ctx.lineTo(1000, WORLD_H);
    ctx.lineTo(0, WORLD_H);
    ctx.closePath();
    ctx.fill();
  }

  function drawGrid() {
    ctx.strokeStyle = "rgba(245, 185, 95, 0.08)";
    ctx.lineWidth = 1;
    const step = 40;
    for (let x = 0; x <= WORLD_W; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD_H);
      ctx.stroke();
    }
    for (let y = 0; y <= WORLD_H; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_W, y);
      ctx.stroke();
    }
  }

  function drawRails() {
    for (const n of nodes) {
      if (!n.movable) continue;
      const rail = n.rail || { x1: n.x, y1: Math.max(60, n.y - 120), x2: n.x, y2: Math.min(WORLD_H - 60, n.y + 120) };
      n.rail = rail;

      ctx.save();
      ctx.strokeStyle = "rgba(245, 185, 66, 0.25)";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(rail.x1, rail.y1);
      ctx.lineTo(rail.x2, rail.y2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(255, 215, 140, 0.55)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(rail.x1, rail.y1);
      ctx.lineTo(rail.x2, rail.y2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Rail end caps
      ctx.fillStyle = "#f5b942";
      [
        [rail.x1, rail.y1],
        [rail.x2, rail.y2]
      ].forEach(([rx, ry]) => {
        ctx.beginPath();
        ctx.arc(rx, ry, 4, 0, Math.PI * 2);
        ctx.fill();
      });
      if (currentLevelIdx === 1 && holdTimer > 0 && !levelSolved) {
      const barW = 260;
      const barH = 12;
      const bx = (WORLD_W - barW) / 2;
      const by = 54;
      const pct = Math.min(1, holdTimer / HOLD_DURATION);

      ctx.save();
      ctx.fillStyle = "rgba(20, 12, 7, 0.85)";
      ctx.strokeStyle = "rgba(245, 185, 66, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(bx, by, barW, barH);
      ctx.strokeRect(bx, by, barW, barH);

      ctx.fillStyle = "#f5b942";
      ctx.fillRect(bx + 2, by + 2, (barW - 4) * pct, barH - 4);

      ctx.fillStyle = "#f8ebd8";
      ctx.font = "bold 11px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText(`RESONANCE HOLD: ${holdTimer.toFixed(1)}s / ${HOLD_DURATION.toFixed(1)}s`, WORLD_W / 2, by + 26);
      ctx.restore();
    }

    ctx.restore();
    }
  }

  function drawRays() {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const r of rays) {
      const col = COLOR_MAP[r.color] || COLOR_MAP[7];
      // Outer glow
      ctx.strokeStyle = `rgba(${col.rgb}, 0.25)`;
      ctx.lineWidth = 12;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(r.x1, r.y1);
      ctx.lineTo(r.x2, r.y2);
      ctx.stroke();

      // Core beam
      ctx.strokeStyle = `rgba(${col.rgb}, 0.92)`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(r.x1, r.y1);
      ctx.lineTo(r.x2, r.y2);
      ctx.stroke();

      // Animated colorful light bands moving along the beam (enhanced for selected node)
      const throughSelected =
        selectedNode && (r.sourceId === selectedNode.id || r.targetId === selectedNode.id);
      const bandColors = r.color === 7
        ? ["#ff3b5c", "#ffe44d", "#38e56b", "#4deeea", "#3b82ff"]
        : [col.hex, "#ffffff", col.hex];

      const dx = r.x2 - r.x1;
      const dy = r.y2 - r.y1;
      const len = Math.hypot(dx, dy);
      if (len > 16) {
        const bandCount = throughSelected ? 5 : 2;
        for (let i = 0; i < bandCount; i++) {
          const t = (((animTime * (throughSelected ? 0.55 : 0.35)) + i / bandCount) % 1);
          const bx = r.x1 + dx * t;
          const by = r.y1 + dy * t;
          const bColor = bandColors[i % bandColors.length];
          const nx = (dx / len) * (throughSelected ? 12 : 7);
          const ny = (dy / len) * (throughSelected ? 12 : 7);

          ctx.strokeStyle = bColor;
          ctx.lineWidth = throughSelected ? 4.5 : 2.5;
          ctx.beginPath();
          ctx.moveTo(bx - nx * 0.5, by - ny * 0.5);
          ctx.lineTo(bx + nx * 0.5, by + ny * 0.5);
          ctx.stroke();
        }
      }
    }
    if (n.charge) {
      ctx.fillStyle = n.charge === "+" ? "#ff7b54" : "#4deeea";
      ctx.font = "bold 12px Segoe UI";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(n.charge, 22, -22);
    }

    if (currentLevelIdx === 1 && holdTimer > 0 && !levelSolved) {
      const barW = 260;
      const barH = 12;
      const bx = (WORLD_W - barW) / 2;
      const by = 54;
      const pct = Math.min(1, holdTimer / HOLD_DURATION);

      ctx.save();
      ctx.fillStyle = "rgba(20, 12, 7, 0.85)";
      ctx.strokeStyle = "rgba(245, 185, 66, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(bx, by, barW, barH);
      ctx.strokeRect(bx, by, barW, barH);

      ctx.fillStyle = "#f5b942";
      ctx.fillRect(bx + 2, by + 2, (barW - 4) * pct, barH - 4);

      ctx.fillStyle = "#f8ebd8";
      ctx.font = "bold 11px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText(`RESONANCE HOLD: ${holdTimer.toFixed(1)}s / ${HOLD_DURATION.toFixed(1)}s`, WORLD_W / 2, by + 26);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawNode(n) {
    ctx.save();
    ctx.translate(n.x, n.y);

    const isHovered = hoveredNode === n;
    const isSelected = selectedNode === n;
    if (isSelected && !n.locked) {
      ctx.strokeStyle = "#f5b942";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (isHovered && !n.locked) {
      ctx.strokeStyle = "rgba(77, 238, 234, 0.5)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (n.type === "emitter") {
      const col = COLOR_MAP[n.color];
      const pulse = 0.75 + 0.25 * Math.sin(animTime * 4);

      // Outer glowing corona
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
      glow.addColorStop(0, `rgba(${col.rgb}, ${0.55 * pulse})`);
      glow.addColorStop(0.5, `rgba(${col.rgb}, ${0.2 * pulse})`);
      glow.addColorStop(1, `rgba(${col.rgb}, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 46, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(degToRad(n.angle));

      // Colored light bands streaming into the spectroscope
      const bandColors = n.color === 7
        ? ["#ff3b5c", "#38e56b", "#3b82ff"]
        : [col.hex];
      bandColors.forEach((bHex, idx) => {
        const offset = (idx - (bandColors.length - 1) / 2) * 5;
        ctx.strokeStyle = bHex;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(16, offset);
        ctx.lineTo(34, offset);
        ctx.stroke();
      });

      // Emitter housing
      ctx.fillStyle = "#24150d";
      ctx.strokeStyle = col.hex;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Glowing core & nozzle
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = col.hex;
      ctx.beginPath();
      ctx.moveTo(14, -6);
      ctx.lineTo(26, 0);
      ctx.lineTo(14, 6);
      ctx.closePath();
      ctx.fill();
    } else if (n.type === "mirror" || n.type === "splitter") {
      ctx.rotate(degToRad(n.angle));
      // Base ring
      ctx.fillStyle = n.movable ? "rgba(77, 238, 234, 0.08)" : "rgba(255,255,255,0.04)";
      ctx.strokeStyle = n.movable ? "rgba(77, 238, 234, 0.35)" : "rgba(140,170,210,0.25)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Reflective bar
      ctx.strokeStyle = n.type === "splitter" ? "#7dd3fc" : "#e2e8f0";
      ctx.lineWidth = n.type === "splitter" ? 3 : 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(22, 0);
      ctx.stroke();
    } else if (n.type === "prism") {
      ctx.rotate(degToRad(n.angle));
      ctx.fillStyle = "rgba(140, 220, 255, 0.14)";
      ctx.strokeStyle = "#8be9fd";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = (i * 2 * Math.PI) / 3 - Math.PI / 2;
        const px = Math.cos(a) * 24;
        const py = Math.sin(a) * 24;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (n.type === "filter") {
      const col = COLOR_MAP[n.filterColor];
      ctx.fillStyle = `rgba(${col.rgb}, 0.18)`;
      ctx.strokeStyle = col.hex;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = col.hex;
      ctx.font = "bold 11px Segoe UI";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(col.name[0], 0, 1);
    } else if (n.type === "obelisk") {
      const req = COLOR_MAP[n.requiredColor];
      const lit = n.receivedColor === n.requiredColor;

      if (lit) {
        const pulse = 30 + Math.sin(animTime * 5) * 4;
        ctx.strokeStyle = `rgba(${req.rgb}, 0.45)`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, pulse, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Octagonal obelisk base
      ctx.fillStyle = lit ? `rgba(${req.rgb}, 0.25)` : "#131926";
      ctx.strokeStyle = req.hex;
      ctx.lineWidth = lit ? 3 : 2;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        const px = Math.cos(a) * 25;
        const py = Math.sin(a) * 25;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner gem
      ctx.fillStyle = lit ? "#ffffff" : req.hex;
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();

      // Elemental lock label & required light bands
      ctx.fillStyle = lit ? "#ffffff" : "rgba(248, 235, 216, 0.85)";
      ctx.font = "bold 10px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText(lit ? `${req.element.toUpperCase()} • ACTIVE` : req.element.toUpperCase(), 0, -33);

      const reqBands = [1, 2, 4].filter(bit => n.requiredColor & bit);
      const bandW = 10;
      const gap = 4;
      const totalW = reqBands.length * bandW + (reqBands.length - 1) * gap;
      reqBands.forEach((bit, idx) => {
        const bCol = COLOR_MAP[bit];
        const hasBand = (n.receivedColor & bit) !== 0;
        const bx = -totalW / 2 + idx * (bandW + gap);
        ctx.fillStyle = hasBand ? bCol.hex : `rgba(${bCol.rgb}, 0.25)`;
        ctx.strokeStyle = bCol.hex;
        ctx.lineWidth = 1;
        ctx.fillRect(bx, 31, bandW, 5);
        ctx.strokeRect(bx, 31, bandW, 5);
      });
    }

    if (n.charge) {
      ctx.fillStyle = n.charge === "+" ? "#ff7b54" : "#4deeea";
      ctx.font = "bold 12px Segoe UI";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(n.charge, 22, -22);
    }

    if (currentLevelIdx === 1 && holdTimer > 0 && !levelSolved) {
      const barW = 260;
      const barH = 12;
      const bx = (WORLD_W - barW) / 2;
      const by = 54;
      const pct = Math.min(1, holdTimer / HOLD_DURATION);

      ctx.save();
      ctx.fillStyle = "rgba(20, 12, 7, 0.85)";
      ctx.strokeStyle = "rgba(245, 185, 66, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(bx, by, barW, barH);
      ctx.strokeRect(bx, by, barW, barH);

      ctx.fillStyle = "#f5b942";
      ctx.fillRect(bx + 2, by + 2, (barW - 4) * pct, barH - 4);

      ctx.fillStyle = "#f8ebd8";
      ctx.font = "bold 11px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText(`RESONANCE HOLD: ${holdTimer.toFixed(1)}s / ${HOLD_DURATION.toFixed(1)}s`, WORLD_W / 2, by + 26);
      ctx.restore();
    }

    ctx.restore();
  }

  function render(now) {
    const dt = 0.016;
    animTime += dt;

    if (gameStarted && !levelSolved && !gameOver && timeRemaining > 0) {
      timeRemaining = Math.max(0, timeRemaining - dt);
      timeDisplay.textContent = `${Math.ceil(timeRemaining)}s`;
      timeDisplay.style.color = timeRemaining <= 15 ? "#ff5c5c" : "";
      if (timeRemaining <= 0) {
        gameOver = true;
        gameoverOverlay.classList.remove("hidden");
      }
    }

    // Level 2: require both elemental locks to stay matched for 3 seconds
    if (gameStarted && !levelSolved && currentLevelIdx === 1) {
      const obelisks = nodes.filter(n => n.type === "obelisk");
      const allLit = obelisks.length > 0 && obelisks.every(o => o.receivedColor === o.requiredColor);
      if (allLit) {
        holdTimer = Math.min(HOLD_DURATION, holdTimer + dt);
        if (holdTimer >= HOLD_DURATION) {
          levelSolved = true;
          playVictory();
          victorySubtitle.textContent = `Chamber aligned in ${moves} move${moves === 1 ? "" : "s"}.`;
          setTimeout(() => {
            victoryOverlay.classList.remove("hidden");
          }, 350);
        }
      } else {
        holdTimer = 0;
      }
    }

    const hasWind = !LEVELS[currentLevelIdx]?.noWind;
    let windWarning = false;
    let windActive = false;

    if (gameStarted && !levelSolved && hasWind) {
      windTimer += dt;
      if (windTimer >= 12) {
        windTimer = 0;
        windDir *= -1;
      } else if (windTimer >= 9.5) {
        windActive = true;
        let moved = false;
        for (const n of nodes) {
          if (!n.locked && n.movable && n.rail) {
            const { x1, y1, x2, y2 } = n.rail;
            const dx = x2 - x1;
            const dy = y2 - y1;
            const lenSq = dx * dx + dy * dy;
            let t = lenSq > 0 ? ((n.x - x1) * dx + (n.y - y1) * dy) / lenSq : 0;
            t = Math.max(0, Math.min(1, t + windDir * 0.08 * dt));
            const nx = x1 + dx * t;
            const ny = y1 + dy * t;
            if (canMoveTo(n, nx, ny)) {
              n.x = nx;
              n.y = ny;
              moved = true;
            }
          }
        }
        if (moved) updateRays();
      } else if (windTimer >= 6.5) {
        windWarning = true;
      }
    }

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const { scale, offsetX, offsetY } = getViewportTransform();
    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    drawDesertBackground();
    drawGrid();
    drawRails();

    // Warm desert dust motes (still when noWind is active)
    for (const d of dust) {
      if (hasWind) {
        const speedMul = windActive ? 4.5 : 1;
        d.x = (d.x + (d.vx + (windActive ? windDir * 45 : 0)) * dt * speedMul + WORLD_W) % WORLD_W;
        d.y = (d.y + d.vy * dt * speedMul + WORLD_H) % WORLD_H;
      }
      ctx.fillStyle = `rgba(255, 205, 130, ${d.alpha})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }

    drawRays();
    nodes.forEach(drawNode);

    if (windWarning || windActive) {
      ctx.save();
      ctx.fillStyle = windActive ? "rgba(255, 140, 66, 0.9)" : "rgba(245, 185, 66, 0.9)";
      ctx.font = "bold 13px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText(
        windActive ? "〰 DESERT WIND GUST 〰" : "⚠ DESERT WIND GUST INCOMING",
        WORLD_W / 2,
        WORLD_H - 22
      );
      if (currentLevelIdx === 1 && holdTimer > 0 && !levelSolved) {
      const barW = 260;
      const barH = 12;
      const bx = (WORLD_W - barW) / 2;
      const by = 54;
      const pct = Math.min(1, holdTimer / HOLD_DURATION);

      ctx.save();
      ctx.fillStyle = "rgba(20, 12, 7, 0.85)";
      ctx.strokeStyle = "rgba(245, 185, 66, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(bx, by, barW, barH);
      ctx.strokeRect(bx, by, barW, barH);

      ctx.fillStyle = "#f5b942";
      ctx.fillRect(bx + 2, by + 2, (barW - 4) * pct, barH - 4);

      ctx.fillStyle = "#f8ebd8";
      ctx.font = "bold 11px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText(`RESONANCE HOLD: ${holdTimer.toFixed(1)}s / ${HOLD_DURATION.toFixed(1)}s`, WORLD_W / 2, by + 26);
      ctx.restore();
    }

    ctx.restore();
    }

    if (currentLevelIdx === 1 && holdTimer > 0 && !levelSolved) {
      const barW = 260;
      const barH = 12;
      const bx = (WORLD_W - barW) / 2;
      const by = 54;
      const pct = Math.min(1, holdTimer / HOLD_DURATION);

      ctx.save();
      ctx.fillStyle = "rgba(20, 12, 7, 0.85)";
      ctx.strokeStyle = "rgba(245, 185, 66, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(bx, by, barW, barH);
      ctx.strokeRect(bx, by, barW, barH);

      ctx.fillStyle = "#f5b942";
      ctx.fillRect(bx + 2, by + 2, (barW - 4) * pct, barH - 4);

      ctx.fillStyle = "#f8ebd8";
      ctx.font = "bold 11px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText(`RESONANCE HOLD: ${holdTimer.toFixed(1)}s / ${HOLD_DURATION.toFixed(1)}s`, WORLD_W / 2, by + 26);
      ctx.restore();
    }

    ctx.restore();
    requestAnimationFrame(render);
  }

  // --- Input Handling ---
  function findNodeAt(wx, wy) {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      if (Math.hypot(wx - n.x, wy - n.y) <= 28) return n;
    }
    return null;
  }

  canvas.addEventListener("mousemove", e => {
    const rect = canvas.getBoundingClientRect();
    const { x, y } = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);

    if (draggingNode) {
      didDrag = true;
      const tx = x + dragOffset.x;
      const ty = y + dragOffset.y;
      if (draggingNode.rail) {
        const { x1, y1, x2, y2 } = draggingNode.rail;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const lenSq = dx * dx + dy * dy;
        const t = lenSq > 0 ? Math.max(0, Math.min(1, ((tx - x1) * dx + (ty - y1) * dy) / lenSq)) : 0;
        const nx = x1 + dx * t;
        const ny = y1 + dy * t;
        if (canMoveTo(draggingNode, nx, ny)) {
          draggingNode.x = nx;
          draggingNode.y = ny;
        }
      } else {
        draggingNode.x = Math.max(40, Math.min(WORLD_W - 40, tx));
        draggingNode.y = Math.max(40, Math.min(WORLD_H - 40, ty));
      }
      updateRays();
      return;
    }

    hoveredNode = findNodeAt(x, y);
    canvas.style.cursor = hoveredNode && !hoveredNode.locked ? "pointer" : "default";
  });

  canvas.addEventListener("mousedown", e => {
    if (!gameStarted || levelSolved || gameOver) return;
    const rect = canvas.getBoundingClientRect();
    const { x, y } = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    const node = findNodeAt(x, y);
    if (!node || node.locked) return;

    if (e.button === 2) {
      node.angle = normalizeAngle((node.angle || 0) - 45);
      moves++;
      playClick();
      updateRays();
      return;
    }

    if (node.movable) {
      draggingNode = node;
      dragOffset.x = node.x - x;
      dragOffset.y = node.y - y;
      didDrag = false;
    } else {
      node.angle = normalizeAngle((node.angle || 0) + 45);
      moves++;
      playClick();
      updateRays();
    }
  });

  window.addEventListener("mouseup", () => {
    if (draggingNode) {
      if (!didDrag) {
        draggingNode.angle = normalizeAngle((draggingNode.angle || 0) + 45);
        moves++;
        playClick();
        updateRays();
      } else {
        moves++;
        updateHUD();
      }
      draggingNode = null;
    }
  });

  canvas.addEventListener("contextmenu", e => e.preventDefault());

  window.addEventListener("keydown", e => {
    if (!gameStarted) return;
    const key = e.key.toLowerCase();

    if (key === "r") {
      loadLevel(currentLevelIdx);
      return;
    }

    if (e.key === "Tab") {
      e.preventDefault();
      const adjustable = nodes.filter(n => !n.locked);
      if (adjustable.length === 0) return;
      const idx = adjustable.indexOf(selectedNode);
      const step = e.shiftKey ? -1 : 1;
      selectedNode = adjustable[(idx + step + adjustable.length) % adjustable.length];
      playClick();
      return;
    }

    if (!selectedNode || levelSolved || gameOver) return;

    const dir =
      key === "a" || e.key === "ArrowLeft" || e.key === "ArrowUp"
        ? -1
        : key === "d" || e.key === "ArrowRight" || e.key === "ArrowDown"
        ? 1
        : 0;

    if (dir !== 0) {
      e.preventDefault();
      if (selectedNode.movable && selectedNode.rail) {
        const { x1, y1, x2, y2 } = selectedNode.rail;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const lenSq = dx * dx + dy * dy;
        let t = lenSq > 0 ? ((selectedNode.x - x1) * dx + (selectedNode.y - y1) * dy) / lenSq : 0;
        t = Math.max(0, Math.min(1, t + dir * 0.06));
        const nx = x1 + dx * t;
        const ny = y1 + dy * t;
        if (canMoveTo(selectedNode, nx, ny)) {
          selectedNode.x = nx;
          selectedNode.y = ny;
        }
      } else {
        selectedNode.angle = normalizeAngle((selectedNode.angle || 0) + dir * 45);
      }
      moves++;
      playClick();
      updateRays();
    }
  });

  btnStart.addEventListener("click", () => {
    gameStarted = true;
    startOverlay.classList.add("hidden");
    loadLevel(0);
    playClick();
  });

  btnPrev.addEventListener("click", () => loadLevel(currentLevelIdx - 1));
  btnNext.addEventListener("click", () => loadLevel(currentLevelIdx + 1));
  btnReset.addEventListener("click", () => loadLevel(currentLevelIdx));
  btnReplay.addEventListener("click", () => loadLevel(currentLevelIdx));
  btnRetry.addEventListener("click", () => loadLevel(currentLevelIdx));
  btnNextLevel.addEventListener("click", () => loadLevel(currentLevelIdx + 1));
  btnSound.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    btnSound.textContent = soundEnabled ? "🔊" : "🔇";
  });

  loadLevel(0);
  requestAnimationFrame(render);
})();
