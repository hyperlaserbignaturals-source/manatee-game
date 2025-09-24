const MANATEE_DEBRIS_PARTS = [
  { sx: 60,  sy: 60,  sw: 36, sh: 36 },
  { sx: 160, sy: 60,  sw: 36, sh: 36 },
  { sx: 260, sy: 60,  sw: 36, sh: 36 },
  { sx: 90,  sy: 150, sw: 36, sh: 36 },
  { sx: 180, sy: 160, sw: 36, sh: 36 },
  { sx: 270, sy: 150, sw: 36, sh: 36 },
  { sx: 70,  sy: 240, sw: 36, sh: 36 },
  { sx: 170, sy: 250, sw: 36, sh: 36 },
  { sx: 270, sy: 240, sw: 36, sh: 36 }
];

function preloadImages(manifest, onComplete) {
  let loaded = 0;
  let total = manifest.length;
  manifest.forEach(({ path, assign }) => {
    const img = new Image();
    img.onload = function() {
      assign(img);
      loaded++;
      if (loaded === total) onComplete();
    };
    img.src = path;
  });
}

const ASSETS = {
  images: {
    mermaid: null,
    manatee: null,
    seaweed: null,
    bubble: null,
    coral: null,
    mine: null,
    treasures: {
      small: null,
      medium: null,
      large: null,
      fake: null
    },
    manateeVariants: []
  },
  sounds: {
    collect: () => {},
    trap: () => {},
    complete: () => {},
    explosion: () => {}
  }
};

const imageManifest = [
  { key: 'mermaid', path: 'images/mermaid.png', assign: img => ASSETS.images.mermaid = img },
  { key: 'manatee', path: 'images/manatee.png', assign: img => { ASSETS.images.manatee = img; ASSETS.images.manateeVariants[0] = img; } },
  { key: 'seaweed', path: 'images/seaweed.png', assign: img => ASSETS.images.seaweed = img },
  { key: 'bubble', path: 'images/bubble.png', assign: img => ASSETS.images.bubble = img },
  { key: 'coral', path: 'images/coral.png', assign: img => ASSETS.images.coral = img },
  { key: 'mine', path: 'images/mine.png', assign: img => ASSETS.images.mine = img },
  { key: 'small', path: 'images/treasure_small.png', assign: img => { img.width=60; img.height=60; img.value=10; ASSETS.images.treasures.small = img; } },
  { key: 'medium', path: 'images/treasure_medium.png', assign: img => { img.width=60; img.height=60; img.value=10; ASSETS.images.treasures.medium = img; } },
  { key: 'large', path: 'images/treasure_large.png', assign: img => { img.width=60; img.height=60; img.value=10; ASSETS.images.treasures.large = img; } },
  { key: 'fake', path: 'images/treasure_fake.png', assign: img => { img.width=60; img.height=60; img.penalty=5; ASSETS.images.treasures.fake = img; } }
];

// DOM references
let startScreen, gameScreen, completionPopup, quitResultPopup;
let startButton, completionPlayAgainButton, completionReturnToStartButton;
let quitPlayAgainButton, quitReturnToStartButton;
let endGameButton;
let scoreValue, treasuresCollected, totalTreasures, finalScore, quitFinalScore, quitTreasuresCollected;
let timerValue, timeRemaining;
let completionTitle, completionMessage, quitTitle, quitMessage;
let canvas, ctx;

// Map and viewport constants
let GAME_WIDTH = 4800, GAME_HEIGHT = 3600;
const MANATEE_SPEED = 5, TOTAL_TREASURES = 24;
const CHEST_SIZE = 60;
const BUBBLE_COUNT = 120;
const SEAWEED_COUNT = 240;
const CORAL_COUNT = 80;
const WALL_THICKNESS = 34;
const PRE_GAME_TIMER = 3;
// Mermaid constants and state
const MERMAID_SPEED = MANATEE_SPEED;
const MERMAID_SIZE = 70;
const MERMAID_COLOR = "#db71bc";
const MERMAID_EXCLAMATION_TIME = 60; // 1s at 60fps
const MERMAID_CHASE_TIME = 480; // 8s at 60fps

const mermaid = {
  x: 600, y: 600, vx: 0, vy: 0,
  width: MERMAID_SIZE, height: MERMAID_SIZE,
  state: "roaming", // "roaming", "exclamation", "chase", "exhausted"
  stateTimer: 0,
  roamTarget: { x: 900, y: 900 },
  lastChaseTarget: { x: 600, y: 600 }
};

function resetMermaid() {
  mermaid.x = 600 + Math.random()*1200;
  mermaid.y = 600 + Math.random()*1200;
  mermaid.vx = 0; mermaid.vy = 0;
  mermaid.state = "roaming";
  mermaid.stateTimer = 0;
  mermaid.roamTarget = {
    x: mermaid.x + (Math.random()-0.5)*600,
    y: mermaid.y + (Math.random()-0.5)*400
  };
  mermaid.lastChaseTarget = { x: mermaid.x, y: mermaid.y };
}
const GAME_TIME_SECONDS = 90; // 1 minute 30 seconds

// State
let gameActive = false, score = 0, collectedTreasures = 0, gameTimer = GAME_TIME_SECONDS, gameStartTime = 0;
let treasures = [], walls = [], bubbles = [], seaweeds = [], corals = [];
let mines = [];
let explosionActive = false;
let debrisPieces = [];
let explosionTimer = 0;
let preGameCountdown = PRE_GAME_TIMER;
let preGameState = "count";
let timeInterval = null;
let preGameInterval = null;
const keysPressed = {};

let cameraX = 0, cameraY = 0;

const manatee = { x: CHEST_SIZE, y: CHEST_SIZE, width: 80, height: 60, speedX: 0, speedY: 0, moving: false, direction: 1 };
let manateeLastX = CHEST_SIZE, manateeLastY = CHEST_SIZE;

let playAgainAfterDeath = false;

// MOBILE/JOYSTICK SUPPORT
let isMobile = false;
let joystickActive = false, joystickX = 0, joystickY = 0;

// Fullscreen sizing: always use window.innerWidth/innerHeight for the canvas
let VIEWPORT_WIDTH = window.innerWidth;
let VIEWPORT_HEIGHT = window.innerHeight;

function updateViewportSize() {
  // Default: use full window
  VIEWPORT_WIDTH = window.innerWidth;
  VIEWPORT_HEIGHT = window.innerHeight;

  // If mobile, make the viewport wider (zoom out)
  if (isMobile) {
    // You can tweak these numbers for your preferred zoom!
    VIEWPORT_WIDTH = Math.min(window.innerWidth * 2.5, GAME_WIDTH);
    VIEWPORT_HEIGHT = Math.min(window.innerHeight * 2.5, GAME_HEIGHT);
  }

  if (canvas) {
    canvas.width = VIEWPORT_WIDTH;
    canvas.height = VIEWPORT_HEIGHT;
    canvas.style.position = "absolute";
    canvas.style.left = "0";
    canvas.style.top = "0";
    canvas.style.width = "100vw";
    canvas.style.height = "100vh";
    canvas.style.background = "#234";
  }
}

function isColliding(rect1, rect2) {
  return (
    rect1.x < rect2.x + rect2.width &&
    rect1.x + rect1.width > rect2.x &&
    rect1.y < rect2.y + rect2.height &&
    rect1.y + rect1.height > rect2.y
  );
}
// --- Mermaid Drawing ---
function drawMermaid() {
  const img = ASSETS.images.mermaid;
  if (img && img.complete) {
    ctx.save();
    ctx.drawImage(
      img,
      mermaid.x - cameraX,
      mermaid.y - cameraY,
      mermaid.width,
      mermaid.height
    );
    ctx.restore();
  } else {
    // Fallback: draw the colored ellipse if image not loaded yet
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(
      mermaid.x + mermaid.width/2 - cameraX,
      mermaid.y + mermaid.height/2 - cameraY,
      mermaid.width/2, mermaid.height/2,
      0, 0, Math.PI * 2
    );
    ctx.fillStyle = MERMAID_COLOR;
    ctx.fill();
    ctx.restore();
  }
}
function render() {
  cameraX = Math.max(0, Math.min(GAME_WIDTH - VIEWPORT_WIDTH, manatee.x + manatee.width/2 - VIEWPORT_WIDTH/2));
  cameraY = Math.max(0, Math.min(GAME_HEIGHT - VIEWPORT_HEIGHT, manatee.y + manatee.height/2 - VIEWPORT_HEIGHT/2));

  ctx.clearRect(0, 0, VIEWPORT_WIDTH, VIEWPORT_HEIGHT);

  // Background gradient
  const gradient = ctx.createLinearGradient(0, 0, 0, VIEWPORT_HEIGHT);
  gradient.addColorStop(0, '#1a75ff');
  gradient.addColorStop(1, '#003366');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEWPORT_WIDTH, VIEWPORT_HEIGHT);

  // Draw mermaid
drawMermaid();

  // Draw corals
  for (const c of corals) {
    const img = ASSETS.images.coral;
    if (img) {
      ctx.save();
      ctx.globalAlpha = 0.98;
      ctx.drawImage(img, c.x - cameraX, c.y - cameraY, c.width, c.height);
      ctx.restore();
    } else {
      ctx.save();
      ctx.fillStyle = "#cc4e5b";
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.arc(c.x + c.width/2 - cameraX, c.y + c.height/2 - cameraY, c.width/2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  // Draw seaweed
  for (const s of seaweeds) {
    const img = ASSETS.images.seaweed;
    if (img) {
      ctx.save();
      ctx.globalAlpha = 0.93;
      ctx.drawImage(img, s.x - cameraX, s.y - cameraY, s.width, s.height);
      ctx.restore();
    } else {
      ctx.save();
      ctx.fillStyle = "green";
      ctx.globalAlpha = 0.6;
      ctx.fillRect(s.x - cameraX, s.y - cameraY, s.width, s.height);
      ctx.restore();
    }
  }
  // Draw maze walls
  for (const w of walls) {
    ctx.save();
    ctx.fillStyle = '#2b3e2f';
    ctx.globalAlpha = 0.95;
    ctx.fillRect(w.x - cameraX, w.y - cameraY, w.width, w.height);
    ctx.restore();
  }
  // Draw bubbles
  for (const b of bubbles) {
    const img = ASSETS.images.bubble;
    if (img) {
      ctx.save();
      ctx.globalAlpha = 0.6;
      ctx.drawImage(img, b.x - b.radius - cameraX, b.y - b.radius - cameraY, b.radius * 2, b.radius * 2);
      ctx.restore();
    } else {
      ctx.save();
      ctx.beginPath();
      ctx.arc(b.x - cameraX, b.y - cameraY, b.radius, 0, 2 * Math.PI);
      ctx.fillStyle = "rgba(200,220,255,0.5)";
      ctx.fill();
      ctx.restore();
    }
  }
  // Draw treasures
  for (const t of treasures) {
    if (!t.collected) {
      const img = ASSETS.images.treasures[t.type];
      if (img) {
        ctx.drawImage(img, t.x - cameraX, t.y - cameraY, CHEST_SIZE, CHEST_SIZE);
      } else {
        ctx.save();
        ctx.fillStyle = "gold";
        ctx.fillRect(t.x - cameraX, t.y - cameraY, CHEST_SIZE, CHEST_SIZE);
        ctx.restore();
      }
    }
  }
  // Draw mines
  for (const mine of mines) {
    const img = ASSETS.images.mine;
    ctx.save();
    if (img) {
      ctx.globalAlpha = 1;
      ctx.drawImage(img, mine.x - cameraX, mine.y - cameraY, mine.width, mine.height);
    } else {
      ctx.fillStyle = "darkred";
      ctx.beginPath();
      ctx.arc(mine.x + mine.width/2 - cameraX, mine.y + mine.height/2 - cameraY, mine.width/2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Draw manatee or explosion animation
  if (explosionActive) {
    drawExplosionAndDebris();
  } else {
    const manateeImage = ASSETS.images.manatee;
    ctx.save();
    ctx.translate(manatee.x + manatee.width / 2 - cameraX, manatee.y + manatee.height / 2 - cameraY);
    if (manatee.direction === -1) ctx.scale(-1, 1);
    if (manateeImage instanceof Image && manateeImage.complete) {
      ctx.drawImage(manateeImage, -manatee.width / 2, -manatee.height / 2, manatee.width, manatee.height);
    } else {
      ctx.fillStyle = "gray";
      ctx.fillRect(-manatee.width / 2, -manatee.height / 2, manatee.width, manatee.height);
    }
    ctx.restore();
  }

  // Minimap
  drawMinimap();

  // Pre-game countdown overlay (dimmed transparent, but world is loaded)
  if (!gameActive && (preGameCountdown > 0 || preGameState === "start")) {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "black";
    ctx.fillRect(0, 0, VIEWPORT_WIDTH, VIEWPORT_HEIGHT);
    ctx.globalAlpha = 1;
    ctx.font = "bold 120px Arial";
    ctx.fillStyle = "white";
    ctx.textAlign = "center";
    if (preGameState === "start") {
      ctx.fillText("Start!", VIEWPORT_WIDTH / 2, VIEWPORT_HEIGHT / 2);
    } else {
      ctx.fillText(preGameCountdown, VIEWPORT_WIDTH / 2, VIEWPORT_HEIGHT / 2);
    }
    ctx.restore();
  }
}

function drawMinimap() {
  const MM_WIDTH = 240;
  const MM_HEIGHT = 180;
  const MM_MARGIN = 20;
  const MM_X = MM_MARGIN;
  const MM_Y = VIEWPORT_HEIGHT - MM_HEIGHT - MM_MARGIN;
  ctx.save();
  ctx.globalAlpha = 0.7;
  ctx.fillStyle = "#222";
  ctx.fillRect(MM_X, MM_Y, MM_WIDTH, MM_HEIGHT);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.strokeRect(MM_X, MM_Y, MM_WIDTH, MM_HEIGHT);

  const scaleX = MM_WIDTH / GAME_WIDTH;
  const scaleY = MM_HEIGHT / GAME_HEIGHT;

  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = "#2b3e2f";
  for (const w of walls) {
    ctx.fillRect(
      MM_X + w.x * scaleX,
      MM_Y + w.y * scaleY,
      Math.max(1, w.width * scaleX),
      Math.max(1, w.height * scaleY)
    );
  }
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = 0.8;
  for (const t of treasures) {
    if (!t.collected) {
      ctx.fillStyle = "#ffd700";
      ctx.fillRect(
        MM_X + t.x * scaleX,
        MM_Y + t.y * scaleY,
        Math.max(2, CHEST_SIZE * scaleX),
        Math.max(2, CHEST_SIZE * scaleY)
      );
    }
  }
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = 0.8;
  for (const mine of mines) {
    ctx.fillStyle = "#ff3131";
    ctx.beginPath();
    ctx.arc(
      MM_X + (mine.x + mine.width / 2) * scaleX,
      MM_Y + (mine.y + mine.height / 2) * scaleY,
      Math.max(3, mine.width * scaleX / 2),
      0, Math.PI * 2
    );
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = "#76e3ff";
  ctx.lineWidth = 3;
  ctx.strokeRect(
    MM_X + cameraX * scaleX,
    MM_Y + cameraY * scaleY,
    VIEWPORT_WIDTH * scaleX,
    VIEWPORT_HEIGHT * scaleY
  );

  ctx.beginPath();
  ctx.arc(
    MM_X + (manatee.x + manatee.width / 2) * scaleX,
    MM_Y + (manatee.y + manatee.height / 2) * scaleY,
    8, 0, Math.PI * 2
  );
  ctx.fillStyle = "#ffe5b4";
  ctx.strokeStyle = "#555";
  ctx.lineWidth = 1;
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function generateMazeWalls() {
  const walls = [];
  const cols = 28;
  const rows = 14;
  const cellW = GAME_WIDTH / cols;
  const cellH = GAME_HEIGHT / rows;
  let mazeTemplate = [];
  for (let r = 0; r < rows; r++) {
    let row = "";
    for (let c = 0; c < cols; c++) {
      if (r === 0 || r === rows-1 || c === 0 || c === cols-1) {
        row += "1";
      } else if ((r % 3 === 0 && c % 3 !== 0) || (c % 5 === 0 && r % 2 === 0)) {
        row += "1";
      } else {
        row += "0";
      }
    }
    mazeTemplate.push(row);
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols - 1; c++) {
      if (mazeTemplate[r][c] !== mazeTemplate[r][c + 1]) {
        let x = (c + 1) * cellW - WALL_THICKNESS / 2;
        if (x < 0) x = 0;
        if (x + WALL_THICKNESS > GAME_WIDTH) x = GAME_WIDTH - WALL_THICKNESS;
        walls.push({
          x: x,
          y: r * cellH,
          width: WALL_THICKNESS,
          height: cellH
        });
      }
    }
  }
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols; c++) {
      if (mazeTemplate[r][c] !== mazeTemplate[r + 1][c]) {
        let y = (r + 1) * cellH - WALL_THICKNESS / 2;
        if (y < 0) y = 0;
        if (y + WALL_THICKNESS > GAME_HEIGHT) y = GAME_HEIGHT - WALL_THICKNESS;
        walls.push({
          x: c * cellW,
          y: y,
          width: cellW,
          height: WALL_THICKNESS
        });
      }
    }
  }
  walls.push({ x: 0, y: 0, width: GAME_WIDTH, height: WALL_THICKNESS });
  walls.push({ x: 0, y: GAME_HEIGHT - WALL_THICKNESS, width: GAME_WIDTH, height: WALL_THICKNESS });
  walls.push({ x: 0, y: 0, width: WALL_THICKNESS, height: GAME_HEIGHT });
  walls.push({ x: GAME_WIDTH - WALL_THICKNESS, y: 0, width: WALL_THICKNESS, height: GAME_HEIGHT });
  return walls;
}

function generateBubbles() {
  const bubbles = [];
  for (let i = 0; i < BUBBLE_COUNT; i++) {
    bubbles.push({
      x: Math.random() * (GAME_WIDTH - 30) + 15,
      y: Math.random() * (GAME_HEIGHT - 200) + 100,
      radius: Math.random() * 12 + 8,
      speed: Math.random() * 0.7 + 0.3
    });
  }
  return bubbles;
}

function generateSeaweeds() {
  const seaweeds = [];
  const count = SEAWEED_COUNT;
  const spacing = GAME_WIDTH / count;
  for (let i = 0; i < count; i++) {
    const seaweedWidth = 60 + Math.random() * 70;
    const seaweedHeight = 160 + Math.random() * 140;
    let x = (i * spacing) + Math.random() * 30;
    seaweeds.push({
      x,
      y: GAME_HEIGHT - seaweedHeight + Math.random() * 50,
      width: seaweedWidth,
      height: seaweedHeight
    });
  }
  return seaweeds;
}

function generateCorals() {
  const corals = [];
  const count = CORAL_COUNT;
  for (let i = 0; i < count; i++) {
    const coralWidth = 120 + Math.random() * 180;
    const coralHeight = 100 + Math.random() * 230;
    let x = (i * GAME_WIDTH / count) + Math.random() * 50;
    corals.push({
      x,
      y: GAME_HEIGHT - coralHeight + Math.random() * 30,
      width: coralWidth,
      height: coralHeight
    });
  }
  return corals;
}

function generateMines() {
  const mines = [];
  mines.push({
    x: 600, y: 900, width: 80, height: 80,
    baseX: 600, range: 400, speed: 4, direction: 1
  });
  mines.push({
    x: 2000, y: 1100, width: 80, height: 80,
    baseX: 2000, range: 600, speed: 3, direction: -1
  });
  mines.push({
    x: GAME_WIDTH / 2 - 40, y: GAME_HEIGHT / 2 - 80,
    width: 80, height: 80,
    baseY: GAME_HEIGHT / 2 - 80, range: 1200, speed: 5, direction: 1
  });
  mines.push({
    x: GAME_WIDTH / 4, y: GAME_HEIGHT / 3,
    width: 80, height: 80,
    baseY: GAME_HEIGHT / 3, range: 900, speed: 3, direction: 1
  });
  return mines;
}

function getValidTreasurePositions(walls) {
  const cols = 28;
  const rows = 14;
  const cellW = GAME_WIDTH / cols;
  const cellH = GAME_HEIGHT / rows;
  const validPositions = [];
  let mazeTemplate = [];
  for (let r = 0; r < rows; r++) {
    let row = "";
    for (let c = 0; c < cols; c++) {
      if (r === 0 || r === rows-1 || c === 0 || c === cols-1) {
        row += "1";
      } else if ((r % 3 === 0 && c % 3 !== 0) || (c % 5 === 0 && r % 2 === 0)) {
        row += "1";
      } else {
        row += "0";
      }
    }
    mazeTemplate.push(row);
  }
  for (let r = 0; r < mazeTemplate.length; r++) {
    for (let c = 0; c < mazeTemplate[r].length; c++) {
      if (mazeTemplate[r][c] === "0") {
        validPositions.push({
          x: c * cellW + cellW/2 - CHEST_SIZE/2,
          y: r * cellH + cellH/2 - CHEST_SIZE/2
        });
      }
    }
  }
  return validPositions;
}

function startExplosion(mineIndex) {
  explosionActive = true;
  debrisPieces = [];
  explosionTimer = 0;
  if (typeof mineIndex === "number") {
    mines.splice(mineIndex,1);
  }
  for (let i = 0; i < 9; i++) {
    const angle = (Math.PI * 2) * (i / 9) + Math.random() * 0.3 - 0.15;
    const speed = 6 + Math.random() * 4;
    debrisPieces.push({
      partIdx: i,
      x: manatee.x + manatee.width/2,
      y: manatee.y + manatee.height/2,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.12
    });
  }
}

function drawExplosionAndDebris() {
  const manateeImg = ASSETS.images.manatee;
  for (const d of debrisPieces) {
    ctx.save();
    ctx.translate(d.x - cameraX, d.y - cameraY);
    ctx.rotate(d.rot);
    const part = MANATEE_DEBRIS_PARTS[d.partIdx];
    let drewImage = false;
    if (manateeImg) {
      ctx.drawImage(
        manateeImg,
        part.sx, part.sy, part.sw, part.sh,
        -part.sw/2, -part.sh/2, part.sw, part.sh
      );
      drewImage = true;
    }
    if (!drewImage) {
      ctx.fillStyle = "#bbb";
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(part.sw, part.sh)/2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - explosionTimer/60);
  ctx.beginPath();
  ctx.arc(manatee.x + manatee.width/2 - cameraX, manatee.y + manatee.height/2 - cameraY, 120 + explosionTimer*2, 0, Math.PI*2);
  ctx.fillStyle = "rgba(255,200,60,0.3)";
  ctx.fill();
  ctx.restore();
}

function updateMermaid() {
  if (mermaid.state === "roaming") {
    let dx = mermaid.roamTarget.x - mermaid.x;
    let dy = mermaid.roamTarget.y - mermaid.y;
    let dist = Math.sqrt(dx*dx + dy*dy);
    if (dist < 40) {
      mermaid.roamTarget.x = mermaid.x + (Math.random()-0.5)*400;
      mermaid.roamTarget.y = mermaid.y + (Math.random()-0.5)*400;
      mermaid.roamTarget.x = Math.max(0, Math.min(GAME_WIDTH-mermaid.width, mermaid.roamTarget.x));
      mermaid.roamTarget.y = Math.max(0, Math.min(GAME_HEIGHT-mermaid.height, mermaid.roamTarget.y));
    }
    let step = 2.3;
    if (dist > step) {
      mermaid.x += step * dx/dist;
      mermaid.y += step * dy/dist;
    }
    if (isColliding(mermaid, manatee)) {
      mermaid.state = "exclamation";
      mermaid.stateTimer = MERMAID_EXCLAMATION_TIME;
      mermaid.lastChaseTarget = { x: mermaid.x, y: mermaid.y };
    }
  } else if (mermaid.state === "exclamation") {
    mermaid.stateTimer--;
    if (mermaid.stateTimer <= 0) {
      mermaid.state = "chase";
      mermaid.stateTimer = MERMAID_CHASE_TIME;
    }
  } else if (mermaid.state === "chase") {
    let dx = manatee.x - mermaid.x;
    let dy = manatee.y - mermaid.y;
    let dist = Math.sqrt(dx*dx + dy*dy);
    if (dist > 0.1) {
      let step = MERMAID_SPEED;
      mermaid.x += step * dx/dist;
      mermaid.y += step * dy/dist;
    }
    if (isColliding(mermaid, manatee)) {
      startExplosion(); // Mermaid triggers explosion/game over
    }
    mermaid.stateTimer--;
    if (mermaid.stateTimer <= 0) {
      mermaid.state = "exhausted";
      mermaid.stateTimer = 240; // 4 seconds before roaming again
      mermaid.roamTarget = { x: mermaid.x + (Math.random()-0.5)*120, y: mermaid.y + (Math.random()-0.5)*120 };
    }
  } else if (mermaid.state === "exhausted") {
    let dx = mermaid.roamTarget.x - mermaid.x;
    let dy = mermaid.roamTarget.y - mermaid.y;
    let dist = Math.sqrt(dx*dx + dy*dy);
    let step = 1.2;
    if (dist > step) {
      mermaid.x += step * dx/dist;
      mermaid.y += step * dy/dist;
    }
    mermaid.stateTimer--;
    if (mermaid.stateTimer <= 0) {
      mermaid.state = "roaming";
      mermaid.roamTarget = {
        x: mermaid.x + (Math.random()-0.5)*400,
        y: mermaid.y + (Math.random()-0.5)*400
      };
      mermaid.roamTarget.x = Math.max(0, Math.min(GAME_WIDTH-mermaid.width, mermaid.roamTarget.x));
      mermaid.roamTarget.y = Math.max(0, Math.min(GAME_HEIGHT-mermaid.height, mermaid.roamTarget.y));
    }
  }
  mermaid.x = Math.max(0, Math.min(GAME_WIDTH-mermaid.width, mermaid.x));
  mermaid.y = Math.max(0, Math.min(GAME_HEIGHT-mermaid.height, mermaid.y));
}

// ...rest of your file unchanged...

document.addEventListener('DOMContentLoaded', () => {
  preloadImages(imageManifest, function() {
    startScreen = document.getElementById('start-screen');
    gameScreen = document.getElementById('game-screen');
    completionPopup = document.getElementById('completion-popup');
    quitResultPopup = document.getElementById('quit-result-popup');
    startButton = document.getElementById('start-button');
    completionPlayAgainButton = document.getElementById('completion-play-again-button');
    completionReturnToStartButton = document.getElementById('completion-return-to-start-button');
    quitPlayAgainButton = document.getElementById('quit-play-again-button');
    quitReturnToStartButton = document.getElementById('quit-return-to-start-button');
    endGameButton = document.getElementById('end-game-button');
    scoreValue = document.getElementById('score-value');
    treasuresCollected = document.getElementById('treasures-collected');
    totalTreasures = document.getElementById('total-treasures');
    finalScore = document.getElementById('final-score');
    quitFinalScore = document.getElementById('quit-final-score');
    quitTreasuresCollected = document.getElementById('quit-treasures-collected');
    timerValue = document.getElementById('timer-value');
    timeRemaining = document.getElementById('time-remaining');
    completionTitle = document.getElementById('completion-title');
    completionMessage = document.getElementById('completion-message');
    quitTitle = document.getElementById('quit-title');
    quitMessage = document.getElementById('quit-message');

    canvas = document.getElementById('game-canvas');
    updateViewportSize();
    ctx = canvas.getContext('2d');

    function detectMobile() {
      return window.innerWidth < 800 || /Android|iPhone|iPad|iPod|Opera Mini|IEMobile|Mobile/i.test(navigator.userAgent);
    }
    isMobile = detectMobile();

    const joystickContainer = document.getElementById('joystick-container');
    const joystickBase = document.getElementById('joystick-base');
    const joystickStick = document.getElementById('joystick-stick');

    if (isMobile && joystickContainer && joystickBase && joystickStick) {
      joystickContainer.style.display = 'block';

      let baseRect, stickRect, startX, startY;

      joystickStick.addEventListener('touchstart', function(e) {
        e.preventDefault();
        joystickActive = true;
        baseRect = joystickBase.getBoundingClientRect();
        stickRect = joystickStick.getBoundingClientRect();
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
      });
      window.addEventListener('touchend', function(e) {
        joystickActive = false;
        joystickX = 0; joystickY = 0;
        joystickStick.style.left = '40px';
        joystickStick.style.top = '40px';
      });
      window.addEventListener('touchmove', function(e) {
        if (!joystickActive) return;
        let touch = e.touches[0];
        let dx = touch.clientX - baseRect.left - 60;
        let dy = touch.clientY - baseRect.top - 60;
        let dist = Math.sqrt(dx*dx + dy*dy);
        let maxDist = 40;
        if (dist > maxDist) {
          dx = dx * maxDist / dist;
          dy = dy * maxDist / dist;
        }
        joystickX = dx / maxDist;
        joystickY = dy / maxDist;
        joystickStick.style.left = (40 + dx) + 'px';
        joystickStick.style.top = (40 + dy) + 'px';
      });
    }

    const gameInfo = document.querySelector('.game-info');
    const toggleHudBtn = document.getElementById('toggle-hud-button');
    let hudVisible = true;
    function setHUDVisible(visible) {
      if (gameInfo) {
        gameInfo.style.display = visible ? '' : 'none';
      }
      hudVisible = visible;
      if (toggleHudBtn) {
        toggleHudBtn.textContent = visible ? 'Hide HUD' : 'Show HUD';
      }
    }
    function showScreen(target) {
      startScreen.classList.add('hidden');
      gameScreen.classList.add('hidden');
      completionPopup.classList.add('hidden');
      quitResultPopup.classList.add('hidden');

      // HUD visible only if game is running and gameScreen is shown
      if (target === gameScreen && preGameState === "running" && gameActive && !explosionActive) {
        setHUDVisible(true);
      } else {
        setHUDVisible(false);
      }

      if (target) target.classList.remove('hidden');
    }

    startButton.addEventListener('click', () => {
      playAgainAfterDeath = false;
      startPreGameCountdown();
    });

    completionPlayAgainButton.addEventListener('click', () => {
      playAgainAfterDeath = true;
      startPreGameCountdown();
    });
    quitPlayAgainButton.addEventListener('click', () => {
      playAgainAfterDeath = true;
      startPreGameCountdown();
    });

    completionReturnToStartButton.addEventListener('click', () => showScreen(startScreen));
    quitReturnToStartButton.addEventListener('click', () => showScreen(startScreen));

    if (endGameButton) {
      endGameButton.addEventListener('click', () => {
        showGameEndedResult();
      });
    }
    function showGameEndedResult() {
      gameActive = false;
      clearInterval(timeInterval);
      setHUDVisible(false);
      showScreen(quitResultPopup);
      quitTitle.textContent = "Game Ended!";
      quitMessage.textContent = "Your progress before ending:";
      quitFinalScore.textContent = score;
      quitTreasuresCollected.textContent = collectedTreasures;
    }

    function startPreGameCountdown() {
      showScreen(gameScreen);
      setHUDVisible(false); // Hide HUD during countdown
      preGameCountdown = PRE_GAME_TIMER;
      preGameState = "count";
      render();
      if (preGameInterval) clearInterval(preGameInterval);
      preGameInterval = setInterval(() => {
        // Debug log to help you see what's happening!
        console.log("Countdown:", preGameCountdown, "State:", preGameState, "gameActive:", gameActive);

        if (preGameCountdown > 1) {
          preGameCountdown--;
        } else if (preGameCountdown === 1) {
          preGameCountdown = 0;
          preGameState = "start";
        } else if (preGameState === "start") {
          clearInterval(preGameInterval);
          preGameState = "running";
          initGame(true); // <-- Game starts here!
          playAgainAfterDeath = false;
          setHUDVisible(true); // Show HUD now
          return;
        }
        render();
      }, 1000);
    }

    function initGame(relocateManatee = true) {
      score = 0;
      collectedTreasures = 0;
      gameActive = true;
      explosionActive = false;
      debrisPieces = [];
      explosionTimer = 0;
      gameTimer = GAME_TIME_SECONDS;
      gameStartTime = Date.now();

      treasures = [];
      walls = generateMazeWalls();
      bubbles = generateBubbles();
      seaweeds = generateSeaweeds();
      corals = generateCorals();
      mines = generateMines();

      let validPositions = getValidTreasurePositions(walls);

      if (relocateManatee) {
        let spawnIndex = Math.floor(Math.random() * validPositions.length);
        manatee.x = validPositions[spawnIndex].x;
        manatee.y = validPositions[spawnIndex].y;
        manateeLastX = manatee.x;
        manateeLastY = manatee.y;
      } else {
        manatee.x = manateeLastX;
        manatee.y = manateeLastY;
      }

      treasures = [];
      let placed = 0;
      let usedIndices = new Set();
      while (placed < TOTAL_TREASURES && usedIndices.size < validPositions.length) {
        let idx = Math.floor(Math.random() * validPositions.length);
        if (usedIndices.has(idx)) continue;
        usedIndices.add(idx);
        const pos = validPositions[idx];
        const tType = "small";
        treasures.push({
          x: pos.x,
          y: pos.y,
          width: CHEST_SIZE,
          height: CHEST_SIZE,
          type: tType,
          collected: false,
          value: 10
        });
        placed++;
      }

      if (totalTreasures) totalTreasures.textContent = TOTAL_TREASURES;
      updateScoreDisplay();
      updateTimerDisplay();
      if (timeInterval) clearInterval(timeInterval);
      timeInterval = setInterval(updateTimerDisplay, 200);

      requestAnimationFrame(gameLoop); // <-- Crucial for starting the game!
    }

    function updateScoreDisplay() {
      if (scoreValue) scoreValue.textContent = score;
      if (treasuresCollected) treasuresCollected.textContent = collectedTreasures;
      if (totalTreasures) totalTreasures.textContent = TOTAL_TREASURES;
    }

    function updateTimerDisplay() {
      if (!gameActive) return;
      const elapsed = Math.floor((Date.now() - gameStartTime) / 1000);
      const remaining = Math.max(0, gameTimer - elapsed);
      if (timerValue) timerValue.textContent = remaining;
      if (timeRemaining) timeRemaining.textContent = remaining + "s";
      if (remaining <= 0) {
        endGame(true);
      }
    }

    function endGame(timeUp = false) {
      gameActive = false;
      clearInterval(timeInterval);
      setHUDVisible(false); // Hide HUD on end game
      showScreen(completionPopup);
      completionTitle.textContent = collectedTreasures >= TOTAL_TREASURES ? "Congratulations!" : (timeUp ? "Time's up!" : "Game Over!");
      completionMessage.textContent = collectedTreasures >= TOTAL_TREASURES
        ? "You found all the treasures!"
        : "Your final score and progress:";
      finalScore.textContent = score;
      timeRemaining.textContent = timerValue.textContent;
    }

    function gameLoop(timestamp) {
      if (!gameActive && !explosionActive) return;

      for (const b of bubbles) {
        b.y -= b.speed;
        if (b.y + b.radius < 0) {
          b.y = GAME_HEIGHT + b.radius;
          b.x = Math.random() * (GAME_WIDTH - 30) + 15;
          b.radius = Math.random() * 12 + 8;
          b.speed = Math.random() * 0.7 + 0.3;
        }
      }

      for (let i = mines.length - 1; i >= 0; i--) {
        const mine = mines[i];
        if (mine.baseX !== undefined) {
          mine.x += mine.speed * mine.direction;
          if (mine.x > mine.baseX + mine.range || mine.x < mine.baseX - mine.range) {
            mine.direction *= -1;
          }
        } else if (mine.baseY !== undefined) {
          mine.y += mine.speed * mine.direction;
          if (mine.y > mine.baseY + mine.range || mine.y < mine.baseY - mine.range) {
            mine.direction *= -1;
          }
        }
        if (!explosionActive && isColliding(manatee, mine)) {
          startExplosion(i);
        }
      }

      // MOVEMENT LOGIC (JOYSTICK OR KEYBOARD)
      let moveX = 0, moveY = 0;
      if (isMobile && joystickActive) {
        moveX += MANATEE_SPEED * joystickX;
        moveY += MANATEE_SPEED * joystickY;
        if (moveX < 0) manatee.direction = -1;
        if (moveX > 0) manatee.direction = 1;
      } else {
        if (keysPressed['ArrowLeft'] || keysPressed['a']) {
          moveX -= MANATEE_SPEED;
          manatee.direction = -1;
        }
        if (keysPressed['ArrowRight'] || keysPressed['d']) {
          moveX += MANATEE_SPEED;
          manatee.direction = 1;
        }
        if (keysPressed['ArrowUp'] || keysPressed['w']) {
          moveY -= MANATEE_SPEED;
        }
        if (keysPressed['ArrowDown'] || keysPressed['s']) {
          moveY += MANATEE_SPEED;
        }
      }
      // Mermaid AI update
      updateMermaid();

      if (!explosionActive) {
        if (moveX !== 0) {
          const tempRectX = { ...manatee, x: manatee.x + moveX };
          let collidedX = false;
          for (const wall of walls) {
            if (isColliding(tempRectX, wall)) {
              collidedX = true;
              break;
            }
          }
          if (!collidedX) manatee.x += moveX;
        }
        if (moveY !== 0) {
          const tempRectY = { ...manatee, y: manatee.y + moveY };
          let collidedY = false;
          for (const wall of walls) {
            if (isColliding(tempRectY, wall)) {
              collidedY = true;
              break;
            }
          }
          if (!collidedY) manatee.y += moveY;
        }
        manateeLastX = manatee.x;
        manateeLastY = manatee.y;
        for (const t of treasures) {
          if (!t.collected && isColliding(manatee, t)) {
            t.collected = true;
            score += t.value;
            collectedTreasures += 1;
            updateScoreDisplay();
          }
        }
        if (collectedTreasures >= TOTAL_TREASURES) {
          endGame(true);
          return;
        }
      } else {
        explosionTimer++;
        for (const d of debrisPieces) {
          d.x += d.vx;
          d.y += d.vy;
          d.rot += d.rotSpeed;
        }
        if (explosionTimer > 180) {
          endGame(false);
          return;
        }
      }
      render();
      requestAnimationFrame(gameLoop);
    }

    // Event listeners
    document.addEventListener('keydown', (e) => {
      keysPressed[e.key] = true;
    });
    document.addEventListener('keyup', (e) => {
      keysPressed[e.key] = false;
    });

    showScreen(startScreen);

    toggleHudBtn.addEventListener('click', () => {
      hudVisible = !hudVisible;
      setHUDVisible(hudVisible);
    });

    window.addEventListener('resize', () => {
      updateViewportSize();
      render();
    });

    // ----------- FIXED render() function -----------
    function render() {
      cameraX = Math.max(0, Math.min(GAME_WIDTH - VIEWPORT_WIDTH, manatee.x + manatee.width/2 - VIEWPORT_WIDTH/2));
      cameraY = Math.max(0, Math.min(GAME_HEIGHT - VIEWPORT_HEIGHT, manatee.y + manatee.height/2 - VIEWPORT_HEIGHT/2));

      ctx.clearRect(0, 0, VIEWPORT_WIDTH, VIEWPORT_HEIGHT);

      // Background gradient
      const gradient = ctx.createLinearGradient(0, 0, 0, VIEWPORT_HEIGHT);
      gradient.addColorStop(0, '#1a75ff');
      gradient.addColorStop(1, '#003366');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, VIEWPORT_WIDTH, VIEWPORT_HEIGHT);

      // Draw mermaid
      drawMermaid();

      // Draw corals
      for (const c of corals) {
        const img = ASSETS.images.coral;
        if (img) {
          ctx.save();
          ctx.globalAlpha = 0.98;
          ctx.drawImage(img, c.x - cameraX, c.y - cameraY, c.width, c.height);
          ctx.restore();
        } else {
          ctx.save();
          ctx.fillStyle = "#cc4e5b";
          ctx.globalAlpha = 0.7;
          ctx.beginPath();
          ctx.arc(c.x + c.width/2 - cameraX, c.y + c.height/2 - cameraY, c.width/2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      // Draw seaweed
      for (const s of seaweeds) {
        const img = ASSETS.images.seaweed;
        if (img) {
          ctx.save();
          ctx.globalAlpha = 0.93;
          ctx.drawImage(img, s.x - cameraX, s.y - cameraY, s.width, s.height);
          ctx.restore();
        } else {
          ctx.save();
          ctx.fillStyle = "green";
          ctx.globalAlpha = 0.6;
          ctx.fillRect(s.x - cameraX, s.y - cameraY, s.width, s.height);
          ctx.restore();
        }
      }
      // Draw maze walls
      for (const w of walls) {
        ctx.save();
        ctx.fillStyle = '#2b3e2f';
        ctx.globalAlpha = 0.95;
        ctx.fillRect(w.x - cameraX, w.y - cameraY, w.width, w.height);
        ctx.restore();
      }
      // Draw bubbles
      for (const b of bubbles) {
        const img = ASSETS.images.bubble;
        if (img) {
          ctx.save();
          ctx.globalAlpha = 0.6;
          ctx.drawImage(img, b.x - b.radius - cameraX, b.y - b.radius - cameraY, b.radius * 2, b.radius * 2);
          ctx.restore();
        } else {
          ctx.save();
          ctx.beginPath();
          ctx.arc(b.x - cameraX, b.y - cameraY, b.radius, 0, 2 * Math.PI);
          ctx.fillStyle = "rgba(200,220,255,0.5)";
          ctx.fill();
          ctx.restore();
        }
      }
      // Draw treasures
      for (const t of treasures) {
        if (!t.collected) {
          const img = ASSETS.images.treasures[t.type];
          if (img) {
            ctx.drawImage(img, t.x - cameraX, t.y - cameraY, CHEST_SIZE, CHEST_SIZE);
          } else {
            ctx.save();
            ctx.fillStyle = "gold";
            ctx.fillRect(t.x - cameraX, t.y - cameraY, CHEST_SIZE, CHEST_SIZE);
            ctx.restore();
          }
        }
      }
      // Draw mines
      for (const mine of mines) {
        const img = ASSETS.images.mine;
        ctx.save();
        if (img) {
          ctx.globalAlpha = 1;
          ctx.drawImage(img, mine.x - cameraX, mine.y - cameraY, mine.width, mine.height);
        } else {
          ctx.fillStyle = "darkred";
          ctx.beginPath();
          ctx.arc(mine.x + mine.width/2 - cameraX, mine.y + mine.height/2 - cameraY, mine.width/2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw manatee or explosion animation
      if (explosionActive) {
        drawExplosionAndDebris();
      } else {
        const manateeImage = ASSETS.images.manatee;
        ctx.save();
        ctx.translate(manatee.x + manatee.width / 2 - cameraX, manatee.y + manatee.height / 2 - cameraY);
        if (manatee.direction === -1) ctx.scale(-1, 1);
        if (manateeImage instanceof Image && manateeImage.complete) {
          ctx.drawImage(manateeImage, -manatee.width / 2, -manatee.height / 2, manatee.width, manatee.height);
        } else {
          ctx.fillStyle = "gray";
          ctx.fillRect(-manatee.width / 2, -manatee.height / 2, manatee.width, manatee.height);
        }
        ctx.restore();
      }

      // Minimap
      drawMinimap();

      // Pre-game countdown overlay (ONLY show when game is NOT active)
      if (!gameActive && (preGameCountdown > 0 || preGameState === "start")) {
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.fillStyle = "black";
        ctx.fillRect(0, 0, VIEWPORT_WIDTH, VIEWPORT_HEIGHT);
        ctx.globalAlpha = 1;
        ctx.font = "bold 120px Arial";
        ctx.fillStyle = "white";
        ctx.textAlign = "center";
        if (preGameState === "start") {
          ctx.fillText("Start!", VIEWPORT_WIDTH / 2, VIEWPORT_HEIGHT / 2);
        } else {
          ctx.fillText(preGameCountdown, VIEWPORT_WIDTH / 2, VIEWPORT_HEIGHT / 2);
        }
        ctx.restore();
      }
    }
    // ----------- END FIXED render() function -----------
  });
});
