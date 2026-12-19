import passengerTrack from './sounds/riders.mp3';
import clips from './sounds/clips.json';
import {hotelSound, wheelSound, closeHotel} from './scenic-audio.js';

// The field recordings are embedded in the HTML. The mechanical sounds,
// weather and score are synthesized on the Web Audio clock.
const unit = n => Math.min(1, Math.max(0, n));
const between = (a, b) => a + Math.random() * (b - a);
const glide = (param, value, now, seconds = 0.055) => {
  param.setTargetAtTime(value, now, seconds);
};

// The first drop starts in quiet air. Later shouts compete with wind and
// wheels. Only these close takes get a lift, leaving breaths and laughs alone.
const shoutDb = { dive: 1, liftOff: 1, rush: 3, shout: 3, whoop: 3, crowd: 3 };

export class RideAudio {
  constructor() {
    this.enabled = true;
    this.paused = false;
    this.shots = new Set();
  }

  unlock() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return false;
    if (this.ctx?.state === 'closed') {
      this.ctx = this.hotel = this.ride = this.phase = this.marker = undefined;
      this.shots.clear();
    }
    const fresh = !this.ctx;
    try {
      if (fresh) this.ctx = new Context();
      // Ask for output inside the gesture, before building the graph or
      // decoding the passenger track. A declined resume is retried on tap.
      const c = this.ctx;
      if (c.state !== 'running') {
        try { c.resume()?.catch(() => {}); } catch { /* may be interrupted */ }
      }
      if (fresh) this.init();
      return true;
    } catch (error) {
      // Never leave a partial graph for update() to dereference each frame.
      const failed = this.ctx;
      this.ctx = undefined;
      try { failed?.close()?.catch(() => {}); } catch {}
      console.warn('音频未能启动，可点击喇叭重试。', error.name);
      return false;
    }
  }

  panner() {
    if (this.ctx.createStereoPanner) return this.ctx.createStereoPanner();
    // Older WebViews can still play the mix without spatial panning.
    const mono = this.ctx.createGain();
    mono.pan = this.ctx.createGain().gain;
    return mono;
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    this.fade();
    if (!enabled) this.clearShots();
  }

  fade() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    glide(this.out.gain, this.enabled && !this.paused ? 0.72 : 0, now, 0.012);
  }

  // A transient may contain delayed syllables. Retire it while the master
  // fades, so opening another ride cannot resume the previous screams.
  play(source, start, length, offset = 0) {
    source.onended = () => this.shots.delete(source);
    this.shots.add(source);
    if (offset) source.start(start, offset);
    else source.start(start);
    source.stop(start + length);
  }

  clearShots() {
    if (!this.ctx) return;
    if (this.hotel) closeHotel(this);
    this.foot = this.spoke = undefined;
    this.voiceUntil = 0;
    this.tooth = this.joint = this.rearJoint = undefined;
    this.approach = undefined;
    this.trainMoving = false;
    const stopAt = this.ctx.currentTime + .055;
    for (const source of this.shots) source.stop(stopAt);
    this.shots.clear();
    // A muted train can travel from a full-speed dive back to the station.
    // Let the continuous beds settle too, before the master is reopened.
    if (!this.enabled || this.paused) {
      for (const bed of [...this.wind, this.pressure, this.hiss, this.motor, this.brake, this.rain, this.breath]) {
        glide(bed.level, 0, this.ctx.currentTime, .018);
      }
      glide(this.gear.gain, 0, this.ctx.currentTime, .018);
      glide(this.park.gain, 0, this.ctx.currentTime, .018);
    }
  }

  init() {
    const c = this.ctx;
    this.out = c.createGain();
    this.out.gain.value = 0;
    this.out.connect(c.destination);
    this.mix = c.createGain();
    const compressor = c.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 8;
    compressor.ratio.value = 5;
    compressor.attack.value = .005;
    compressor.release.value = .16;
    this.mix.connect(this.filter('highpass', 27, -.5)).connect(compressor).connect(this.out);
    this.fade();

    // Decode once on the first gesture, well before the carriage reaches
    // the top. The other effects remain playable if the codec is absent.
    this.voiceUntil = 0;
    this.reactions = [];
    this.firstDive = Math.random() < .5;
    this.voicesReady = this.loadVoices().catch(() => {
      console.warn('无法解码乘客录音，其他音效仍可播放。');
    });
    this.seats = this.panner();
    this.seats.connect(this.mix);
    this.airBus = c.createGain();
    this.airBus.connect(this.mix);

    // A few short, progressively darker reflections off the station walls.
    this.station = c.createGain();
    this.station.connect(this.mix);
    for (const [delay, pan, gain] of [[0.047, -0.7, 0.17], [0.083, 0.6, 0.12], [0.139, 0.1, 0.055]]) {
      const tap = c.createDelay(0.2);
      tap.delayTime.value = delay;
      this.station.connect(tap).connect(this.filter('lowpass', 2900 - delay * 10000, 0.5))
        .connect(this.channel(this.mix, gain, pan));
    }

    // Share a white noise buffer. Different offsets and rates keep the two
    // sides of the wind and the low crowd murmur from sounding like mono.
    this.noise = c.createBuffer(1, Math.ceil(c.sampleRate * 4.7), c.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = between(-1, 1);
    this.wind = [-0.8, 0.8].map(side => this.bed(this.airBus, side, 'lowpass', 120, 0.71));
    this.hiss = this.bed(this.airBus, 0, 'bandpass', 1800, 0.6);
    this.pressure = this.bed(this.airBus, 0, 'bandpass', 68, .85);
    this.rain = this.bed(this.mix, -.19, 'highpass', 2600, .4);
    this.breath = this.bed(this.mix, .03, 'bandpass', 1100, .83);
    this.brake = this.bed(this.mix, .32, 'bandpass', 470, 3.3);
    this.motor = this.bed(this.mix, -0.35, 'bandpass', 260, 2);
    this.gear = this.channel(this.mix, 0, -0.25);
    this.hum = c.createOscillator();
    this.hum.setPeriodicWave(c.createPeriodicWave(
      new Float32Array(9), new Float32Array([0, 1, 0.63, 0.13, 0.32, 0.16, 0.09, 0.05, 0.13])));
    this.hum.connect(this.gear);
    this.hum.start();

    this.park = this.channel(this.mix, 0, 0);
    this.murmur = [-0.7, 0.7].map(side => this.bed(this.park, side, 'bandpass', 530, 1.25));
    this.tune = [0, null, 4, 7, null, 9, 12, null, 7, 4, null, null,
      5, null, 9, 12, null, 14, 11, null, 7, 2, null, null,
      4, null, 7, 12, null, 11, 9, null, 5, 0, null, null,
      2, 4, 5, 7, null, -1, 0, null, null, null, null, null];
    this.beat = this.nextBeat = this.nextVoice = this.nextTick = this.nextPulse = this.nextCreak = 0;
  }

  channel(bus, gain, pan) {
    const node = this.ctx.createGain();
    node.gain.value = gain;
    const stereo = this.panner();
    stereo.pan.value = pan;
    node.connect(stereo).connect(bus);
    return node;
  }

  filter(type, frequency, q) {
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    return filter;
  }

  bed(bus, pan, type, frequency, q) {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    source.playbackRate.value = between(0.91, 1.09);
    const filter = this.filter(type, frequency, q);
    const channel = this.channel(bus, 0, pan);
    source.connect(filter).connect(channel);
    source.start(0, between(0, 4));
    return { level: channel.gain, frequency: filter.frequency };
  }

  // Each short sound has an attack, a smooth decay and a definite stop time.
  hit(time, hz, endHz, volume, duration, pan = 0, kind = 'sine', bus = this.station, attack = 0.004) {
    const c = this.ctx;
    const env = this.channel(bus, 0, pan);
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(volume, time + attack);
    env.gain.exponentialRampToValueAtTime(0.00001, time + duration);
    let source, frequency;
    if (kind === 'noise') {
      source = c.createBufferSource();
      source.buffer = this.noise;
      const filter = this.filter('bandpass', hz, 0.85);
      frequency = filter.frequency;
      source.connect(filter).connect(env);
    } else {
      source = c.createOscillator();
      source.type = kind;
      frequency = source.frequency;
      source.connect(env);
    }
    frequency.setValueAtTime(hz, time);
    frequency.exponentialRampToValueAtTime(endHz, time + duration * 0.65);
    this.play(source, time, duration, kind === 'noise' ? between(0, 2) : 0);
  }

  bell(time, hz, gain, pan, bus = this.station) {
    this.hit(time, hz, hz * 0.998, gain, 1.65, pan, 'sine', bus, 0.012);
    this.hit(time, hz * 2.01, hz * 2, gain * 0.32, 0.49, pan, 'sine', bus);
    this.hit(time, hz * 3.94, hz * 3.91, gain * 0.11, 0.14, pan, 'sine', bus);
  }

  latch(time, strength, pan) {
    this.hit(time, 3800, 1200, strength * 0.46, 0.067, pan, 'noise');
    this.hit(time + 0.011, 960, 410, strength * 0.38, 0.116, pan, 'noise');
    this.hit(time + 0.013, 215, 83, strength * 0.19, 0.21, pan, 'triangle');
    this.hit(time + 0.016, 1272, 1261, strength * 0.031, 0.22, pan);
  }

  async loadVoices() {
    const raw = atob(passengerTrack.slice(passengerTrack.indexOf(',') + 1));
    const bytes = Uint8Array.from(raw, ch => ch.charCodeAt(0));
    const c = this.ctx;
    const voices = await c.decodeAudioData(bytes.buffer);
    if (this.ctx === c) this.voices = voices;
  }

  // The sprite has silent guards between takes. Only play the requested
  // interval, preserving the natural pitch contour and stereo image.
  reaction(name, pan, gain, distant = false) {
    if (!this.voices) return;
    const c = this.ctx, now = c.currentTime;
    const [offset, duration] = clips[name];
    const src = c.createBufferSource();
    src.buffer = this.voices;
    const rate = between(.973, 1.018);
    src.playbackRate.value = rate;
    if (!distant && shoutDb[name]) {
      const db = this.ride === 'pendulum' ? 4 : shoutDb[name];
      gain *= 10 ** (db / 20);
    }
    const channel = this.channel(distant ? this.park : this.seats, gain, pan);
    if (distant) src.connect(this.filter('lowpass', 2200, -.5)).connect(channel);
    else {
      src.connect(channel);
      this.voiceUntil = Math.max(this.voiceUntil, now + duration / rate - .10);
    }
    this.play(src, now, duration / rate, offset);
  }

  // Schedule against ride time so pauses and slow frames cannot cause a
  // delayed scream to leak into the next phase. Each cue is [s, take, pan, gain].
  passengers(phase, enter, t, lap, top) {
    if (enter) {
      const cues = this.reactions = [];
      if (phase === 'slip') {
        cues.push([.10, 'gasp', -.09, .21], [.18, 'startle', .54, .16]);
      } else if (phase === 'drop') {
        if (!lap) this.firstDive = !this.firstDive;
        const left = lap ? !this.firstDive : this.firstDive;
        const side = left ? -1 : 1;
        const afterSlip = this.phase === 'hang';
        if (!afterSlip && !lap) cues.push([.06, 'intake', .04, .19]);
        const strength = top < 100 ? .34 : lap ? .42 : .48;
        cues.push([between(.16, .26), left ? 'dive' : 'liftOff', side * .32, strength]);
        if (top >= 300 && !lap) {
          cues.push([between(3.23, 3.66), left ? 'rush' : 'shout', -side * .42, .54]);
          cues.push([top === 1000 ? between(8.74, 9.18) : top === 600 ? between(6.91, 7.53) : 5.93, 'crowd', side * .16, .48]);
        }
      } else if (phase === 'rebound') {
        cues.push([between(.23, .38), 'whoop', .46, .43]);
      } else if (phase === 'brake') {
        if (top >= 300 && !lap) cues.push([top === 1000 ? 3.51 : top === 600 ? 2.04 : 1.57, 'laugh', -.41, .18]);
        else if (top >= 100) cues.push([.67, 'relief', .27, .15]);
      }
    }
    while (this.reactions.length && this.reactions[0][0] <= t) {
      const [when, name, pan, gain] = this.reactions.shift();
      if (t - when < .25) this.reaction(name, pan, gain);
    }
  }

  pulse(time, strength) {
    this.hit(time, 104, 46, .127 * strength, .43, -.04, 'sine', this.mix, .024);
    this.hit(time, 193, 80, .19 * strength, .38, -.04, 'noise', this.mix, .029);
    this.hit(time + .14, 81, 43, .091 * strength, .27, .03, 'sine', this.mix, .019);
  }

  // The carriage passes a joint every ten metres and a projecting marker
  // every fifty. Distance sets the pulse timing even while braking.
  pass(time, index, speed) {
    const sign = index % 5 === 0;
    const pan = sign ? (index % 10 === 0 ? .77 : -.77) : (index % 2 ? -.53 : .53);
    const width = Math.min(.19, 6.5 / speed);
    const strength = unit(speed / 55) * (sign ? .55 : .31);
    const env = this.channel(this.mix, 0, pan);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const whoosh = this.filter('bandpass', 1300, 1.08);
    const peak = time + width * .33;
    whoosh.frequency.setValueAtTime(1010 + 10 * speed, time);
    whoosh.frequency.exponentialRampToValueAtTime(450, peak);
    whoosh.frequency.exponentialRampToValueAtTime(145, time + width);
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(strength, peak);
    env.gain.exponentialRampToValueAtTime(.0001, time + width);
    src.connect(whoosh).connect(env);
    this.play(src, time, width, between(0, 3));
    if (sign) this.hit(peak, 168, 68, .092, width * 1.65, pan, 'triangle', this.mix);
  }

  cue(name) {
    // Native Toy audio already contains all ride cues. Live UI taps remain
    // responsive without doubling a whistle, impact, or scream.
    if (this.interactionsOnly && name !== 'tap') return;
    if (!this.ctx || !this.enabled || this.paused) return;
    const now = this.ctx.currentTime;
    switch (name) {
      case 'tap':
        this.hit(now, 690, 430, 0.067, 0.095);
        break;
      case 'lock':
        this.latch(now, 0.78, -0.46);
        this.latch(now + 0.112, 0.92, 0.44);
        break;
      case 'count':
        this.hit(now, 698, 698, 0.086, 0.36, 0.06, 'sine', this.station, 0.014);
        break;
      case 'top':
        this.latch(now, 0.81, -0.2);
        this.hit(now, 110, 47, 0.14, 0.63);
        break;
      case 'tilt':
        this.latch(now, .55, -.58);
        this.hit(now + .1, 930, 320, .21, 1.25, .45, 'noise', this.station, .2);
        this.hit(now + .15, 126, 58, .095, 2.35, .1, 'triangle', this.station, .27);
        break;
      case 'slip':
        this.latch(now, .66, .34);
        this.hit(now, 156, 49, .14, .56, -.18, 'sine', this.mix, .055);
        this.hit(now + .09, 1590, 440, .35, .42, -.4, 'noise', this.mix, .16);
        break;
      case 'catch':
        this.latch(now, 1.01, -.78);
        this.latch(now + .043, .81, .72);
        this.hit(now + .019, 142, 43, .224, .65, 0, 'triangle', this.mix);
        this.hit(now + .12, 405, 290, .039, .54, -.4);
        this.hit(now + .13, 419, 303, .026, .46, .3);
        break;
      case 'thunder':
        this.hit(now, 177, 47, .76, 2.42, -.28, 'noise', this.mix, .07);
        this.hit(now + .21, 83, 37, .93, 3.1, .32, 'noise', this.mix, .23);
        this.hit(now + .11, 73, 30, .115, 2.23, .4, 'sine', this.station, .14);
        this.hit(now + .76, 135, 40, .44, 2.35, -.63, 'noise', this.mix, .4);
        break;
      case 'release':
        if (this.phase === 'rebound') {
          this.hit(now, 720, 1540, .144, .61, -.23, 'noise', this.mix, .22);
        } else {
          this.latch(now, 1, -0.2);
          this.hit(now + 0.036, 102, 38, 0.23, 0.81);
          this.hit(now, 3400, 510, 0.22, 0.85, 0.4, 'noise');
        }
        break;
      case 'land':
        this.hit(now, 115, 44, 0.16, 0.56);
        this.hit(now, 1240, 660, 0.32, 1.46, -0.32, 'noise', this.station, 0.095);
        this.latch(now + 0.168, 0.49, 0.3);
        break;
      case 'rebound':
        this.hit(now, 69, 161, .18, 1.25, 0, 'triangle', this.mix, .052);
        this.hit(now, 380, 2220, .51, 1.43, .17, 'noise', this.station, .17);
        this.latch(now + .043, .77, .79);
        break;
      case 'finish':
        [523.25, 659.25, 784, 1046.5].forEach((f, i) =>
          this.bell(now + 0.12 * i, f, 0.082, -0.36 + i * 0.24));
        break;
    }
  }

  airflow(now, height, side, rush, high, air, weather, braking, spread = .19) {
    for (let i = 0; i < 2; i++) {
      const direction = i ? 1 : -1;
      const gust = 1 + .127 * Math.sin(now * 2.7 + i) + .072 * Math.sin(now * 5.1)
        + rush * .09 * Math.sin(1.17 * height + i);
      glide(this.wind[i].frequency, (140 + 275 * high + 1530 * rush) * gust, now);
      glide(this.wind[i].level, air * (.09 + .164 * high + .39 * rush) * gust * (1 + spread * side * direction), now);
      glide(this.murmur[i].level, 0.116 + 0.026 * Math.sin(now * 2.6 + i), now);
    }
    glide(this.rain.level, weather * air * .017, now);
    glide(this.hiss.level, air * .134 * rush + (braking ? .16 : 0), now);
    glide(this.hiss.frequency, 970 + 1830 * rush, now);
    glide(this.pressure.level, air * (.135 * high + 1.23 * rush) * (.91 + .16 * Math.sin(now * 8.3)), now);
    glide(this.pressure.frequency, 55 + 39 * rush + 12 * Math.sin(now * 4.15), now);
  }

  background(now, look, park, phase) {
    glide(this.park.gain, park, now, .14);
    if (park > 0.12 && phase !== 'finish') {
      if (now >= this.nextBeat) {
        const note = this.tune[this.beat];
        if (note !== null) this.bell(now, 392 * 2 ** (note / 12), 0.042, 0.65 * Math.cos(look), this.park);
        this.beat = (this.beat + 1) % this.tune.length;
        this.nextBeat = now + (this.beat ? 0.282 : 5.5);
      }
      if (this.voices && now >= this.nextVoice) {
        const far = this.parkTake === 'pass';
        this.parkTake = far ? 'far' : 'pass';
        this.reaction(this.parkTake, far ? -.54 : .48, .093, true);
        this.nextVoice = now + between(6.8, 10.7);
      }
    }
  }

  listen(now, side, rush) {
    glide(this.seats.pan, .31 * side, now, .075);
    // Leave room for the riders without pushing the master volume up.
    const talking = now < this.voiceUntil;
    const windLevel = 1 - .19 * rush;
    glide(this.airBus.gain, talking ? .54 : windLevel, now, talking ? .11 : .72);
  }

  // Cache the impact responses once. Each mode is [Hz, decay time, amplitude].
  // The short, rough attack is followed by the ringing of the metalwork.
  impactBuffer(modes) {
    const rate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, Math.ceil(rate * .26), rate);
    const samples = buffer.getChannelData(0);
    let grit = 0;
    for (let i = 0; i < samples.length; i++) {
      const t = i / rate;
      grit += .39 * (between(-1, 1) - grit);
      let x = grit * Math.exp(-t * 260);
      for (const [hz, decay, level] of modes) {
        x += level * Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / decay);
      }
      samples[i] = x * unit(t * 1700) * unit((.26 - t) * 80);
    }
    return buffer;
  }

  strike(buffer, when, strength, pan, pitch) {
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = pitch;
    source.connect(this.channel(this.mix, strength, pan));
    this.play(source, when, buffer.duration / pitch);
  }

  // Predict only the next 75 ms on the audio clock. This keeps the teeth
  // evenly spaced between animation frames, without queuing an entire lift.
  contacts(now, distance, v, chain, weight, rush) {
    if (v < .4) return;
    const ahead = distance + v * .075;
    const at = metres => now + Math.max(0, (metres - distance) / v);
    if (chain > 0) {
      this.linkSound ??= this.impactBuffer([[194, .019, .29], [607, .026, .21],
        [1423, .013, .17], [2310, .009, .088]]);
      // The anti-rollback pawl catches every fifth link on the lift.
      const tooth = Math.floor(ahead / .235);
      const first = Math.max((this.tooth ?? tooth) + 1, tooth - 1);
      for (let i = first; i <= tooth; i++) {
        const catchLink = i % 5 === 0;
        const strength = chain * (catchLink ? .68 : i % 2 ? .115 : .17);
        const time = at(i * .235);
        this.strike(this.linkSound, time, strength * between(.84, 1.05), -.14, between(.955, 1.035));
        if (catchLink) this.strike(this.linkSound, time + .023, strength * .38, .31, .73);
      }
      this.tooth = tooth;
    }
    // A softer second knock follows as the next car crosses the same weld.
    this.wheelSound ??= this.impactBuffer([[91, .035, .52], [271, .019, .22], [794, .012, .14]]);
    for (const rear of [false, true]) {
      const offset = rear ? 2.25 : 0;
      const key = rear ? 'rearJoint' : 'joint';
      const n = Math.floor((ahead - offset) / 9.36);
      if (this[key] !== undefined && n > this[key] && n > 0) {
        const time = at(n * 9.36 + offset);
        const pan = n % 2 ? -.39 : .39;
        const gain = (.12 + rush * .31) * (.52 + weight) * (n % 3 ? .68 : 1);
        this.strike(this.wheelSound, time, rear ? gain * .51 : gain, rear ? -pan : pan,
          between(.88, 1.04) + .2 * rush);
        if (!rear && v > 17 && n % 3 === 0) this.pass(time, n, v);
      }
      this[key] = n;
    }
  }

  coaster({ phase, enter, crossed, t, now, height, top, look, v, distance, load, lateral }) {
    const crest = phase === 'crest';
    const chain = phase === 'chain' ? 1 : crest ? 1 - unit((t - .7) / 1.05) : 0;
    const braking = phase === 'brake';
    const powered = phase === 'dispatch' || phase === 'dock';
    const drive = powered ? .46 * unit(v / 3) : chain;
    const rush = unit(v / 55), rolling = unit(v / 5);
    const weight = unit(Math.abs(load) / 4);
    const bend = unit(Math.abs(lateral) * 3 + (phase === 'turn' ? .58 : 0));
    const high = unit(height / Math.max(1, top)), side = Math.sin(look);
    const quiet = crest ? .23 + .77 * chain : phase === 'dive' ? .23 + .77 * unit(t / 1.1) : 1;
    this.airflow(now, height, side, rush, high * .55, quiet, 0, braking);
    // Reuse the tower's motor and brake noise bands for the laden wheel
    // sets and the higher guide wheel friction. Inversion unloads the wheels.
    const wheel = quiet * rolling * (.24 + .76 * rush) * (.46 + weight);
    const rub = 1 + .19 * Math.sin(3.7 * now) + .11 * Math.sin(.18 * distance);
    glide(this.motor.level, .21 * drive + .76 * wheel, now);
    glide(this.motor.frequency, 94 + v * 6.1 + weight * 42, now);
    glide(this.gear.gain, .047 * drive, now);
    glide(this.hum.frequency, 41 + 5.4 * v, now);
    glide(this.brake.level, braking ? .49 * rolling : wheel * (.19 + bend * .48) * rub, now);
    glide(this.brake.frequency, braking ? 265 + v * 21 : 420 + v * 12 + bend * 540 * rub, now);
    const breathing = crest || phase === 'chain' && high > .78;
    glide(this.breath.level, breathing ? .081 * Math.sin(t * 2.2) ** 2 : 0, now);
    glide(this.breath.frequency, 867 + 284 * Math.sin(t * 2.2), now);
    const park = phase === 'menu' || phase === 'lock' || phase === 'finish' ? 1 :
      phase === 'dispatch' ? 1 - unit(distance / 33) : phase === 'dock' ? unit(t / 2) : 0;
    this.background(now, look, park, phase);
    this.contacts(now, distance, v, chain, weight, rush);

    if (phase === 'lock') {
      if (crossed(1.18)) this.cue('lock');
    } else if (phase === 'dispatch' && crossed(0)) {
      this.latch(now, .55, -.6);
      this.hit(now, 1640, 370, .27, .97, .55, 'noise', this.station, .064);
    } else if (phase === 'chain' && crossed(0)) {
      this.latch(now, .84, -.28);
      this.hit(now + .04, 147, 48, .17, .56, .08, 'triangle', this.mix);
    } else if (crest) {
      if (crossed(1.72)) this.latch(now, .51, -.14);
      if (crossed(2.31) || crossed(3.12)) this.pulse(now, .72);
      if (crossed(3.45)) this.reaction('intake', .1, .19);
    } else if (phase === 'dive') {
      if (enter) this.firstDive = !this.firstDive;
      if (crossed(.24)) this.reaction(this.firstDive ? 'dive' : 'liftOff', -.32, .47);
      if (crossed(3.42)) this.reaction(this.firstDive ? 'shout' : 'rush', .4, .46);
      // The train passes under the bridge deck on the outbound dive.
      if (crossed(8.48)) {
        this.hit(now, 634, 89, .87, .75, -.36, 'noise', this.station, .26);
        this.hit(now + .13, 107, 46, .18, .72, .19, 'sine', this.mix, .14);
      }
    } else if (phase === 'loop') {
      if (crossed(1.84)) this.reaction('whoop', -.38, .44);
      if (crossed(5.26)) this.reaction('crowd', .22, .39);
    } else if (phase === 'airtime') {
      if (crossed(.4)) this.reaction('gasp', .21, .19);
      if (crossed(.92)) this.flyby(now, .73, -1);
      if (crossed(1.52)) this.reaction(this.firstDive ? 'rush' : 'shout', -.4, .36);
    } else if (phase === 'run' && crossed(4.26)) {
      for (const d of [-1, 1]) {
        this.hit(now+.07*d+.07,2160,410,.64,2.77,.84*d,'noise',this.mix,1.09);
        this.hit(now+.24,734,158,.42,2.39,.63*d,'noise',this.mix,1.13);
      }
    } else if (braking) {
      if (crossed(0)) {
        this.hit(now, 160, 62, .13, .55);
        this.hit(now, 1980, 450, .36, 1.48, -.5, 'noise', this.station, .13);
      }
      if (crossed(1.67)) this.reaction('laugh', -.35, .22);
    } else if (phase === 'dock' && this.trainMoving && !v) {
      this.reaction('relief', .38, .15);
      this.hit(now, 133, 48, .096, .42);
      this.latch(now + .36, .56, .36);
      this.latch(now + .48, .44, -.45);
    }
    this.trainMoving = v > 0;
    this.listen(now, side, rush);
  }

  // The fixed platform travels from the leading ear to the trailing ear.
  // The broad reflection peaks under the rider just as the arm goes vertical.
  flyby(now, rush, side) {
    const pan = this.panner();
    pan.connect(this.station);
    pan.pan.setValueAtTime(side, now);
    pan.pan.linearRampToValueAtTime(-side, now + .4);
    this.hit(now, between(1450, 1940), 214, .48 * rush, .66, 0, 'noise', pan, .17);
    this.hit(now + .05, 262, 64, .79 * rush, .83, 0, 'noise', pan, .14);
  }

  pendulum({ phase, crossed, t, elapsed, now, height, top, look, v, load, lateral, angle, omega, spin }) {
    // Project travel onto the rider's right axis, allowing for both the
    // gondola's rotation and a head turn. Seatmates rotate with the rider.
    const side = Math.sin(spin + look) * Math.tanh(omega * 5);
    const rush = unit(v / 46), high = unit(height / Math.max(top, 1));
    const turning = unit((Math.abs(angle) - 1.12) / .45) * (1 - unit(Math.abs(omega) / .32));
    const air = 1 - .86 * turning;
    this.airflow(now, height, side, rush, high * .53, air, 0, false, .56);

    // The motor pulls hardest through the lower arc. The hum follows the
    // shaft speed while the low bearing noise responds to seat pressure.
    const braking = phase === 'brake';
    const drive = unit(Math.abs(omega) * 3.3) * (.26 + .74 * Math.cos(angle) ** 2) * air;
    const loadNoise = unit((load - .5) / 3.4);
    const friction = .11 * unit(Math.abs(lateral) * 2) + (braking ? .23 : 0);
    glide(this.gear.gain, drive * (braking ? .021 : .038), now);
    glide(this.hum.frequency, 38 + Math.abs(omega) * 42, now);
    glide(this.motor.level, drive * (.19 + .41 * loadNoise), now);
    glide(this.motor.frequency, 89 + rush * 107 + 26 * loadNoise, now);
    glide(this.brake.level, drive * friction, now);
    glide(this.brake.frequency, 294 + 334 * rush + 37 * Math.sin(spin), now);
    const chest = Math.sin(elapsed * 2.43);
    glide(this.breath.level, turning * (.046 + .056 * chest ** 2), now);
    glide(this.breath.frequency, 971 + 276 * chest, now);
    const park = phase === 'launch' ? 1 - unit(t / 3) : braking ? unit((t - 16) / 5) :
      phase === 'swing' || phase === 'apex' ? .09 * unit((12 - height) / 8) : 1;
    this.background(now, look + spin, park, phase);

    // Predict a crossing rather than starting a sound on a timer. Swings
    // lengthen as the arm rises and shorten as the drive winds down.
    const approach = angle + omega * .18;
    if (v > 8 && this.approach !== undefined && (this.approach < 0) !== (approach < 0)) {
      this.flyby(now, rush, side);
      if (!this.highTurns && v > 14 && v < 20) this.reaction('whoop', -.41, .32);
      if (braking && v > 22) this.reaction('crowd', .24, .31);
      if (braking && v < 13) this.reaction('laugh', -.31, .19);
    }
    this.approach = approach;
    if (phase === 'lock') {
      if (crossed(1.18)) this.cue('lock');
      if (crossed(1.4)) {
        this.hit(now, 1180, 375, .24, 1.82, .42, 'noise', this.station, .15);
        this.hit(now, 143, 286, .32, 1.86, -.36, 'noise', this.station, .54);
      }
      if (crossed(3.24)) this.latch(now, .47, -.41);
    } else if (phase === 'launch') {
      if (crossed(.04)) this.hit(now, 65, 113, .069, 1.81, -.15, 'triangle', this.mix, .38);
      if (crossed(1.51)) this.reaction(this.swingTake ? 'startle' : 'gasp', .36, .16);
    } else if (phase === 'swing') {
      // First negative load and first near-inverted return. Leave the other
      // arcs to the wind so the passengers don't repeat on every cycle.
      if (this.highTurns === 1 && crossed(.28)) this.reaction(this.swingTake ? 'liftOff' : 'rush', .34, .42);
      if (this.highTurns === 4 && crossed(1.03)) this.reaction(this.swingTake ? 'shout' : 'rush', .38, .42);
      if (this.highTurns === 3 && crossed(.49)) this.reaction(this.swingTake ? 'dive' : 'shout', -.29, .46);
    } else if (phase === 'apex') {
      if (crossed(.43) && this.highTurns % 2) this.pulse(now, .62);
      if (this.highTurns >= 3 && crossed(.95)) {
        this.latch(now, .43, -.38);
        this.hit(now + .044, 167, 42, .133, 1.17, .32, 'triangle', this.mix, .031);
      }
      if (crossed(.98)) {
        this.hit(now, between(483, 631), 267, .09, .64, -.47, 'noise', this.mix, .09);
        if (this.highTurns === 1) this.reaction('intake', .07, .15);
      }
    } else if (phase === 'dock') {
      if (crossed(0)) this.hit(now, 443, 1360, .29, 1.55, -.41, 'noise', this.station, .31);
      if (crossed(1.54)) this.hit(now, 118, 49, .103, .52);
      if (crossed(1.6)) {
        this.latch(now, .67, .43);
        this.latch(now + .12, .53, -.46);
      }
      if (crossed(2.23)) this.reaction('relief', .27, .13);
    }
    this.listen(now, Math.sin(look), rush);
  }

  update({ ride = this.ride ?? 'tower', phase = 'menu', t = 0, height = 0, speed = 0, look = 0, paused = false,
    top = 60, auto = false, lap = 0, weather = 0, distance = 0, load = 1, lateral = 0,
    elapsed = 0, angle = 0, omega = 0, spin = 0, comfort = false }) {
    if (!this.ctx) return;
    if (this.interactionsOnly) {
      if (this.paused !== paused) {
        this.paused = paused;
        this.fade();
        if (paused) this.clearShots();
      }
      return;
    }
    if (ride !== this.ride) {
      if (this.ride) this.clearShots();
      this.ride = ride;
      this.phase = this.marker = undefined;
      this.highTurns = 0;
    }
    const enter = phase !== this.phase;
    if (ride === 'pendulum' && enter) {
      if (phase === 'lock' || phase === 'menu') this.highTurns = 0;
      if (phase === 'lock') this.swingTake = !this.swingTake;
      if (phase === 'apex') this.highTurns++;
    }
    if (this.paused !== paused) {
      this.paused = paused;
      this.fade();
      if (paused) this.clearShots();
    }
    const timed = ride === 'coaster' || ride === 'pendulum' || ride === 'wheel' || ride === 'haunted';
    if (paused || !this.enabled || this.ctx.state !== 'running') {
      if (timed) {
        this.phase = phase;
        this.phaseTime = t;
      }
      return;
    }
    const now = this.ctx.currentTime;
    const v = Math.abs(speed);
    if (timed) {
      const first = ride === 'wheel' ? 'boarding' : ride === 'haunted' ? 'lobby' : 'lock';
      if (enter && this.phase && (phase === 'menu' || (phase === first && this.phase !== 'menu'))) {
        this.clearShots();
      }
      // Trigger against simulation time, skipping stale cues on slow frames.
      const crossed = s => (enter || this.phaseTime < s) && t >= s && t - s < .25;
      if (ride === 'coaster') {
        this.coaster({ phase, enter, crossed, t, now, height, top, look, v, distance, load, lateral });
      } else if (ride === 'pendulum') {
        this.pendulum({ phase, crossed, t, elapsed, now, height, top, look, v, load, lateral, angle, omega, spin });
      } else if (ride === 'wheel') {
        wheelSound(this, { phase, crossed, now, height, top, look, v, angle });
      } else {
        hotelSound(this, { phase, crossed, elapsed, now, look, v, distance, comfort });
      }
      this.phaseTime = t;
      this.phase = phase;
      return;
    }
    const high = .6 * unit(height / 100) + .4 * unit(height / 590);
    const suspended = phase === 'hold' || phase === 'hang';
    const moving = phase === 'lift' || phase === 'return';
    const tilted = phase === 'tilt';
    const braking = phase === 'brake';
    const falling = phase === 'drop' || braking;
    const hanging = phase === 'hang';
    const tension = auto || hanging || (top >= 300 && tilted);
    const rush = (.51 * unit(v / 39) + .49 * unit(v / (top===1000?119:93))) * (moving ? .58 : 1);
    // A short acoustic vacuum after the safety catch makes the wind's
    // return during freefall more distinct without increasing peak gain.
    const air = top === 1000 && (phase === 'hold' || phase === 'tilt') ? .11 : hanging ? .049 : suspended ? (auto ? .27 : .56) :
      phase === 'drop' ? .16 + .84 * unit(t / .65) : 1;
    const power = moving ? unit(v / 2.2) : 0;
    const side = Math.sin(look);
    if (enter && tilted && top === 1000) {
      // The nearest point comes just after the seat tips over. Doppler
      // shift and a moving source give the flyby a direction in headphones.
      const flyby = this.panner();
      flyby.connect(this.mix);
      flyby.pan.setValueAtTime(-.88, now);
      flyby.pan.linearRampToValueAtTime(-.51, now + 2.43);
      flyby.pan.linearRampToValueAtTime(.55, now + 4.12);
      flyby.pan.linearRampToValueAtTime(.86, now + 5.7);
      this.hit(now + .6, 1430, 440, .31, 5.2, 0, 'noise', flyby, 2.72);
      this.hit(now + .6, 347, 106, .63, 5.7, 0, 'noise', flyby, 2.81);
      this.hit(now + 1.7, 194, 125, .024, 3.4, 0, 'sine', flyby, 1.62);
    }
    if (enter && (tilted || suspended)) {
      this.nextPulse = now + (hanging ? .38 : .15);
      this.nextCreak = now + between(.58, 1.14);
    }

    this.airflow(now, height, side, rush, high, air, weather, braking);
    glide(this.gear.gain, power * .073 + (tilted ? .042 : 0), now);
    glide(this.hum.frequency, tilted ? 151 + 25 * Math.sin(t * 2) : 47 + Math.min(v, 23) * 3.1, now);
    glide(this.motor.level, .24 * power + .25 * rush + (tilted ? .25 : 0), now);
    glide(this.motor.frequency, tilted ? 380 + 170 * Math.sin(1.05 * t) : 138 + 7.3 * v, now);
    const brakeLoad = braking ? unit(v / 16) : 0;
    glide(this.brake.level, .45 * brakeLoad, now);
    glide(this.brake.frequency, 257 + 10.4 * v, now);
    const chest = Math.sin(t * (tension ? 3.18 : 2.32));
    const breathe = (tilted || suspended || (moving && top - height < 13)) && !hanging;
    glide(this.breath.level, breathe ? (.031 + .071 * chest ** 2) * (tension ? 1.34 : 1) : 0, now);
    glide(this.breath.frequency, 990 + 392 * chest, now);

    const near = (1 - unit((height - 11) / 21)) / (1 + Math.max(0, height) / 8);
    const park = tilted || suspended || falling || phase === 'rebound' ? 0 : near;
    this.background(now, look, park, phase);
    if (moving && power > 0.22 && now >= this.nextTick) {
      this.latch(now, between(0.13, 0.24) * power, between(-0.54, -0.24));
      this.nextTick = now + Math.max(.23, 1.33 / v);
    }
    if ((tilted || suspended) && now >= this.nextPulse) {
      this.pulse(now, tension ? 1 : .67);
      this.nextPulse = now + (tension ? .51 : .87 - .18 * unit(t / 6)) + between(-.04, .04);
    }
    if ((tilted || phase === 'hold') && now >= this.nextCreak) {
      const pan = Math.random() < .5 ? -.65 : .65;
      this.latch(now, tilted ? .31 : .13, pan);
      this.hit(now, 530, 307, .018, .48, pan, 'triangle', this.station, .045);
      this.nextCreak = now + (tilted ? between(.34, .57) : between(1.77, 4.25));
    }
    this.passengers(phase, enter, t, lap, top);
    this.listen(now, side, rush);
    const marker = Math.floor((height + 2.08) / 10);
    if (this.marker !== undefined && this.marker !== marker && v > 10) {
      this.pass(now, Math.max(marker, this.marker), v);
    }
    this.marker = marker;
    this.phase = phase;
  }
}
