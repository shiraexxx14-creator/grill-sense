// 肉の種類と部位は人が選択。AIの3クラスはすべての肉に共通の表面ラベル。
window.MEAT_TYPES = {beef:'牛肉', pork:'豚肉', chicken:'鶏肉', lamb:'羊肉', other:'その他'};
window.PARTS = [];
function addCuts(group, items) {
  for (const [id,name] of items) window.PARTS.push({group,id,name});
  window.PARTS.push({group,id:group+'_custom',name:'自由入力',custom:true});
}
addCuts('beef', [
  ['kalbi','カルビ'],['loin','ロース'],['skirt','ハラミ'],['tan','タン'],['round','もも'],
  ['sirloin','サーロイン'],['fillet','ヒレ'],['rib','肩ロース'],['bmince','ひき肉'],
  ['shima','シマチョウ'],['maru','マルチョウ'],['mino','ミノ'],['hatsu','ハツ'],['giara','ギアラ'],['liver','レバー']
]);
addCuts('pork', [
  ['belly','バラ'],['ploin','ロース'],['pshoulder','肩ロース'],['pfillet','ヒレ'],['pleg','もも'],
  ['neck','トントロ'],['pmince','ひき肉'],['shiro','シロ'],['pliver','レバー']
]);
addCuts('chicken', [
  ['thigh','もも'],['breast','むね'],['tender','ささみ'],['wing','手羽先'],['drum','手羽元'],
  ['skin','皮'],['chneck','せせり'],['chmince','ひき肉'],['sunagimo','砂肝'],['chliver','レバー']
]);
addCuts('lamb', [
  ['lshoulder','肩ロース'],['lleg','もも'],['lloin','ロース'],['chop','ラムチョップ'],['lmince','ひき肉']
]);
addCuts('other', [
  ['duck','鴨肉'],['turkey','七面鳥'],['deer','鹿肉'],['boar','猪肉'],['mix','合いびき肉'],['sausage','ソーセージ']
]);
window.HEATS=[['炭火・強',300],['炭火・中',250],['炭火・弱',200],['ガス',240],['鉄板',220]];
// 旧版にあった仮の実験条件だけ保持。利用者が明示的にボタンで呼び出したときのみ反映。
// 単位は秒とmm。安全な加熱を保証する数値ではありません。
window.OLD_REFERENCE={
  tan:[72,3], shima:[360,12], maru:[420,20], mino:[150,5], hatsu:[150,7],
  giara:[270,8], liver:[210,8], shiro:[300,10], pliver:[270,8], sunagimo:[240,6]
};
window.CAM_CONFIG={voteFrames:6,intervalMs:1000,classes:[]};
