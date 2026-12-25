// スマホ版。画像は端末の外に送らない。実際のタイマーとつなぐのはライブカメラだけ。
(() => {
  const $ = id => document.getElementById(id);
  const video = $('cam-video'), img = $('cam-img'), ov = $('cam-ov');
  const startBtn = $('cam-start'), stopBtn = $('cam-stop'), file = $('cam-file');
  const B = window.CAM_BACKEND, C = window.CAM_CONFIG;
  const labels = { raw: '生焼けに見える', done: '焼き色あり', over: '焼きすぎに見える' };
  const colors = { raw: '#5aa9ff', done: '#ffc548', over: '#ff6856' };
  const ttl = 4000, interval = B.intervalMs || 1000;
  const pieces = () => window.YK.S.pieces;
  const update = () => window.YK.onCamera();
  const status = msg => { $('cam-status').textContent = msg; };
  const events = new AbortController();
  const on = (el, name, fn) => el.addEventListener(name, fn, {signal: events.signal});
  const votes = new Map();
  let current = null;

  // 入力を切り替えたら古い応答を捨てる。推論の実行自体は中断できない。
  function wait(s, request, limit = 15000) {
    return new Promise((resolve, reject) => {
      const signal = s.controller.signal;
      const timer = setTimeout(() => finish(reject, Error('応答がタイムアウトしました')), limit);
      const cancel = () => finish(reject, Error('停止しました'));
      function finish(fn, value) {
        clearTimeout(timer);
        signal.removeEventListener('abort', cancel);
        fn(value);
      }
      signal.addEventListener('abort', cancel);
      Promise.resolve(request).then(v => finish(resolve, v), err => finish(reject, err));
    });
  }

  function resetLinks() {
    votes.clear();
    for (const pc of pieces()) pc.link = null;
  }
  function forget(id) {
    votes.delete(id);
    const pc = pieces().find(p => p.id === id);
    if (pc) pc.link = null;
    if (current) {
      for (const d of current.boxes) if (d.piece?.id === id) d.piece = null;
      draw();
    }
  }
  function stop(message = 'カメラを停止しました。') {
    const s = current;
    current = null;
    if (s) {
      clearTimeout(s.next);
      clearTimeout(s.expiry);
      s.controller.abort();
      s.stream?.getTracks().forEach(t => t.stop());
      video.pause();
      video.srcObject = null;
      video.removeAttribute('src');
      video.load();
      img.removeAttribute('src');
      if (s.url) URL.revokeObjectURL(s.url);
    }
    resetLinks();
    video.hidden = img.hidden = ov.hidden = true;
    $('cam-empty').hidden = false;
    ov.width = 0;
    stopBtn.disabled = true;
    startBtn.disabled = false;
    status(message);
    update();
  }

  // 座標は表示領域内に収める。未知のクラスや不正な数値は判定に使わない。
  function box(d) {
    if (!Object.hasOwn(labels, d.key) || ![d.x,d.y,d.w,d.h,d.conf].every(Number.isFinite)
        || d.conf < 0 || d.conf > 1) throw Error('AIの出力形式を確認してください');
    const x = Math.max(0, d.x), y = Math.max(0, d.y);
    const w = Math.min(1, d.x + d.w) - x, h = Math.min(1, d.y + d.h) - y;
    if (w <= 0 || h <= 0) return null;
    return {x, y, w, h, cx: x+w/2, cy: y+h/2, key: d.key, conf: d.conf};
  }
  function record(pc, d) {
    d.piece = pc;
    pc.link = {cx: d.cx, cy: d.cy, w: d.w, h: d.h};
    const v = votes.get(pc.id) || [];
    if (v.length && v[0].key !== d.key) v.length = 0;
    v.push({key: d.key, conf: d.conf});
    votes.set(pc.id, v.slice(-Math.max(2, C.voteFrames || 6)));
  }
  function plausible(a, b) {
    const distance = Math.hypot(a.cx - b.cx, a.cy - b.cy);
    const ratio = (a.w * a.h) / (b.w * b.h);
    return distance < Math.min(.15, .5 * Math.hypot(a.w, a.h)) && ratio > .4 && ratio < 2.5;
  }
  // 登録順に奪い合わないよう、枠と肉が互いに一意に対応するときだけ追跡。
  function track(s) {
    const links = pieces().filter(p => p.link).map(pc => ({
      pc, candidates: s.boxes.filter(d => plausible(pc.link, d))
    }));
    let lost = false;
    for (const {pc, candidates} of links) {
      const d = candidates[0];
      if (candidates.length === 1 && links.filter(l => l.candidates.includes(d)).length === 1) {
        record(pc, d);
      } else {
        votes.delete(pc.id);
        pc.link = null;
        lost = true;
      }
    }
    return lost;
  }

  function state(pc) {
    const unknown = (why, n=0) => ({key:null, label:'', conf:0, n, why});
    const s = current;
    if (!s) return unknown('カメラ未起動');
    if (!s.live) return unknown('見本・ファイルはデモ専用');
    if (!pc.link) return unknown('枠と未接続');
    if (performance.now() - s.at >= ttl) return unknown('映像の更新待ち');
    const v = votes.get(pc.id) || [];
    if (v.length < 2) return unknown('同じ判定が2回続くまで待機', v.length);
    const key = v[0].key, conf = v.reduce((sum, r) => sum + r.conf, 0) / v.length;
    return {key, label: labels[key], conf, n:v.length, why:''};
  }

  // 最小高さのある外枠ではなく、映像そのものにキャンバスを合わせる。
  function draw() {
    const s = current;
    if (!s || s.el.hidden) return;
    const el = s.el, {width:w, height:h} = el.getBoundingClientRect();
    if (!w || !h) return;
    Object.assign(ov.style, {left:el.offsetLeft+'px', top:el.offsetTop+'px',
      width:w+'px', height:h+'px', right:'auto', bottom:'auto'});
    const scale = Math.min(2, window.devicePixelRatio || 1);
    ov.width = Math.round(w*scale);
    ov.height = Math.round(h*scale);
    const g = ov.getContext('2d');
    g.scale(scale, scale);
    g.font = 'bold 13px sans-serif';
    for (const d of s.boxes) {
      const x = d.x*w, y = d.y*h;
      g.strokeStyle = g.fillStyle = colors[d.key];
      g.setLineDash(d.piece ? [] : [6,4]);
      g.lineWidth = d.piece && d.piece.id === window.YK.S.sel ? 5 : 3;
      g.strokeRect(x, y, d.w*w, d.h*h);
      const part = d.piece ? window.YK.name(d.piece) : '';
      const text = (part ? part+' ' : '') + labels[d.key] + ' ' + Math.round(d.conf*100)+'%';
      const tw = Math.min(w, g.measureText(text).width+10);
      const tx = Math.min(x, w-tw), ty = Math.max(0, y-22);
      g.fillRect(tx, ty, tw, 22);
      g.fillStyle = '#130c08';
      g.fillText(text, tx+5, ty+16, Math.max(1, tw-10));
    }
  }

  function failure(s, e) {
    if (s === current) stop('停止しました。' + (e?.message || e) + '。再度起動してください。');
  }
  async function infer(s) {
    if (current !== s) return;
    try {
      const el = s.el, at = performance.now();
      const w = el.videoWidth || el.naturalWidth, h = el.videoHeight || el.naturalHeight;
      if (!w || !h) throw Error('映像のサイズを取得できません');
      // 停止した動画の同一フレームを複数票にしない。
      if (el === video && video.currentTime === s.lastFrame) {
        s.next = setTimeout(() => infer(s), interval);
        return;
      }
      s.lastFrame = video.currentTime;
      const result = await wait(s, B.infer(el, w, h), el === img ? 15000 : ttl);
      if (current !== s) return;
      const now = performance.now();
      if (el === video && now - at >= ttl) throw Error('新しい結果を取得できません');
      // ブラウザがタイマー処理を遅らせた場合も、期限切れの票を引き継がない。
      if (s.live && now - s.at >= ttl) resetLinks();
      s.boxes = result.map(box).filter(Boolean);
      s.at = at;
      const lost = s.live && track(s);
      draw();
      status((s.live ? 'ライブ・端末内で判定中' : el === video ? 'デモ動画・端末内で判定中' : 'デモ専用（タイマー連携なし）') + ' ・ ' + s.boxes.length +
        '個検出 ・ ' + Math.round(performance.now()-at) + 'ms' +
        (lost ? ' ・ 追跡を解除しました。枠を選び直してください。' : ''));
      update();
      if (el === img) return; // 静止画は一度だけ判定する。
      clearTimeout(s.expiry);
      s.expiry = setTimeout(() => {
        if (current !== s) return;
        resetLinks();
        s.boxes = [];
        draw();
        status('映像の更新待ち。古い判定を消去しました。');
        update();
      }, Math.max(0, ttl-(performance.now()-at)));
      s.next = setTimeout(() => infer(s), Math.max(0, interval-(performance.now()-at)));
    } catch (e) { failure(s,e); }
  }

  async function open(mode, input) {
    stop('AIと映像の準備中…');
    const el = mode === 'live' || mode === 'video' ? video : img;
    const s = current = {live:mode === 'live', el, controller:new AbortController(), boxes:[], at:-Infinity};
    stopBtn.disabled = false;
    startBtn.disabled = s.live;
    try {
      await wait(s, B.load(status), 180000); // 初回はAIの読み込みがある
      if (current !== s) return;
      if (s.live) {
        if (!navigator.mediaDevices?.getUserMedia) throw Error('カメラを利用できません');
        const request = navigator.mediaDevices.getUserMedia({
          video:{facingMode:'environment', width:{ideal:1280}}, audio:false
        }).then(stream => {
          // 許可待ちに停止された場合も、後から届いた映像を解放。
          if (current !== s) stream.getTracks().forEach(t => t.stop());
          else s.stream = stream;
        });
        await wait(s, request, 60000);
        if (current !== s) return;
        for (const t of s.stream.getTracks()) {
          t.addEventListener('ended', () => failure(s, Error('カメラが切断されました')),
            {signal:s.controller.signal});
        }
        video.srcObject = s.stream;
      } else {
        const url = input ? (s.url = URL.createObjectURL(input)) : await wait(s, B.sample());
        if (current !== s) return;
        el.src = url;
      }
      if (el === video) video.loop = !s.live;
      await wait(s, el === video ? video.play() : img.decode());
      if (current !== s) return;
      $('cam-empty').hidden = true;
      el.hidden = ov.hidden = false;
      ov.style.cursor = s.live ? 'crosshair' : 'default';
      infer(s);
    } catch (e) { failure(s,e); }
  }

  on(ov, 'click', e => {
    const s = current;
    if (!s?.live) return;
    if (performance.now()-s.at >= ttl) return status('新しい映像を待ってください。');
    const pc = pieces().find(p => p.id === window.YK.S.sel);
    if (!pc) return status('先に「網の上」で肉を選択してください。');
    const r = ov.getBoundingClientRect(), x = (e.clientX-r.left)/r.width, y = (e.clientY-r.top)/r.height;
    const hit = s.boxes.filter(d => x>=d.x && x<=d.x+d.w && y>=d.y && y<=d.y+d.h);
    if (hit.length !== 1) return status('枠が1つだけある場所を選んでください。');
    const d = hit[0];
    if (d.piece === pc) return; // 同じ枠を再クリックしても票は増やさない。
    if (d.piece) return status('別の肉が接続中です。先に接続を外してください。');
    forget(pc.id);
    record(pc, d);
    draw();
    status('枠と接続しました。次の映像で再確認します。');
    update();
  });

  on(startBtn, 'click', () => open('live'));
  on(stopBtn, 'click', () => stop());
  on($('cam-sample'), 'click', () => open('sample'));
  on(file, 'change', () => {
    const input = file.files[0];
    file.value = '';
    if (input) open(input.type.startsWith('video/') ? 'video' : 'image', input);
  });
  on(window, 'resize', draw);
  on(document, 'visibilitychange', () => {
    if (document.hidden && current?.el===video) stop('画面が非表示になったためカメラを停止しました。');
  });
  const observer = window.ResizeObserver ? new ResizeObserver(draw) : null;
  observer?.observe(video);
  observer?.observe(img);
  function destroy() {
    events.abort();
    observer?.disconnect();
    stop();
  }
  on(window, 'pagehide', destroy);
  stopBtn.disabled = true;
  resetLinks();
  window.CAM = {state, forget, stop, destroy};
})();
