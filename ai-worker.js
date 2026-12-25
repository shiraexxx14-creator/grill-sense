// 画面が固まらないよう、AIの計算は別スレッドで行う。
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
// モデルはこのサイトに置かず、作者の公開元（固定した版）から読み込む。
const MODEL = 'https://raw.githubusercontent.com/TaiweiCiou1102/YakinikuAI/f7bf47c1283e6680f514b7ca9fcd1446355c3e39/' + 'best.onnx';
const MODEL_SHA = '719194968954cf5f41eec4436c77d24d355821c2da800a61c4e067ab9c45d678';
let session, size;

async function load(s) {
  importScripts(ORT + 'ort.wasm.min.js');
  ort.env.wasm.wasmPaths = ORT;
  ort.env.wasm.numThreads = 1; // 特別なサーバー設定なしで動かす
  const res = await fetch(MODEL);
  if (!res.ok) throw Error('AIモデルを取得できません（' + res.status + '）');
  const data = await res.arrayBuffer();
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map(b => b.toString(16).padStart(2, '0')).join('');
  if (hash !== MODEL_SHA) throw Error('AIモデルの内容が確認済みのものと違います');
  size = s;
  session = await ort.InferenceSession.create(data, {executionProviders: ['wasm']});
  await run(new Float32Array(3*size*size)); // 初回の遅れをここで済ませる
}
async function run(input) {
  const out = await session.run({[session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, size, size])});
  const t = out[session.outputNames[0]];
  return {output: t.data, dims: [...t.dims]};
}
onmessage = async ({data}) => {
  try {
    const r = data.type === 'load' ? await load(data.size) : await run(data.input);
    postMessage({id: data.id, ...r});
  } catch (e) {
    postMessage({id: data.id, error: e?.message || String(e)});
  }
};
