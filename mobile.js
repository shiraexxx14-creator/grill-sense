// スマホ向けの補助：オフライン対応、画面の自動消灯の防止、「戻る」で復帰したときの再読み込み。
(() => {
  // GitHub Pages で開いたときは、公開元のリポジトリへのリンクを出す
  const owner = location.hostname.match(/^([\w-]+)\.github\.io$/)?.[1];
  if (owner) {
    const repo = location.pathname.split('/')[1] || owner + '.github.io';
    document.getElementById('source-link').href = 'https://github.com/' + owner + '/' + repo;
    document.getElementById('source-row').hidden = false;
  }
  if ('serviceWorker' in navigator && isSecureContext) {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('オフライン対応を利用できません', e));
  }
  let lock = null, asking = false;
  async function keepAwake() {
    const need = !document.hidden && window.YK.S.pieces.some(p => p.run);
    if (!need) { lock?.release(); lock = null; return; }
    if (lock && !lock.released || asking || !navigator.wakeLock) return;
    asking = true;
    try { lock = await navigator.wakeLock.request('screen'); } catch { /* 省電力モードなどでは使えない */ }
    asking = false;
  }
  setInterval(keepAwake, 2000);
  addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  if (!isSecureContext) {
    document.getElementById('cam-status').textContent = 'この接続ではライブカメラを使えません（HTTPSが必要）。「画像・動画を選択」から撮影した写真は判定できます。';
  }
})();
