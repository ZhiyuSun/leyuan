// A single, independent media element for the iOS mix. Its output never
// goes through Web Audio. Positions are in seconds on the game clock.
import clips from './sounds/toy-compat.json';
const source = './toy-compat.mp3';

export function mediaPosition(f) {
  const {ride, phase, t, top, lap, elapsed, comfort} = f;
  if (phase === 'menu') return ['menu', 0];
  if (ride === 'tower') {
    const key = 'tower' + top;
    const marks = clips[key].phases;
    if (phase === 'return') return [key, marks.lift + t];
    if (phase === 'hold') {
      // Manual holds can outlast the premix. Loop the quiet part after the jet.
      const end = (marks.slip ?? marks.drop) - marks.hold - .35;
      return [key, marks.hold + (t < end ? t : end - 2 + (t - end) % 2)];
    }
    if (phase === 'hang') {
      // The catch lasts 1.25–2.7 s in game. Don't play the release early.
      const end = marks.drop - marks.hang - .35;
      return [key, marks.hang + (t < end ? t : end - 1 + (t - end) % 1)];
    }
    const stage = lap && (phase === 'drop' || phase === 'brake') ? phase + '2' : phase;
    return [key, (marks[stage] ?? 0) + t];
  }
  if (ride === 'wheel' && phase === 'panorama' && f.linger) {
    // The passenger can opt to stay at the summit indefinitely.
    return [ride, 49 + t % 7.6];
  }
  return [ride === 'haunted' && comfort ? 'hauntedMild' : ride, elapsed];
}

export class ToyMedia {
  constructor(onChange) {
    this.changed = onChange;
    this.version = 0;
  }

  get running() {
    return !!this.player && !this.failed &&
      (!!this.pending || (!this.player.paused && !this.player.error));
  }

  init() {
    const el = this.player = document.createElement('audio');
    el.preload = 'auto';
    el.hidden = true;
    document.body.appendChild(el);
    el.setAttribute('playsinline','');
    el.addEventListener('loadedmetadata', () => {
      if (this.key) this.seek();
    });
    el.addEventListener('error', () => this.tryWholeFile());
    el.addEventListener('seeked', () => {
      this.lastPosition = el.currentTime;
      // Some servers ignore Range. The browser may then "seek" to zero
      // and start playing the test bells instead of the selected ride.
      if (!el.seeking && el.currentTime + .5 < this.target) this.tryWholeFile();
    });
    el.addEventListener('playing', this.changed);
    el.addEventListener('pause', this.changed);
    el.src = source;
  }

  // Keep the same native player. Only load the entire local asset when
  // streaming failed, so a regular server can still start on the first tap.
  async tryWholeFile() {
    if (!this.key || this.pending || this.failed) return;
    if (this.localURL) return this.fail();
    const pending = this.pending = new AbortController();
    this.player.pause();
    try {
      const response = await fetch(source, {signal:pending.signal});
      if (response.status !== 200) throw new Error('MP3 unavailable');
      const bytes = await response.arrayBuffer();
      if (this.pending !== pending) return;
      this.pending = null;
      this.localURL = URL.createObjectURL(new Blob([bytes], {type:'audio/mpeg'}));
      this.player.src = this.localURL;
      this.startPlayer();
    } catch {
      if (!pending.signal.aborted) this.fail();
    }
  }

  cancelPending() {
    this.pending?.abort();
    this.pending = null;
  }

  fail() {
    clearInterval(this.watchdog);
    this.cancelPending();
    ++this.version;
    this.failed = true;
    this.player.pause();
    this.changed();
  }

  seek() {
    if (!this.key) return;
    this.advanced = false;
    this.target = clips[this.key].start + this.offset;
    try {
      this.player.currentTime = this.target;
      this.lastPosition = this.player.currentTime;
    } catch {
      // A media element without metadata gets a second chance on load.
      if (this.player.readyState) this.tryWholeFile();
    }
  }

  // Ignore our own seeks. Only the decoder advancing after a seek counts
  // as playback, not a resolved play() promise or a lit speaker button.
  progress() {
    const el = this.player;
    if (!el || el.paused || el.seeking || el.readyState < 2) return;
    if (el.currentTime > this.lastPosition + .015) {
      this.advanced = true;
      this.lastProgress = performance.now();
      this.lastPosition = el.currentTime;
      if (!this.confirmed) {
        this.confirmed = true;
        this.changed();
      }
    }
  }

  // play() must run synchronously in the click handler, even if the network
  // has not returned the audio header yet. Do not await metadata before play.
  play(frame, test = false) {
    if (!this.player) this.init();
    this.failed = false;
    this.confirmed = false;
    const [key, offset] = test ? ['test', 0] : mediaPosition(frame);
    this.key = key;
    this.offset = offset;
    this.finishing = frame.phase === 'finish';
    this.lastProgress = performance.now();
    clearInterval(this.watchdog);
    this.watchdog = setInterval(() => {
      if (document.hidden) return;
      this.progress();
      if (performance.now() - this.lastProgress >= 4500) this.fail();
    }, 250);
    if (!this.pending) this.startPlayer();
  }

  startPlayer() {
    const el = this.player;
    const version = ++this.version;
    if (el.error) el.load();
    this.seek();
    if (this.pending || this.failed) return;
    try {
      el.play()?.catch(() => {
        if (version !== this.version || this.pending) return;
        if (el.error) this.tryWholeFile();
        else this.fail();
      });
    } catch { this.fail(); }
  }

  update(frame, testing) {
    const el = this.player;
    if (!el || !this.key || this.failed) return;
    this.progress();
    const [key, offset] = testing ? ['test', 0] : mediaPosition(frame);
    const changed = key !== this.key;
    const finished = frame.phase === 'finish' && !testing;
    const clip = clips[key];
    this.key = key;
    this.offset = offset;
    if (this.pending || !el.readyState) return;
    const position = el.currentTime - clip.start;
    if (changed || (finished && !this.finishing)) {
      this.seek();
    } else if (testing || finished || key === 'menu') {
      if (position >= clip.duration - .06) {
        if (key === 'menu') this.seek();
        else this.stop();
      }
    } else if (this.advanced && !el.seeking && (Math.abs(position - offset) > .28 || position >= clip.duration - .07)) {
      this.seek();
    }
    this.finishing = finished;
  }

  stop() {
    clearInterval(this.watchdog);
    this.cancelPending();
    ++this.version;
    this.key = null;
    this.player?.pause();
  }

  close() {
    this.stop();
    if (!this.player) return;
    this.player.removeAttribute('src');
    this.player.load();
    this.player.remove();
    this.player = null;
    if (this.localURL) URL.revokeObjectURL(this.localURL);
  }
}
