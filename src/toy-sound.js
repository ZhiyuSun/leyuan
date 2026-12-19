import {ToyMedia} from './toy-media.js';

// The Toy SDK player controls belong to the host video. Never change the
// host's mute preference, media volume or playback state to enable the game.
export function connectToySound(audio, {read, save, icon, notice, frame}) {
  const $ = selector => document.querySelector(selector);
  const speaker = $('#sound');
  const check = document.createElement('button');
  check.id = 'soundCheck';
  check.className = 'corner left';
  check.innerHTML = '<svg><use href="#phones"/></svg><span></span>';
  check.setAttribute('aria-haspopup','dialog');
  $('#menu .corner.left').replaceWith(check);
  const dialog = document.createElement('dialog');
  dialog.id = 'audioPanel';
  dialog.setAttribute('aria-labelledby','soundTitle');
  dialog.innerHTML = `
    <h2 id="soundTitle">声音测试</h2>
    <p id="audioFeedback" role="status"></p>
    <div class="audioModes">
      <button id="modeLive">实时音效</button>
      <button id="modeMedia">兼容音效</button>
    </div>
    <p class="soundHelp">听不到两声铃响？试试另一种音效，或检查媒体音量和耳机连接。</p>
    <button id="acceptSound" class="gold">返回乐园</button>
    <button id="retestSound" class="link">再听一次</button>`;
  $('#app').append(dialog);
  const feedback = $('#audioFeedback');
  const media = new ToyMedia(refresh);
  const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let muted = read('silent',false);
  let compat = read('toyMedia', apple);
  let savedType, timer, observed, closed = false, failed = false, attempted = false;
  let lastPaused = false;

  function requestPlayback() {
    if (!apple) return;
    try {
      const session = navigator.audioSession;
      if (session && session.type !== 'playback') {
        savedType = session.type;
        session.type = 'playback';
      }
    } catch { /* Some WKWebViews have no writable audioSession. */ }
  }
  function releasePlayback() {
    if (savedType === undefined) return;
    try {
      if (navigator.audioSession?.type === 'playback') navigator.audioSession.type = savedType;
    } catch { /* The session may have ended already. */ }
    savedType = undefined;
  }
  function running() {
    return compat ? media.running : !failed && audio.ctx?.state === 'running';
  }
  function refresh() {
    if (closed) return;
    const playing = !muted && running();
    const loading = playing && compat && !media.confirmed;
    const active = playing && !loading;
    const blocked = !muted && attempted && !playing && (!compat || media.failed || !!media.key);
    speaker.dataset.audio = muted ? 'muted' : loading ? 'loading' : active ? 'on' : blocked ? 'retry' : 'idle';
    icon('#sound', active ? 'sound-on' : 'sound-off', active ? '关闭声音' :
      loading ? '正在加载音效，点击静音' : blocked ? '重试声音' : '开启声音');
    check.querySelector('span').textContent = muted ? '开启并试听' : '试听音效';
    $('#modeLive').setAttribute('aria-pressed',!compat);
    $('#modeMedia').setAttribute('aria-pressed',compat);
    if (!dialog.open) {
      if (compat && !muted && media.failed && !lastPaused && !document.hidden) {
        notice('兼容音效未能播放。点喇叭重试，或回乐园切换实时音效。');
      }
      return;
    }
    if (compat) {
      feedback.textContent = media.failed ? '媒体加载失败，请重试或选择实时音效。' :
        media.confirmed ? '兼容音效 · 预混录音' : '正在加载兼容音效…';
    } else {
      feedback.textContent = failed ? '实时音效未启动，请切换到兼容音效。' :
        active ? '实时音效 · 立体声' : '正在启动实时音效…';
    }
  }
  function stateChanged() {
    if (observed?.state === 'running') failed = false;
    refresh();
  }
  function playLive(test) {
    const ok = audio.unlock();
    const ctx = audio.ctx;
    if (ctx !== observed) {
      observed?.removeEventListener('statechange',stateChanged);
      observed = ctx;
      observed?.addEventListener('statechange',stateChanged);
    }
    failed = !ok;
    if (ok && test) {
      const t = ctx.currentTime + .025;
      audio.bell(t, 659.25, .11, -.16);
      audio.bell(t + .32, 987.77, .095, .16);
    }
    const start = ctx?.currentTime;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (closed || muted || compat || lastPaused || document.hidden) return;
      if (!ctx || ctx.state !== 'running' || ctx.currentTime <= start) {
        failed = true;
        refresh();
        if (!dialog.open) notice('声音未启动。点喇叭重试，或回乐园试听兼容音效。');
      }
    }, 900);
  }
  function unlock(test = false) {
    if (closed || muted || document.hidden) return;
    requestPlayback();
    attempted = true;
    if (compat) {
      // Preserve the user gesture. Start native media *before* doing any
      // work with Web Audio. Missing, rejected or stuck contexts are fine.
      media.play(frame(), test);
      if (!audio.ctx || audio.ctx.state !== 'running') audio.unlock();
    } else if (test || !running() || !observed) {
      playLive(test);
    }
    refresh();
  }
  function setMuted(value) {
    muted = value;
    save('silent',value);
    audio.setEnabled(!muted);
    if (muted) {
      clearTimeout(timer);
      media.stop();
      releasePlayback();
    }
    refresh();
  }
  function audition(useMedia) {
    if (closed) return;
    clearTimeout(timer);
    media.stop();
    audio.setEnabled(false);
    compat = useMedia;
    audio.interactionsOnly = compat;
    setMuted(false);
    unlock(true);
  }
  check.onclick = () => {
    dialog.showModal();
    audition(compat);
  };
  $('#modeLive').onclick = () => audition(false);
  $('#modeMedia').onclick = () => audition(true);
  $('#retestSound').onclick = () => audition(compat);
  function done() {
    if (!dialog.open) return;
    dialog.close();
    save('toyMedia',compat);
    if (compat && !muted) unlock();
    refresh();
  }
  $('#acceptSound').onclick = done;
  dialog.oncancel = e => { e.preventDefault(); done(); };
  dialog.addEventListener('keydown', e => e.stopPropagation());
  check.addEventListener('keydown', e => e.stopPropagation());
  speaker.addEventListener('keydown', e => e.stopPropagation());
  speaker.onclick = () => {
    // The first tap or a retry must not first unlock in a global listener
    // and then immediately mute in this handler.
    if (!muted && running()) return setMuted(true);
    setMuted(false);
    unlock();
    audio.cue('tap');
  };
  const gesture = e => {
    if (closed || muted || running() || dialog.open || $('#panel').open) return;
    if (e.target.closest?.('#sound,#soundCheck,#start,#help,#pause,#screen')) return;
    unlock();
  };
  // On touch screens the activation arrives at the end of a tap. Different
  // embedded browsers deliver touchend, pointerup and click in different orders.
  for (const type of ['pointerup','touchend','click']) {
    document.addEventListener(type,gesture,{passive:true,capture:true});
  }
  function hide() {
    if (!document.hidden) return;
    media.stop();
    releasePlayback();
  }
  document.addEventListener('visibilitychange',hide);
  audio.interactionsOnly = compat;
  audio.setEnabled(!muted);
  refresh();

  return {
    unlock,
    update(f) {
      if (closed) return;
      if (f.paused !== lastPaused) {
        lastPaused = f.paused;
        if (lastPaused) {
          media.stop();
          releasePlayback();
        }
      }
      if (compat && !muted && !f.paused) media.update(f,dialog.open);
      audio.update(f);
    },
    close() {
      closed = true;
      clearTimeout(timer);
      observed?.removeEventListener('statechange',stateChanged);
      for (const type of ['pointerup','touchend','click']) document.removeEventListener(type,gesture,true);
      document.removeEventListener('visibilitychange',hide);
      media.close();
      releasePlayback();
    }
  };
}
