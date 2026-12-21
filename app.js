'use strict';

(() => {
  const half = 5;
  const masterSeconds = 2 * half;
  const phasesByPractice = {
    usual: [['in',5,1], ['out',5,0]],
    box: [['in',4,1], ['hold',4,1], ['out',4,0], ['hold',4,0]],
    sigh: [['in',3,.79], ['topup',1,1], ['out',6,0]],
    '478': [['in',4,1], ['hold',7,1], ['out',8,0]],
    alternate: [['in',4,1,'Вдох слева'], ['out',4,0,'Выдох справа'],
      ['in',4,1,'Вдох справа'], ['out',4,0,'Выдох слева']],
    belly: [['in',4,1], ['out',6,0]],
    lips: [['in',4,1], ['out',6,0]],
    bee: [['in',4,1], ['out',6,0]],
    ocean: [['in',5,1], ['out',5,0]],
    cool: [['in',4,1], ['out',5,0]]
  };
  const longExhale = [['in',4,1], ['out',6,0]];
  const repeat = (cycle, count) => Array.from({length:count}, () => cycle).flat();
  const hoffBreaths = [['in',3,1,'Вдох носом'], ['out',3,0,'Выдох ртом']];
  const hoff = [30,40,50,60].flatMap((maximum, i) => [
    ...repeat(hoffBreaths, 10),
    ['hold',maximum,0,'Задержка до ' + maximum + ' с · цикл ' + (i + 1) + '/4'],
    ['rest',45,0,'Спокойный вдох и отдых']
  ]);
  const programs = {
    hoff,
    minute: repeat(phasesByPractice.usual, 6),
    switch: [...repeat(phasesByPractice.usual, 6), ...repeat(phasesByPractice.sigh, 3), ...repeat(phasesByPractice.usual, 3)],
    long: repeat(longExhale, 18),
    square: repeat(phasesByPractice.box, 15),
    smooth: [...repeat(phasesByPractice.usual, 6), ...repeat(longExhale, 18), ...repeat(phasesByPractice.usual, 6)]
  };
  const practices = Object.fromEntries(Object.entries({...phasesByPractice, ...programs}).map(([name, entries]) => {
    let seconds = 0, from = 0;
    const phases = entries.map(([kind, duration, to, cue]) => {
      const phase = {kind, duration, from, to, cue: cue || '', start: seconds};
      seconds += duration;
      from = to;
      return phase;
    });
    return [name, {name, phases, seconds, finite:Object.hasOwn(programs, name)}];
  }));
  let practice = practices.usual;
  let finished = false;
  const rate = 24000;
  const orb = document.getElementById('orb');
  const holdRing = document.getElementById('hold-ring');
  const sound = document.getElementById('sound');
  const greeting = document.getElementById('greeting');
  const practiceTitle = document.getElementById('practice-title');
  let titleAnimation;
  const tip = document.getElementById('practice-tip');
  const tips = {
    belly: 'На вдохе живот мягко поднимается.',
    lips: 'На выдохе слегка соберите губы.',
    bee: 'На выдохе тихо произнесите «м-м-м».',
    ocean: 'Дышите носом с едва слышным шумом.',
    cool: 'Вдох через свёрнутый язык, выдох через нос.'
  };
  const side = document.getElementById('side');
  const countdown = document.getElementById('countdown');
  const quick = document.querySelector('.practices');
  const menu = document.getElementById('mode-menu');
  const menuToggle = document.getElementById('menu-toggle');
  const menuClose = document.getElementById('menu-close');
  const hoffIntro = document.getElementById('hoff-intro');
  const hoffControls = document.getElementById('hoff-controls');
  const hoffRelease = document.getElementById('hoff-release');
  let pendingHoff;
  let choices = [...quick.children];
  const menuChoices = [...menu.querySelectorAll('[data-practice]')];
  const defaults = choices.map(choice => choice.dataset.practice);
  const historyKey = 'dyshi-recent-v1';
  let recent = [];
  try {
    const saved = JSON.parse(window.localStorage.getItem(historyKey));
    if (Array.isArray(saved)) recent = [...new Set(saved.filter(name => Object.hasOwn(practices, name)))].slice(0,7);
  } catch {
    // The app still works when storage is disabled.
  }

  function updateChoices() {
    const visible = [...new Set([...recent, ...defaults])].slice(0,7);
    const existing = new Map(choices.map(choice => [choice.dataset.practice, choice]));
    // Keep the relative order of visible items as the most-recent list changes.
    const order = [...existing.keys()].filter(name => visible.includes(name));
    for (const name of visible) if (!existing.has(name)) order.push(name);
    const next = order.map(name => {
      if (existing.has(name)) return existing.get(name);
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.practice = name;
      const row = menuChoices.find(choice => choice.dataset.practice === name);
      button.setAttribute('aria-label', row.getAttribute('aria-label'));
      return button;
    });
    if (next.length !== choices.length || next.some((choice, i) => choice !== choices[i])) {
      const focus = document.activeElement;
      quick.replaceChildren(...next);
      if (next.includes(focus)) focus.focus({preventScroll:true});
    }
    choices = next;
    for (const choice of [...choices, ...menuChoices]) {
      choice.setAttribute('aria-pressed', String(choice.dataset.practice === practice.name));
    }
  }

  function record(name) {
    recent = [name, ...recent.filter(item => item !== name)].slice(0,7);
    try { window.localStorage.setItem(historyKey, JSON.stringify(recent)); } catch {}
    updateChoices();
  }

  function showMenu() {
    if (!menu.open) menu.showModal();
    menuToggle.setAttribute('aria-expanded', 'true');
  }

  function hideMenu() {
    if (menu.open) menu.close();
  }

  const probeData = new Float32Array(512);
  let probe;
  let muted = false, playing = false;
  // Optional local diagnostics for testing a host. No UI, storage or telemetry.
  const checking = window.location?.hash === '#check';
  const check = message => { if (checking) console.info('Дыши · ' + message); };
  if (checking) {
    window.addEventListener('beforeinstallprompt', () => check('beforeinstallprompt'));
    window.addEventListener('appinstalled', () => check('appinstalled'));
    const title = greeting;
    title.addEventListener('animationstart', e => { if (e.target===title && e.animationName==='dissolve') check('fade begins'); });
    title.addEventListener('animationend', e => {
      if (e.target===title) check('fade ends');
    });
    check(window.matchMedia('(display-mode: standalone)').matches ? 'standalone' : 'browser');
  }
  const wallTime = () => performance.now() / 1000;
  let baseline = wallTime(), offset = 0;
  let hidden = document.hidden;
  let frame, context, pcm, track, fader;
  const buffers = new Map();
  const phaseSamples = new Map();
  let audioZero = 0, last = 0;
  const AudioEngine = window.AudioContext || window.webkitAudioContext;

  let engaged = false;
  let screenLock, requestingLock = false, retryLock = false;

  function releaseScreen() {
    if (!screenLock) return;
    const lock = screenLock;
    screenLock = undefined;
    lock.release().catch(() => {});
  }

  async function keepScreenOn() {
    if (!engaged || hidden || finished || document.hidden || screenLock || !navigator.wakeLock) return;
    if (requestingLock) {
      retryLock = true;
      return;
    }
    requestingLock = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (!engaged || hidden || finished || document.hidden) {
        await lock.release();
        return;
      }
      if (lock.released) return;
      screenLock = lock;
      check('screen lock acquired');
      lock.addEventListener('release', () => {
        if (screenLock === lock) screenLock = undefined;
        check('screen lock released');
      }, {once:true});
    } catch (error) {
      check('screen lock unavailable: ' + error.name);
    } finally {
      requestingLock = false;
      if (retryLock) {
        retryLock = false;
        keepScreenOn();
      }
    }
  }

  function engagePractice() {
    if (finished) return;
    engaged = true;
    keepScreenOn();
  }

  // The third harmonic eases reversals while keeping the middle of
  // each traverse almost uniform. No dwell or acceleration jumps.
  function ease(part) {
    const a = Math.PI * part;
    return .5 - .5 * (.965 * Math.cos(a) + .035 * Math.cos(3 * a));
  }

  function phaseAt(time) {
    const position = time % practice.seconds;
    const phase = practice.phases.find(p => position < p.start + p.duration);
    return {phase, part: (position - phase.start) / phase.duration};
  }

  // Resample the original inhale/exhale separately. Zero-filled holds share
  // the exact same boundaries as motion, even when playback joins mid-cycle.
  function practiceBuffer() {
    if (buffers.has(practice.name)) return buffers.get(practice.name);
    // A brief silent tail keeps the final rendered frame aligned with the
    // output clock even when Web Audio finishes scheduling ahead of output.
    const buffer = context.createBuffer(1, (practice.seconds + (practice.finite ? 1 : 0)) * rate, rate);
    const target = buffer.getChannelData(0);
    if (practice === practices.usual) {
      target.set(pcm);
    } else {
      for (const phase of practice.phases) {
        if (phase.kind !== 'hold' && phase.kind !== 'rest') target.set(samplesForPhase(phase), phase.start * rate);
      }
    }
    if (!practice.finite) buffers.set(practice.name, buffer);
    return buffer;
  }

  function samplesForPhase({kind, duration}) {
    const key = kind + ':' + duration;
    if (phaseSamples.has(key)) return phaseSamples.get(key);
    const count = duration * rate;
    const samples = new Float32Array(count);
    const sourceStart = kind === 'out' ? half * rate : 0;
    const sourceLength = half * rate;
    const level = kind === 'topup' ? .65 : 1;
    const fadeSamples = .025 * rate;
    for (let i = 0; i < count; i++) {
      const index = (sourceLength - 1) * i / (count - 1);
      const first = Math.floor(index);
      const part = index - first;
      const a = pcm[sourceStart + first];
      const b = pcm[sourceStart + Math.min(first + 1, sourceLength - 1)];
      const edge = Math.min(1, i / fadeSamples, (count - 1 - i) / fadeSamples);
      samples[i] = (a + (b - a) * part) * level * edge;
    }
    phaseSamples.set(key, samples);
    return samples;
  }

  function showPracticeTitle(label) {
    greeting.hidden = true;
    titleAnimation?.cancel();
    practiceTitle.textContent = label;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const clear = {filter:'blur(0px)', transform:'scale(1)'};
    const soft = reduced ? clear : {filter:'blur(5px)', transform:'scale(1.035)'};
    titleAnimation = practiceTitle.animate([
      {...clear, opacity:0, easing:'ease-out'},
      {...clear, opacity:1, offset:.15},
      {...clear, opacity:1, offset:.56, easing:'ease-in-out'},
      {...soft, opacity:0}
    ], {duration:2400, fill:'both'});
  }

  function selectPractice(choice, event, confirmed = false) {
    const next = choice.dataset.practice;
    if (next === 'hoff' && !confirmed && practice.name !== 'hoff') {
      pendingHoff = choice;
      hoffIntro.showModal();
      return;
    }
    if (next === 'hoff' && !confirmed && finished) {
      pendingHoff = choice;
      hoffIntro.showModal();
      return;
    }
    if (practice.name === next && !finished) {
      engagePractice();
      record(next);
      enable(event);
      return;
    }
    const restartFrame = finished;
    const wasPlaying = playing;
    detach();
    practice = practices[next];
    finished = false;
    engagePractice();
    hoffControls.hidden = next !== 'hoff';
    hoffRelease.hidden = true;
    countdown.hidden = true;
    countdown.textContent = "";
    offset = last = 0;
    baseline = wallTime();
    record(next);
    tip.textContent = tips[next] || '';
    showPracticeTitle(choice.getAttribute('aria-label'));
    render(last);
    if (restartFrame && !hidden) frame = requestAnimationFrame(draw);
    enable(event);
    if (track && wasPlaying) setPlaying(true);
    check('practice=' + next);
  }

  // getOutputTimestamp ties each frame to what is reaching the speakers.
  // Where unavailable, estimate output time with the browser's latency.
  function speakerTime(now) {
    const stamp = context.getOutputTimestamp?.();
    if (stamp && stamp.performanceTime > 0 && stamp.contextTime > 0) {
      const age = now - stamp.performanceTime/1000;
      if (Math.abs(age) < .5) return Math.min(context.currentTime, stamp.contextTime + age);
    }
    return context.currentTime - (context.outputLatency || 0) - (context.baseLatency || 0);
  }

  function elapsed(now) {
    if (hidden) return offset;
    if (track && context.state === 'running') {
      const heard = speakerTime(now) - audioZero;
      // Keep progressing through the short pre-roll on devices with warm-up latency.
      if (heard >= 0) return heard;
    }
    return offset + now - baseline;
  }
  // Do not dismiss the affordance on a click, a scheduled start, or a
  // successful resume alone. Wait for a non-silent frame after the gain ramp.
  function setPlaying(value) {
    playing = value;
    sound.setAttribute('aria-label', value ? 'Выключить звук' : 'Включить звук');
    sound.setAttribute('aria-pressed', String(value));
  }
  function confirmSound() {
    if (playing || !track || !probe || context.state !== 'running') return;
    probe.getFloatTimeDomainData(probeData);
    if (probeData.some(value => Math.abs(value) > .00016)) {
      setPlaying(true);
      check('audio signal confirmed');
    }
  }
  function finishProgram() {
    finished = true;
    engaged = false;
    releaseScreen();
    orb.style.transform = 'scale(0.420000)';
    holdRing.style.opacity = '0';
    if (practice.name === 'hoff') {
      hoffControls.hidden = true;
      if (side) side.textContent = '';
    }
    countdown.hidden = true;
    countdown.textContent = '';
    detach();
    check('program complete=' + practice.name);
  }

  function render(time) {
    if (finished) return;
    if (practice.finite && time >= practice.seconds) {
      finishProgram();
      return;
    }
    if (practice.finite) {
      const seconds = Math.ceil(practice.seconds - time);
      const remaining = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2,'0');
      if (countdown.textContent !== remaining) countdown.textContent = remaining;
      countdown.hidden = time < 2.4 || titleAnimation?.playState === 'running';
    }
    const {phase, part} = phaseAt(time);
    if (practice.name === 'hoff') {
      const holding = phase.kind === 'hold';
      if (hoffRelease.hidden === holding) hoffRelease.hidden = !holding;
    }
    const size = phase.from + (phase.to - phase.from) * ease(part);
    orb.style.transform = 'scale(' + (.42 + .58 * size).toFixed(6) + ')';
    // Fade from the same phase clock as the sphere and the silent audio hold.
    // Ease in briefly at the phase boundary so the rim never flashes.
    const glow = phase.kind === 'hold'
      ? .86 * ease(Math.min(1, part * phase.duration / .22)) * (1 - part) ** 1.35
      : 0;
    holdRing.style.opacity = glow.toFixed(3);
    if (side && side.textContent !== phase.cue) side.textContent = phase.cue;
  }
  function draw() {
    last = Math.max(last, elapsed(wallTime()));
    render(last);
    confirmSound();
    if (!hidden && !finished) frame = requestAnimationFrame(draw);
  }

  function join() {
    if (finished || muted || hidden || !context || context.state !== 'running' || track || !pcm) return;
    const buffer = practiceBuffer();
    const cycle = practice.seconds;
    const now = wallTime();
    const phase = Math.max(last, elapsed(now));
    const at = context.currentTime + .028;
    audioZero = speakerTime(now) - phase;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = !practice.finite;
    source.loopEnd = cycle;
    fader = context.createGain();
    fader.gain.setValueAtTime(0, at);
    fader.gain.linearRampToValueAtTime(1, at+.11);
    source.connect(fader);
    probe = context.createAnalyser();
    probe.fftSize = probeData.length;
    fader.connect(probe);
    probe.connect(context.destination);
    const playbackOffset = at - audioZero;
    source.start(at, practice.finite ? playbackOffset : playbackOffset % cycle);
    track = source;
    source.onended = () => {
      if (track !== source) return;
      offset = last;
      baseline = wallTime();
      source.disconnect();
      fader.disconnect();
      probe.disconnect();
      track = fader = probe = null;
      setPlaying(false);
    };
    check('audio=' + context.state + (practice.finite ? ' program=' : ' loop=') + cycle + 's offset=' + (practice.finite ? playbackOffset : playbackOffset % cycle).toFixed(3) + 's');
  }

  function detach() {
    if (!track) return;
    const time = context.currentTime;
    fader.gain.cancelScheduledValues(time);
    fader.gain.setTargetAtTime(0, time, .008);
    const previous = track, oldGain = fader, oldProbe = probe;
    previous.onended = () => { previous.disconnect(); oldGain.disconnect(); oldProbe.disconnect(); };
    previous.stop(time+.045);
    track = fader = probe = null;
    setPlaying(false);
  }
  function changed() {
    if (!context || hidden) return;
    if (context.state === 'running') join();
    else if (track) {
      offset = last;
      baseline = wallTime();
      detach();
    }
  }
  function enable(event) {
    if (finished || muted || hidden || !AudioEngine || (track && context.state === 'running')) return;
    if (event?.type==='keydown' && event.key!=='Enter' && event.key!==' ') return;
    if (event && !pcm) prepareAudio();
    try {
      if (!context || context.state === 'closed') {
        buffers.clear();
        context = new AudioEngine({latencyHint:'interactive'});
        context.onstatechange = changed;
      }
      if (context.state === 'running') { join(); return; }
      // Resume inside this very gesture, without awaiting audio data first.
      // On touch devices pointerdown can precede activation, hence touchend too.
      if (event) {
        const silent = context.createBufferSource();
        silent.buffer = context.createBuffer(1, 1, rate);
        silent.connect(context.destination);
        silent.onended = () => silent.disconnect();
        silent.start();
      }
      context.resume().then(join).catch(() => {});
    } catch {
      // A browser may deny audio. The visual clock stays independent.
    }
  }

  function toggleSound(event) {
    if (playing) {
      muted = true;
      offset = Math.max(last, elapsed(wallTime()));
      baseline = wallTime();
      detach();
      check('audio muted');
      return;
    }
    muted = false;
    enable(event);
  }

  function visibility(value) {
    if (value === hidden) return;
    const now = wallTime();
    if (value) {
      offset = Math.max(last, elapsed(now));
      hidden = true;
      releaseScreen();
      cancelAnimationFrame(frame);
      holdRing.style.opacity = "0";
      detach();
      context?.suspend().catch(() => {});
    } else {
      if (practice.name === 'hoff' && !finished) {
        const {phase} = phaseAt(offset);
        if (phase.kind === 'hold') offset = last = phase.start + phase.duration;
      }
      baseline = now;
      hidden = false;
      draw();
      keepScreenOn();
      enable();
    }
  }

  // Keep the exact 5-second boundaries of the packaged 24 kHz mono PCM master.
  let loading = false;
  async function prepareAudio() {
    if (loading || pcm) return;
    loading = true;
    try {
      const response = await fetch('./breath.wav', {credentials:'include'});
      if (!response.ok) throw Error('HTTP ' + response.status);
      const wav = new DataView(await response.arrayBuffer());
      if (wav.byteLength !== 44 + 2 * rate * masterSeconds ||
          wav.getUint32(0) !== 0x52494646 || wav.getUint32(8) !== 0x57415645 ||
          wav.getUint16(20,true) !== 1 || wav.getUint16(22,true) !== 1 ||
          wav.getUint32(24,true) !== rate || wav.getUint16(34,true) !== 16 ||
          wav.getUint32(36) !== 0x64617461) throw Error('Invalid breath master');
      const samples = new Float32Array(rate * masterSeconds);
      for (let i = 0; i < samples.length; ++i) samples[i] = wav.getInt16(44+i*2,true)/32768;
      pcm = samples;
      check('PCM ready, ' + samples.length + ' samples');
      join();
    } catch (error) {
      check('audio unavailable: ' + error.message);
    } finally {
      loading = false;
    }
  }

  // Observe a single finger without cancelling scrolling, zooming or navigation.
  let swipe;
  const edge = 24;
  const minSwipe = 48;
  const isZoomed = () => (window.visualViewport?.scale ?? 1) > 1.01;
  const overControl = target => target?.closest?.('button, a, input, select, textarea, dialog, [role="button"], [contenteditable]');
  const swipeListener = {passive:true, capture:true};

  window.addEventListener('touchstart', event => {
    swipe = undefined;
    if (menu.open || hoffIntro.open || event.touches.length !== 1 || overControl(event.target) || isZoomed()) return;
    const {identifier, clientX:x, clientY:y} = event.touches[0];
    if (x <= edge || x >= window.innerWidth - edge ||
        y <= edge || y >= window.innerHeight - edge) return;
    swipe = {identifier, x, y};
  }, swipeListener);
  window.addEventListener('touchmove', event => {
    if (!swipe) return;
    const touch = event.touches[0];
    if (event.touches.length !== 1 || touch.identifier !== swipe.identifier || isZoomed()) {
      swipe = undefined;
      return;
    }
    const dx = Math.abs(touch.clientX - swipe.x);
    const dy = Math.abs(touch.clientY - swipe.y);
    if (dy >= 16 && dy >= dx) swipe = undefined;
  }, swipeListener);
  window.addEventListener('touchcancel', () => { swipe = undefined; }, swipeListener);
  window.addEventListener('touchend', event => {
    const start = swipe;
    swipe = undefined;
    const touch = event.changedTouches[0];
    if (!start || event.touches.length || event.changedTouches.length !== 1 ||
        touch.identifier !== start.identifier || isZoomed()) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < minSwipe || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
    // Touch events retain their original target. Also check the release point.
    if (overControl(document.elementFromPoint(touch.clientX, touch.clientY))) return;
    const current = choices.findIndex(choice => choice.dataset.practice === practice.name);
    const step = dx < 0 ? 1 : -1;
    let index = current + step;
    if (choices[index]?.dataset.practice === 'hoff') index += step;
    if (choices[index]) selectPractice(choices[index], event);
  }, swipeListener);

  updateChoices();
  draw();
  for (const type of ['pointerdown','pointerup','touchend','click','keydown']) {
    window.addEventListener(type, event => {
      if (!event.target?.closest?.('.bottom-controls, #hoff-controls, [data-practice], #menu-toggle, dialog')) enable(event);
    }, {passive:true, capture:true});
  }
  document.querySelector('main').addEventListener('click', event => {
    if (!overControl(event.target)) engagePractice();
  });
  sound.addEventListener('click', event => {
    engagePractice();
    toggleSound(event);
  });
  document.getElementById('hoff-cancel').addEventListener('click', () => hoffIntro.close());
  document.getElementById('hoff-start').addEventListener('click', event => {
    const choice = pendingHoff;
    hoffIntro.close();
    if (choice) selectPractice(choice, event, true);
  });
  document.getElementById('hoff-stop').addEventListener('click', () => {
    if (practice.name === 'hoff' && !finished) {
      cancelAnimationFrame(frame);
      finishProgram();
    }
  });
  hoffRelease.addEventListener('click', event => {
    if (practice.name !== 'hoff' || finished) return;
    const {phase} = phaseAt(last);
    if (phase.kind !== 'hold') return;
    const wasPlaying = playing;
    detach();
    offset = last = phase.start + phase.duration;
    baseline = wallTime();
    render(last);
    if (wasPlaying) {
      enable(event);
      if (track) setPlaying(true);
    }
  });
  quick.addEventListener('click', event => {
    const choice = event.target.closest('[data-practice]');
    if (choice) selectPractice(choice, event);
  });
  menuToggle.addEventListener('click', showMenu);
  menuClose.addEventListener('click', hideMenu);
  menu.addEventListener('click', event => {
    if (event.target === menu) {
      const rect = menu.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) hideMenu();
      return;
    }
    const choice = event.target.closest('[data-practice]');
    if (choice) {
      hideMenu();
      selectPractice(choice, event);
    }
  });
  menu.addEventListener('close', () => {
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.focus({preventScroll:true});
  });
  document.addEventListener('visibilitychange', () => visibility(document.hidden));
  window.addEventListener('pagehide', () => visibility(true));
  window.addEventListener('pageshow', () => visibility(document.hidden));
  if (AudioEngine) {
    enable();
    prepareAudio();
  }

  if ('serviceWorker' in navigator && window.isSecureContext) {
    if (checking) {
      navigator.serviceWorker.ready.then(async registration => {
        const key = new URL('./', registration.scope).href;
        const manifest = await caches.match(key + 'manifest.webmanifest');
        const shell = await caches.match(key);
        const cachedBreath = await caches.match(key + 'breath.wav');
        check('v17 cache=' + (await caches.keys()).includes('dyshi:' + key + ':v17') + ' audio=' + cachedBreath?.status);
        check('worker=' + registration.active?.state + ' controlled=' + !!navigator.serviceWorker.controller
          + ' shell=' + shell?.status + ' manifest=' + manifest?.status
          + ' display=' + (await manifest?.json())?.display);
      }).catch(error => check('cache ' + error.message));
      navigator.serviceWorker.addEventListener('controllerchange', () => check('worker controls page'));
    }
    navigator.serviceWorker.register('./sw.js', {scope:'./',updateViaCache:'none'})
      .catch(error => console.warn('Дыши · offline', error.message));
  }
})();
