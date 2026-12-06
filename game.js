(() => {
  'use strict';

  // =========================================================================
  // CONSTANTS & CONFIGURATION
  // =========================================================================
  const ARENA_WIDTH = 1000;
  const ARENA_HEIGHT = 620;
  const FIXED_DT = 1 / 60;
  const MAX_FRAME_DT = 0.05;

  const BOAT_CONFIG = {
    radius: 17,
    forwardAccel: 400,
    reverseAccel: 220,
    turnRate: 3.35,
    longitudinalDrag: 1.45,
    lateralDrag: 4.4,
    maxSpeed: 375,
    bounceDamp: 0.45,
  };

  const POINTS_PER_SURVIVOR = 100;
  const TIME_BONUS_PER_SECOND = 10;

  function drawRoundedRect(ctx, x, y, w, h, r) {
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    const radius = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  const GAME_STATE = {
    MENU: 'MENU',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    LEVEL_COMPLETE: 'LEVEL_COMPLETE',
    VICTORY: 'VICTORY',
    GAME_OVER: 'GAME_OVER',
  };

  // =========================================================================
  // LEVEL DEFINITIONS (Single-screen 1000x620 logical coordinates)
  // =========================================================================
  const LEVELS = [
    {
      id: 1,
      name: 'LEVEL 1 — HARBOR TRAINING',
      shortName: 'Level 1: Harbor Training',
      timeLimit: 45,
      start: { x: 105, y: 505, angle: -0.35 },
      currents: [
        { x: 210, y: 185, w: 530, h: 110, fx: 120, fy: 0, label: 'EAST CURRENT' },
        { x: 470, y: 410, w: 390, h: 105, fx: -125, fy: 20, label: 'WEST CURRENT' },
      ],
      riptides: [
        { x: 300, y: 315, w: 230, h: 72, label: 'RIPTIDE' },
      ],
      whirlpools: [],
      survivors: [
        { x: 280, y: 495 },
        { x: 490, y: 240 },
        { x: 830, y: 220 },
        { x: 760, y: 525 },
      ],
    },
    {
      id: 2,
      name: 'LEVEL 2 — RIPTIDE GAUNTLET',
      shortName: 'Level 2: Riptide Gauntlet',
      timeLimit: 55,
      start: { x: 90, y: 310, angle: 0 },
      currents: [
        { x: 165, y: 52, w: 690, h: 102, fx: 180, fy: 0, label: 'EAST JET' },
        { x: 165, y: 255, w: 690, h: 110, fx: -190, fy: 0, label: 'WEST RIP' },
        { x: 165, y: 465, w: 690, h: 102, fx: 175, fy: 0, label: 'EAST JET' },
      ],
      riptides: [
        { x: 390, y: 174, w: 165, h: 58, label: 'RIPTIDE' },
        { x: 560, y: 386, w: 175, h: 58, label: 'RIPTIDE' },
      ],
      whirlpools: [
        {
          cx: 335,
          cy: 310,
          rx: 62,
          ry: 98,
          speed: 0.9,
          phase: 0,
          outerRadius: 118,
          coreRadius: 23,
          pullStrength: 245,
          swirlStrength: 110,
        },
        {
          cx: 735,
          cy: 305,
          rx: 70,
          ry: 112,
          speed: 1.05,
          phase: Math.PI * 0.85,
          outerRadius: 122,
          coreRadius: 23,
          pullStrength: 260,
          swirlStrength: 120,
        },
      ],
      survivors: [
        { x: 265, y: 103 },
        { x: 770, y: 103 },
        { x: 535, y: 310 },
        { x: 250, y: 516 },
        { x: 635, y: 516 },
        { x: 905, y: 310 },
      ],
    },
  ];

  // =========================================================================
  // PROCEDURAL WEB AUDIO ENGINE (audio-design skill)
  // =========================================================================
  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.sfxGain = null;
      this.engineOsc = null;
      this.engineGain = null;
      this.engineFilter = null;
      this.noiseBuffer = null;
      this.muted = false;
      this.initialized = false;
      this.lastWarningAt = 0;
      this.lastSplashAt = 0;
    }

    init() {
      if (this.initialized) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      try {
        this.ctx = new AudioCtx();
      } catch (_) {
        return;
      }
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.85;
      this.sfxGain.connect(this.masterGain);

      // Continuous boat engine hum (low-pass filtered triangle)
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'triangle';
      this.engineOsc.frequency.value = 58;

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 210;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      this.engineOsc.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);
      this.engineOsc.start();

      // Pre-generate 1s white noise buffer for water splash SFX
      const sampleRate = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, sampleRate, sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < sampleRate; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.initialized = true;
    }

    setMuted(muted) {
      this.muted = muted;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.03);
      }
    }

    updateEngine(speedRatio, throttleActive, isPlaying) {
      if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      if (!isPlaying || this.muted) {
        this.engineGain.gain.setTargetAtTime(0, now, 0.06);
        return;
      }
      const targetFreq = 54 + speedRatio * 78 + (throttleActive ? 14 : 0);
      const targetGain = 0.035 + speedRatio * 0.09 + (throttleActive ? 0.035 : 0);
      this.engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.08);
      this.engineFilter.frequency.setTargetAtTime(190 + speedRatio * 340, now, 0.08);
      this.engineGain.gain.setTargetAtTime(targetGain, now, 0.08);
    }

    playSplash(intensity = 0.4) {
      if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      if (now - this.lastSplashAt < 0.14) return;
      this.lastSplashAt = now;

      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 650 + Math.random() * 260;
      filter.Q.value = 1.4;

      const gain = this.ctx.createGain();
      const peak = Math.min(0.14, 0.05 + intensity * 0.08);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.18);
    }

    playRescue(comboIndex = 0) {
      if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const pitchShift = 1 + (comboIndex % 4) * 0.04;
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * pitchShift, now + idx * 0.055);
        gain.gain.setValueAtTime(0.001, now + idx * 0.055);
        gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.055 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.24);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now + idx * 0.055);
        osc.stop(now + idx * 0.055 + 0.26);
      });
    }

    playWhirlpoolWarning() {
      if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      if (now - this.lastWarningAt < 0.65) return;
      this.lastWarningAt = now;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(145, now + 0.18);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.22);
    }

    playLowTimeTick() {
      if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.09);
    }

    playLevelComplete() {
      if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.09);
        gain.gain.setValueAtTime(0.001, now + idx * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.09 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.34);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now + idx * 0.09);
        osc.stop(now + idx * 0.09 + 0.36);
      });
    }

    playDefeat() {
      if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const notes = [311.13, 261.63, 196.0];
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + idx * 0.12);
        gain.gain.setValueAtTime(0.001, now + idx * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.13, now + idx * 0.12 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.32);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now + idx * 0.12);
        osc.stop(now + idx * 0.12 + 0.34);
      });
    }
  }

  // =========================================================================
  // OBJECT-POOLED PARTICLES & FLOATING TEXT (performance-optimization skill)
  // =========================================================================
  class ParticlePool {
    constructor(capacity = 260) {
      this.items = Array.from({ length: capacity }, () => ({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        size: 3,
        color: '#ffffff',
        kind: 'wake', // 'wake' | 'burst' | 'ring'
      }));
      this.popups = [];
    }

    spawn(x, y, vx, vy, maxLife, size, color, kind = 'wake') {
      for (let i = 0; i < this.items.length; i++) {
        const p = this.items[i];
        if (!p.active) {
          p.active = true;
          p.x = x;
          p.y = y;
          p.vx = vx;
          p.vy = vy;
          p.life = maxLife;
          p.maxLife = maxLife;
          p.size = size;
          p.color = color;
          p.kind = kind;
          return;
        }
      }
    }

    spawnPopup(x, y, text, color = '#facc15') {
      if (this.popups.length >= 16) {
        this.popups.shift();
      }
      this.popups.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
    }

    clear() {
      for (let i = 0; i < this.items.length; i++) {
        this.items[i].active = false;
      }
      this.popups.length = 0;
    }

    update(dt) {
      for (let i = 0; i < this.items.length; i++) {
        const p = this.items[i];
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.96;
        p.vy *= 0.96;
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.life -= dt;
        pop.y -= 32 * dt;
        if (pop.life <= 0) {
          this.popups.splice(i, 1);
        }
      }
    }

    draw(ctx) {
      for (let i = 0; i < this.items.length; i++) {
        const p = this.items[i];
        if (!p.active) continue;
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        if (p.kind === 'ring') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2.5;
          const r = p.size * (1 + (1 - alpha) * 2.2);
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      for (let i = 0; i < this.popups.length; i++) {
        const pop = this.popups[i];
        const alpha = Math.max(0, pop.life / pop.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '800 18px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#041224';
        ctx.fillText(pop.text, pop.x + 1.5, pop.y + 1.5);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }
    }
  }

  // =========================================================================
  // INPUT MANAGER (input-systems skill: named actions)
  // =========================================================================
  class InputManager {
    constructor() {
      this.held = new Set();
      this.touchHeld = new Map();
      this.actionMap = {
        KeyW: 'accelerate',
        ArrowUp: 'accelerate',
        KeyS: 'reverse',
        ArrowDown: 'reverse',
        KeyA: 'turnLeft',
        ArrowLeft: 'turnLeft',
        KeyD: 'turnRight',
        ArrowRight: 'turnRight',
      };
      this.onRestartPressed = null;
      this.onMutePressed = null;
      this.onPausePressed = null;
      this.onFirstGesture = null;
      this.onVisibilityLost = null;
      this._bindEvents();
    }

    bindTouchControls(container) {
      if (!container) return;
      const buttons = container.querySelectorAll('[data-action]');
      buttons.forEach((btn) => {
        const action = btn.dataset.action;
        const release = (e) => {
          if (this.touchHeld.has(e.pointerId)) {
            this.touchHeld.delete(e.pointerId);
            btn.classList.remove('active');
          }
        };
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          if (this.onFirstGesture) this.onFirstGesture();
          if (btn.setPointerCapture) {
            try { btn.setPointerCapture(e.pointerId); } catch (_) {}
          }
          this.touchHeld.set(e.pointerId, { action, btn });
          btn.classList.add('active');
        });
        btn.addEventListener('pointerup', release);
        btn.addEventListener('pointercancel', release);
        btn.addEventListener('lostpointercapture', release);
      });
    }

    _bindEvents() {
      window.addEventListener('keydown', (e) => {
        if (this.onFirstGesture) this.onFirstGesture();

        if (
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight' ||
          e.code === 'Space'
        ) {
          e.preventDefault();
        }

        if (e.code === 'KeyR' && !e.repeat) {
          if (this.onRestartPressed) this.onRestartPressed();
          return;
        }
        if (e.code === 'KeyM' && !e.repeat) {
          if (this.onMutePressed) this.onMutePressed();
          return;
        }
        if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) {
          if (this.onPausePressed) this.onPausePressed();
          return;
        }

        const action = this.actionMap[e.code];
        if (action) {
          this.held.add(action);
        }
      });

      window.addEventListener('keyup', (e) => {
        const action = this.actionMap[e.code];
        if (action) {
          this.held.delete(action);
        }
      });

      window.addEventListener('blur', () => {
        this.clear();
        if (this.onVisibilityLost) this.onVisibilityLost();
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.clear();
          if (this.onVisibilityLost) this.onVisibilityLost();
        }
      });
    }

    isActive(action) {
      if (this.held.has(action)) return true;
      for (const entry of this.touchHeld.values()) {
        if (entry.action === action) return true;
      }
      return false;
    }

    clear() {
      this.held.clear();
      for (const entry of this.touchHeld.values()) {
        entry.btn.classList.remove('active');
      }
      this.touchHeld.clear();
    }
  }

  // =========================================================================
  // MAIN GAME CONTROLLER
  // =========================================================================
  class RescueBoatGame {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
      if (!this.canvas || !this.ctx) {
        const frame = document.querySelector('.canvas-frame');
        if (frame) {
          const msg = document.createElement('p');
          msg.className = 'modal-subtitle';
          msg.textContent = 'Canvas 2D rendering is unavailable in this browser.';
          frame.prepend(msg);
        }
        return;
      }
      this.dpr = 1;
      this._configureCanvasDPR();
      this.oceanGrad = this.ctx.createLinearGradient(0, 0, 0, ARENA_HEIGHT);
      this.oceanGrad.addColorStop(0, '#072247');
      this.oceanGrad.addColorStop(0.5, '#092d5e');
      this.oceanGrad.addColorStop(1, '#061a38');
      window.addEventListener('resize', () => this._configureCanvasDPR());

      // HUD DOM references (event-driven updates only)
      this.dom = {
        hudLevel: document.getElementById('hud-level'),
        hudRescued: document.getElementById('hud-rescued'),
        hudScore: document.getElementById('hud-score'),
        hudBest: document.getElementById('hud-best'),
        hudTimer: document.getElementById('hud-timer'),
        hudTimerPill: document.getElementById('hud-timer-pill'),
        hudSpeed: document.getElementById('hud-speed'),
        tutorialBanner: document.getElementById('tutorial-banner'),
        tutorialText: document.getElementById('tutorial-text'),
        dangerBanner: document.getElementById('danger-banner'),
        srAnnouncer: document.getElementById('sr-announcer'),
        touchControls: document.getElementById('touch-controls'),
        btnStart: document.getElementById('btn-start'),
        btnPause: document.getElementById('btn-pause'),
        btnRestart: document.getElementById('btn-restart'),
        btnSound: document.getElementById('btn-sound'),
        soundIcon: document.getElementById('sound-icon'),
        soundLabel: document.getElementById('sound-label'),
        btnNextLevel: document.getElementById('btn-next-level'),
        btnResume: document.getElementById('btn-resume'),
        btnPauseRestart: document.getElementById('btn-pause-restart'),
        btnPauseMenu: document.getElementById('btn-pause-menu'),
        btnPlayAgain: document.getElementById('btn-play-again'),
        btnVicMenu: document.getElementById('btn-vic-menu'),
        btnRetry: document.getElementById('btn-retry'),
        btnGoMenu: document.getElementById('btn-go-menu'),
        screenMenu: document.getElementById('screen-menu'),
        screenPaused: document.getElementById('screen-paused'),
        screenLevelComplete: document.getElementById('screen-level-complete'),
        screenVictory: document.getElementById('screen-victory'),
        screenGameOver: document.getElementById('screen-gameover'),
        lcRescued: document.getElementById('lc-rescued'),
        lcTimeBonus: document.getElementById('lc-time-bonus'),
        lcTotalScore: document.getElementById('lc-total-score'),
        vicL1Score: document.getElementById('vic-l1-score'),
        vicL2Rescues: document.getElementById('vic-l2-rescues'),
        vicTimeBonus: document.getElementById('vic-time-bonus'),
        vicTotalScore: document.getElementById('vic-total-score'),
        vicBestScore: document.getElementById('vic-best-score'),
        goReason: document.getElementById('go-reason'),
        goLevel: document.getElementById('go-level'),
        goRescued: document.getElementById('go-rescued'),
        goScore: document.getElementById('go-score'),
      };

      this.audio = new AudioEngine();
      this.input = new InputManager();
      this.particles = new ParticlePool(260);

      this.state = GAME_STATE.MENU;
      this.levelIndex = 0;
      this.score = 0;
      this.bestScore = this._loadBestScore();
      this.levelStartScore = 0;
      this.timeRemaining = 45;
      this.lastLowTimeSecond = -1;
      this.elapsedTime = 0;
      this.wakeAccumulator = 0;

      // Game feel (trauma shake & hit-stop)
      this.trauma = 0;
      this.shakeTime = 0;
      this.hitStopTimer = 0;
      this.rescueFlashTimer = 0;

      // Level runtime entities
      this.boat = {
        x: 100,
        y: 500,
        vx: 0,
        vy: 0,
        angle: 0,
        speed: 0,
        throttle: 0,
        steer: 0,
      };
      this.survivors = [];
      this.whirlpools = [];
      this.inWhirlpool = false;
      this.inCurrent = false;
      this.nearRiptide = false;

      // Level 1 tutorial tracking
      this.tutorialFlags = {
        moved: false,
        steered: false,
        enteredCurrent: false,
        nearedRiptide: false,
      };

      // Cache for event-driven HUD updates
      this._hudCache = {
        level: '',
        rescued: '',
        score: -1,
        best: -1,
        speedText: '',
        timerText: '',
        timerClass: '',
        tutorialText: '',
        dangerText: '',
      };

      this.isTouchDevice =
        'ontouchstart' in window ||
        navigator.maxTouchPoints > 0 ||
        (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      this.prefersReducedMotion =
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      this._applySoundPreference(this._loadMutedPreference());

      this.input.bindTouchControls(this.dom.touchControls);
      this._bindUI();
      this._loadLevel(0, false);
      this.showScreen(GAME_STATE.MENU);

      this.lastFrameTime = performance.now();
      this.accumulator = 0;
      requestAnimationFrame((t) => this._loop(t));
    }

    _bindUI() {
      const unlockAudio = () => this.audio.init();
      this.input.onFirstGesture = unlockAudio;

      this.input.onRestartPressed = () => {
        if (
          this.state === GAME_STATE.PLAYING ||
          this.state === GAME_STATE.PAUSED ||
          this.state === GAME_STATE.GAME_OVER
        ) {
          this.restartCurrentLevel();
        }
      };

      this.input.onMutePressed = () => this.toggleSound();
      this.input.onPausePressed = () => this.togglePause();
      this.input.onVisibilityLost = () => {
        if (this.state === GAME_STATE.PLAYING) {
          this.showScreen(GAME_STATE.PAUSED);
        }
      };

      this.dom.btnStart.addEventListener('click', () => {
        unlockAudio();
        this.score = 0;
        this._loadLevel(0, true);
      });

      this.dom.btnPause.addEventListener('click', () => {
        unlockAudio();
        this.togglePause();
      });

      this.dom.btnResume.addEventListener('click', () => {
        unlockAudio();
        if (this.state === GAME_STATE.PAUSED) {
          this.showScreen(GAME_STATE.PLAYING);
        }
      });

      this.dom.btnPauseRestart.addEventListener('click', () => {
        unlockAudio();
        this.restartCurrentLevel();
      });

      this.dom.btnPauseMenu.addEventListener('click', () => {
        unlockAudio();
        this.score = 0;
        this._loadLevel(0, false);
        this.showScreen(GAME_STATE.MENU);
      });

      this.dom.btnRestart.addEventListener('click', () => {
        unlockAudio();
        if (this.state === GAME_STATE.MENU) {
          this.score = 0;
          this._loadLevel(0, true);
        } else {
          this.restartCurrentLevel();
        }
      });

      this.dom.btnSound.addEventListener('click', () => {
        unlockAudio();
        this.toggleSound();
      });

      this.dom.btnNextLevel.addEventListener('click', () => {
        if (this.state !== GAME_STATE.LEVEL_COMPLETE) return;
        unlockAudio();
        this._loadLevel(1, true);
      });

      this.dom.btnPlayAgain.addEventListener('click', () => {
        unlockAudio();
        this.score = 0;
        this._loadLevel(0, true);
      });

      this.dom.btnVicMenu.addEventListener('click', () => {
        unlockAudio();
        this.score = 0;
        this._loadLevel(0, false);
        this.showScreen(GAME_STATE.MENU);
      });

      this.dom.btnRetry.addEventListener('click', () => {
        unlockAudio();
        this.restartCurrentLevel();
      });

      this.dom.btnGoMenu.addEventListener('click', () => {
        unlockAudio();
        this.score = 0;
        this._loadLevel(0, false);
        this.showScreen(GAME_STATE.MENU);
      });

      // Trap Tab focus inside active modal dialogs & support Enter on active modal
      document.addEventListener('keydown', (e) => {
        if (this.state === GAME_STATE.PLAYING) return;
        const activeModal = document.querySelector('.overlay-screen.active');
        if (!activeModal) return;

        if (e.key === 'Enter' && !e.repeat) {
          const isButton = document.activeElement && document.activeElement.tagName === 'BUTTON';
          if (!isButton) {
            const primaryBtn = activeModal.querySelector('.btn-primary:not([disabled]):not([hidden])');
            if (primaryBtn) {
              e.preventDefault();
              primaryBtn.click();
              return;
            }
          }
        }

        if (e.key !== 'Tab') return;
        const focusables = activeModal.querySelectorAll(
          'button:not([disabled]):not([hidden]), [href], [tabindex]:not([tabindex="-1"])'
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        } else if (!activeModal.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      });
    }

    _loadMutedPreference() {
      try {
        return window.localStorage.getItem('rescueBoatMuted') === 'true';
      } catch (_) {
        return false;
      }
    }

    _applySoundPreference(muted) {
      this.audio.setMuted(muted);
      this.dom.btnSound.setAttribute('aria-pressed', String(!muted));
      this.dom.soundIcon.textContent = muted ? '🔇' : '🔊';
      this.dom.soundLabel.textContent = muted ? 'Sound OFF' : 'Sound ON';
    }

    toggleSound() {
      const nextMuted = !this.audio.muted;
      this._applySoundPreference(nextMuted);
      try {
        window.localStorage.setItem('rescueBoatMuted', String(nextMuted));
      } catch (_) {}
    }

    _announce(message) {
      if (this.dom.srAnnouncer) {
        this.dom.srAnnouncer.textContent = message;
      }
    }

    togglePause() {
      if (this.state === GAME_STATE.PLAYING) {
        this.showScreen(GAME_STATE.PAUSED);
        this._announce('Game paused.');
      } else if (this.state === GAME_STATE.PAUSED) {
        this.showScreen(GAME_STATE.PLAYING);
        this._announce('Game resumed.');
      }
    }

    showScreen(newState) {
      this.state = newState;
      this.input.clear();
      if (newState === GAME_STATE.PLAYING || newState === GAME_STATE.PAUSED) {
        this.accumulator = 0;
      }

      const canPause = newState === GAME_STATE.PLAYING || newState === GAME_STATE.PAUSED;
      this.dom.btnPause.hidden = !canPause;
      if (canPause) {
        const isPaused = newState === GAME_STATE.PAUSED;
        this.dom.btnPause.setAttribute('aria-pressed', String(isPaused));
        this.dom.btnPause.innerHTML = isPaused
          ? '▶ Resume <kbd>P</kbd>'
          : '⏸ Pause <kbd>P</kbd>';
      }

      const screens = [
        { el: this.dom.screenMenu, active: newState === GAME_STATE.MENU, focusEl: this.dom.btnStart },
        { el: this.dom.screenPaused, active: newState === GAME_STATE.PAUSED, focusEl: this.dom.btnResume },
        { el: this.dom.screenLevelComplete, active: newState === GAME_STATE.LEVEL_COMPLETE, focusEl: this.dom.btnNextLevel },
        { el: this.dom.screenVictory, active: newState === GAME_STATE.VICTORY, focusEl: this.dom.btnPlayAgain },
        { el: this.dom.screenGameOver, active: newState === GAME_STATE.GAME_OVER, focusEl: this.dom.btnRetry },
      ];

      screens.forEach(({ el, active, focusEl }) => {
        if (active) {
          el.hidden = false;
          requestAnimationFrame(() => {
            el.classList.add('active');
            if (focusEl) focusEl.focus();
          });
        } else {
          el.classList.remove('active');
          el.hidden = true;
        }
      });

      if (this.dom.touchControls) {
        const showTouch = this.isTouchDevice && newState === GAME_STATE.PLAYING;
        this.dom.touchControls.classList.toggle('hidden', !showTouch);
      }

      if (newState !== GAME_STATE.PLAYING) {
        this.dom.tutorialBanner.classList.add('hidden');
        this.dom.dangerBanner.classList.add('hidden');
        this._hudCache.dangerText = '';
        this.audio.updateEngine(0, false, false);
      } else {
        this._syncHUD();
      }
    }

    restartCurrentLevel() {
      this.score = this.levelStartScore;
      this._loadLevel(this.levelIndex, true);
    }

    _loadLevel(index, startPlaying) {
      this.levelIndex = index;
      const lvl = LEVELS[index];
      this.levelStartScore = this.score;
      this.timeRemaining = lvl.timeLimit;
      this.lastLowTimeSecond = -1;
      this.trauma = 0;
      this.hitStopTimer = 0;
      this.rescueFlashTimer = 0;
      this.inWhirlpool = false;
      this.inCurrent = false;
      this.nearRiptide = false;
      this.particles.clear();

      this.boat.x = lvl.start.x;
      this.boat.y = lvl.start.y;
      this.boat.vx = 0;
      this.boat.vy = 0;
      this.boat.angle = lvl.start.angle;
      this.boat.speed = 0;
      this.boat.throttle = 0;
      this.boat.steer = 0;

      this.survivors = lvl.survivors.map((s, idx) => ({
        x: s.x,
        y: s.y,
        rescued: false,
        bobPhase: idx * 1.4,
      }));

      this.whirlpools = lvl.whirlpools.map((w) => ({
        ...w,
        x: w.cx + Math.cos(w.phase) * w.rx,
        y: w.cy + Math.sin(w.phase) * w.ry,
        spinAngle: 0,
      }));

      this.tutorialFlags = {
        moved: false,
        steered: false,
        enteredCurrent: false,
        nearedRiptide: false,
      };

      if (startPlaying) {
        this.showScreen(GAME_STATE.PLAYING);
        this._announce(`${lvl.shortName} started. ${lvl.survivors.length} survivors to rescue.`);
      } else {
        this._syncHUD();
      }
    }

    // =========================================================================
    // MAIN LOOP (Fixed-timestep accumulator + variable render)
    // =========================================================================
    _loop(now) {
      const rawDt = Math.min((now - this.lastFrameTime) / 1000, MAX_FRAME_DT);
      this.lastFrameTime = now;

      if (this.state !== GAME_STATE.PAUSED) {
        this.elapsedTime += rawDt;

        // Decay trauma and hit-stop in real time (game-feel skill)
        if (this.trauma > 0) {
          this.trauma = Math.max(0, this.trauma - 1.5 * rawDt);
          this.shakeTime += rawDt * 32;
        }
        if (this.rescueFlashTimer > 0) {
          this.rescueFlashTimer = Math.max(0, this.rescueFlashTimer - rawDt);
        }

        if (this.hitStopTimer > 0) {
          this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
        } else if (this.state === GAME_STATE.PLAYING) {
          this.accumulator += rawDt;
          while (this.accumulator >= FIXED_DT) {
            this._fixedUpdate(FIXED_DT);
            this.accumulator -= FIXED_DT;
            if (this.state !== GAME_STATE.PLAYING) break;
          }
        }

        this.particles.update(rawDt);
      }

      this._render();
      requestAnimationFrame((t) => this._loop(t));
    }

    _fixedUpdate(dt) {
      const lvl = LEVELS[this.levelIndex];

      // 1. Countdown Timer
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0) {
        this._triggerGameOver('Time expired before all survivors could be reached.');
        return;
      }
      if (this.timeRemaining <= 10) {
        const sec = Math.ceil(this.timeRemaining);
        if (sec !== this.lastLowTimeSecond) {
          this.lastLowTimeSecond = sec;
          this.audio.playLowTimeTick();
        }
      }

      // 2. Read Input Actions
      const accelInput =
        (this.input.isActive('accelerate') ? 1 : 0) -
        (this.input.isActive('reverse') ? 1 : 0);
      const steerInput =
        (this.input.isActive('turnRight') ? 1 : 0) -
        (this.input.isActive('turnLeft') ? 1 : 0);

      this.boat.throttle = accelInput;
      this.boat.steer = steerInput;

      if (accelInput !== 0) this.tutorialFlags.moved = true;
      if (steerInput !== 0) this.tutorialFlags.steered = true;

      // 3. Boat Steering (responsive rudder authority even at low speed)
      const speedMag = Math.hypot(this.boat.vx, this.boat.vy);
      const speedRatio = Math.min(1, speedMag / 160);
      const rudderAuthority = 0.58 + 0.42 * speedRatio;
      this.boat.angle += steerInput * BOAT_CONFIG.turnRate * rudderAuthority * dt;

      // 4. Boat Thrust along heading
      const cosA = Math.cos(this.boat.angle);
      const sinA = Math.sin(this.boat.angle);
      if (accelInput > 0) {
        this.boat.vx += cosA * BOAT_CONFIG.forwardAccel * dt;
        this.boat.vy += sinA * BOAT_CONFIG.forwardAccel * dt;
      } else if (accelInput < 0) {
        this.boat.vx -= cosA * BOAT_CONFIG.reverseAccel * dt;
        this.boat.vy -= sinA * BOAT_CONFIG.reverseAccel * dt;
      }

      // 5. Anisotropic Water Drag (forward glide vs lateral keel resistance)
      const forwardVel = this.boat.vx * cosA + this.boat.vy * sinA;
      const rightX = -sinA;
      const rightY = cosA;
      const lateralVel = this.boat.vx * rightX + this.boat.vy * rightY;

      const dampedForward = forwardVel * Math.max(0, 1 - BOAT_CONFIG.longitudinalDrag * dt);
      const dampedLateral = lateralVel * Math.max(0, 1 - BOAT_CONFIG.lateralDrag * dt);

      this.boat.vx = cosA * dampedForward + rightX * dampedLateral;
      this.boat.vy = sinA * dampedForward + rightY * dampedLateral;

      // 6. Safe Current Forces
      this.inCurrent = false;
      for (let i = 0; i < lvl.currents.length; i++) {
        const c = lvl.currents[i];
        if (
          this.boat.x >= c.x &&
          this.boat.x <= c.x + c.w &&
          this.boat.y >= c.y &&
          this.boat.y <= c.y + c.h
        ) {
          this.boat.vx += c.fx * dt;
          this.boat.vy += c.fy * dt;
          this.inCurrent = true;
          this.tutorialFlags.enteredCurrent = true;
        }
      }

      // 7. Update Moving Whirlpools & Apply Radial Pull
      this.inWhirlpool = false;
      for (let i = 0; i < this.whirlpools.length; i++) {
        const w = this.whirlpools[i];
        const t = this.elapsedTime * w.speed + w.phase;
        w.x = w.cx + Math.cos(t) * w.rx;
        w.y = w.cy + Math.sin(t * 1.15) * w.ry;
        w.spinAngle += dt * 3.4;

        const dx = w.x - this.boat.x;
        const dy = w.y - this.boat.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= w.coreRadius + BOAT_CONFIG.radius * 0.45) {
          this._triggerGameOver('Your rescue boat was pulled into a deadly whirlpool core!');
          return;
        }

        if (dist < w.outerRadius && dist > 0.001) {
          this.inWhirlpool = true;
          const factor = Math.pow(1 - dist / w.outerRadius, 1.15);
          const nx = dx / dist;
          const ny = dy / dist;
          // Inward radial pull + tangential swirl
          const tx = -ny;
          const ty = nx;
          this.boat.vx += (nx * w.pullStrength + tx * w.swirlStrength) * factor * dt;
          this.boat.vy += (ny * w.pullStrength + ty * w.swirlStrength) * factor * dt;
          this.audio.playWhirlpoolWarning();
        }
      }

      // 8. Speed Cap & Position Integration
      const postSpeed = Math.hypot(this.boat.vx, this.boat.vy);
      if (postSpeed > BOAT_CONFIG.maxSpeed) {
        const scale = BOAT_CONFIG.maxSpeed / postSpeed;
        this.boat.vx *= scale;
        this.boat.vy *= scale;
      }
      this.boat.speed = Math.min(postSpeed, BOAT_CONFIG.maxSpeed);

      this.boat.x += this.boat.vx * dt;
      this.boat.y += this.boat.vy * dt;

      // 9. Arena Boundary Containment
      const pad = BOAT_CONFIG.radius + 6;
      if (this.boat.x < pad) {
        this.boat.x = pad;
        this.boat.vx = Math.abs(this.boat.vx) * BOAT_CONFIG.bounceDamp;
      } else if (this.boat.x > ARENA_WIDTH - pad) {
        this.boat.x = ARENA_WIDTH - pad;
        this.boat.vx = -Math.abs(this.boat.vx) * BOAT_CONFIG.bounceDamp;
      }
      if (this.boat.y < pad) {
        this.boat.y = pad;
        this.boat.vy = Math.abs(this.boat.vy) * BOAT_CONFIG.bounceDamp;
      } else if (this.boat.y > ARENA_HEIGHT - pad) {
        this.boat.y = ARENA_HEIGHT - pad;
        this.boat.vy = -Math.abs(this.boat.vy) * BOAT_CONFIG.bounceDamp;
      }

      // 10. Dangerous Riptide Collision Check
      this.nearRiptide = false;
      for (let i = 0; i < lvl.riptides.length; i++) {
        const r = lvl.riptides[i];
        const closestX = Math.max(r.x, Math.min(this.boat.x, r.x + r.w));
        const closestY = Math.max(r.y, Math.min(this.boat.y, r.y + r.h));
        const dist = Math.hypot(this.boat.x - closestX, this.boat.y - closestY);

        if (dist < 75) {
          this.tutorialFlags.nearedRiptide = true;
        }
        if (dist < 42) {
          this.nearRiptide = true;
        }
        if (dist < BOAT_CONFIG.radius * 0.72) {
          this._triggerGameOver('Your rescue boat entered a deadly red riptide zone!');
          return;
        }
      }

      // 11. Survivor Rescue Collision Check
      let rescuedCount = 0;
      for (let i = 0; i < this.survivors.length; i++) {
        const s = this.survivors[i];
        if (s.rescued) {
          rescuedCount++;
          continue;
        }
        const dist = Math.hypot(this.boat.x - s.x, this.boat.y - s.y);
        if (dist <= BOAT_CONFIG.radius + 17) {
          s.rescued = true;
          rescuedCount++;
          this.score += POINTS_PER_SURVIVOR;
          this.trauma = Math.min(1, this.trauma + 0.28);
          this.hitStopTimer = 0.04;
          this.rescueFlashTimer = 0.38;
          this.audio.playRescue(rescuedCount - 1);
          this._announce(`Survivor rescued. ${rescuedCount} of ${this.survivors.length} saved.`);

          // Spawn celebration burst
          this.particles.spawn(s.x, s.y, 0, 0, 0.45, 14, '#facc15', 'ring');
          for (let k = 0; k < 14; k++) {
            const a = (Math.PI * 2 * k) / 14 + Math.random() * 0.2;
            const spd = 65 + Math.random() * 90;
            this.particles.spawn(
              s.x,
              s.y,
              Math.cos(a) * spd,
              Math.sin(a) * spd,
              0.5 + Math.random() * 0.25,
              3.5,
              k % 2 === 0 ? '#facc15' : '#22d3ee',
              'burst'
            );
          }
          this.particles.spawnPopup(s.x, s.y - 16, `+${POINTS_PER_SURVIVOR}`, '#facc15');
        }
      }

      // 12. Wake Particles & Audio Update
      this.wakeAccumulator += dt * (4 + (this.boat.speed / BOAT_CONFIG.maxSpeed) * 28);
      if (this.wakeAccumulator >= 1 && this.boat.speed > 24) {
        this.wakeAccumulator -= 1;
        const sternX = this.boat.x - cosA * 18;
        const sternY = this.boat.y - sinA * 18;
        const spread = (Math.random() - 0.5) * 26;
        this.particles.spawn(
          sternX + rightX * (Math.random() - 0.5) * 8,
          sternY + rightY * (Math.random() - 0.5) * 8,
          -cosA * 32 + rightX * spread,
          -sinA * 32 + rightY * spread,
          0.42 + Math.random() * 0.2,
          3.2 + Math.random() * 2,
          'rgba(224, 242, 254, 0.85)',
          'wake'
        );
        if (Math.abs(steerInput) > 0 && this.boat.speed > 130) {
          this.audio.playSplash(this.boat.speed / BOAT_CONFIG.maxSpeed);
        }
      }

      this.audio.updateEngine(
        this.boat.speed / BOAT_CONFIG.maxSpeed,
        accelInput !== 0,
        true
      );

      // 13. Check Level Completion
      if (rescuedCount === this.survivors.length) {
        this._handleLevelComplete();
        return;
      }

      this._syncHUD();
    }

    _loadBestScore() {
      try {
        const saved = Number(window.localStorage.getItem('rescueBoatBestScore'));
        return Number.isFinite(saved) && saved > 0 ? Math.floor(saved) : 0;
      } catch (_) {
        return 0;
      }
    }

    _saveBestScore(score) {
      if (score <= this.bestScore) return;
      this.bestScore = score;
      try {
        window.localStorage.setItem('rescueBoatBestScore', String(this.bestScore));
      } catch (_) {}
    }

    _handleLevelComplete() {
      if (this.state !== GAME_STATE.PLAYING) return;
      const timeBonus = Math.ceil(this.timeRemaining) * TIME_BONUS_PER_SECOND;
      this.score += timeBonus;
      this._saveBestScore(this.score);
      this.audio.playLevelComplete();
      this._syncHUD();

      if (this.levelIndex === 0) {
        this.dom.lcRescued.textContent = `${this.survivors.length} / ${this.survivors.length}`;
        this.dom.lcTimeBonus.textContent = `+${timeBonus} pts (${Math.ceil(this.timeRemaining)}s)`;
        this.dom.lcTotalScore.textContent = String(this.score);
        this.showScreen(GAME_STATE.LEVEL_COMPLETE);
      } else {
        const l2RescuesPts = this.survivors.length * POINTS_PER_SURVIVOR;
        if (this.dom.vicL1Score) {
          this.dom.vicL1Score.textContent = `${this.levelStartScore} pts`;
        }
        if (this.dom.vicL2Rescues) {
          this.dom.vicL2Rescues.textContent = `+${l2RescuesPts} pts`;
        }
        this.dom.vicTimeBonus.textContent = `+${timeBonus} pts (${Math.ceil(this.timeRemaining)}s)`;
        this.dom.vicTotalScore.textContent = String(this.score);
        if (this.dom.vicBestScore) {
          this.dom.vicBestScore.textContent = String(this.bestScore);
        }
        this.showScreen(GAME_STATE.VICTORY);
      }
    }

    _triggerGameOver(reason) {
      if (this.state !== GAME_STATE.PLAYING) return;
      this.trauma = 0.85;
      this.hitStopTimer = 0.08;
      this.audio.playDefeat();

      for (let k = 0; k < 22; k++) {
        const a = (Math.PI * 2 * k) / 22;
        const spd = 80 + Math.random() * 120;
        this.particles.spawn(
          this.boat.x,
          this.boat.y,
          Math.cos(a) * spd,
          Math.sin(a) * spd,
          0.65,
          4.5,
          k % 2 === 0 ? '#ef4444' : '#ff6b1a',
          'burst'
        );
      }

      const rescued = this.survivors.filter((s) => s.rescued).length;
      this.dom.goReason.textContent = reason;
      this.dom.goLevel.textContent = LEVELS[this.levelIndex].shortName;
      this.dom.goRescued.textContent = `${rescued} / ${this.survivors.length}`;
      this.dom.goScore.textContent = String(this.score);
      this._syncHUD();
      this._announce(`Vessel lost. ${reason}`);
      this.showScreen(GAME_STATE.GAME_OVER);
    }

    // =========================================================================
    // EVENT-DRIVEN HUD SYNCHRONIZATION (game-ui-ux skill)
    // =========================================================================
    _syncHUD() {
      const lvl = LEVELS[this.levelIndex];
      const rescued = this.survivors.filter((s) => s.rescued).length;
      const rescuedText = `${rescued} / ${this.survivors.length}`;
      const timerText = `${this.timeRemaining.toFixed(1)}s`;

      let timerClass = 'stat-pill stat-timer';
      if (this.timeRemaining <= 10) {
        timerClass += ' critical';
      } else if (this.timeRemaining <= 18) {
        timerClass += ' warning';
      }

      if (this._hudCache.level !== lvl.name) {
        this.dom.hudLevel.textContent = lvl.name;
        this._hudCache.level = lvl.name;
      }
      if (this._hudCache.rescued !== rescuedText) {
        this.dom.hudRescued.textContent = rescuedText;
        this._hudCache.rescued = rescuedText;
      }
      if (this._hudCache.score !== this.score) {
        this.dom.hudScore.textContent = String(this.score);
        this._hudCache.score = this.score;
      }
      if (this.dom.hudBest && this._hudCache.best !== this.bestScore) {
        this.dom.hudBest.textContent = String(this.bestScore);
        this._hudCache.best = this.bestScore;
      }
      const speedText = `${Math.round(this.boat.speed / 10)} kt`;
      if (this.dom.hudSpeed && this._hudCache.speedText !== speedText) {
        this.dom.hudSpeed.textContent = speedText;
        this._hudCache.speedText = speedText;
      }
      if (this._hudCache.timerText !== timerText) {
        this.dom.hudTimer.textContent = timerText;
        this._hudCache.timerText = timerText;
      }
      if (this._hudCache.timerClass !== timerClass) {
        this.dom.hudTimerPill.className = timerClass;
        this._hudCache.timerClass = timerClass;
      }

      // Danger banner for whirlpool pull or riptide proximity
      let dangerText = '';
      if (this.state === GAME_STATE.PLAYING) {
        if (this.inWhirlpool) {
          dangerText = '⚠ WHIRLPOOL PULL — COUNTER-STEER!';
        } else if (this.nearRiptide) {
          dangerText = '⚠ RIPTIDE NEARBY — STEER CLEAR!';
        }
      }
      if (dangerText !== this._hudCache.dangerText) {
        this._hudCache.dangerText = dangerText;
        if (dangerText) {
          this.dom.dangerBanner.textContent = dangerText;
          this.dom.dangerBanner.classList.remove('hidden');
        } else {
          this.dom.dangerBanner.classList.add('hidden');
        }
      }

      // Level 1 progressive tutorial banner
      if (this.state === GAME_STATE.PLAYING && this.levelIndex === 0) {
        let prompt = '';
        if (!this.tutorialFlags.moved) {
          prompt = 'Press W / ↑ to accelerate and S / ↓ to reverse.';
        } else if (!this.tutorialFlags.steered) {
          prompt = 'Use A / D or ← / → to steer your rescue boat.';
        } else if (this.inCurrent || !this.tutorialFlags.enteredCurrent) {
          prompt = 'Cyan lanes push your boat — counter-steer to stay on course!';
        } else if (!this.tutorialFlags.nearedRiptide && rescued < 2) {
          prompt = 'Watch out for RED riptide zones — entering them sinks your boat!';
        } else {
          prompt = `Rescue all 4 survivors before time runs out! (${rescued} / 4 saved)`;
        }
        this.dom.tutorialBanner.classList.remove('hidden');
        if (this._hudCache.tutorialText !== prompt) {
          this.dom.tutorialText.textContent = prompt;
          this._hudCache.tutorialText = prompt;
        }
      } else {
        this.dom.tutorialBanner.classList.add('hidden');
      }
    }

    _configureCanvasDPR() {
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      if (nextDpr === this.dpr && this.canvas.width === ARENA_WIDTH * nextDpr) return;
      this.dpr = nextDpr;
      this.canvas.width = ARENA_WIDTH * this.dpr;
      this.canvas.height = ARENA_HEIGHT * this.dpr;
    }

    // =========================================================================
    // PROCEDURAL CANVAS RENDERER (2d-games & create-game-assets skills)
    // =========================================================================
    _render() {
      const ctx = this.ctx;
      const lvl = LEVELS[this.levelIndex];

      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // Trauma-based camera shake (skipped if user prefers reduced motion)
      if (this.trauma > 0 && !this.prefersReducedMotion) {
        const shake = this.trauma * this.trauma;
        const ox = 10 * shake * Math.sin(this.shakeTime * 1.7);
        const oy = 8 * shake * Math.sin(this.shakeTime * 2.3);
        ctx.translate(ox, oy);
      }

      // Layer 1: Deep Navy Ocean Background (cached gradient)
      ctx.fillStyle = this.oceanGrad;
      ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

      // Animated subtle wave lines
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.08)';
      ctx.lineWidth = 2;
      const waveOffset = (this.elapsedTime * 22) % 80;
      for (let y = 30; y < ARENA_HEIGHT; y += 52) {
        ctx.beginPath();
        for (let x = -40; x <= ARENA_WIDTH + 40; x += 40) {
          const wy = y + Math.sin((x + waveOffset + y * 0.4) * 0.03) * 5;
          if (x === -40) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.stroke();
      }

      // Layer 2: Safe Current Lanes
      for (let i = 0; i < lvl.currents.length; i++) {
        this._drawCurrent(ctx, lvl.currents[i]);
      }

      // Layer 3: Dangerous Riptide Zones
      for (let i = 0; i < lvl.riptides.length; i++) {
        this._drawRiptide(ctx, lvl.riptides[i]);
      }

      // Layer 4: Moving Whirlpools
      for (let i = 0; i < this.whirlpools.length; i++) {
        this._drawWhirlpool(ctx, this.whirlpools[i]);
      }

      // Layer 5: Pooled Wake & Burst Particles
      this.particles.draw(ctx);

      // Layer 6: Stranded Survivors
      for (let i = 0; i < this.survivors.length; i++) {
        this._drawSurvivor(ctx, this.survivors[i]);
      }

      // Layer 7: Coast Guard Rescue Boat
      this._drawBoat(ctx, this.boat);

      ctx.restore();
    }

    _drawCurrent(ctx, c) {
      ctx.save();
      ctx.fillStyle = 'rgba(34, 211, 238, 0.12)';
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      drawRoundedRect(ctx, c.x, c.y, c.w, c.h, 12);
      ctx.fill();
      ctx.stroke();

      // Clip chevrons inside current lane
      ctx.clip();
      const angle = Math.atan2(c.fy, c.fx);
      const speed = Math.hypot(c.fx, c.fy) * 0.45;
      const spacing = 54;
      const shift = (this.elapsedTime * speed) % spacing;

      ctx.strokeStyle = 'rgba(103, 232, 249, 0.55)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const dirX = Math.cos(angle);
      const dirY = Math.sin(angle);
      const cols = Math.ceil(c.w / spacing) + 2;
      const rows = Math.max(1, Math.floor(c.h / 44));

      for (let r = 0; r < rows; r++) {
        const cy = c.y + ((r + 0.5) * c.h) / rows;
        for (let col = -1; col < cols; col++) {
          const baseX = c.x + col * spacing + (dirX >= 0 ? shift : spacing - shift);
          ctx.save();
          ctx.translate(baseX, cy);
          ctx.rotate(angle);
          ctx.beginPath();
          ctx.moveTo(-8, -9);
          ctx.lineTo(4, 0);
          ctx.lineTo(-8, 9);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Subtle label
      ctx.fillStyle = 'rgba(165, 243, 252, 0.5)';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillText(c.label, c.x + 12, c.y + 18);
      ctx.restore();
    }

    _drawRiptide(ctx, r) {
      ctx.save();
      const pulse = 0.55 + 0.45 * Math.sin(this.elapsedTime * 5);

      ctx.fillStyle = `rgba(239, 68, 68, ${0.22 + pulse * 0.1})`;
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.7 + pulse * 0.25})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      drawRoundedRect(ctx, r.x, r.y, r.w, r.h, 10);
      ctx.fill();
      ctx.stroke();

      // Diagonal hazard stripes (accessibility: pattern + color)
      ctx.clip();
      ctx.strokeStyle = 'rgba(254, 202, 202, 0.22)';
      ctx.lineWidth = 8;
      const offset = (this.elapsedTime * 28) % 28;
      for (let x = r.x - r.h - 28; x < r.x + r.w + 28; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x + offset, r.y);
        ctx.lineTo(x + offset + r.h, r.y + r.h);
        ctx.stroke();
      }

      ctx.fillStyle = '#fecaca';
      ctx.font = '800 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`⚠ ${r.label} — DANGER`, r.x + r.w / 2, r.y + r.h / 2);
      ctx.restore();
    }

    _drawWhirlpool(ctx, w) {
      ctx.save();
      ctx.translate(w.x, w.y);

      // Outer pull influence ring
      const grad = ctx.createRadialGradient(0, 0, w.coreRadius, 0, 0, w.outerRadius);
      grad.addColorStop(0, 'rgba(239, 68, 68, 0.35)');
      grad.addColorStop(0.45, 'rgba(34, 211, 238, 0.16)');
      grad.addColorStop(1, 'rgba(34, 211, 238, 0.02)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, w.outerRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.setLineDash([8, 8]);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.48)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, w.outerRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Rotating vortex spiral arms
      ctx.rotate(w.spinAngle);
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.65)';
      ctx.lineWidth = 2.4;
      for (let arm = 0; arm < 3; arm++) {
        ctx.save();
        ctx.rotate((arm * Math.PI * 2) / 3);
        ctx.beginPath();
        for (let t = 0; t <= 1; t += 0.1) {
          const r = w.coreRadius * 0.8 + t * (w.outerRadius * 0.72);
          const a = t * 2.4;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (t === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Deadly crimson core
      const corePulse = 1 + 0.08 * Math.sin(this.elapsedTime * 7);
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(0, 0, w.coreRadius * corePulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#fecaca';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, w.coreRadius * 0.65, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }

    _drawSurvivor(ctx, s) {
      if (s.rescued) return;

      const bob = Math.sin(this.elapsedTime * 3.5 + s.bobPhase) * 2.5;
      const pulse = (this.elapsedTime * 1.3 + s.bobPhase) % 1;

      ctx.save();
      ctx.translate(s.x, s.y + bob);

      // Pulsing SOS beacon ring
      ctx.strokeStyle = `rgba(250, 204, 21, ${(1 - pulse) * 0.75})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 14 + pulse * 18, 0, Math.PI * 2);
      ctx.stroke();

      // Bright yellow life-jacket ring
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#713f12';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Survivor head/shoulders silhouette
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();

      // SOS tag
      ctx.fillStyle = '#fef08a';
      ctx.font = '800 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SOS', 0, -17);

      ctx.restore();
    }

    _drawBoat(ctx, boat) {
      ctx.save();
      ctx.translate(boat.x, boat.y);

      // Subtle cyan aura when riding a safe current lane
      if (this.inCurrent && this.state === GAME_STATE.PLAYING) {
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Golden confirmation halo right after rescuing a survivor
      if (this.rescueFlashTimer > 0) {
        const progress = 1 - this.rescueFlashTimer / 0.38;
        ctx.strokeStyle = `rgba(250, 204, 21, ${(1 - progress) * 0.85})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 20 + progress * 18, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.rotate(boat.angle);

      // Water shadow
      ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
      ctx.beginPath();
      ctx.moveTo(24, 3);
      ctx.quadraticCurveTo(8, 16, -20, 13);
      ctx.lineTo(-22, -7);
      ctx.quadraticCurveTo(8, -10, 24, 3);
      ctx.closePath();
      ctx.fill();

      // Main Coast Guard Orange Hull (clearly pointed bow at +X)
      ctx.fillStyle = '#ff6b1a';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(23, 0);
      ctx.quadraticCurveTo(10, 13, -19, 11);
      ctx.lineTo(-21, -11);
      ctx.quadraticCurveTo(10, -13, 23, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // White Coast Guard racing stripe near bow
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(10, -7);
      ctx.lineTo(15, 0);
      ctx.lineTo(10, 7);
      ctx.stroke();

      // White cabin superstructure
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      drawRoundedRect(ctx, -10, -6.5, 16, 13, 4);
      ctx.fill();
      ctx.stroke();

      // Dark tinted windshield
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      drawRoundedRect(ctx, 1, -5, 4.5, 10, 1.5);
      ctx.fill();

      // Twin outboard motors at stern (-X)
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-24, -7, 4, 4.5);
      ctx.fillRect(-24, 2.5, 4, 4.5);

      // Subtle thruster glow when accelerating (deterministic pulse)
      if (boat.throttle > 0) {
        const pulse = 3.2 + 0.8 * Math.sin(this.elapsedTime * 32);
        ctx.fillStyle = 'rgba(186, 230, 253, 0.85)';
        ctx.beginPath();
        ctx.arc(-26, -4.5, pulse, 0, Math.PI * 2);
        ctx.arc(-26, 4.5, pulse, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  // Boot the game once DOM is ready
  window.addEventListener('DOMContentLoaded', () => {
    try {
      window.__rescueBoatGame = new RescueBoatGame();
    } catch (err) {
      console.error('Failed to initialize Rescue Boat:', err);
    }
  });
})();
