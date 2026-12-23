/* Refract water caustics + Hero & Florence vocal-boost videos + Пицца (YouTube) & Dave (Apple Music) & felt-piano soundtrack + sealed reveal + .ics */
(() => {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* 1. Organic shimmering water caustics canvas (Refract: water/pool, ~12s cycle) */
  function initCaustics(canvas, container) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const gridW = 148;
    const gridH = 92;
    const imgData = ctx.createImageData(gridW, gridH);
    const buf = imgData.data;

    let rafId = 0;
    let startTime = performance.now();
    let elapsed = 0;

    const state = {
      seen: true,
      hover: false,
      focus: false,
      held: reducedMotion.matches,
    };

    const toggleBtn = container.querySelector('[data-loop-toggle]');

    function resize() {
      canvas.width = gridW;
      canvas.height = gridH;
      drawFrame(elapsed);
    }

    function drawFrame(tSec) {
      const t = (tSec / 12) * Math.PI * 2;
      let idx = 0;

      for (let y = 0; y < gridH; y++) {
        const ny = (y / gridH) * 5.2;
        for (let x = 0; x < gridW; x++) {
          const nx = (x / gridW) * 7.8;

          const p1 = Math.sin(nx * 1.1 + Math.cos(ny * 1.2 + t));
          const p2 = Math.cos(ny * 1.35 - Math.sin(nx * 0.95 - t * 0.85));
          const p3 = Math.sin((nx + ny) * 0.85 + Math.cos((nx - ny) * 0.7 + t * 0.7));

          const ridgeA = 1 - Math.min(1, Math.abs(p1 + p2) * 0.85);
          const ridgeB = 1 - Math.min(1, Math.abs(p2 - p3) * 0.9);
          const caustic = Math.pow(Math.max(ridgeA, ridgeB * 0.88), 3.1);

          const r = Math.min(255, Math.round(174 + caustic * 81 + ridgeA * ridgeB * 10));
          const g = Math.min(255, Math.round(218 + caustic * 37));
          const b = Math.min(255, Math.round(230 + caustic * 24));
          const a = Math.min(255, Math.round(112 + caustic * 128));

          buf[idx++] = r;
          buf[idx++] = g;
          buf[idx++] = b;
          buf[idx++] = a;
        }
      }

      ctx.putImageData(imgData, 0, 0);
    }

    function tick(now) {
      elapsed += (now - startTime) / 1000;
      startTime = now;
      drawFrame(elapsed);
      rafId = requestAnimationFrame(tick);
    }

    function sync() {
      const shouldRun = state.seen && !state.hover && !state.focus && !state.held && !reducedMotion.matches;
      container.classList.toggle('is-running', shouldRun);
      if (toggleBtn) {
        toggleBtn.textContent = state.held ? 'Включить свет' : 'Пауза света';
        toggleBtn.setAttribute('aria-pressed', String(state.held));
      }
      if (shouldRun && !rafId) {
        startTime = performance.now();
        rafId = requestAnimationFrame(tick);
      } else if (!shouldRun && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        state.held = !state.held;
        sync();
      });
    }

    [
      ['pointerenter', 'hover', true],
      ['pointerleave', 'hover', false],
      ['focusin', 'focus', true],
      ['focusout', 'focus', false],
    ].forEach(([evt, key, val]) => {
      container.addEventListener(evt, () => {
        state[key] = val;
        sync();
      });
    });

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(([entry]) => {
        state.seen = entry.isIntersecting;
        sync();
      });
      io.observe(container);
    }

    reducedMotion.addEventListener('change', () => {
      state.held = reducedMotion.matches;
      sync();
    });

    window.addEventListener('resize', resize, { passive: true });
    resize();
    sync();
  }

  document.querySelectorAll('[data-caustics]').forEach((canvas) => {
    const host = canvas.closest('[data-loop]') || canvas.parentElement;
    if (host) initCaustics(canvas, host);
  });

  /* 2. Reveal on scroll */
  if ('IntersectionObserver' in window) {
    const revealIo = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            revealIo.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -24px 0px' }
    );
    document.querySelectorAll('[data-reveal]').forEach((el) => revealIo.observe(el));
  } else {
    document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-in'));
  }

  /* 3. Story vertical photo switcher (accessible tabs with arrow keys) */
  document.querySelectorAll('[data-switch]').forEach((root) => {
    const tabs = Array.from(root.querySelectorAll('[role="tab"]'));
    const panels = Array.from(root.querySelectorAll('[role="tabpanel"]'));

    function activate(tab) {
      tabs.forEach((t) => {
        const selected = t === tab;
        t.setAttribute('aria-selected', String(selected));
        t.tabIndex = selected ? 0 : -1;
      });
      const targetId = tab.getAttribute('aria-controls');
      panels.forEach((p) => {
        p.hidden = p.id !== targetId;
      });
    }

    tabs.forEach((tab, idx) => {
      tab.addEventListener('click', () => activate(tab));
      tab.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          const next = (idx + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
          activate(tabs[next]);
          tabs[next].focus();
        }
      });
    });
  });

  /* Shared audio ducking tracker across Hero + Florence + Anniversary Film videos */
  let heroVideoAudible = false;
  let florenceVideoAudible = false;
  let onAnyVideoAudioChange = () => {};
  let pauseBackgroundMusic = () => {};

  function notifyVideoAudio() {
    onAnyVideoAudioChange(heroVideoAudible || florenceVideoAudible);
  }

  /* Reusable Web Audio vocal-clarity booster for phone recordings */
  function attachVocalBoost(videoEl, initialGain) {
    let ctx = null;
    let gainNode = null;

    return {
      ensure() {
        if (ctx) {
          if (ctx.state === 'suspended') ctx.resume().catch(() => {});
          return;
        }
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        try {
          ctx = new Ctx();
          const source = ctx.createMediaElementSource(videoEl);
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 95;

          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -28;
          comp.knee.value = 18;
          comp.ratio.value = 8;
          comp.attack.value = 0.003;
          comp.release.value = 0.18;

          gainNode = ctx.createGain();
          gainNode.gain.value = initialGain;

          source.connect(hp);
          hp.connect(comp);
          comp.connect(gainNode);
          gainNode.connect(ctx.destination);
        } catch {
          ctx = null;
          gainNode = null;
        }
      },
      setGain(val) {
        if (gainNode) gainNode.gain.value = val;
      },
    };
  }

  /* 4a. Immediate Hero Video controller (media/our-video.mp4) */
  const heroVideo = document.getElementById('hero-video');
  const heroVideoWrap = document.getElementById('hero-video-wrap');
  const heroSoundBtn = document.getElementById('hero-sound-btn');
  const heroOverlaySound = document.getElementById('hero-overlay-sound');
  const heroVideoToggle = document.getElementById('hero-video-toggle');
  const heroVideoRestart = document.getElementById('hero-video-restart');
  const heroGainInput = document.getElementById('hero-gain');
  const heroGainVal = document.getElementById('hero-gain-val');

  if (heroVideo) {
    const hvState = { seen: true, held: reducedMotion.matches };
    const booster = attachVocalBoost(heroVideo, (heroGainInput ? Number(heroGainInput.value) : 260) / 100);

    function updateHeroUI() {
      const soundOn = !heroVideo.muted;
      heroVideoAudible = soundOn && !heroVideo.paused && hvState.seen;
      notifyVideoAudio();

      if (heroVideoWrap) heroVideoWrap.classList.toggle('is-unmuted', soundOn);
      if (heroSoundBtn) {
        const span = heroSoundBtn.querySelector('span');
        if (span) span.textContent = soundOn ? 'Выключить звук' : 'Включить звук видео';
        heroSoundBtn.setAttribute('aria-pressed', String(soundOn));
      }
      if (heroOverlaySound) heroOverlaySound.setAttribute('aria-pressed', String(soundOn));
      if (heroVideoToggle) {
        heroVideoToggle.textContent = hvState.held ? 'Воспроизвести видео' : 'Пауза видео';
        heroVideoToggle.setAttribute('aria-pressed', String(hvState.held));
      }
    }

    function enableHeroSound(restartFromZero) {
      booster.ensure();
      heroVideo.volume = 1;
      heroVideo.muted = false;
      hvState.held = false;
      if (restartFromZero) heroVideo.currentTime = 0;
      heroVideo.play().then(updateHeroUI).catch(updateHeroUI);
    }

    function syncHeroVideo() {
      const shouldRun = hvState.seen && !hvState.held && !reducedMotion.matches;
      if (shouldRun) {
        heroVideo.play().then(updateHeroUI).catch(updateHeroUI);
      } else {
        heroVideo.pause();
        updateHeroUI();
      }
    }

    if (heroSoundBtn) {
      heroSoundBtn.addEventListener('click', () => {
        if (heroVideo.muted) enableHeroSound(false);
        else {
          heroVideo.muted = true;
          updateHeroUI();
        }
      });
    }

    if (heroOverlaySound) {
      heroOverlaySound.addEventListener('click', (e) => {
        e.stopPropagation();
        enableHeroSound(false);
      });
    }

    if (heroVideoWrap) {
      heroVideoWrap.addEventListener('click', () => {
        if (heroVideo.muted) enableHeroSound(false);
        else {
          hvState.held = !hvState.held;
          syncHeroVideo();
        }
      });
    }

    if (heroVideoToggle) {
      heroVideoToggle.addEventListener('click', () => {
        hvState.held = !hvState.held;
        syncHeroVideo();
      });
    }

    if (heroVideoRestart) heroVideoRestart.addEventListener('click', () => enableHeroSound(true));

    if (heroGainInput) {
      heroGainInput.addEventListener('input', () => {
        const pct = Number(heroGainInput.value);
        if (heroGainVal) heroGainVal.textContent = `${pct}%`;
        booster.setGain(pct / 100);
      });
    }

    heroVideo.addEventListener('play', updateHeroUI);
    heroVideo.addEventListener('pause', updateHeroUI);
    heroVideo.addEventListener('volumechange', updateHeroUI);

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        hvState.seen = entry.isIntersecting;
        syncHeroVideo();
      }).observe(heroVideo);
    }

    reducedMotion.addEventListener('change', () => {
      hvState.held = reducedMotion.matches;
      syncHeroVideo();
    });

    heroVideo.volume = 1;
    if (!reducedMotion.matches) {
      heroVideo.muted = false;
      heroVideo.play().then(updateHeroUI).catch(() => {
        heroVideo.muted = true;
        heroVideo.play().then(updateHeroUI).catch(updateHeroUI);
      });
    } else {
      syncHeroVideo();
    }
  }

  /* 4b. Florence Living Memory Video controller (media/florence.mp4) */
  const flVideo = document.getElementById('florence-video');
  const flWrap = document.getElementById('florence-video-wrap');
  const flSoundBtn = document.getElementById('florence-sound-btn');
  const flToggleBtn = document.getElementById('florence-toggle-btn');

  if (flVideo) {
    const flState = { seen: false, held: reducedMotion.matches };
    const flBooster = attachVocalBoost(flVideo, 1.9);

    function updateFlUI() {
      const soundOn = !flVideo.muted;
      florenceVideoAudible = soundOn && !flVideo.paused && flState.seen;
      notifyVideoAudio();

      if (flSoundBtn) {
        flSoundBtn.textContent = soundOn ? 'Без звука' : 'Звук';
        flSoundBtn.setAttribute('aria-pressed', String(soundOn));
      }
      if (flToggleBtn) {
        flToggleBtn.textContent = flState.held ? 'Играть' : 'Пауза';
        flToggleBtn.setAttribute('aria-pressed', String(flState.held));
      }
    }

    function syncFlVideo() {
      const shouldRun = flState.seen && !flState.held && !reducedMotion.matches;
      if (shouldRun) {
        flVideo.play().then(updateFlUI).catch(updateFlUI);
      } else {
        flVideo.pause();
        updateFlUI();
      }
    }

    function toggleFlSound(e) {
      if (e) e.stopPropagation();
      if (flVideo.muted) {
        flBooster.ensure();
        flVideo.volume = 1;
        flVideo.muted = false;
        flState.held = false;
        flVideo.play().then(updateFlUI).catch(updateFlUI);
      } else {
        flVideo.muted = true;
        updateFlUI();
      }
    }

    if (flSoundBtn) flSoundBtn.addEventListener('click', toggleFlSound);
    if (flToggleBtn) {
      flToggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        flState.held = !flState.held;
        syncFlVideo();
      });
    }
    if (flWrap) flWrap.addEventListener('click', toggleFlSound);

    flVideo.addEventListener('play', updateFlUI);
    flVideo.addEventListener('pause', updateFlUI);
    flVideo.addEventListener('volumechange', updateFlUI);

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        flState.seen = entry.isIntersecting;
        syncFlVideo();
      }).observe(flVideo);
    }

    reducedMotion.addEventListener('change', () => {
      flState.held = reducedMotion.matches;
      syncFlVideo();
    });
  }

  /* 5. Emotional Felt-Piano Engine (offline-safe ambient fallback & 3rd track) */
  function createEmotionalPianoEngine() {
    let ctx = null;
    let masterGain = null;
    let reverbNode = null;
    let timerId = 0;
    let isPlaying = false;
    let stepIndex = 0;
    let startedAt = 0;

    const N = {
      D2: 73.42, F2: 87.31, G2: 98.0, A2: 110.0, Bb2: 116.54, C3: 130.81,
      D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, Bb3: 233.08,
      C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0,
      Bb4: 466.16, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46,
    };

    const bars = [
      { pad: [N.D2, N.A2, N.F3], arp: [N.D3, N.A3, N.E4, N.F4, N.A3, N.E4, N.D4, N.A3], mel: { 0: N.A4, 3: N.G4, 5: N.F4 } },
      { pad: [N.Bb2, N.F3, N.D4], arp: [N.Bb2, N.F3, N.A3, N.D4, N.F3, N.A3, N.C4, N.F3], mel: { 0: N.D5, 4: N.C5, 6: N.A4 } },
      { pad: [N.F2, N.C3, N.A3], arp: [N.F2, N.C3, N.G3, N.A3, N.C4, N.G3, N.A3, N.C4], mel: { 0: N.C5, 3: N.A4, 6: N.G4 } },
      { pad: [N.C3, N.G3, N.E4], arp: [N.C3, N.G3, N.D4, N.E4, N.G3, N.D4, N.C4, N.G3], mel: { 0: N.G4, 4: N.A4, 6: N.C5 } },
      { pad: [N.D2, N.A2, N.F3], arp: [N.D3, N.A3, N.F4, N.E4, N.A3, N.D4, N.C4, N.A3], mel: { 0: N.F5, 3: N.E5, 5: N.D5 } },
      { pad: [N.Bb2, N.F3, N.D4], arp: [N.Bb2, N.F3, N.C4, N.D4, N.F3, N.C4, N.A3, N.F3], mel: { 0: N.D5, 2: N.C5, 5: N.A4 } },
      { pad: [N.G2, N.D3, N.Bb3], arp: [N.G2, N.D3, N.A3, N.Bb3, N.D4, N.A3, N.G3, N.D3], mel: { 0: N.Bb4, 4: N.A4, 6: N.G4 } },
      { pad: [N.A2, N.E3, N.C4], arp: [N.A2, N.E3, N.A3, N.C4, N.E4, N.C4, N.A3, N.E3], mel: { 0: N.A4, 4: N.E4 } },
    ];

    function buildReverbImpulse(audioCtx, seconds, decay) {
      const rate = audioCtx.sampleRate;
      const len = Math.floor(rate * seconds);
      const buffer = audioCtx.createBuffer(2, len, rate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buffer.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < len; i++) {
          const env = Math.pow(1 - i / len, decay);
          lp = lp * 0.72 + (Math.random() * 2 - 1) * 0.28;
          data[i] = lp * env * 0.55;
        }
      }
      return buffer;
    }

    function ensureContext() {
      if (ctx) {
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        return true;
      }
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      ctx = new Ctx();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.0001;

      const dryGain = ctx.createGain();
      dryGain.gain.value = 0.62;
      reverbNode = ctx.createConvolver();
      reverbNode.buffer = buildReverbImpulse(ctx, 3.8, 2.7);
      const wetGain = ctx.createGain();
      wetGain.gain.value = 0.58;

      masterGain.connect(dryGain);
      dryGain.connect(ctx.destination);
      masterGain.connect(reverbNode);
      reverbNode.connect(wetGain);
      wetGain.connect(ctx.destination);
      return true;
    }

    function playFeltNote(freq, time, velocity, duration) {
      if (!ctx || !masterGain) return;
      const voiceGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1250 + velocity * 700, time);
      filter.frequency.exponentialRampToValueAtTime(340, time + duration);

      voiceGain.gain.setValueAtTime(0.0001, time);
      voiceGain.gain.linearRampToValueAtTime(velocity * 0.22, time + 0.018);
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, time);

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 1.0011, time);
      const g2 = ctx.createGain();
      g2.gain.value = 0.24;

      const osc3 = ctx.createOscillator();
      osc3.type = 'sine';
      osc3.frequency.setValueAtTime(freq * 2, time);
      const g3 = ctx.createGain();
      g3.gain.value = 0.09;

      osc1.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      osc3.connect(g3);
      g3.connect(filter);
      filter.connect(voiceGain);
      voiceGain.connect(masterGain);

      osc1.start(time);
      osc2.start(time);
      osc3.start(time);
      osc1.stop(time + duration + 0.08);
      osc2.stop(time + duration + 0.08);
      osc3.stop(time + duration + 0.08);
    }

    function playWarmPad(freqs, time, barDur) {
      if (!ctx || !masterGain) return;
      const padGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 390;

      padGain.gain.setValueAtTime(0.0001, time);
      padGain.gain.linearRampToValueAtTime(0.075, time + barDur * 0.42);
      padGain.gain.linearRampToValueAtTime(0.0001, time + barDur * 1.15);

      freqs.forEach((f) => {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f, time);
        o.connect(filter);
        o.start(time);
        o.stop(time + barDur * 1.2);
      });

      filter.connect(padGain);
      padGain.connect(masterGain);
    }

    const stepMs = 455;

    function scheduleStep() {
      if (!isPlaying || !ctx) return;
      const bar = bars[Math.floor(stepIndex / 8) % bars.length];
      const beat = stepIndex % 8;
      const now = ctx.currentTime + 0.04;
      const human = (Math.random() - 0.5) * 0.014;
      if (beat === 0) playWarmPad(bar.pad, now, (stepMs * 8) / 1000);
      if (bar.arp[beat]) playFeltNote(bar.arp[beat], now + human, beat === 0 ? 0.55 : 0.36, 2.8);
      if (bar.mel[beat]) playFeltNote(bar.mel[beat], now + 0.015 + human, 0.72, 3.9);
      stepIndex += 1;
    }

    return {
      start(ducked) {
        if (!ensureContext()) return false;
        isPlaying = true;
        startedAt = performance.now();
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
        masterGain.gain.linearRampToValueAtTime(ducked ? 0.14 : 0.78, now + 1.8);
        scheduleStep();
        clearInterval(timerId);
        timerId = window.setInterval(scheduleStep, stepMs);
        return true;
      },
      stop() {
        isPlaying = false;
        clearInterval(timerId);
        if (ctx && masterGain) {
          const now = ctx.currentTime;
          masterGain.gain.cancelScheduledValues(now);
          masterGain.gain.setValueAtTime(masterGain.gain.value, now);
          masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.6);
        }
      },
      setDuck(ducked) {
        if (!ctx || !masterGain || !isPlaying) return;
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(masterGain.gain.value, now);
        masterGain.gain.linearRampToValueAtTime(ducked ? 0.14 : 0.78, now + 0.9);
      },
      isRunning: () => isPlaying,
      elapsedSec: () => (isPlaying ? (performance.now() - startedAt) / 1000 : 0),
    };
  }

  /* 6. Soundtrack Deck: Official YouTube (Dave & Tems - Raindance / Группа Пицца - Пятница) + Apple Preview Fallback + Felt Piano + Local MP3 */
  const pianoEngine = createEmotionalPianoEngine();
  const audioEl = document.getElementById('bg-audio');
  const trackBtns = Array.from(document.querySelectorAll('[data-track]'));
  const audioToggle = document.getElementById('audio-toggle');
  const navAudioBtn = document.getElementById('nav-audio-btn');
  const audioFile = document.getElementById('audio-file-input');
  const audioFill = document.getElementById('audio-fill');
  const audioTime = document.getElementById('audio-time');
  const audioHelp = document.getElementById('audio-help');
  const ytShell = document.getElementById('yt-embed-shell');

  if (audioEl && audioToggle) {
    let mode = 'yt';
    let ytVideoId = trackBtns[0] ? trackBtns[0].dataset.yt : 'SOJpE1KMUbo';
    let previewUrl = trackBtns[0] ? trackBtns[0].dataset.preview : '';
    let ytPlayer = null;
    let ytReady = false;
    let ytPlaying = false;
    let ytBuffering = false;
    let ytPendingPlay = false;
    let ytApiRequested = false;

    let currentSrc = '';
    let currentLabel = trackBtns[0] ? trackBtns[0].textContent.trim() : 'Dave & Tems, Raindance';
    let customObjectUrl = '';
    let meterTimer = 0;

    function fmt(sec) {
      if (!Number.isFinite(sec) || sec < 0) return '0:00';
      const m = Math.floor(sec / 60);
      const s = Math.floor(sec % 60);
      return `${m}:${String(s).padStart(2, '0')}`;
    }

    function isAnyVideoAudible() {
      return heroVideoAudible || florenceVideoAudible;
    }

    function isAnyMusicPlaying() {
      return ytPlaying || ytBuffering || ytPendingPlay || pianoEngine.isRunning() || !audioEl.paused;
    }

    function syncTrackTabs() {
      trackBtns.forEach((b) => {
        const match =
          (mode === 'yt' && b.dataset.mode === 'yt' && b.dataset.yt === ytVideoId) ||
          (mode === 'piano' && b.dataset.mode === 'piano');
        b.setAttribute('aria-selected', String(match));
        b.tabIndex = match ? 0 : -1;
      });
      if (ytShell) ytShell.hidden = mode !== 'yt';
    }

    function updateAudioUI() {
      const playing = isAnyMusicPlaying();
      audioToggle.textContent = playing ? 'Пауза' : 'Включить песню';
      audioToggle.setAttribute('aria-pressed', String(playing));
      audioToggle.classList.toggle('is-active', playing);
      if (navAudioBtn) {
        const label = navAudioBtn.querySelector('span');
        if (label) label.textContent = playing ? 'Пауза музыки' : 'Включить музыку';
        navAudioBtn.setAttribute('aria-pressed', String(playing));
        navAudioBtn.classList.toggle('is-active', playing);
      }
      syncTrackTabs();
    }

    function playPreviewFallback() {
      if (!previewUrl) {
        mode = 'piano';
        currentLabel = 'Фортепиано, 4:00 утра';
        startCurrentMusic();
        return;
      }
      pianoEngine.stop();
      clearInterval(meterTimer);
      audioEl.volume = isAnyVideoAudible() ? 0.18 : 0.85;
      if (audioEl.getAttribute('src') !== previewUrl) audioEl.src = previewUrl;
      audioEl
        .play()
        .then(() => {
          if (audioHelp) audioHelp.textContent = `Сейчас звучит: ${currentLabel} (официальный аудио-фрагмент Apple Music).`;
          updateAudioUI();
        })
        .catch(() => {
          if (audioHelp) audioHelp.textContent = 'Не удалось подключить внешний поток, включаю «Фортепиано, 4:00 утра».';
          mode = 'piano';
          currentLabel = 'Фортепиано, 4:00 утра';
          startCurrentMusic();
        });
    }

    function loadYouTubeAPI() {
      if (ytApiRequested) return;
      ytApiRequested = true;
      window.onYouTubeIframeAPIReady = () => {
        const host = document.getElementById('yt-player-host');
        if (!host || !window.YT || !window.YT.Player) return;
        ytPlayer = new window.YT.Player('yt-player-host', {
          width: '100%',
          height: '220',
          videoId: ytVideoId,
          playerVars: {
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            loop: 1,
            playlist: ytVideoId,
          },
          events: {
            onReady: () => {
              ytReady = true;
              ytPlayer.setVolume(isAnyVideoAudible() ? 18 : 85);
              if (ytPendingPlay && mode === 'yt') {
                ytPendingPlay = false;
                ytBuffering = true;
                ytPlayer.playVideo();
                updateAudioUI();
              }
            },
            onStateChange: (ev) => {
              const st = ev.data;
              const YTState = window.YT.PlayerState;
              if (st === YTState.PLAYING) {
                mode = 'yt';
                ytPlaying = true;
                ytBuffering = false;
                ytPendingPlay = false;
                pianoEngine.stop();
                audioEl.pause();
                if (audioHelp) audioHelp.textContent = `Сейчас звучит: ${currentLabel}.`;
                clearInterval(meterTimer);
                meterTimer = window.setInterval(() => {
                  if (!ytPlayer || typeof ytPlayer.getCurrentTime !== 'function') return;
                  const cur = ytPlayer.getCurrentTime();
                  const dur = ytPlayer.getDuration();
                  const ratio = dur ? Math.min(1, cur / dur) : 0;
                  if (audioFill) audioFill.style.transform = `scaleX(${ratio.toFixed(4)})`;
                  if (audioTime) audioTime.textContent = `${fmt(cur)} / ${fmt(dur)}`;
                }, 400);
              } else if (st === YTState.BUFFERING) {
                ytBuffering = true;
              } else if (st === YTState.ENDED) {
                ytPlayer.playVideo();
              } else {
                ytPlaying = false;
                ytBuffering = false;
                ytPendingPlay = false;
                clearInterval(meterTimer);
              }
              updateAudioUI();
            },
            onError: () => {
              ytPlaying = false;
              ytBuffering = false;
              ytPendingPlay = false;
              if (audioHelp) audioHelp.textContent = `YouTube ограничил встроенный плеер для «${currentLabel}», включаю аудиопоток Apple Music.`;
              playPreviewFallback();
            },
          },
        });
      };

      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.head.appendChild(tag);
    }

    function stopAllMusic() {
      pianoEngine.stop();
      audioEl.pause();
      if (ytPlayer && ytReady && typeof ytPlayer.pauseVideo === 'function') {
        ytPlayer.pauseVideo();
      }
      ytPlaying = false;
      ytBuffering = false;
      ytPendingPlay = false;
      clearInterval(meterTimer);
      updateAudioUI();
    }

    pauseBackgroundMusic = stopAllMusic;

    function startCurrentMusic() {
      if (mode === 'yt') {
        pianoEngine.stop();
        audioEl.pause();
        if (ytPlayer && ytReady) {
          ytPlayer.setVolume(isAnyVideoAudible() ? 18 : 85);
          ytBuffering = true;
          ytPlayer.playVideo();
          if (audioHelp) audioHelp.textContent = `Сейчас звучит: ${currentLabel}.`;
        } else {
          ytPendingPlay = true;
          loadYouTubeAPI();
          playPreviewFallback();
        }
        updateAudioUI();
        return;
      }

      if (mode === 'piano') {
        audioEl.pause();
        if (ytPlayer && ytReady && typeof ytPlayer.pauseVideo === 'function') ytPlayer.pauseVideo();
        ytPlaying = false;
        ytBuffering = false;
        ytPendingPlay = false;
        const ok = pianoEngine.start(isAnyVideoAudible());
        if (ok) {
          if (audioHelp) audioHelp.textContent = 'Звучит инструментальная тема «Фортепиано, 4:00 утра».';
          clearInterval(meterTimer);
          meterTimer = window.setInterval(() => {
            const sec = pianoEngine.elapsedSec();
            const cycle = (sec % 29.1) / 29.1;
            if (audioFill) audioFill.style.transform = `scaleX(${cycle.toFixed(4)})`;
            if (audioTime) audioTime.textContent = fmt(sec);
          }, 250);
        }
        updateAudioUI();
        return;
      }

      /* Custom local MP3 */
      pianoEngine.stop();
      if (ytPlayer && ytReady && typeof ytPlayer.pauseVideo === 'function') ytPlayer.pauseVideo();
      ytPlaying = false;
      ytBuffering = false;
      ytPendingPlay = false;
      clearInterval(meterTimer);
      audioEl.volume = isAnyVideoAudible() ? 0.18 : 0.85;
      if (audioEl.getAttribute('src') !== currentSrc) audioEl.src = currentSrc;
      audioEl
        .play()
        .then(() => {
          if (audioHelp) audioHelp.textContent = `Сейчас звучит: ${currentLabel}.`;
          updateAudioUI();
        })
        .catch(() => {
          if (audioHelp) audioHelp.textContent = 'Не удалось запустить выбранный аудиофайл.';
          updateAudioUI();
        });
    }

    function togglePlay() {
      if (isAnyMusicPlaying()) stopAllMusic();
      else startCurrentMusic();
    }

    onAnyVideoAudioChange = (audible) => {
      pianoEngine.setDuck(audible);
      if (!audioEl.paused) audioEl.volume = audible ? 0.18 : 0.85;
      if (ytPlayer && ytReady && typeof ytPlayer.setVolume === 'function') {
        ytPlayer.setVolume(audible ? 18 : 85);
      }
    };

    trackBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const wasPlaying = isAnyMusicPlaying();
        stopAllMusic();

        mode = btn.dataset.mode || 'yt';
        currentLabel = btn.textContent.trim();
        previewUrl = btn.dataset.preview || '';

        if (mode === 'yt' && btn.dataset.yt) {
          ytVideoId = btn.dataset.yt;
          if (ytPlayer && ytReady && typeof ytPlayer.cueVideoById === 'function') {
            if (wasPlaying) {
              ytBuffering = true;
              ytPlayer.loadVideoById({ videoId: ytVideoId });
            } else {
              ytPlayer.cueVideoById({ videoId: ytVideoId });
            }
          }
        }

        if (audioFill) audioFill.style.transform = 'scaleX(0)';
        if (audioTime) audioTime.textContent = '0:00';

        if (wasPlaying) {
          if (mode !== 'yt' || !ytReady) startCurrentMusic();
          else updateAudioUI();
        } else {
          updateAudioUI();
          if (audioHelp) audioHelp.textContent = `Выбран трек: ${currentLabel}. Нажмите «Включить песню».`;
        }
      });
    });

    audioToggle.addEventListener('click', togglePlay);
    if (navAudioBtn) navAudioBtn.addEventListener('click', togglePlay);

    audioEl.addEventListener('play', updateAudioUI);
    audioEl.addEventListener('pause', updateAudioUI);
    audioEl.addEventListener('ended', updateAudioUI);
    audioEl.addEventListener('timeupdate', () => {
      const ratio = audioEl.duration ? Math.min(1, audioEl.currentTime / audioEl.duration) : 0;
      if (audioFill) audioFill.style.transform = `scaleX(${ratio.toFixed(4)})`;
      if (audioTime) audioTime.textContent = `${fmt(audioEl.currentTime)} / ${fmt(audioEl.duration)}`;
    });

    if (audioFile) {
      audioFile.addEventListener('change', () => {
        const file = audioFile.files && audioFile.files[0];
        if (!file) return;
        if (customObjectUrl) URL.revokeObjectURL(customObjectUrl);
        customObjectUrl = URL.createObjectURL(file);
        mode = 'file';
        currentSrc = customObjectUrl;
        currentLabel = file.name.replace(/\.[^.]+$/, '');
        audioEl.src = currentSrc;
        startCurrentMusic();
      });
    }

    loadYouTubeAPI();
  }

  /* 6b. Full Anniversary Memory Film controller (media/anniversary-film-web.mp4) */
  const annivVideo = document.getElementById('anniv-film-video');
  const annivFrame = document.getElementById('anniv-film-frame');
  const annivPlayBtn = document.getElementById('anniv-film-play-btn');
  const annivFsBtn = document.getElementById('anniv-film-fs-btn');
  const annivOverlay = document.getElementById('anniv-film-overlay');

  if (annivVideo) {
    function syncAnnivUI() {
      const playing = !annivVideo.paused && !annivVideo.ended;
      if (annivFrame) annivFrame.classList.toggle('is-playing', playing);
      if (annivPlayBtn) {
        const span = annivPlayBtn.querySelector('span');
        if (span) span.textContent = playing ? 'Пауза фильма' : 'Смотреть фильм со звуком';
        annivPlayBtn.setAttribute('aria-pressed', String(playing));
      }
    }

    function playAnnivWithSound() {
      pauseBackgroundMusic();
      if (heroVideo && !heroVideo.muted) heroVideo.muted = true;
      if (flVideo && !flVideo.muted) flVideo.muted = true;
      annivVideo.muted = false;
      annivVideo.volume = 1;
      annivVideo.play().then(syncAnnivUI).catch(syncAnnivUI);
    }

    annivVideo.addEventListener('play', () => {
      pauseBackgroundMusic();
      if (heroVideo && !heroVideo.muted) heroVideo.muted = true;
      if (flVideo && !flVideo.muted) flVideo.muted = true;
      syncAnnivUI();
    });
    annivVideo.addEventListener('pause', syncAnnivUI);
    annivVideo.addEventListener('ended', syncAnnivUI);

    if (annivOverlay) {
      annivOverlay.addEventListener('click', playAnnivWithSound);
    }
    if (annivPlayBtn) {
      annivPlayBtn.addEventListener('click', () => {
        if (annivVideo.paused || annivVideo.ended) playAnnivWithSound();
        else annivVideo.pause();
      });
    }
    if (annivFsBtn) {
      annivFsBtn.addEventListener('click', () => {
        if (annivVideo.paused) playAnnivWithSound();
        if (typeof annivVideo.requestFullscreen === 'function') {
          annivVideo.requestFullscreen().catch(() => {});
        } else if (typeof annivVideo.webkitEnterFullscreen === 'function') {
          annivVideo.webkitEnterFullscreen();
        }
      });
    }
  }

  /* 7. Tricky Guessing Quiz + Fullscreen WOW QC Terme Dolomiti Video Reveal */
  const voucherStage = document.getElementById('voucher-stage');
  const secretCover = document.getElementById('secret-cover');
  const secretCard = document.getElementById('secret-card');
  const revealSecretBtn = document.getElementById('reveal-secret-btn');
  const hideSecretBtn = document.getElementById('hide-secret-btn');
  const replayCinemaBtn = document.getElementById('replay-cinema-btn');
  const voucherBgToggle = document.getElementById('voucher-bg-toggle');
  const quizButtons = Array.from(document.querySelectorAll('[data-quiz-choice]'));
  const quizFeedback = document.getElementById('quiz-feedback');
  const cinemaMeta = document.getElementById('cinema-meta');

  const cinemaEl = document.getElementById('cinema-reveal');
  const cinemaContinueBtn = document.getElementById('cinema-continue-btn');
  const cinemaPauseBtn = document.getElementById('cinema-pause-btn');

  const cinemaVideos = [
    document.getElementById('cinema-vid-dolomites'),
    document.getElementById('cinema-vid-thermal'),
  ].filter(Boolean);

  const voucherVideos = [
    document.getElementById('voucher-vid-dolomites'),
    document.getElementById('voucher-vid-thermal'),
  ].filter(Boolean);

  if (secretCover && secretCard && revealSecretBtn) {
    let bgPaused = reducedMotion.matches;
    let activeClipIdx = 0;
    let crossfadeTimer = 0;
    let cinemaPreloaded = false;
    let wrongAttempts = 0;

    function preloadCinemaVideos() {
      if (cinemaPreloaded) return;
      cinemaPreloaded = true;
      [...cinemaVideos, ...voucherVideos].forEach((v) => {
        v.preload = 'auto';
        v.load();
      });
    }

    const cluesSection = document.getElementById('clues');
    if (cluesSection && 'IntersectionObserver' in window) {
      const preloadIo = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) {
          preloadCinemaVideos();
          preloadIo.disconnect();
        }
      });
      preloadIo.observe(cluesSection);
    }

    function applyActiveClip() {
      cinemaVideos.forEach((v, i) => v.classList.toggle('is-active', i === activeClipIdx));
      voucherVideos.forEach((v, i) => v.classList.toggle('is-active', i === activeClipIdx));
    }

    function syncBgPlayback(playCinema, playVoucher) {
      cinemaVideos.forEach((v) => {
        if (playCinema && !bgPaused && !reducedMotion.matches) v.play().catch(() => {});
        else v.pause();
      });
      voucherVideos.forEach((v) => {
        if (playVoucher && !bgPaused && !reducedMotion.matches) v.play().catch(() => {});
        else v.pause();
      });
      const label = bgPaused ? 'Включить фон' : 'Пауза фона';
      if (cinemaPauseBtn) {
        cinemaPauseBtn.textContent = label;
        cinemaPauseBtn.setAttribute('aria-pressed', String(bgPaused));
      }
      if (voucherBgToggle) {
        voucherBgToggle.textContent = label;
        voucherBgToggle.setAttribute('aria-pressed', String(bgPaused));
      }
    }

    function startCrossfadeLoop() {
      clearInterval(crossfadeTimer);
      activeClipIdx = 0;
      applyActiveClip();
      if (reducedMotion.matches) return;
      crossfadeTimer = window.setInterval(() => {
        if (bgPaused) return;
        activeClipIdx = (activeClipIdx + 1) % 2;
        applyActiveClip();
      }, 6500);
    }

    function resetQuiz() {
      wrongAttempts = 0;
      quizButtons.forEach((b) => {
        b.disabled = false;
        b.classList.remove('is-wrong', 'is-correct');
      });
      if (quizFeedback) {
        quizFeedback.textContent = 'Выбери вариант, который кажется самым похожим.';
      }
    }

    function openWowReveal(triggerEl, customMeta) {
      preloadCinemaVideos();

      if (cinemaMeta) {
        cinemaMeta.textContent = customMeta || '24 декабря, выезд в 07:00, Pozza di Fassa, Val di Fassa';
      }

      if (cinemaEl && triggerEl) {
        const rect = triggerEl.getBoundingClientRect();
        const ox = Math.round(rect.left + rect.width / 2);
        const oy = Math.round(rect.top + rect.height / 2);
        cinemaEl.style.setProperty('--origin-x', `${ox}px`);
        cinemaEl.style.setProperty('--origin-y', `${oy}px`);
      }

      if (heroVideo && !heroVideo.muted) heroVideo.muted = true;
      if (flVideo && !flVideo.muted) flVideo.muted = true;
      if (annivVideo && !annivVideo.paused) annivVideo.pause();
      if (audioToggle && audioToggle.getAttribute('aria-pressed') !== 'true') {
        audioToggle.click();
      }

      secretCover.classList.add('is-hidden');
      secretCard.classList.add('is-open');
      if (voucherStage) voucherStage.classList.add('has-cinema-bg');
      revealSecretBtn.setAttribute('aria-expanded', 'true');

      if (cinemaEl) {
        cinemaEl.classList.add('is-open');
        cinemaEl.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
        startCrossfadeLoop();
        syncBgPlayback(true, false);
        if (cinemaContinueBtn) {
          window.setTimeout(() => cinemaContinueBtn.focus({ preventScroll: true }), 420);
        }
      } else {
        startCrossfadeLoop();
        syncBgPlayback(false, true);
      }
    }

    function closeCinemaToVoucher() {
      if (!cinemaEl) return;
      cinemaEl.classList.remove('is-open');
      cinemaEl.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      syncBgPlayback(false, true);
      const focusTarget = secretCard.querySelector('#download-ics');
      if (focusTarget) focusTarget.focus({ preventScroll: true });
    }

    function toggleBgPause() {
      bgPaused = !bgPaused;
      const cinemaOpen = cinemaEl && cinemaEl.classList.contains('is-open');
      const voucherOpen = secretCard.classList.contains('is-open');
      syncBgPlayback(Boolean(cinemaOpen), Boolean(!cinemaOpen && voucherOpen));
    }

    quizButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const isCorrect = btn.dataset.quizChoice === 'correct';
        if (isCorrect) {
          btn.classList.add('is-correct');
          const prefix =
            wrongAttempts === 0
              ? 'Угадала с первой попытки! '
              : 'Да, ты нашла наш секрет! ';
          if (quizFeedback) quizFeedback.textContent = `${prefix}Открываю…`;
          window.setTimeout(() => {
            openWowReveal(btn, `${prefix}24 декабря, выезд в 07:00, Pozza di Fassa, Val di Fassa`);
          }, 260);
        } else {
          wrongAttempts += 1;
          btn.classList.add('is-wrong');
          btn.disabled = true;
          if (quizFeedback) {
            quizFeedback.textContent = btn.dataset.hint || 'Почти! Попробуй другой вариант.';
          }
        }
      });
    });

    revealSecretBtn.addEventListener('click', () => {
      openWowReveal(revealSecretBtn, '24 декабря, выезд в 07:00, Pozza di Fassa, Val di Fassa');
    });

    if (replayCinemaBtn) {
      replayCinemaBtn.addEventListener('click', () => openWowReveal(replayCinemaBtn));
    }
    if (cinemaContinueBtn) {
      cinemaContinueBtn.addEventListener('click', closeCinemaToVoucher);
    }
    if (cinemaPauseBtn) cinemaPauseBtn.addEventListener('click', toggleBgPause);
    if (voucherBgToggle) voucherBgToggle.addEventListener('click', toggleBgPause);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && cinemaEl && cinemaEl.classList.contains('is-open')) {
        closeCinemaToVoucher();
      }
    });

    if (hideSecretBtn) {
      hideSecretBtn.addEventListener('click', () => {
        clearInterval(crossfadeTimer);
        syncBgPlayback(false, false);
        if (voucherStage) voucherStage.classList.remove('has-cinema-bg');
        secretCard.classList.remove('is-open');
        secretCover.classList.remove('is-hidden');
        resetQuiz();
        revealSecretBtn.setAttribute('aria-expanded', 'false');
        const firstChoice = quizButtons[0] || revealSecretBtn;
        firstChoice.focus({ preventScroll: true });
      });
    }
  }

  /* 8. Real .ics calendar file generator */
  const icsBtn = document.getElementById('download-ics');
  if (icsBtn) {
    icsBtn.addEventListener('click', () => {
      const icsLines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Anniversary Invitation//QC Terme Dolomiti//RU',
        'BEGIN:VEVENT',
        'SUMMARY:Годовщина с Пасёнии в QC Terme Dolomiti',
        'LOCATION:QC Terme Dolomiti, Strada di Bagnes 21, 38036 Pozza di Fassa TN, Italy',
        'DESCRIPTION:Выезд 24 декабря в 07:00. Наша годовщина с 25.12.2025. Термальный день вдвоём, открытые бассейны, альпийские сауны и вечерний Aperiterme.',
        'DTSTART:20261224T070000',
        'DTEND:20261224T210000',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n');

      const blob = new Blob([icsLines], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'qc-terme-dolomiti-anniversary.ics';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }
})();
