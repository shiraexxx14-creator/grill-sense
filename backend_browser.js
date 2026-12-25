// AIをブラウザ内（Web Worker）で動かす。前処理と後処理は Colab v3 のセル7と同じ手順。
window.CAM_BACKEND = (() => {
  const SIZE = 320, CONF = 0.35, IOU = 0.45;
  // best.onnx のクラスID順（Overcooked, Undercooked, Well-Cooked）。モデルを替えたら確認する。
  const KEYS = ['over', 'raw', 'done'];
  const cv = document.createElement('canvas');
  cv.width = cv.height = SIZE;
  const ctx = cv.getContext('2d', {willReadFrequently: true});
  const SAMPLE = 'https://raw.githubusercontent.com/TaiweiCiou1102/YakinikuAI/f7bf47c1283e6680f514b7ca9fcd1446355c3e39/' + 'source/test2.jpg';
  let sampleUrl;
  let worker, ready, seq = 0;
  const pending = new Map();

  function call(type, data, transfer = []) {
    return new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, {resolve, reject});
      worker.postMessage({id, type, ...data}, transfer);
    });
  }
  function fail(message) {
    for (const p of pending.values()) p.reject(Error(message));
    pending.clear();
    worker?.terminate();
    worker = ready = null;
  }
  function load(status = () => {}) {
    if (!ready) {
      status('AIを読み込み中…（初回は約20MB。Wi-Fi推奨）');
      worker = new Worker('ai-worker.js');
      worker.onmessage = ({data}) => {
        const p = pending.get(data.id);
        pending.delete(data.id);
        if (p) data.error ? p.reject(Error(data.error)) : p.resolve(data);
      };
      worker.onerror = () => fail('AIを読み込めません。通信環境を確認してください');
      ready = call('load', {size: SIZE}).catch(e => { fail(e.message); throw e; });
    }
    return ready;
  }

  function iou(a, b) {
    const w = Math.min(a.x+a.w, b.x+b.w) - Math.max(a.x, b.x);
    const h = Math.min(a.y+a.h, b.y+b.h) - Math.max(a.y, b.y);
    const inter = Math.max(0, w) * Math.max(0, h);
    return inter / (a.w*a.h + b.w*b.h - inter);
  }
  // 縦横比を保って余白（114）を付ける
  function preprocess(el, w, h) {
    const r = SIZE / Math.max(w, h);
    const rw = Math.max(1, Math.round(w*r)), rh = Math.max(1, Math.round(h*r));
    const left = Math.floor((SIZE-rw)/2), top = Math.floor((SIZE-rh)/2);
    ctx.fillStyle = 'rgb(114,114,114)';
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.drawImage(el, left, top, rw, rh);
    const px = ctx.getImageData(0, 0, SIZE, SIZE).data, n = SIZE*SIZE, input = new Float32Array(3*n);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) input[c*n+i] = px[i*4+c] / 255;
    return {input, rw, rh, left, top};
  }
  function decode(out, dims, {rw, rh, left, top}) {
    if (dims.length !== 3 || dims[0] !== 1 || (dims[1] === 7) === (dims[2] === 7)) throw Error('AIの出力形式が違います');
    const wide = dims[1] === 7, n = wide ? dims[2] : dims[1];
    const at = (r, i) => wide ? out[r*n+i] : out[i*7+r];
    const clip = v => Math.min(1, Math.max(0, v));
    const boxes = [];
    for (let i = 0; i < n; i++) {
      let c = 0;
      for (let k = 1; k < 3; k++) if (at(4+k, i) > at(4+c, i)) c = k;
      const conf = at(4+c, i);
      if (!(conf >= CONF)) continue;
      const cx = at(0, i), cy = at(1, i), bw = at(2, i), bh = at(3, i);
      const x = clip((cx-bw/2-left)/rw), y = clip((cy-bh/2-top)/rh);
      const w = clip((cx+bw/2-left)/rw) - x, h = clip((cy+bh/2-top)/rh) - y;
      if (w > 0 && h > 0) boxes.push({x, y, w, h, conf, key: KEYS[c]});
    }
    boxes.sort((a, b) => b.conf - a.conf);
    const keep = [];
    for (const b of boxes) if (keep.every(k => iou(k, b) <= IOU)) keep.push(b);
    return keep;
  }
  return {
    name: 'ブラウザ内', intervalMs: window.CAM_CONFIG.intervalMs, load,
    async sample() {
      const res = await fetch(SAMPLE);
      if (!res.ok) throw Error('見本画像を取得できません');
      return sampleUrl ||= URL.createObjectURL(await res.blob());
    },
    async infer(el, w, h) {
      await load();
      const p = preprocess(el, w, h);
      const r = await call('run', {input: p.input}, [p.input.buffer]);
      return decode(r.output, r.dims, p);
    }
  };
})();
