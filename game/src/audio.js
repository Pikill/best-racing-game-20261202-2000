// Every sound in the game is synthesised with WebAudio: an engine hum that
// follows speed, a skid hiss, countdown beeps and a finish fanfare. No audio
// file is loaded, so the game stays offline and the dossier stays small.
// Audio starts only after a user gesture, as browsers require.
export function createSoundEngine() {
  const engine = {
    context: null,
    master: null,
    engineOsc: null,
    engineOsc2: null,
    engineGain: null,
    skidGain: null,
    skidSource: null,
    muted: false,
    running: false,
  };

  function ensure() {
    if (engine.context) {
      if (engine.context.state === 'suspended') engine.context.resume();
      return true;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      const context = new AudioContext();
      const master = context.createGain();
      master.gain.value = engine.muted ? 0 : 0.5;
      master.connect(context.destination);
      const osc = context.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 60;
      const osc2 = context.createOscillator();
      osc2.type = 'square';
      osc2.frequency.value = 90;
      const gain = context.createGain();
      gain.gain.value = 0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      osc.start();
      osc2.start();
      const noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      const skid = context.createBufferSource();
      skid.buffer = noiseBuffer;
      skid.loop = true;
      const skidFilter = context.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1100;
      const skidGain = context.createGain();
      skidGain.gain.value = 0;
      skid.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(master);
      skid.start();
      engine.context = context;
      engine.master = master;
      engine.engineOsc = osc;
      engine.engineOsc2 = osc2;
      engine.engineGain = gain;
      engine.skidGain = skidGain;
      engine.skidSource = skid;
      engine.running = true;
      return true;
    } catch {
      return false;
    }
  }

  function setEngine(speedRatio, throttle, racing) {
    if (!engine.context || !engine.running) return;
    const time = engine.context.currentTime;
    const rpm = 55 + speedRatio * 190 + throttle * 22;
    engine.engineOsc.frequency.setTargetAtTime(rpm, time, 0.06);
    engine.engineOsc2.frequency.setTargetAtTime(rpm * 1.5 + 4, time, 0.06);
    const level = racing ? 0.05 + speedRatio * 0.075 + throttle * 0.03 : 0;
    engine.engineGain.gain.setTargetAtTime(level, time, 0.08);
  }

  function setSkid(active) {
    if (!engine.context || !engine.running) return;
    engine.skidGain.gain.setTargetAtTime(active ? 0.12 : 0, engine.context.currentTime, 0.05);
  }

  function beep(frequency, duration, delay = 0) {
    if (!engine.context || !engine.running) return;
    const time = engine.context.currentTime + delay;
    const osc = engine.context.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    const gain = engine.context.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.exponentialRampToValueAtTime(0.35, time + 0.02);
    gain.exponentialRampToValueAtTime(0.0001, time + duration);
    osc.connect(gain);
    gain.connect(engine.master);
    osc.start(time);
    osc.stop(time + duration + 0.05);
  }

  function countdownBeep(light) {
    if (light >= 0) beep(440, 0.14);
    else beep(880, 0.4);
  }

  function fanfare() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((note, i) => beep(note, 0.22, i * 0.13));
  }

  function setMuted(muted) {
    engine.muted = muted;
    if (engine.master && engine.context) {
      engine.master.gain.setTargetAtTime(muted ? 0 : 0.5, engine.context.currentTime, 0.02);
    }
  }

  return { ensure, setEngine, setSkid, beep, countdownBeep, fanfare, setMuted, get muted() { return engine.muted; } };
}
