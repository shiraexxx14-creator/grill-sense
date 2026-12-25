// 種類と部位は手動。時間の合図・表面の推定・実測値を分けて管理する。
(() => {
'use strict';
const $ = id => document.getElementById(id);
const P = id => window.PARTS.find(p => p.id === id);
const TYPES=window.MEAT_TYPES;
const modes={clock:'経過のみ', fixed:'時間を指定', scaled:'厚さ・温度で補正'};
const cut = p => P(p.part).custom ? p.custom : P(p.part).name;
const meat = p => TYPES[P(p.part).group];
const name = p => '#'+p.id+' '+meat(p)+'・'+cut(p);
const fmt = sec => { const t=Math.round(Math.max(0,sec)); return Math.floor(t/60)+':'+String(t%60).padStart(2,'0'); };
const current=()=>S.pieces.find(p=>p.id===S.sel);
const camera=pc=>window.CAM?.state(pc)||{key:null,why:'未接続'};
const valid=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi;
const flavors=[...$('flavor').options].map(o=>o.value);
const KEY='yakiniku-v3-meat-timers';
const logs=[];
const S={sel:null,next:1,pieces:[],form:{group:'beef',part:'kalbi',th:5,temp:250,mode:'clock',snd:false}};
const f=S.form;
function seconds(p) {
  if (p.mode==='clock') return null;
  if (p.mode==='fixed') return p.target;
  return p.target * 190 / Math.max(p.temp-60,40) * Math.pow(p.th/p.refTh,1.5);
}
function message(t) { $('persist').hidden=false; $('persist').textContent=t; }

// 復元後は一時停止する。個別の設定を保存し、ライブ映像の枠と過去の判定は引き継がない。
const fields=['id','part','custom','th','temp','elapsed','prog','flips','lastFlip','target','refTh','mid','mode','flavor'];
try {
  const data=JSON.parse(localStorage.getItem(KEY)||'[]');
  if (Array.isArray(data)) for (const row of data) {
    if (!row || !P(row.part) || !Object.hasOwn(modes,row.mode) || !flavors.includes(row.flavor)) continue;
    if (!valid(row.id,1,1e8) || S.pieces.some(p=>p.id===row.id) || !valid(row.th,1,80)
        || !valid(row.temp,150,320) || !valid(row.refTh,1,80) || !valid(row.flips,0,1e6)
        || !valid(row.target,row.mode==='clock'?0:1,10859) || typeof row.mid!=='boolean'
        || typeof row.custom!=='string' || row.custom.length>30 || (P(row.part).custom&&!row.custom.trim())
        || ![row.prog,row.elapsed,row.lastFlip].every(v=>Number.isFinite(v)&&v>=0)) continue;
    const p=Object.fromEntries(fields.map(k=>[k,row[k]]));
    S.pieces.push({...p,last:performance.now(),run:false,link:null});
    S.next=Math.max(S.next,p.id+1);
  }
  if (S.pieces.length) {
    S.sel=S.pieces[0].id;
    message('前回のタイマーを停止状態で復元しました。画面を閉じていた時間は加算していません。');
  }
} catch { message('前のタイマーを復元できませんでした。'); }
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S.pieces,fields)); }
  catch { message('ブラウザ保存を利用できません。この画面を閉じるとタイマーが消えます。'); }
}
// ---- 音
let ac;
function beep(f, n) { if (!S.form.snd) return; try { ac = ac || new AudioContext(); for (let i = 0; i < n; i++) { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * .22; o.frequency.value = f; g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.001, t + .18); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .2); } } catch (e) {} }

function updateTime(p,delta) {
  p.elapsed=Math.max(0,p.elapsed+delta);
  const total=seconds(p);
  if (!total || p.elapsed===0) p.prog=0;
  else if (p.mode==='fixed') p.prog=p.elapsed/total;
  else p.prog=Math.max(0,p.prog+delta/total);
}
function advance(p, now=performance.now()) {
  const dt=Math.max(0,(now-p.last)/1000);
  p.last=now;
  if (!p.run) return;
  const old=p.prog;
  updateTime(p,dt);
  if (old<1 && p.prog>=1) beep(1175,3);
  else if (p.mid && old<.5 && p.prog>=.5) beep(880,2);
}
function stage(p) {
  const total=seconds(p);
  if (total===null) return {title:'計測中',caption:p.flips?'向きを変えてから':'裏返した回数',
    text:p.flips?fmt(p.elapsed-p.lastFlip):'0 回',cue:'確認の時刻は設定されていません。'};
  const due=p.prog>=1, middle=p.mid&&p.prog>=.5&&p.prog<1;
  return {title:due?'確認の時刻です':middle?'中間点を過ぎました':'計測中',caption:due?'合図から':'合図まで',
          text:fmt(Math.abs(1-p.prog)*total),cue:due?'中心温度を測り、加熱状態を確認してください。':
          (p.mode==='scaled'?'入力した基準時間を厚さと網温度で補正しています。':'設定した時間でお知らせします。')};
}
function refresh() {
  const p=current();
  $('count').textContent=S.pieces.length+'件';
  $('list').replaceChildren();
  for (const pc of S.pieces) {
    const b=document.createElement('button');
    b.className='chip'; b.dataset.id=pc.id; b.setAttribute('aria-pressed',pc===p);
    b.append(name(pc));
    const small=document.createElement('small'); small.id='chip-'+pc.id;
    b.append(small); $('list').append(b);
  }
  $('detail').hidden=!p; $('empty').hidden=!!p;
  $('record').disabled=!p; $('core').value='';
  $('log-name').textContent=p?name(p):'肉を選択';
  if (p) {
    $('d-name').textContent=name(p);
    $('d-temp').value=p.temp;
    $('d-tip').textContent=modes[p.mode]+(p.flavor==='未指定'?'':' ・ 味付け '+p.flavor)
      +(p.mid?' ・ 中間通知あり':'')+(p.mode==='scaled'?' ・ 250℃／'+p.refTh+'mmで '+fmt(p.target):'');
    $('d-bar').hidden=p.mode==='clock';
    $('d-marks').innerHTML=p.mid?'<u style="left:50%"></u>':'';
  }
  paint();
}
function paint() {
  for (const p of S.pieces) {
    const state=stage(p);
    const label=p.run?state.title:'一時停止';
    $('chip-'+p.id).textContent=fmt(p.elapsed)+' '+label+(p.link?' ・映像':'');
    if (p.id!==S.sel) continue;
    const cam=camera(p);
    if ($('d-big').textContent!==label) $('d-big').textContent=label;
    $('d-big').className=p.prog>=1?'attention':'';
    $('d-cue').textContent=p.run||p.prog>=1?state.cue:'「再開」で計測を続けます。';
    $('d-meta').textContent=p.th+' mm'+(p.mode==='clock'?'':' ｜ '+Math.floor(p.prog*100)+'%');
    $('d-fill').style.width=Math.min(p.prog*100,100)+'%';
    $('d-el').textContent=fmt(p.elapsed);
    $('d-nl').textContent=state.caption; $('d-nx').textContent=state.text;
    $('d-c').textContent=cam.key?cam.label+' ・ 平均スコア '+Math.round(cam.conf*100)+'%（'+cam.n+'回）':cam.why;
    $('d-c').className=cam.key||'';
    $('d-flip').textContent=(p.part==='maru'?'転がした':'裏返した')+'（'+p.flips+'回）';
    $('d-run').textContent=p.run?'一時停止':'再開';
    $('d-to').textContent=p.temp+' ℃'+(p.mode==='scaled'?'':'（記録用）');
    $('d-unlink').hidden=!p.link;
  }
}

// 入力中の選択は、すでに登録した肉には反映しない。
function setup() {
  const timed=f.mode!=='clock', scaled=f.mode==='scaled';
  return {part:f.part,custom:P(f.part).custom?$('custom').value.trim():'',th:f.th,temp:f.temp,
    mode:f.mode,flavor:$('flavor').value,mid:timed&&$('mid-reminder').checked,
    target:timed?60*Number($('t-min').value)+Number($('t-sec').value):0,
    refTh:scaled?Number($('ref-th').value):f.th};
}
function form() {
  const p=setup(), total=seconds(p), timed=f.mode!=='clock';
  $('custom-row').hidden=!P(f.part).custom;
  $('o-th').textContent=f.th+' mm'; $('o-temp').textContent=f.temp+' ℃';
  $('f-temp').value=f.temp; $('f-th').value=f.th;
  $('notify-opts').hidden=!timed;
  $('ref-th-row').hidden=f.mode!=='scaled';
  $('old-ref').hidden=f.mode!=='scaled'||!window.OLD_REFERENCE[f.part];
  $('target-title').textContent=f.mode==='scaled'?'網250℃での基準時間':'開始から合図まで';
  $('mode-hint').textContent=({clock:'経過時間のみを計ります。厚さと網の温度は記録用です。',
    fixed:'入力した時間で確認の合図を出します。厚さと網の温度は記録用です。',
    scaled:'実験用です。自分で測った基準時間・厚さを入力してください。補正式は未検証です。'})[f.mode];
  const hint=!timed?'経過のみ':(Number.isFinite(total)&&total>=1?'合図 '+fmt(total):'時間を入力');
  $('o-req').textContent=meat(p)+'・'+(cut(p)||'自由入力')+' ｜ '+hint;
  for (const [id,key] of [['types','group'],['parts','part'],['heats','temp'],['modes','mode']])
    for (const b of $(id).children) b.setAttribute('aria-pressed',b.dataset[key]===String(f[key]));
}
function resetTarget() {
  $('t-min').value=$('t-sec').value=0;
  $('ref-th').value=f.th;
  $('mid-reminder').checked=false;
  $('t-sec').setCustomValidity('');
}
function choices(id, entries, key) {
  $(id).replaceChildren();
  for (const [title,value] of entries) {
    const b=document.createElement('button');
    b.textContent=title; b.dataset[key]=value;
    b.onclick=()=>{
      if (f[key]===value) return;
      f[key]=value;
      if (key==='group') {
        f.part=window.PARTS.find(p=>p.group===value).id;
        drawParts();
      }
      if (key==='group'||key==='part') {
        $('custom').value=''; $('custom').setCustomValidity('');
        resetTarget(); f.mode='clock'; $('flavor').value='未指定';
      }
      if (key==='mode') resetTarget();
      form();
    };
    $(id).append(b);
  }
}
function drawParts() { choices('parts',window.PARTS.filter(p=>p.group===f.group).map(p=>[p.name,p.id]),'part'); }
choices('types',Object.entries(TYPES).map(([k,v])=>[v,k]),'group');
choices('modes',Object.entries(modes).map(([k,v])=>[v,k]),'mode');
drawParts(); choices('heats',window.HEATS,'temp');
$('f-th').oninput=e=>{f.th=+e.target.value;form();};
$('f-temp').oninput=e=>{f.temp=+e.target.value;form();};
for (const id of ['t-min','t-sec','ref-th','custom']) $(id).oninput=()=>{
  $('custom').setCustomValidity(''); $('t-sec').setCustomValidity(''); form();
};
$('old-ref').onclick=()=>{
  const [t,th]=window.OLD_REFERENCE[f.part];
  $('t-min').value=Math.floor(t/60); $('t-sec').value=t%60; $('ref-th').value=th;
  $('t-sec').setCustomValidity(''); form();
};
$('f-snd').onchange=e=>{
  f.snd=e.target.checked;
  if (f.snd) try { ac=ac||new AudioContext(); ac.resume(); } catch {}
};
$('f-add').onclick=()=>{
  const m=$('f-min'),s=$('f-sec'), input=setup();
  if (P(f.part).custom) {
    $('custom').setCustomValidity(input.custom?'':'部位や品名を入力してください。');
    if (!$('custom').reportValidity()) return;
  }
  if (f.mode!=='clock') {
    $('t-sec').setCustomValidity(input.target>0?'':'合図までの時間を入力してください。');
    if (!$('t-min').reportValidity()||!$('t-sec').reportValidity()) return;
    if (f.mode==='scaled'&&!$('ref-th').reportValidity()) return;
    const t=seconds(input);
    if (!Number.isFinite(t)||t<1||t>86400) {
      $('t-sec').setCustomValidity('補正後の時間が1秒〜24時間の範囲になるように設定してください。');
      $('t-sec').reportValidity(); return;
    }
  }
  if (!m.reportValidity()||!s.reportValidity()) return;
  const p={...input,id:S.next++,elapsed:0,prog:0,flips:0,lastFlip:0,run:true,link:null,last:performance.now()};
  updateTime(p,60*Number(m.value)+Number(s.value));
  S.pieces.push(p); S.sel=p.id; m.value=s.value=0;
  refresh();save();$('detail').scrollIntoView({block:'nearest'});
};
$('list').onclick=e=>{
  const b=e.target.closest('[data-id]');
  if (b) {S.sel=Number(b.dataset.id);refresh();}
};
$('d-temp').oninput=e=>{
  const p=current(); if (!p) return;
  advance(p);p.temp=+e.target.value;paint();save();
};
function unlink(p) {p.link=null;window.CAM?.forget(p.id);}
$('detail').onclick=e=>{
  const p=current(),id=e.target.closest('button')?.id;
  if (!p||!id) return;
  advance(p);
  if (id==='d-run') p.run=!p.run;
  if (id==='d-flip') {
    const hadLink=!!p.link;
    p.flips++;p.lastFlip=p.elapsed;unlink(p);
    if (hadLink) $('cam-status').textContent='向きを変えた肉の枠を選び直してください。';
  }
  if (id==='d-m10'||id==='d-p10') {
    const delta=id==='d-p10'?10:-Math.min(p.elapsed,10);
    updateTime(p,delta);
    if (p.flips) p.lastFlip=Math.max(0,p.lastFlip+delta);
  }
  if (id==='d-unlink') unlink(p);
  if (id==='d-off') {
    unlink(p); S.pieces.splice(S.pieces.indexOf(p),1);S.sel=S.pieces[0]?.id??null;refresh();
  }
  paint();save();
};

// アプリのCSVは手動の測定記録。学習用の画像・枠のメタデータとは別に保存する。
const headers=['日時(UTC)','肉ID','肉種','部位・品目','味付け','厚さ(mm)','網の設定(℃)','経過(秒)','裏返し回数',
               '表面推定','平均スコア','実測中心温度(℃)','計測方法','通知の設定秒数','補正用基準厚(mm)','進捗(%)'];
$('record').onclick=()=>{
  const p=current(), input=$('core');
  if (!p||!input.reportValidity()) return;
  advance(p);
  const cam=camera(p);
  const core=input.value===''?'':input.valueAsNumber;
  logs.push([new Date().toISOString(),p.id,meat(p),cut(p),p.flavor,p.th,p.temp,p.elapsed.toFixed(1),p.flips,
    cam.key||'未判定',cam.key?cam.conf.toFixed(3):'',core,modes[p.mode],p.target||'',p.mode==='scaled'?p.refTh:'',
    p.mode==='clock'?'':(p.prog*100).toFixed(1)]);
  $('log-status').textContent='記録 '+logs.length+'件 ｜ 最新の3件を表示';
  $('recent').replaceChildren();
  for (const r of logs.slice(-3).reverse()) {
    const line=document.createElement('p');
    line.textContent='#'+r[1]+' '+r[2]+'・'+r[3]+'　'+fmt(r[7])+'　網 '+r[6]+' ℃　'+(r[11]===''?'中心温度未入力':'中心 '+r[11]+' ℃');
    $('recent').append(line);
  }
  input.value='';$('export').disabled=false;
};
function quote(v) {
  let text=String(v);
  if (typeof v==='string' && /^\s*[=+@-]/.test(text)) text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
}
$('export').onclick=()=>{
  const csv=[headers,...logs].map(row=>row.map(quote).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a'); a.href=url; a.download='meat-log-'+Date.now()+'.csv';
  document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),15000);
};
window.YK={S,name,onCamera:paint};
form(); refresh();
let lastSave=0;
const timer=setInterval(()=>{
  const now=performance.now();
  for (const pc of S.pieces) advance(pc,now);
  paint();
  if (now-lastSave>=3000 && S.pieces.some(pc=>pc.run)) {save(); lastSave=now;}
},500);
addEventListener('pagehide',()=>{clearInterval(timer); save(); ac?.close();},{once:true});
})();
