'use strict';

(() => {
  const half = 5;
  const cycle = 2 * half;
  const rate = 24000;
  const orb = document.getElementById('orb');
  const sound = document.getElementById('sound');
  const probeData = new Float32Array(512);
  let probe;
  let muted = false, playing = false;
  // Optional local diagnostics for testing a host. No UI, storage or telemetry.
  const checking = window.location?.hash === '#check';
  const check = message => { if (checking) console.info('Дыши · ' + message); };
  if (checking) {
    window.addEventListener('beforeinstallprompt', () => check('beforeinstallprompt'));
    window.addEventListener('appinstalled', () => check('appinstalled'));
    const title = document.querySelector('h1');
    title.addEventListener('animationstart', e => { if (e.target===title && e.animationName==='dissolve') check('fade begins'); });
    title.addEventListener('animationend', e => {
      if (e.target===title) check('fade ends');
    });
    check(window.matchMedia('(display-mode: standalone)').matches ? 'standalone' : 'browser');
  }
  const wallTime = () => performance.now() / 1000;
  let baseline = wallTime(), offset = 0;
  let hidden = document.hidden;
  let frame, context, pcm, track, fader, buffer;
  let audioZero = 0, last = 0;
  const AudioEngine = window.AudioContext || window.webkitAudioContext;

  // The third harmonic eases reversals while keeping the middle of
  // each traverse almost uniform. No dwell or acceleration jumps.
  function progress(time) {
    const a = 2 * Math.PI * ((time % cycle) / cycle);
    return .5 - .5 * (.965 * Math.cos(a) + .035 * Math.cos(3 * a));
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
    sound.textContent = value ? 'Выключить звук' : 'Включить звук';
  }
  function confirmSound() {
    if (playing || !track || !probe || context.state !== 'running') return;
    probe.getFloatTimeDomainData(probeData);
    if (probeData.some(value => Math.abs(value) > .00016)) {
      setPlaying(true);
      check('audio signal confirmed');
    }
  }
  function draw() {
    last = Math.max(last, elapsed(wallTime()));
    orb.style.transform = 'scale(' + (.42 + .58 * progress(last)).toFixed(6) + ')';
    confirmSound();
    if (!hidden) frame = requestAnimationFrame(draw);
  }

  function join() {
    if (muted || hidden || !context || context.state !== 'running' || track || !pcm) return;
    if (!buffer) {
      buffer = context.createBuffer(1, pcm.length, rate);
      buffer.getChannelData(0).set(pcm);
    }
    const now = wallTime();
    const phase = Math.max(last, elapsed(now));
    const at = context.currentTime + .028;
    audioZero = speakerTime(now) - phase;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopEnd = cycle;
    fader = context.createGain();
    fader.gain.setValueAtTime(0, at);
    fader.gain.linearRampToValueAtTime(1, at+.11);
    source.connect(fader);
    probe = context.createAnalyser();
    probe.fftSize = probeData.length;
    fader.connect(probe);
    probe.connect(context.destination);
    source.start(at, (at - audioZero) % cycle);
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
    check('audio=' + context.state + ' loop=' + cycle + 's offset=' + ((at - audioZero) % cycle).toFixed(3) + 's');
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
    if (muted || hidden || !AudioEngine || (track && context.state === 'running')) return;
    if (event?.type==='keydown' && event.key!=='Enter' && event.key!==' ') return;
    if (event && !pcm) prepareAudio();
    try {
      if (!context || context.state === 'closed') {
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
      cancelAnimationFrame(frame);
      detach();
      context?.suspend().catch(() => {});
    } else {
      baseline = now;
      hidden = false;
      draw();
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
      if (wav.byteLength !== 44 + 2 * rate * cycle ||
          wav.getUint32(0) !== 0x52494646 || wav.getUint32(8) !== 0x57415645 ||
          wav.getUint16(20,true) !== 1 || wav.getUint16(22,true) !== 1 ||
          wav.getUint32(24,true) !== rate || wav.getUint16(34,true) !== 16 ||
          wav.getUint32(36) !== 0x64617461) throw Error('Invalid breath master');
      const samples = new Float32Array(rate * cycle);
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

  draw();
  for (const type of ['pointerdown','pointerup','touchend','click','keydown']) {
    window.addEventListener(type, event => {
      if (!event.target?.closest?.('#sound')) enable(event);
    }, {passive:true, capture:true});
  }
  sound.addEventListener('click', toggleSound);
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
        check('v8 cache=' + (await caches.keys()).includes('dyshi:' + key + ':v8') + ' audio=' + cachedBreath?.status);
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
