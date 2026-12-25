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
  const guided = window.DyshiGuided;
  function compile(name,entries,finite,configured = false) {
    let seconds = 0, from = 0;
    const phases = entries.map(([kind,duration,to,cue,voice]) => {
      const phase = {kind,duration,from,to,cue:cue || '',voice,start:seconds};
      seconds += duration;
      from = to;
      return phase;
    });
    return {name,phases,seconds,finite,configured};
  }
  const practices = Object.fromEntries(Object.entries({...phasesByPractice,...programs})
    .map(([name,entries]) => [name,compile(name,entries,Object.hasOwn(programs,name))]));
  const guidedOnly = new Set(['coherent','meditation','reset']);
  for (const name of guidedOnly) practices[name] = compile(name,guided.phases(name),true,true);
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
  const guidedIntro = document.getElementById('guided-intro');
  const guidedControls = document.getElementById('guided-controls');
  const guidedSkip = document.getElementById('guided-skip');
  const pauseButton = document.getElementById('guided-pause');
  const infoDialog = document.getElementById('practice-info');
  const rhythmSelect = document.getElementById('guided-rhythm');
  const lengthSelect = document.getElementById('guided-length');
  let guidedChoice, guidedPaused = false;
  let cues;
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

  function populate(select, values, selected, format) {
    select.replaceChildren(...(values || []).map(value => new Option(format(value),String(value),false,value === selected)));
    select.parentElement.hidden = !values;
  }

  function selectedGuidedPhases() {
    const name = guidedChoice.dataset.practice;
    return guided.phases(name,Number(rhythmSelect.value),Number(lengthSelect.value));
  }

  function showGuidedDuration() {
    const total = selectedGuidedPhases()?.reduce((sum,phase) => sum + phase[1],0);
    if (total === undefined) return;
    document.getElementById('guided-duration').textContent =
      'Всего ' + Math.floor(total / 60) + ':' + String(total % 60).padStart(2,'0');
  }

  function openGuided(choice) {
    guidedChoice = choice;
    const name = choice.dataset.practice, config = guided.config[name];
    document.getElementById('guided-title').textContent = config.title;
    document.getElementById('guided-tip').textContent = config.tip;
    populate(rhythmSelect,config.rhythms,config.rhythm,n => {
      const phases = name === 'box' ? [n,n,n,n] : [n,n];
      return phases.join('–') + ' с';
    });
    const length = document.getElementById('guided-length-label');
    length.firstChild.textContent = config.cycles ? 'Циклы ' : 'Основная часть ';
    populate(lengthSelect,config.minutes || config.cycles,config.length,n => config.minutes ? n + ' мин' : String(n));
    showGuidedDuration();
    const source = document.getElementById('guided-source');
    source.hidden = !config.source;
    if (config.source) source.href = config.source;
    else source.removeAttribute('href');
    guidedIntro.showModal();
  }

  function openInfo(name) {
    const [title,description,source] = guided.information[name];
    document.getElementById('info-title').textContent = title;
    document.getElementById('info-description').textContent = description;
    document.getElementById('info-source').href = source;
    infoDialog.showModal();
  }

  const probeData = new Float32Array(512);
  let probe;
  let muted = false, audioStarted = false, signalConfirmed = false;
  const settings = document.getElementById('audio-settings');
  const volumeKey = 'dyshi-volume';
  const audioDefaults = {music:12, breath:100};
  const volumes = {...audioDefaults};
  try {
    const saved = JSON.parse(localStorage.getItem(volumeKey));
    for (const name of Object.keys(audioDefaults)) {
      if (Number.isInteger(saved?.[name]) && saved[name] >= 0 && saved[name] <= 100) volumes[name] = saved[name];
    }
  } catch {}
  const volumeInputs = Object.keys(audioDefaults).map(name => {
    const input = document.getElementById(name + '-volume');
    const output = document.getElementById(name + '-value');
    input.addEventListener('input', () => {
      volumes[name] = Number(input.value);
      updateVolumes();
    });
    return {name,input,output};
  });
  function showVolumes() {
    for (const {name,input,output} of volumeInputs) {
      input.value = volumes[name];
      output.value = volumes[name] + '%';
      input.setAttribute('aria-valuetext', output.value);
    }
  }
  function updateVolumes() {
    showVolumes();
    applyMix();
    try { localStorage.setItem(volumeKey, JSON.stringify(volumes)); } catch {}
  }
  showVolumes();
  document.getElementById('settings-open').addEventListener('click', () => {
    hideMenu();
    settings.showModal();
  });
  document.getElementById('settings-close').addEventListener('click', () => settings.close());
  document.getElementById('settings-reset').addEventListener('click', () => {
    Object.assign(volumes, audioDefaults);
    updateVolumes();
  });
  settings.addEventListener('close', () => menuToggle.focus({preventScroll:true}));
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
  let master, breathGain, musicGain, ambient, ambientSource, ambientFade, ambientLoading;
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
    if (!engaged || hidden || finished || guidedPaused || document.hidden || screenLock || !navigator.wakeLock) return;
    if (requestingLock) {
      retryLock = true;
      return;
    }
    requestingLock = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (!engaged || hidden || finished || guidedPaused || document.hidden) {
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
        const at = phase.start * rate;
        if (phase.kind !== 'hold' && phase.kind !== 'rest') target.set(samplesForPhase(phase),at);
        const range = phase.voice && window.DyshiCueRanges[phase.voice];
        if (cues && range) {
          const [start,length] = range;
          for (let i = 0; i < Math.min(length,phase.duration * rate); i++) target[at+i] = target[at+i] * .72 + cues[start+i];
        }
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

  function selectPractice(choice, event, confirmed = false, configured) {
    const next = choice.dataset.practice;
    if (guidedOnly.has(next) && !configured) {
      openGuided(choice);
      return;
    }
    const selected = configured || practices[next];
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
    if (practice === selected && !finished) {
      engagePractice();
      record(next);
      enable(event);
      return;
    }
    const restartFrame = finished || guidedPaused;
    detach();
    practice = selected;
    finished = false;
    guidedPaused = false;
    guidedControls.hidden = !practice.configured;
    guidedSkip.hidden = true;
    pauseButton.textContent = 'Пауза';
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
    lastDraw = wallTime();
    if (restartFrame && !hidden) frame = requestAnimationFrame(draw);
    enable(event);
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
    if (hidden || guidedPaused) return offset;
    if (track && context.state === 'running') {
      const heard = speakerTime(now) - audioZero;
      // Keep progressing through the short pre-roll on devices with warm-up latency.
      if (heard >= 0) return heard;
    }
    return offset + now - baseline;
  }
  function updateSoundButton() {
    const on = !muted && !hidden && !finished && context?.state === 'running' && !!(track || ambientSource);
    sound.setAttribute('aria-label', on ? 'Выключить звук' : 'Включить звук');
    sound.setAttribute('aria-pressed', String(on));
  }
  function confirmSound() {
    if (signalConfirmed || !track || !probe || context.state !== 'running') return;
    probe.getFloatTimeDomainData(probeData);
    if (probeData.some(value => Math.abs(value) > .00016)) {
      signalConfirmed = true;
      check('audio signal confirmed');
    }
  }

  function applyMix() {
    if (!master) return;
    const now = context.currentTime;
    const levels = [[master,muted ? 0 : 1], [breathGain,volumes.breath / 100], [musicGain,volumes.music / 100]];
    for (const [node,level] of levels) {
      const gain = node.gain;
      if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
      else gain.cancelScheduledValues(now);
      gain.setTargetAtTime(level, now, .02);
      if (level === 0) gain.setValueAtTime(0, now + .16);
    }
  }

  function prepareAmbient() {
    if (ambient || ambientLoading) return;
    ambientLoading = true;
    const decoder = context;
    fetch('./ambient.wav')
      .then(response => {
        if (!response.ok) throw Error('HTTP ' + response.status);
        return response.arrayBuffer();
      })
      .then(bytes => decoder.decodeAudioData(bytes))
      .then(buffer => {
        ambient = buffer;
        join();
      })
      .catch(error => check('ambient unavailable: ' + error.message))
      .finally(() => { ambientLoading = false; });
  }

  function startAmbient() {
    if (!ambient || ambientSource) return;
    const at = context.currentTime;
    ambientSource = context.createBufferSource();
    ambientSource.buffer = ambient;
    ambientSource.loop = true;
    ambientFade = context.createGain();
    ambientFade.gain.setValueAtTime(0, at);
    ambientFade.gain.linearRampToValueAtTime(1, at + .42);
    ambientSource.connect(ambientFade);
    ambientFade.connect(musicGain);
    ambientSource.start(at);
    updateSoundButton();
    check('ambient started');
  }

  function stopAmbient() {
    if (!ambientSource) return;
    const at = context.currentTime;
    const source = ambientSource, fade = ambientFade;
    ambientSource = ambientFade = null;
    fade.gain.cancelScheduledValues(at);
    fade.gain.setTargetAtTime(0, at, .024);
    source.onended = () => { source.disconnect(); fade.disconnect(); };
    source.stop(at + .14);
    updateSoundButton();
    check('ambient stopped');
  }

  function finishProgram() {
    finished = true;
    engaged = false;
    releaseScreen();
    orb.style.transform = 'scale(0.420000)';
    holdRing.style.opacity = '0';
    guidedControls.hidden = true;
    if (practice.configured) side.textContent = '';
    if (practice.name === 'hoff') {
      hoffControls.hidden = true;
      if (side) side.textContent = '';
    }
    countdown.hidden = true;
    countdown.textContent = '';
    detach();
    stopAmbient();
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
    if (practice.configured) guidedSkip.hidden = phase.kind !== 'hold';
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
  let lastDraw;
  function draw() {
    const now = wallTime();
    if (practice.configured && lastDraw && now - lastDraw > 2.5 && !finished) {
      pauseGuided();
      return;
    }
    lastDraw = now;
    last = Math.max(last,elapsed(now));
    render(last);
    confirmSound();
    if (!hidden && !finished && !guidedPaused) frame = requestAnimationFrame(draw);
  }

  function pauseGuided() {
    if (!practice.configured || guidedPaused || finished) return;
    const {phase} = phaseAt(last);
    offset = last = phase.kind === 'hold' ? phase.start + phase.duration : last;
    guidedPaused = true;
    cancelAnimationFrame(frame);
    detach();
    stopAmbient();
    releaseScreen();
    guidedSkip.hidden = true;
    holdRing.style.opacity = '0';
    orb.style.transform = 'scale(0.42)';
    side.textContent = 'Дышите свободно';
    pauseButton.textContent = 'Продолжить';
  }

  function resumeGuided(event) {
    if (!guidedPaused) {
      pauseGuided();
      return;
    }
    guidedPaused = false;
    lastDraw = baseline = wallTime();
    pauseButton.textContent = 'Пауза';
    draw();
    engagePractice();
    enable(event);
  }

  function join() {
    if (finished || hidden || guidedPaused || !audioStarted || context?.state !== 'running') return;
    startAmbient();
    if (track || !pcm) return;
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
    probe.connect(breathGain);
    const playbackOffset = at - audioZero;
    source.start(at, practice.finite ? playbackOffset : playbackOffset % cycle);
    track = source;
    signalConfirmed = false;
    updateSoundButton();
    source.onended = () => {
      if (track !== source) return;
      offset = last;
      baseline = wallTime();
      source.disconnect();
      fader.disconnect();
      probe.disconnect();
      track = fader = probe = null;
      updateSoundButton();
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
    updateSoundButton();
  }
  function changed() {
    if (!context || hidden) return;
    if (context.state === 'running') join();
    else if (track) {
      offset = last;
      baseline = wallTime();
      detach();
    }
    updateSoundButton();
  }
  function enable(event) {
    if (finished || hidden || guidedPaused || !AudioEngine) return;
    if (event?.type==='keydown' && event.key!=='Enter' && event.key!==' ') return;
    if (event) audioStarted = true;
    if (!audioStarted) return;
    if (event && !pcm) prepareAudio();
    try {
      if (!context || context.state === 'closed') {
        buffers.clear();
        context = new AudioEngine({latencyHint:'interactive'});
        context.onstatechange = changed;
        master = context.createGain();
        breathGain = context.createGain();
        musicGain = context.createGain();
        master.gain.value = muted ? 0 : 1;
        breathGain.gain.value = volumes.breath / 100;
        musicGain.gain.value = volumes.music / 100;
        breathGain.connect(master);
        musicGain.connect(master);
        master.connect(context.destination);
      }
      prepareAmbient();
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
    if (audioStarted && !muted && context && (context.state === 'running' || track || ambientSource)) {
      muted = true;
    } else {
      muted = false;
      enable(event);
    }
    applyMix();
    updateSoundButton();
    check(muted ? 'audio muted' : 'audio unmuted');
  }

  function visibility(value) {
    if (value === hidden) return;
    const now = wallTime();
    if (value) {
      if (practice.name === 'hoff' && !finished) finishProgram();
      if (practice.configured && !finished) pauseGuided();
      offset = Math.max(last, elapsed(now));
      hidden = true;
      releaseScreen();
      cancelAnimationFrame(frame);
      holdRing.style.opacity = "0";
      detach();
      stopAmbient();
      const pausedContext = context;
      if (pausedContext) setTimeout(() => {
        if (hidden) pausedContext.suspend().catch(() => {});
      }, 150);
    } else {
      baseline = lastDraw = now;
      hidden = false;
      if (finished || guidedPaused) return;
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
    if (menu.open || hoffIntro.open || guidedIntro.open || infoDialog.open || settings.open || event.touches.length !== 1 || overControl(event.target) || isZoomed()) return;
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
    while (choices[index] && (choices[index].dataset.practice === 'hoff' || guidedOnly.has(choices[index].dataset.practice))) index += step;
    if (choices[index]) selectPractice(choices[index], event);
  }, swipeListener);

  updateChoices();
  draw();
  for (const type of ['pointerdown','pointerup','touchend','click','keydown']) {
    window.addEventListener(type, event => {
      if (!event.target?.closest?.('.bottom-controls, #hoff-controls, #guided-controls, [data-practice], #menu-toggle, dialog')) enable(event);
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
  function skipHold(event) {
    if (finished || guidedPaused) return;
    const {phase} = phaseAt(last);
    if (phase.kind !== 'hold') return;
    detach();
    offset = last = phase.start + phase.duration;
    baseline = wallTime();
    render(last);
    if (audioStarted) enable(event);
  }
  hoffRelease.addEventListener('click',skipHold);
  guidedSkip.addEventListener('click',skipHold);
  pauseButton.addEventListener('click',resumeGuided);
  document.getElementById('guided-stop').addEventListener('click', () => {
    cancelAnimationFrame(frame);
    finishProgram();
  });
  document.getElementById('guided-start').addEventListener('click', event => {
    const phases = selectedGuidedPhases();
    if (!phases) return;
    guidedIntro.close();
    selectPractice(guidedChoice,event,true,compile(guidedChoice.dataset.practice,phases,true,true));
  });
  rhythmSelect.addEventListener('change',showGuidedDuration);
  lengthSelect.addEventListener('change',showGuidedDuration);
  document.getElementById('guided-cancel').addEventListener('click',() => guidedIntro.close());
  document.getElementById('info-close').addEventListener('click',() => infoDialog.close());
  for (const dialog of [guidedIntro,infoDialog]) {
    dialog.addEventListener('close',() => menuToggle.focus({preventScroll:true}));
  }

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
    const preset = event.target.closest('[data-preset]');
    const info = event.target.closest('[data-info]');
    if (preset || info) {
      hideMenu();
      if (preset) openGuided(menuChoices.find(choice => choice.dataset.practice === preset.dataset.preset));
      else openInfo(info.dataset.info);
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
    if (!settings.open && !guidedIntro.open && !infoDialog.open && !hoffIntro.open) menuToggle.focus({preventScroll:true});
  });
  document.addEventListener('visibilitychange', () => visibility(document.hidden));
  window.addEventListener('pagehide', () => visibility(true));
  window.addEventListener('pageshow', () => visibility(document.hidden));
  if (AudioEngine) {
    prepareAudio();
    fetch('./cues.wav').then(response => {
      if (!response.ok) throw Error('HTTP ' + response.status);
      return response.arrayBuffer();
    }).then(bytes => {
      const wav = new DataView(bytes);
      cues = Float32Array.from({length:(wav.byteLength-44) / 2},(_,i) => wav.getInt16(44+i*2,true)/32768);
    }).catch(error => check('voice cues unavailable: ' + error.message));
  }

  if ('serviceWorker' in navigator && window.isSecureContext) {
    if (checking) {
      navigator.serviceWorker.ready.then(async registration => {
        const key = new URL('./', registration.scope).href;
        const manifest = await caches.match(key + 'manifest.webmanifest');
        const shell = await caches.match(key);
        const cachedBreath = await caches.match(key + 'breath.wav');
        const cachedAmbient = await caches.match(key + 'ambient.wav');
        const cachedCues = await caches.match(key + 'cues.wav');
        check('v20 cache=' + (await caches.keys()).includes('dyshi:' + key + ':v20') + ' audio=' + cachedBreath?.status + ' ambient=' + cachedAmbient?.status + ' cues=' + cachedCues?.status);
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
