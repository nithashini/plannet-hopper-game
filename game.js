(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  // UI Elements
  const hud = document.getElementById('hud');
  const levelValue = document.getElementById('levelValue');
  const scoreValue = document.getElementById('scoreValue');
  const starsValue = document.getElementById('starsValue');
  const timerValue = document.getElementById('timerValue');
  const bestValue = document.getElementById('bestValue');
  const comboBadge = document.getElementById('comboBadge');
  const muteBtn = document.getElementById('muteBtn');
  const startScreen = document.getElementById('startScreen');
  const gameOverScreen = document.getElementById('gameOverScreen');
  const levelCompleteScreen = document.getElementById('levelCompleteScreen');
  const startBtn = document.getElementById('startBtn');
  const restartBtn = document.getElementById('restartBtn');
  const nextLevelBtn = document.getElementById('nextLevelBtn');
  const winRestartBtn = document.getElementById('winRestartBtn');
  const loseMenuBtn = document.getElementById('loseMenuBtn');
  const winMenuBtn = document.getElementById('winMenuBtn');
  const winSubtitle = document.getElementById('winSubtitle');
  const finalScore = document.getElementById('finalScore');
  const finalBest = document.getElementById('finalBest');

  // Audio Context (synthesized SFX & ambient space music)
  let audioCtx = null;
  let muted = false;
  let bgmStarted = false;
  let bgmTimer = null;

  function ensureAudio() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }

  function startBackgroundMusic() {
    if (bgmStarted) return;
    bgmStarted = true;
    ensureAudio();

    const chords = [
      [220, 277.18, 329.63], // A major
      [196, 246.94, 293.66], // G major
      [174.61, 220, 261.63], // F major
      [164.81, 196, 246.94], // E minor
    ];
    let step = 0;

    function playPad() {
      if (!muted && audioCtx && audioCtx.state === 'running') {
        const now = audioCtx.currentTime;
        const notes = chords[step % chords.length];
        for (const freq of notes) {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.025, now + 0.6);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 2.8);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now);
          osc.stop(now + 2.9);
        }
      }
      step += 1;
    }

    playPad();
    bgmTimer = setInterval(playPad, 3000);
  }

  function playSound(type) {
    if (muted) return;
    ensureAudio();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === 'hop') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(560, now + 0.14);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.16);
    } else if (type === 'land') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.1);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === 'star') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(1100, now + 0.12);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (type === 'gameover') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.45);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      osc.start(now);
      osc.stop(now + 0.48);
    }
  }

  // Resize handling
  let width = 0;
  let height = 0;
  let dpr = 1;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  // Game State
  const STATE = {
    MENU: 'menu',
    PLAYING: 'playing',
    GAMEOVER: 'gameover',
    WIN: 'win',
  };

  let gameState = STATE.MENU;
  let currentLevel = 1;
  let score = 0;
  let starsCollected = 0;
  let totalStars = 0;
  let levelTime = 0;
  let bestScore = parseInt(localStorage.getItem('plannetHopperBest') || '0', 10);
  let combo = 0;
  bestValue.textContent = bestScore;

  // Camera
  const camera = {
    x: 0,
    y: 0,
    zoom: 1,
    targetZoom: 1,
  };

  // Player
  const player = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 10,
    planet: null,
    lastPlanet: null,
    angle: -Math.PI / 2,
    orbitSpeed: 2.2,
    airTime: 0,
    trail: [],
  };

  // World entities
  let planets = [];
  let stars = [];
  let nebulae = [];
  let shootingStars = [];
  let collectibles = [];
  let obstacles = [];
  let particles = [];
  let highestY = 0;

  const PLANET_THEMES = [
    { core: '#4facfe', rim: '#00f2fe', atmo: 'rgba(0, 242, 254, 0.22)', detail: 'rgba(255,255,255,0.18)', style: 'craters' },
    { core: '#ff5e7e', rim: '#ff99ac', atmo: 'rgba(255, 94, 126, 0.22)', detail: 'rgba(120,0,40,0.2)', style: 'striped' },
    { core: '#9b5de5', rim: '#f15bb5', atmo: 'rgba(241, 91, 181, 0.22)', detail: 'rgba(255,255,255,0.16)', style: 'spotted' },
    { core: '#00bbf9', rim: '#00f5d4', atmo: 'rgba(0, 245, 212, 0.22)', detail: 'rgba(255,255,255,0.22)', style: 'ice' },
    { core: '#f77f00', rim: '#fcbf49', atmo: 'rgba(252, 191, 73, 0.22)', detail: 'rgba(140,20,0,0.22)', style: 'lava' },
    { core: '#38b000', rim: '#9ef01a', atmo: 'rgba(158, 240, 26, 0.20)', detail: 'rgba(0,70,20,0.2)', style: 'swirl' },
    { core: '#ff4d6d', rim: '#ffb3c1', atmo: 'rgba(255, 179, 193, 0.22)', detail: 'rgba(255,255,255,0.18)', style: 'craters' },
    { core: '#4361ee', rim: '#4cc9f0', atmo: 'rgba(76, 201, 240, 0.22)', detail: 'rgba(255,255,255,0.16)', style: 'striped' },
  ];

  function createBgStars() {
    stars = [];
    const starColors = ['220, 235, 255', '255, 240, 200', '180, 225, 255', '255, 200, 230'];
    for (let i = 0; i < 220; i++) {
      stars.push({
        x: Math.random() * 2400 - 1200,
        y: Math.random() * 2400 - 1200,
        size: Math.random() * 2.0 + 0.4,
        parallax: Math.random() * 0.45 + 0.08,
        alpha: Math.random() * 0.65 + 0.25,
        twinkleSpeed: Math.random() * 2.2 + 0.8,
        color: starColors[Math.floor(Math.random() * starColors.length)],
        sparkle: Math.random() < 0.08,
      });
    }

    nebulae = [
      { x: -220, y: -150, r: 340, color: 'rgba(98, 54, 255, 0.14)', parallax: 0.06 },
      { x: 260, y: 120, r: 380, color: 'rgba(0, 210, 255, 0.11)', parallax: 0.08 },
      { x: -80, y: 280, r: 300, color: 'rgba(255, 75, 160, 0.10)', parallax: 0.05 },
      { x: 180, y: -320, r: 320, color: 'rgba(70, 240, 180, 0.08)', parallax: 0.07 },
    ];
  }

  function createPlanet(x, y, radius, isStart = false) {
    const theme = PLANET_THEMES[Math.floor(Math.random() * PLANET_THEMES.length)];
    const hasRing = !isStart && Math.random() < 0.25;
    const moveAmp = !isStart && score > 5 && Math.random() < 0.35 ? (Math.random() * 45 + 20) : 0;
    const moveSpeed = Math.random() * 1.2 + 0.6;

    // Generate decorative craters
    const craters = [];
    const craterCount = Math.floor(Math.random() * 4) + 2;
    for (let i = 0; i < craterCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * (radius * 0.55);
      craters.push({
        x: Math.cos(a) * d,
        y: Math.sin(a) * d,
        r: Math.random() * (radius * 0.18) + 3,
      });
    }

    return {
      x,
      y,
      baseX: x,
      radius,
      gravityRadius: radius * 3.4,
      gravityStrength: isStart ? 1.0 : Number((0.65 + Math.random() * 0.8).toFixed(2)),
      theme,
      hasRing,
      ringAngle: (Math.random() - 0.5) * 0.6,
      craters,
      visited: isStart,
      moveAmp,
      moveSpeed,
      movePhase: Math.random() * Math.PI * 2,
    };
  }

  function spawnCollectible(x, y) {
    collectibles.push({
      x,
      y,
      radius: 8,
      collected: false,
      pulse: Math.random() * Math.PI * 2,
    });
  }

  function generatePlanetsUpTo(targetY) {
    while (highestY > targetY) {
      const prev = planets[planets.length - 1];
      const gapY = 145 + Math.random() * 80;
      const nextY = highestY - gapY;
      const maxOffsetX = Math.min(width * 0.36, 220);
      let nextX = prev.baseX + (Math.random() * 2 - 1) * maxOffsetX;
      nextX = Math.max(-280, Math.min(280, nextX));

      const radius = Math.max(22, 42 - Math.min(score * 0.3, 14) + (Math.random() * 12 - 6));
      const planet = createPlanet(nextX, nextY, radius, false);
      planets.push(planet);

      // Occasionally add a second small colorful planet on the opposite side
      if (Math.random() < 0.45) {
        const altX = Math.max(-300, Math.min(300, -nextX * 0.7 + (Math.random() * 60 - 30)));
        const altR = 20 + Math.random() * 14;
        if (Math.abs(altX - nextX) > radius + altR + 45) {
          planets.push(createPlanet(altX, nextY + (Math.random() * 40 - 20), altR, false));
        }
      }

      // Chance to spawn a starlight collectible between planets
      if (Math.random() < 0.55) {
        const midX = (prev.baseX + nextX) / 2 + (Math.random() * 40 - 20);
        const midY = (prev.y + nextY) / 2;
        spawnCollectible(midX, midY);
      }

      highestY = nextY;
    }
  }

  function spawnParticles(x, y, color, count = 12, speed = 120) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = Math.random() * speed + 30;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 1,
        decay: Math.random() * 1.4 + 0.8,
        size: Math.random() * 3 + 1.5,
        color,
      });
    }
  }

  function initGame() {
    score = 0;
    combo = 0;
    starsCollected = 0;
    levelTime = 0;
    levelValue.textContent = currentLevel;
    scoreValue.textContent = '0';
    timerValue.textContent = '0.0s';
    comboBadge.classList.add('hidden');

    planets = [];
    collectibles = [];
    obstacles = [];
    particles = [];
    player.trail = [];

    if (currentLevel === 1) {
      // Easy 3-planet level: Start -> Middle -> Destination
      const startPlanet = createPlanet(0, 0, 48, true);
      startPlanet.label = 'START';
      startPlanet.moveAmp = 0;

      const midPlanet = createPlanet(110, -165, 40, false);
      midPlanet.moveAmp = 0;

      const goalPlanet = createPlanet(-40, -330, 46, false);
      goalPlanet.isDestination = true;
      goalPlanet.label = 'GOAL';
      goalPlanet.moveAmp = 0;

      planets.push(startPlanet, midPlanet, goalPlanet);
      spawnCollectible(38, -68);
      spawnCollectible(76, -108);
      spawnCollectible(58, -225);
      spawnCollectible(12, -270);

      // Simple space obstacles (asteroids)
      obstacles.push(
        { x: -35, y: -95, baseX: -35, radius: 14, amp: 24, speed: 1.4, phase: 0 },
        { x: 115, y: -250, baseX: 115, radius: 16, amp: 28, speed: 1.2, phase: 1.5 }
      );
    } else {
      // Level 2+: progressively more planets, stars, and asteroids
      const startPlanet = createPlanet(0, 0, 46, true);
      startPlanet.label = 'START';
      startPlanet.moveAmp = 0;
      planets.push(startPlanet);

      const planetCount = 4 + currentLevel * 2;
      let prevX = 0;
      let prevY = 0;

      for (let i = 1; i <= planetCount; i++) {
        const isGoal = i === planetCount;
        const gapY = 200 + Math.random() * 80 + Math.min(currentLevel * 10, 40);
        const nextY = prevY - gapY;
        const nextX = Math.max(-260, Math.min(260, prevX + (Math.random() * 2 - 1) * 210));
        const radius = isGoal ? 42 : Math.max(20, 34 - currentLevel * 2 + (Math.random() * 8 - 4));

        const p = createPlanet(nextX, nextY, radius, false);
        if (isGoal) {
          p.isDestination = true;
          p.label = 'GOAL';
          p.moveAmp = 0;
        } else if (Math.random() < 0.5) {
          p.moveAmp = 28 + currentLevel * 6;
          p.moveSpeed = 1.1 + Math.random() * 0.6;
        }
        planets.push(p);

        spawnCollectible((prevX + nextX) / 2, (prevY + nextY) / 2);

        if (i < planetCount && Math.random() < 0.85) {
          const obsX = (prevX + nextX) / 2 + (Math.random() < 0.5 ? -60 : 60);
          obstacles.push({
            x: obsX,
            y: (prevY + nextY) / 2,
            baseX: obsX,
            radius: 15 + Math.random() * 5,
            amp: 35 + currentLevel * 6,
            speed: 1.5 + Math.random() * 0.8,
            phase: Math.random() * Math.PI * 2,
          });
        }

        prevX = nextX;
        prevY = nextY;
      }
    }

    const startPlanet = planets[0];
    totalStars = collectibles.length;
    starsValue.textContent = `0/${totalStars}`;

    player.planet = startPlanet;
    player.lastPlanet = null;
    player.angle = -Math.PI / 2;
    player.orbitSpeed = 2.1;
    player.vx = 0;
    player.vy = 0;
    player.airTime = 0;
    updatePlayerOnPlanet();

    camera.x = player.x;
    camera.y = player.y - 100;
    camera.zoom = 1;
    camera.targetZoom = 1;
  }

  function updatePlayerOnPlanet() {
    const p = player.planet;
    if (!p) return;
    const dist = p.radius + player.radius + 2;
    player.x = p.x + Math.cos(player.angle) * dist;
    player.y = p.y + Math.sin(player.angle) * dist;
  }

  function hop() {
    if (gameState !== STATE.PLAYING || !player.planet) return;

    const nx = Math.cos(player.angle);
    const ny = Math.sin(player.angle);

    // Strong, clean launch outward along surface normal
    const launchSpeed = 520;
    const walkDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const tangentSpeed = walkDir * 95;
    const tx = -ny;
    const ty = nx;

    player.vx = nx * launchSpeed + tx * tangentSpeed;
    player.vy = ny * launchSpeed + ty * tangentSpeed;
    player.lastPlanet = player.planet;
    player.planet = null;
    player.airTime = 0;

    spawnParticles(player.x, player.y, '#70d6ff', 10, 90);
    playSound('hop');
  }

  function startGame() {
    ensureAudio();
    startBackgroundMusic();
    initGame();
    gameState = STATE.PLAYING;
    startScreen.classList.add('hidden');
    gameOverScreen.classList.add('hidden');
    levelCompleteScreen.classList.add('hidden');
    hud.classList.remove('hidden');
  }

  function triggerLevelComplete() {
    gameState = STATE.WIN;
    playSound('star');
    spawnParticles(player.x, player.y, '#ffe066', 28, 180);
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem('plannetHopperBest', String(bestScore));
      bestValue.textContent = bestScore;
    }
    winSubtitle.textContent = `Destination reached! You cleared Level ${currentLevel}.`;
    levelCompleteScreen.classList.remove('hidden');
  }

  function nextLevel() {
    currentLevel += 1;
    startGame();
  }

  function goToMainMenu() {
    currentLevel = 1;
    gameState = STATE.MENU;
    initGame();
    hud.classList.add('hidden');
    gameOverScreen.classList.add('hidden');
    levelCompleteScreen.classList.add('hidden');
    startScreen.classList.remove('hidden');
  }

  function triggerGameOver() {
    gameState = STATE.GAMEOVER;
    playSound('gameover');
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem('plannetHopperBest', String(bestScore));
      bestValue.textContent = bestScore;
    }
    finalScore.textContent = score;
    finalBest.textContent = bestScore;
    gameOverScreen.classList.remove('hidden');
  }

  // Input state
  const keys = {
    left: false,
    right: false,
  };

  // Input handling
  function handleAction(e) {
    if (e && e.target && e.target.closest('button')) return;
    if (gameState === STATE.PLAYING) {
      hop();
    }
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      keys.left = true;
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      keys.right = true;
    } else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      if (gameState === STATE.MENU || gameState === STATE.GAMEOVER) {
        startGame();
      } else if (gameState === STATE.WIN) {
        nextLevel();
      } else if (gameState === STATE.PLAYING) {
        hop();
      }
    } else if (e.code === 'KeyR' && (gameState === STATE.GAMEOVER || gameState === STATE.WIN)) {
      startGame();
    } else if (e.code === 'KeyM') {
      toggleMute();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      keys.left = false;
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      keys.right = false;
    }
  });

  window.addEventListener('blur', () => {
    keys.left = false;
    keys.right = false;
  });

  canvas.addEventListener('pointerdown', handleAction);
  startBtn.addEventListener('click', startGame);
  restartBtn.addEventListener('click', startGame);
  nextLevelBtn.addEventListener('click', nextLevel);
  winRestartBtn.addEventListener('click', startGame);
  loseMenuBtn.addEventListener('click', goToMainMenu);
  winMenuBtn.addEventListener('click', goToMainMenu);

  function toggleMute() {
    muted = !muted;
    muteBtn.textContent = muted ? '🔇' : '🔊';
  }
  muteBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleMute();
  });

  // Main Update Loop
  let lastTime = performance.now();

  function update(dt, time) {
    // Update moving planets
    for (const p of planets) {
      if (p.moveAmp > 0) {
        p.x = p.baseX + Math.sin(time * p.moveSpeed + p.movePhase) * p.moveAmp;
      }
    }

    // Update moving obstacles
    for (const obs of obstacles) {
      if (obs.amp > 0) {
        obs.x = obs.baseX + Math.sin(time * obs.speed + obs.phase) * obs.amp;
      }
    }

    // Update shooting stars
    if (Math.random() < 0.008) {
      shootingStars.push({
        x: Math.random() * width,
        y: Math.random() * height * 0.5,
        vx: (Math.random() < 0.5 ? 1 : -1) * (350 + Math.random() * 250),
        vy: 140 + Math.random() * 140,
        life: 1,
        length: 60 + Math.random() * 50,
      });
    }
    for (let i = shootingStars.length - 1; i >= 0; i--) {
      const st = shootingStars[i];
      st.x += st.vx * dt;
      st.y += st.vy * dt;
      st.life -= dt * 1.3;
      if (st.life <= 0) shootingStars.splice(i, 1);
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= pt.decay * dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    if (gameState !== STATE.PLAYING) return;

    levelTime += dt;
    timerValue.textContent = `${levelTime.toFixed(1)}s`;

    if (player.planet) {
      const steerDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (steerDir !== 0) {
        player.angle += steerDir * 3.2 * dt;
      }
      updatePlayerOnPlanet();
      player.trail = [];
      camera.targetZoom = 1;
    } else {
      player.airTime += dt;

      // Responsive mid-air jetpack steering with A/D or ArrowLeft/ArrowRight
      const steerDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (steerDir !== 0) {
        player.vx += steerDir * 420 * dt;
      }

      // Apply gravity from nearby planets
      for (const p of planets) {
        const dx = p.x - player.x;
        const dy = p.y - player.y;
        const distSq = dx * dx + dy * dy;
        const dist = Math.sqrt(distSq);

        if (dist < p.gravityRadius && dist > 1) {
          // Avoid pulling the astronaut back to the launch planet immediately
          if (p !== player.lastPlanet || player.airTime > 0.22) {
            const strength = 1 - dist / p.gravityRadius;
            const pull = (0.35 + strength * 0.65) * 900 * (p.radius / 34) * (p.gravityStrength || 1);
            player.vx += (dx / dist) * pull * dt;
            player.vy += (dy / dist) * pull * dt;
          }
        }

        // Proper collision detection: prevent getting stuck on launch planet
        const canLand = p !== player.lastPlanet ? player.airTime > 0.05 : player.airTime > 0.28;
        if (dist <= p.radius + player.radius + 3 && canLand) {
          player.planet = p;
          player.vx = 0;
          player.vy = 0;
          player.angle = Math.atan2(player.y - p.y, player.x - p.x);
          updatePlayerOnPlanet();

          if (!p.visited) {
            p.visited = true;
            combo += 1;
            const points = combo >= 3 ? 2 : 1;
            score += points;
            scoreValue.textContent = score;

            if (combo >= 2) {
              comboBadge.textContent = `x${combo}`;
              comboBadge.classList.remove('hidden');
            }

            generatePlanetsUpTo(player.y - 1600);
          } else {
            combo = 0;
            comboBadge.classList.add('hidden');
          }

          spawnParticles(player.x, player.y, p.theme.rim, 14, 110);
          playSound('land');

          if (p.isDestination) {
            triggerLevelComplete();
          }
          break;
        }
      }

      // Move player in space
      player.x += player.vx * dt;
      player.y += player.vy * dt;

      // Trail
      player.trail.push({ x: player.x, y: player.y });
      if (player.trail.length > 18) player.trail.shift();

      camera.targetZoom = 0.9;

      // Check collectibles
      for (const c of collectibles) {
        if (c.collected) continue;
        const dx = c.x - player.x;
        const dy = c.y - player.y;
        if (dx * dx + dy * dy < (c.radius + player.radius + 10) ** 2) {
          c.collected = true;
          starsCollected += 1;
          starsValue.textContent = `${starsCollected}/${totalStars}`;
          score += 2;
          scoreValue.textContent = score;
          spawnParticles(c.x, c.y, '#ffe066', 14, 130);
          playSound('star');
        }
      }

      // Check obstacles (asteroids)
      for (const obs of obstacles) {
        const dx = obs.x - player.x;
        const dy = obs.y - player.y;
        if (dx * dx + dy * dy < (obs.radius + player.radius - 2) ** 2) {
          spawnParticles(player.x, player.y, '#ff6b6b', 18, 150);
          triggerGameOver();
          return;
        }
      }

      // Out of bounds check (drifted too far from camera/planets)
      if (player.airTime > 3.2 || Math.abs(player.x - camera.x) > width * 0.85 || player.y - camera.y > height * 0.75) {
        triggerGameOver();
      }
    }

    // Smooth camera follow
    const targetCamX = player.x * 0.6;
    const targetCamY = player.y - height * 0.12;
    camera.x += (targetCamX - camera.x) * Math.min(1, dt * 5);
    camera.y += (targetCamY - camera.y) * Math.min(1, dt * 5);
    camera.zoom += (camera.targetZoom - camera.zoom) * Math.min(1, dt * 4);

    // Prune far-below planets & collectibles
    const pruneY = camera.y + height * 1.2;
    planets = planets.filter((p) => p.y < pruneY);
    collectibles = collectibles.filter((c) => !c.collected && c.y < pruneY);
  }

  function draw(time) {
    // Deep space background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#040613');
    bgGrad.addColorStop(0.5, '#091029');
    bgGrad.addColorStop(1, '#0e1738');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Soft drifting nebula clouds
    for (const n of nebulae) {
      const nx = ((n.x - camera.x * n.parallax) % (width + n.r * 2) + (width + n.r * 2)) % (width + n.r * 2) - n.r;
      const ny = ((n.y - camera.y * n.parallax) % (height + n.r * 2) + (height + n.r * 2)) % (height + n.r * 2) - n.r;
      const grad = ctx.createRadialGradient(nx, ny, 0, nx, ny, n.r);
      grad.addColorStop(0, n.color);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(nx, ny, n.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Parallax starfield
    for (const s of stars) {
      const sx = ((s.x - camera.x * s.parallax) % width + width) % width;
      const sy = ((s.y - camera.y * s.parallax) % height + height) % height;
      const twinkle = 0.45 + 0.55 * Math.sin(time * s.twinkleSpeed + s.x);
      ctx.fillStyle = `rgba(${s.color}, ${s.alpha * twinkle})`;
      if (s.sparkle) {
        const r = s.size * 2.2;
        ctx.beginPath();
        ctx.moveTo(sx, sy - r);
        ctx.lineTo(sx + r * 0.28, sy - r * 0.28);
        ctx.lineTo(sx + r, sy);
        ctx.lineTo(sx + r * 0.28, sy + r * 0.28);
        ctx.lineTo(sx, sy + r);
        ctx.lineTo(sx - r * 0.28, sy + r * 0.28);
        ctx.lineTo(sx - r, sy);
        ctx.lineTo(sx - r * 0.28, sy - r * 0.28);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(sx, sy, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Shooting stars
    for (const st of shootingStars) {
      const mag = Math.hypot(st.vx, st.vy);
      const tx = st.x - (st.vx / mag) * st.length;
      const ty = st.y - (st.vy / mag) * st.length;
      const grad = ctx.createLinearGradient(st.x, st.y, tx, ty);
      grad.addColorStop(0, `rgba(255, 255, 255, ${st.life * 0.9})`);
      grad.addColorStop(1, 'rgba(120, 200, 255, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(st.x, st.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);

    // Draw planets
    for (const p of planets) {
      // Gravity field aura + dashed ring (color-coded by gravity strength)
      const gStr = p.gravityStrength || 1;
      const gColor = gStr > 1.15 ? '255, 140, 90' : gStr < 0.85 ? '100, 240, 255' : '140, 180, 255';
      const gravGrad = ctx.createRadialGradient(p.x, p.y, p.radius, p.x, p.y, p.gravityRadius);
      gravGrad.addColorStop(0, `rgba(${gColor}, ${0.08 + gStr * 0.04})`);
      gravGrad.addColorStop(1, `rgba(${gColor}, 0)`);
      ctx.fillStyle = gravGrad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.gravityRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.gravityRadius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${gColor}, 0.18)`;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 8]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Atmosphere glow
      const atmoGrad = ctx.createRadialGradient(p.x, p.y, p.radius * 0.8, p.x, p.y, p.radius * 1.45);
      atmoGrad.addColorStop(0, p.theme.atmo);
      atmoGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = atmoGrad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Planet body (clipped to circular shape for unique surface patterns)
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.clip();

      const bodyGrad = ctx.createRadialGradient(
        p.x - p.radius * 0.3,
        p.y - p.radius * 0.3,
        p.radius * 0.1,
        p.x,
        p.y,
        p.radius
      );
      bodyGrad.addColorStop(0, p.theme.rim);
      bodyGrad.addColorStop(1, p.theme.core);
      ctx.fillStyle = bodyGrad;
      ctx.fillRect(p.x - p.radius, p.y - p.radius, p.radius * 2, p.radius * 2);

      // Unique surface appearance per planet style
      ctx.fillStyle = p.theme.detail;
      ctx.strokeStyle = p.theme.detail;
      if (p.theme.style === 'striped') {
        for (let s = -2; s <= 2; s++) {
          ctx.fillRect(p.x - p.radius, p.y + s * (p.radius * 0.34), p.radius * 2, p.radius * 0.14);
        }
      } else if (p.theme.style === 'ice') {
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x - p.radius * 0.6, p.y - p.radius * 0.2);
        ctx.lineTo(p.x + p.radius * 0.1, p.y + p.radius * 0.3);
        ctx.lineTo(p.x + p.radius * 0.6, p.y - p.radius * 0.4);
        ctx.stroke();
      } else if (p.theme.style === 'lava') {
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 0.55, 0.2, Math.PI * 1.4);
        ctx.stroke();
      } else if (p.theme.style === 'swirl') {
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x + p.radius * 0.15, p.y, p.radius * 0.45, 0, Math.PI * 1.5);
        ctx.stroke();
      } else {
        // craters or spotted
        for (const c of p.craters) {
          ctx.beginPath();
          ctx.arc(p.x + c.x, p.y + c.y, c.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // Optional ring
      if (p.hasRing) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.ringAngle);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.radius * 1.65, p.radius * 0.38, 0, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.restore();
      }

      // Destination beacon ring, flag & START/GOAL labels
      if (p.isDestination) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius + 8 + Math.sin(time * 4) * 3, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 224, 102, 0.9)';
        ctx.lineWidth = 3;
        ctx.stroke();

        // Flagpole & waving golden flag on top of destination planet
        const fx = p.x;
        const fy = p.y - p.radius;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx, fy - 28);
        ctx.stroke();

        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.moveTo(fx, fy - 28);
        ctx.lineTo(fx + 18, fy - 22 + Math.sin(time * 6) * 2);
        ctx.lineTo(fx, fy - 15);
        ctx.closePath();
        ctx.fill();
      }

      if (p.label) {
        ctx.fillStyle = p.isDestination ? '#ffe066' : '#a8c7ff';
        ctx.font = 'bold 12px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(p.label, p.x, p.y + 4);
      }
    }

    // Draw collectibles
    for (const c of collectibles) {
      if (c.collected) continue;
      const scale = 1 + 0.15 * Math.sin(time * 4 + c.pulse);
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(scale, scale);
      ctx.fillStyle = '#ffe066';
      ctx.shadowColor = '#ffd43b';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.lineTo(Math.cos(a) * c.radius * 1.3, Math.sin(a) * c.radius * 1.3);
        ctx.lineTo(Math.cos(a + Math.PI / 4) * c.radius * 0.5, Math.sin(a + Math.PI / 4) * c.radius * 0.5);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Draw obstacles (asteroids)
    for (const obs of obstacles) {
      ctx.save();
      ctx.translate(obs.x, obs.y);
      ctx.rotate(time * 0.8 + obs.phase);
      ctx.fillStyle = '#64748b';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const r = obs.radius * (i % 2 === 0 ? 1 : 0.82);
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Draw player trail
    if (player.trail.length > 1) {
      for (let i = 0; i < player.trail.length; i++) {
        const t = player.trail[i];
        const alpha = (i / player.trail.length) * 0.5;
        ctx.fillStyle = `rgba(112, 214, 255, ${alpha})`;
        ctx.beginPath();
        ctx.arc(t.x, t.y, player.radius * (i / player.trail.length) * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw aim indicator when on planet
    if (player.planet && gameState === STATE.PLAYING) {
      const nx = Math.cos(player.angle);
      const ny = Math.sin(player.angle);
      ctx.beginPath();
      ctx.moveTo(player.x + nx * 14, player.y + ny * 14);
      ctx.lineTo(player.x + nx * 46, player.y + ny * 46);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Draw player (cute astronaut)
    ctx.save();
    ctx.translate(player.x, player.y);

    // Orient astronaut: upright relative to planet surface when landed, or facing velocity in space
    const targetRot = player.planet
      ? player.angle + Math.PI / 2
      : Math.atan2(player.vy, player.vx) + Math.PI / 2;
    ctx.rotate(targetRot);

    // Gentle walk bobbing only when walking on a planet
    const isWalking = player.planet && (keys.left || keys.right);
    const walkBob = isWalking ? Math.sin(time * 12) * 1.5 : 0;
    const legSwing = isWalking ? Math.sin(time * 12) * 3 : (player.planet ? 0 : 2);

    // Jetpack flame when in space
    if (!player.planet) {
      ctx.fillStyle = 'rgba(0, 242, 254, 0.85)';
      ctx.beginPath();
      ctx.moveTo(-4, 9);
      ctx.lineTo(0, 16 + Math.random() * 5);
      ctx.lineTo(4, 9);
      ctx.closePath();
      ctx.fill();
    }

    // Backpack
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.roundRect(-8, -3 + walkBob, 16, 10, 3);
    ctx.fill();

    // Little legs
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.roundRect(-5, 6 + walkBob + legSwing * 0.3, 4, 6, 2);
    ctx.roundRect(1, 6 + walkBob - legSwing * 0.3, 4, 6, 2);
    ctx.fill();

    // Suit torso
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(-6, -2 + walkBob, 12, 10, 4);
    ctx.fill();

    // Helmet
    ctx.shadowColor = '#70d6ff';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, -6 + walkBob, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Visor
    ctx.fillStyle = '#1b2a4a';
    ctx.beginPath();
    ctx.ellipse(0, -6 + walkBob, 6, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cute visor shine
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.beginPath();
    ctx.ellipse(-2.2, -7.5 + walkBob, 2, 1.1, -0.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Draw particles
    for (const pt of particles) {
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    const time = now / 1000;

    update(dt, time);
    draw(time);

    requestAnimationFrame(loop);
  }

  createBgStars();
  initGame();
  requestAnimationFrame(loop);
})();
