// One encrypted catalog per workspace. A failed or stale write stays local.
let pending = Promise.resolve();
async function openVault({record,seal,openRecord,service},label,signal) {
  await pending;
  const key = 'chorder-v1';
  const decode = async blob => JSON.parse(new TextDecoder().decode(await openRecord(blob)));
  const encrypt = value => seal(new TextEncoder().encode(JSON.stringify(value)));
  const stored = await record('get',key);
  let {values={},revision=0,dirty=false} = stored ? await decode(stored) : {};
  let online = service.connected(), conflict = false;
  const report = message => {
    label.textContent = message;
    label.title = message;
    label.toggleAttribute('data-warning', !online || conflict);
  };
  if (online) {
    let remote;
    try { remote = await service.request({action:'chorderList'}); }
    catch { online = false; }
    if (signal.aborted) return;
    if (remote) {
      const data = remote.revision ? await decode(new Blob([Uint8Array.from(atob(remote.ciphertext),c=>c.charCodeAt(0))])) : {};
      if (signal.aborted) return;
      if (dirty && revision !== remote.revision && JSON.stringify(data)!==JSON.stringify(values)) {
        conflict = true;
        if (!signal.aborted && confirm('다른 기기에도 변경이 있습니다. 서버 버전을 열고 이 기기 작업을 별도 사본으로 추가할까요? 취소하면 기기 저장만 사용합니다.')) {
          const name = 'chorder-projects-v1';
          const projects = JSON.parse(data[name] || '{}');
          for (const item of Object.values(JSON.parse(values[name] || '{}'))) {
            if (JSON.stringify(projects[item.id])===JSON.stringify(item)) continue;
            const id = crypto.randomUUID();
            projects[id] = {...item,id,title:item.title+' (기기 사본)'};
          }
          values = {...data,[name]:JSON.stringify(projects)};
          revision = remote.revision;
          conflict = false;
        }
      } else if (!dirty || revision !== remote.revision) {
        values = data;
        revision = remote.revision;
        dirty = false;
        await record('put',await encrypt({values,revision,dirty}),key);
      }
    }
  }
  let timer, changed = false;
  const status = () => report(conflict ? '충돌 · 다시 열어 병합' : online ? '동기화 완료' : '기기에만 저장');
  status();
  async function upload(snapshot) {
    if (conflict || !service.connected()) { online=false; status(); return; }
    try {
      const bytes = new Uint8Array(await (await encrypt(snapshot)).arrayBuffer());
      let binary = '';
      for(let i=0;i<bytes.length;i+=8192) binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
      const result = await service.request({action:'chorderSave',data:{revision,ciphertext:btoa(binary)}});
      revision = result.revision;
      online = true;
      await record('put',await encrypt({values:snapshot,revision,dirty:false}),key);
      status();
    } catch(error) {
      if (error.status===400) {online=false; report('동기화 불가 · JSON 백업 필요');return;}
      conflict = error.status===409;
      online = false;
      status();
    }
  }
  function flush() {
    clearTimeout(timer);
    if (!changed) return;
    changed = false;
    const snapshot = {...values};
    pending = pending.then(async () => {
      await record('put',await encrypt({values:snapshot,revision,dirty:true}),key);
      await upload(snapshot);
    }).catch(()=>{online=false; report('저장 실패 · JSON 백업 필요');});
  }
  if (dirty && online && !conflict && !signal.aborted) {changed=true; flush();}
  signal.addEventListener('abort',flush,{once:true});
  window.addEventListener('pagehide',flush,{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();},{signal});
  return {
    getItem:name=>values[name], flush,
    setItem(name,value) {
      values[name]=value;
      changed=true;
      report('저장 중…');
      clearTimeout(timer);
      timer=setTimeout(flush,350);
    }
  };
}

export async function mountChorder(host, signal, api) {
const root = host.attachShadow({mode:'open'});
root.innerHTML = `<link rel="stylesheet" href="./chorder.css?v=dbaac9b">
<svg class="symbols" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <symbol id="icon-loop" viewBox="0 0 24 24"><path d="M17 2l4 4-4 4M21 6H7a4 4 0 0 0-4 4v1m4 11-4-4 4-4m-4 4h14a4 4 0 0 0 4-4v-1"/></symbol>
  <symbol id="icon-play" viewBox="0 0 24 24"><path d="M8 5l12 7-12 7Z" fill="currentColor" stroke="none"/></symbol>
  <symbol id="icon-pause" viewBox="0 0 24 24"><path d="M9 5v14m6-14v14" stroke-width="3"/></symbol>
  <symbol id="icon-reset" viewBox="0 0 24 24"><path d="M6 5v14m12-13-9 6 9 6Z"/></symbol>
  <symbol id="icon-settings" viewBox="0 0 24 24"><path d="M4 6h6m4 0h6M4 12h11m4 0h1M4 18h2m4 0h10M10 4v4m5 2v4M6 16v4"/></symbol>
  <symbol id="icon-close" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></symbol>
  <symbol id="icon-copy" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></symbol>
</svg>
<main id="chorderScreen">
  <div class="workspace">
    <div class="roll" id="roll"><canvas id="grid" tabindex="-1" aria-label="피아노 롤"></canvas></div>
    <canvas class="timeline" id="timeline" height="30" aria-hidden="true"></canvas>
    <div class="playhead" id="playhead" role="slider" tabindex="0" aria-label="재생 위치" aria-keyshortcuts="Enter" aria-valuemin="0" aria-valuemax="64" aria-valuenow="0"></div>
  </div>

  <nav class="dock" aria-label="재생 컨트롤">
    <button class="icon" id="loop" aria-label="반복 재생" title="반복 재생" aria-pressed="true"><svg aria-hidden="true"><use href="#icon-loop"/></svg></button>
    <button class="icon primary" id="play" aria-label="재생" aria-keyshortcuts="Space" title="재생 (Space)"><svg aria-hidden="true"><use id="playIcon" href="#icon-play"/></svg></button>
    <button class="icon" id="reset" aria-label="처음으로" aria-keyshortcuts="Enter" title="처음으로 (숫자패드 Enter)"><svg aria-hidden="true"><use href="#icon-reset"/></svg></button>
    <button id="drumQuick" aria-pressed="false">드럼</button>
    <button id="undo" title="되돌리기" aria-label="되돌리기">↶</button>
    <button id="touch" aria-pressed="false">드래그</button>
    <button id="remove">선택 삭제</button><button id="duplicate">복사</button><button id="paste">붙여넣기</button>
  </nav>
  <small id="sync" role="status"></small>

  <button class="icon settings-toggle" id="settingsToggle" aria-label="상세 설정" title="상세 설정" aria-expanded="false" aria-controls="settings"><svg aria-hidden="true"><use id="settingsIcon" href="#icon-settings"/></svg></button>
  <section id="settings" class="settings" aria-label="상세 설정" hidden>
    <div class="group">
      <h2>진행</h2>
      <div class="toolbar">
        <input id="title" aria-label="진행 이름" maxlength="80">
        <select id="library" aria-label="저장한 진행"></select>
        <button id="new">새 진행</button><button id="save">저장</button>
      </div>
      <div class="toolbar">
        <span id="ratingLabel">별점</span>
        <div id="rating" role="group" aria-labelledby="ratingLabel">
          <button type="button" data-rating="1" aria-label="별 1점" aria-pressed="false">☆</button>
          <button type="button" data-rating="2" aria-label="별 2점" aria-pressed="false">☆</button>
          <button type="button" data-rating="3" aria-label="별 3점" aria-pressed="false">☆</button>
          <button type="button" data-rating="4" aria-label="별 4점" aria-pressed="false">☆</button>
          <button type="button" data-rating="5" aria-label="별 5점" aria-pressed="false">☆</button>
        </div>
        <button id="deleteProject" disabled>삭제</button>
      </div>
      <div class="toolbar">
        <label>BPM <input id="bpm" type="number" min="30" max="300"></label>
        <label>마디 <input id="bars" type="number" min="1" max="16"></label>
        <button id="snap" title="재생 위치를 가까운 마디 시작점에 붙이기" aria-pressed="true">SNAP</button>
      </div>
      <div class="toolbar">
        <label class="volume">볼륨 <input id="volume" type="range" min="0" max="100" value="100"><output id="volumeValue" for="volume">100%</output></label>
        <button id="reverb" aria-pressed="false" title="리버브 켜기·끄기">REVERB</button>
      </div>
    </div>
    <div class="group">
      <h2>노트 편집</h2>
      <div class="toolbar">
        <label>편집 <select id="mode"><option value="draw">찍기 / 지우기</option><option value="paint">색 바꾸기</option></select></label>
        <label>역할 <select id="role"><option value="chord">코드음</option><option value="top">탑노트</option><option value="bass">베이스</option><option value="root">근음</option><option value="leading">리딩음</option></select></label>
        <label>길이 <select id="length"><option value="1">1/16</option><option value="2">1/8</option><option value="4" selected>1박</option><option value="8">2박</option><option value="16">1마디</option></select></label>
      </div>
      <div class="toolbar">
        <label>역할 색상 <span id="colorSwatch" aria-hidden="true"></span><select id="color" aria-label="저장한 역할 색상" title="선택한 역할의 모든 노트에 적용"></select></label>
        <input id="hexColor" type="text" maxlength="7" placeholder="#2AFEB7" aria-label="추가할 HEX 색상" autocapitalize="characters" spellcheck="false">
        <button id="addColor" type="button">색상 저장</button>
      </div>
      <label class="memo">메모 <textarea id="memo" rows="3"></textarea></label>
    </div>
    <div class="group">
      <h2>코드 프리셋</h2>
      <div class="toolbar">
        <label>마디 <select id="bar"></select></label>
        <label>박 <select id="beat"><option>1</option><option>2</option><option>3</option><option>4</option></select></label>
        <select id="root" aria-label="코드 근음"></select><select id="quality" aria-label="코드 유형"></select>
        <label>근음 옥타브 <select id="rootOctave"></select></label>
      </div>
      <div class="toolbar">
        <label>전위 <select id="inversion"></select></label>
      </div>
      <div class="toolbar"><button id="audition">프리셋 듣기</button><button id="hearBeat" title="선택한 마디와 박에서 울리는 음 듣기">찍은 코드 듣기</button><button class="primary" id="insert" title="선택한 마디와 박에 코드 넣기">코드 넣기</button></div>
    </div>
    <div class="group">
      <h2>백업 및 내보내기</h2>
      <div class="toolbar"><button id="backup">JSON 백업</button><button id="restore">사본 가져오기</button><input id="file" type="file" accept=".json,application/json" hidden></div>
      <small>백업 파일은 암호화되지 않습니다.</small>
      <div class="toolbar"><button id="jpg" title="찍은 노트의 음역을 JPG로 내보내기">JPG</button><button id="feedback">텍스트</button></div>
    </div>
    <div class="group drum-settings">
      <h2>MIDI DRUM</h2>
      <div class="toolbar">
        <button id="drumMode" type="button" aria-pressed="false">드럼 편집</button>
        <button id="drumPlayback" type="button" aria-pressed="true">드럼 재생</button>
      </div>
    </div>
  </section>

  <output id="status" class="status" role="status"></output>
  <dialog id="export" aria-labelledby="exportTitle">
    <header class="dialog-header">
      <h2 id="exportTitle">텍스트</h2>
      <div class="toolbar">
        <button id="txt">TXT</button>
        <button class="icon" id="copy" aria-label="전체 복사" title="전체 복사"><svg aria-hidden="true"><use href="#icon-copy"/></svg></button>
        <button class="icon" id="close" aria-label="닫기" title="닫기"><svg aria-hidden="true"><use href="#icon-close"/></svg></button>
      </div>
    </header>
    <textarea id="prompt" rows="12" aria-label="내보낼 텍스트" readonly></textarea>
    <output id="exportStatus" role="status"></output>
  </dialog>
</main>
`;
const sheet = root.querySelector('link');
const loaded = new Promise((resolve,reject) => {sheet.onload=resolve; sheet.onerror=reject;});
const main = root.querySelector('main');
main.inert = true;
let touchEdit = false;
const [vault] = await Promise.all([openVault(api,root.getElementById('sync'),signal),loaded]);
if (signal.aborted) return;
main.inert = false;
const $ = id => root.getElementById(id);
const names = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const roles = {chord:'코드음', top:'탑노트', bass:'베이스', root:'근음', leading:'리딩음'};
const colors = {chord:'#2AFEB7',top:'#FF89BF',bass:'#A99AFF',root:'#75DBFF',leading:'#FFC271'};
const removedPaletteColor = '#65DCC6';
const qualities = {'장3화음':[0,4,7],'단3화음':[0,3,7],'7':[0,4,7,10],'maj7':[0,4,7,11],'m7':[0,3,7,10],'dim':[0,3,6],'aug':[0,4,8],'sus2':[0,2,7],'sus4':[0,5,7]};
const label = midi => names[midi % 12] + (Math.floor(midi / 12) - 1);
const clamp = (value, low, high) => Math.min(high, Math.max(low, Math.round(value)));
const highNote = 84, lowNote = 36, baseRow = 25, baseStep = 24, pianoGutter = 68, ruler = 30;
let row = baseRow, step = baseStep;
const drumKit = [
  {midi:36,name:'킥',color:'#ffc479',frequency:145,tail:48,duration:0.24},
  {midi:38,name:'스네어',color:'#ff9c9c',filter:'bandpass',frequency:1900,duration:0.15},
  {midi:42,name:'닫힌 햇',color:'#ffe79a',filter:'highpass',frequency:7200,duration:0.055},
  {midi:46,name:'열린 햇',color:'#ffe79a',filter:'highpass',frequency:5900,duration:0.29},
  {midi:51,name:'라이드',color:'#c9b4ff',filter:'highpass',frequency:4400,duration:0.48},
  {midi:45,name:'로우 톰',color:'#9bdecf',frequency:230,tail:88,duration:0.21},
  {midi:39,name:'클랩',color:'#ffa9d1',filter:'bandpass',frequency:1250,duration:0.105},
  {midi:75,name:'클라베',color:'#a4cefa',frequency:1800,tail:1450,duration:0.055}
];
const drumsByMidi = new Map(drumKit.map(drum => [drum.midi,drum]));
let drumMode = false, pianoScroll = 0;
const pianoRows = Array.from({length:highNote - lowNote + 1},(_,i) => highNote - i);
const drumRows = [75,39,45,51,46,42,38,36];
const drumIcons = new Map([
  [36,'M12 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16 M8 16l-3 5m11-5 3 5m-7-8v8h4'],
  [38,'M3 9a9 3 0 1 0 18 0 9 3 0 1 0-18 0 M3 9v6c0 4 18 4 18 0V9 M6 12l3 5 3-4 3 4 3-5 M5 2l10 6m4-7-8 6'],
  [42,'M3 9q9-5 18 0l-18 0m1 2h16 M12 4v3m0 5v7m-4 2 4-2 4 2'],
  [46,'M3 8q9-6 18 0l-18 0 M4 13h16 M12 3v3m0 3v3m0 2v5m-4 2 4-2 4 2'],
  [51,'M2 10l20-4Q14 3 9 6L2 10Zm10-2v11m-5 2 5-2 5 2'],
  [45,'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0 M4 6v10c0 4 16 4 16 0V6 M7 18v4m10-4v4'],
  [39,'M3 14l4-3 4 2 4-5q2-2 3 0l-2 4 3-2q2 0 1 2l-5 6q-4 4-8 0L3 14Zm3-9 2 3m3-5v4m5-4-2 3'],
  [75,'M4 18 16 4m-8 16L20 6M3 17l2 2m10-16 2 2M7 19l2 2m10-16 2 2']
].map(([midi,path]) => [midi,new Path2D(path)]));
const storageKey = 'chorder-projects-v1';
const activeKey = 'chorder-active-project';
const defaultBpm = 120;
const paletteKey = 'chorder-palette-v2';
const hexPattern = /^#[\dA-F]{6}$/i;
const palette = new Set(Object.values(colors));
let library = {};
let activeId;
try {
  library = JSON.parse(vault.getItem(storageKey)) || {};
  activeId = vault.getItem(activeKey);
} catch {}
try {
  const currentPalette = vault.getItem(paletteKey);
  const stored = JSON.parse(currentPalette ?? vault.getItem('chorder-palette')) ?? [];
  for (const color of stored) {
    if (typeof color !== 'string' || !hexPattern.test(color)) continue;
    const hex = color.toUpperCase();
    if (currentPalette || hex !== removedPaletteColor) palette.add(hex);
  }
} catch {}
const defaultEditor = {mode:'draw',role:'chord',length:'4',bar:'1',beat:'1',root:'0',rootOctave:'4',quality:'7',inversion:'0'};
const makeProject = () => ({id:globalThis.crypto?.randomUUID?.() ?? String(Date.now()),title:'새 진행',bpm:defaultBpm,bars:4,loop:true,snap:true,notes:[],drums:[],drumsEnabled:true,colors:{...colors},editor:{...defaultEditor}});
function loadProject(saved) {
  const loaded = structuredClone(saved);
  loaded.drums ??= [];
  loaded.drumsEnabled ??= true;
  const legacy = !Object.hasOwn(loaded.colors,'bass');
  loaded.colors = {...colors,...loaded.colors};
  if (legacy) {
    for (const role of Object.keys(roles)) {
      const oldColor = loaded.colors[role].toUpperCase();
      if (oldColor === removedPaletteColor || (role === 'chord' && oldColor === '#A99AFF')) {
        loaded.colors[role] = colors[role];
      }
    }
  }
  return loaded;
}
const previousProject = library[activeId] ?? Object.values(library)[0];
let project = previousProject ? loadProject(previousProject) : makeProject();
let saveFailed = false;
let audio, dryBus, drumBus, drumNoise, masterGain, reverbGain, playing = false, cursor = 0, anchor = 0, next = 0, timer;
let drag, statusTimer;
let noteDrag, skipGridClick = false;
let pinch, skipPinchClick = false;
let selectedNotes = new Set();
const noteHistory = [];
let copiedNotes = [], copiedDrumMode = false;
const voices = new Set();
let previewVoices = [], previewRequest = 0;
const canvas = $('grid');
const timeline = $('timeline');
const timelineContext = timeline.getContext('2d');
const roll = $('roll');
const playhead = $('playhead');
const canvasFont = 'Pretendard, system-ui, sans-serif';
const volumeControl = $('volume');
const volumeKey = 'chorder-volume';
const reverbKey = 'chorder-reverb';
const reverbControl = $('reverb');
let reverbEnabled = false;
try { volumeControl.value = vault.getItem(volumeKey) ?? '100'; } catch {}
try { reverbEnabled = vault.getItem(reverbKey) === 'true'; } catch {}
function updateVolume() {
  $('volumeValue').textContent = volumeControl.value + '%';
  volumeControl.dataset.active = volumeControl.valueAsNumber > 0;
  if (masterGain) masterGain.gain.setTargetAtTime(volumeControl.valueAsNumber / 100, audio.currentTime, 0.01);
}
volumeControl.addEventListener('input', () => {
  updateVolume();
  try { vault.setItem(volumeKey, volumeControl.value); } catch {}
});
updateVolume();
function updateReverb() {
  reverbControl.setAttribute('aria-pressed', reverbEnabled);
  if (reverbGain) reverbGain.gain.setTargetAtTime(reverbEnabled ? 0.3 : 0, audio.currentTime, 0.015);
}
reverbControl.onclick = () => {
  reverbEnabled = !reverbEnabled;
  updateReverb();
  try { vault.setItem(reverbKey, String(reverbEnabled)); } catch {}
};
updateReverb();
const setStatus = message => {
  clearTimeout(statusTimer);
  $('status').textContent = message;
  if (message) statusTimer = setTimeout(() => { $('status').textContent = ''; }, 3200);
};
const activeTrack = () => drumMode ? 'drums' : 'notes';
const activeNotes = () => project[activeTrack()];
const activeRows = () => drumMode ? drumRows : pianoRows;
const drumGutter = 28;
const trackGutter = () => drumMode ? drumGutter : pianoGutter;
const trackTop = () => drumMode ? 70 : 0;
const trackRow = () => drumMode ? row * 1.56 : row;
const trackStep = () => drumMode ? step * 1.25 : step;
const maxBars = Number($('bars').max);
const trackSteps = () => drumMode ? maxBars * 16 : total();
const total = () => project.bars * 16;
const seconds = () => 15 / project.bpm;
const selectOptions = (element, values) => element.replaceChildren(...values.map(([value,text]) => new Option(text,value)));
selectOptions($('root'), names.map((name,index) => [index,name]));
selectOptions($('quality'), Object.keys(qualities).map(name => [name,name]));

function refreshLibrary() {
  const options = Object.values(library).map(item => [
    item.id,item.title + (item.rating ? '  ' + '★'.repeat(item.rating) : '')
  ]);
  selectOptions($('library'), [['','저장한 진행'], ...options]);
  $('library').value = library[project.id] ? project.id : '';
  $('deleteProject').disabled = !library[project.id];
}
const ratingButtons = [...$('rating').querySelectorAll('button')];
function showRating() {
  const rating = project.rating ?? 0;
  for (const button of ratingButtons) {
    const score = Number(button.dataset.rating);
    const selected = score === rating;
    button.dataset.filled = score <= rating;
    button.textContent = score <= rating ? '★' : '☆';
    button.setAttribute('aria-pressed',selected);
    button.title = selected ? '다시 누르면 별점 지우기' : '별 ' + score + '점';
  }
}
for (const button of ratingButtons) button.onclick = () => {
  const score = Number(button.dataset.rating);
  project.rating = project.rating === score ? 0 : score;
  showRating();
  saveProject();
};
function syncProject() {
  $('title').value = project.title;
  $('memo').value = project.memo ?? '';
  $('bpm').value = project.bpm;
  $('bars').value = project.bars;
  $('loop').setAttribute('aria-pressed', project.loop);
  $('snap').setAttribute('aria-pressed', project.snap ?? true);
  const editor = {...defaultEditor,...project.editor};
  selectOptions($('bar'), Array.from({length:project.bars}, (_,i) => [i + 1,i + 1]));
  editor.bar = String(Math.min(Number(editor.bar),project.bars));
  for (const [id,value] of Object.entries(editor)) $(id).value = value;
  refreshPreset(editor.rootOctave, editor.inversion);
  refreshPalette();
  refreshLibrary();
  showRating();
  syncDrumControls();
  paint();
}
function refreshPalette() {
  const current = project.colors[$('role').value].toUpperCase();
  const choices = new Set([...palette,...Object.values(project.colors).map(color => color.toUpperCase())]);
  const roleEntries = Object.entries(roles);
  selectOptions($('color'), [...choices].map(color => {
    const assigned = roleEntries
      .filter(([key]) => project.colors[key].toUpperCase() === color)
      .map(([,name]) => name);
    return [color,assigned.length ? color + ' · ' + assigned.join(' / ') : color];
  }));
  $('color').value = current;
  $('colorSwatch').style.backgroundColor = current;
}
function paint(target = canvas, exporting = false) {
  const notes = activeNotes().filter(note => note.start < total());
  let rows = activeRows();
  if (exporting && !drumMode && notes.length) {
    const pitches = notes.map(note => note.midi);
    rows = pianoRows.slice(highNote - Math.max(...pitches),highNote - Math.min(...pitches) + 1);
  }
  const cellWidth = exporting ? 36 : trackStep();
  const cellHeight = exporting ? baseRow : trackRow();
  const columns = exporting ? total() : trackSteps();
  const gridWidth = trackGutter() + columns * cellWidth;
  const width = Math.ceil(exporting ? gridWidth : Math.max(gridWidth,roll.clientWidth));
  const noteTop = exporting ? ruler : trackTop();
  const height = noteTop + rows.length * cellHeight;
  const contentHeight = Math.ceil(exporting ? height : height + 62);
  const offset = exporting ? 72 : 0;
  const pinnedX = exporting ? 0 : roll.scrollLeft;
  if (target.width !== width || target.height !== contentHeight + offset) {
    target.width = width;
    target.height = contentHeight + offset;
  }
  const ctx = target.getContext('2d');
  ctx.fillStyle = '#101b1e';
  ctx.fillRect(0,0,width,contentHeight + offset);
  if (exporting) {
    ctx.fillStyle = '#eef0f8'; ctx.font = 'bold 22px ' + canvasFont;
    ctx.fillText(project.title + '  •  ' + project.bpm + ' BPM  •  4/4',14,29,width - 28);
    ctx.font = '14px ' + canvasFont;
    if (drumMode) ctx.fillText('MIDI DRUM',14,57);
    let x = 14;
    for (const [key,name] of (drumMode ? [] : Object.entries(roles))) {
      ctx.fillStyle = project.colors[key]; ctx.fillRect(x,46,12,12);
      ctx.fillStyle = '#eef0f8'; ctx.fillText(name,x + 17,57);
      x += 92;
    }
  }
  ctx.save();
  ctx.translate(0,offset);
  ctx.font = '13px ' + canvasFont;
  if (drumMode) {
    for (let index = 0; index < columns; index++) {
      const x = trackGutter() + index * cellWidth;
      ctx.fillStyle = index % 4 === 0 ? '#c6bde3' : '#929bb5';
      ctx.textAlign = 'center';
      ctx.fillText(String(index % 16 + 1),x + cellWidth / 2,noteTop - 5);
      ctx.fillStyle = index % 4 === 0 ? '#264245' : '#1e3336';
      for (const [lane] of rows.entries()) {
        drawDrumPad(ctx,x,noteTop + lane * cellHeight,cellWidth,cellHeight);
      }
    }
    ctx.textAlign = 'start';
  } else {
    for (const [index,midi] of rows.entries()) {
      const y = noteTop + index * cellHeight;
      ctx.fillStyle = names[midi % 12].includes('#') ? '#152628' : '#1e3336';
      ctx.fillRect(pianoGutter,y,gridWidth - pianoGutter,cellHeight - 1);
    }
    for (let index = 0; index <= total(); index++) {
      const x = pianoGutter + index * cellWidth;
      ctx.fillStyle = index % 16 === 0 ? '#779e9c' : index % 4 === 0 ? '#426261' : '#294346';
      ctx.fillRect(x,noteTop,1,height - noteTop);
    }
  }
  for (const note of notes) {
    const {start,midi,length} = (!exporting && noteDrag?.changes?.get(note)) || note;
    const x = trackGutter() + start * cellWidth;
    const y = noteTop + rows.indexOf(midi) * cellHeight;
    const size = Math.min(length,total() - start) * cellWidth;
    const color = drumMode ? drumsByMidi.get(note.midi).color : project.colors[note.role];
    ctx.fillStyle = color;
    if (drumMode) {
      drawDrumPad(ctx,x,y,size,cellHeight);
    } else {
      ctx.fillRect(x + 2,y + 2,size - 4,cellHeight - 4);
      ctx.fillStyle = noteTextColor(color);
      ctx.fillText(label(midi),x + 5,y + cellHeight / 2 + 4,size - 8);
    }
    if (!exporting && selectedNotes.has(note)) {
      ctx.strokeStyle = '#fff4ff';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 2,y + 2,size - 4,cellHeight - 4);
      if (!drumMode) {
        ctx.fillStyle = '#fff4ff';
        ctx.fillRect(x + size - 5,y + cellHeight / 2 - 3,2,6);
      }
    }
  }
  if (!exporting && noteDrag?.box) {
    const {left,top,right,bottom} = noteDrag.box;
    ctx.fillStyle = '#43e8bd30';
    ctx.strokeStyle = '#43e8bd';
    ctx.lineWidth = 1;
    ctx.fillRect(left,top,right - left,bottom - top);
    ctx.strokeRect(left,top,right - left,bottom - top);
  }
  if (drumMode) {
    ctx.fillStyle = '#101b1e';
    ctx.fillRect(pinnedX,noteTop - 20,drumGutter,height - noteTop + 20);
    for (const [index,midi] of rows.entries()) {
      const size = Math.min(18,cellHeight - 4);
      const scale = size / 24;
      ctx.save();
      ctx.translate(pinnedX + (drumGutter - size) / 2,noteTop + index * cellHeight + (cellHeight - size) / 2);
      ctx.scale(scale,scale);
      ctx.strokeStyle = drumsByMidi.get(midi).color;
      ctx.lineWidth = 1.7;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke(drumIcons.get(midi));
      ctx.restore();
    }
  } else {
    for (const [index,midi] of rows.entries()) {
      const y = noteTop + index * cellHeight;
      const black = names[midi % 12].includes('#');
      ctx.fillStyle = black ? '#304748' : '#dedfea';
      ctx.fillRect(pinnedX,y,pianoGutter - 1,cellHeight - 1);
      ctx.fillStyle = black ? '#f5f5fc' : '#152628';
      ctx.fillText(label(midi),pinnedX + 10,y + cellHeight / 2 + 4,pianoGutter - 15);
    }
  }
  if (exporting) drawRuler(ctx,width,cellWidth,0,[],columns);
  ctx.restore();
  if (!exporting) {
    if (timeline.width !== roll.clientWidth) timeline.width = roll.clientWidth;
    drawRuler(timelineContext,timeline.width,cellWidth,pinnedX,notes,columns);
    showPlayhead();
  }
}
function drawDrumPad(ctx,x,y,width,height) {
  ctx.beginPath();
  ctx.roundRect(x + 2,y + 3,width - 4,height - 6,5);
  ctx.fill();
}
function drawRuler(ctx,width,cellWidth,scrollLeft,notes,columns) {
  ctx.fillStyle = '#16282a';
  ctx.fillRect(0,0,width,ruler);
  ctx.save();
  ctx.beginPath();
  ctx.rect(trackGutter(),0,Math.max(0,width - trackGutter()),ruler);
  ctx.clip();
  ctx.fillStyle = '#ffe39b';
  const occupied = new Uint8Array(total());
  for (const note of notes) occupied.fill(1,note.start,Math.min(total(),note.start + note.length));
  for (let start = 0; start < occupied.length;) {
    if (!occupied[start]) { start++; continue; }
    let end = start + 1;
    while (occupied[end]) end++;
    ctx.fillRect(trackGutter() + start * cellWidth - scrollLeft,24,(end - start) * cellWidth,4);
    start = end;
  }
  ctx.font = '13px ' + canvasFont;
  for (let index = 0; index < columns; index += 4) {
    const x = trackGutter() + index * cellWidth - scrollLeft;
    if (x + 6 < trackGutter()) continue;
    ctx.fillStyle = index % 16 === 0 ? '#f3edff' : '#a8afc5';
    ctx.fillText(index % 16 === 0 ? (index / 16 + 1) + '마디' : String(index % 16 / 4 + 1),x + 6,19);
  }
  ctx.restore();
  ctx.fillStyle = '#6cfedb';
  ctx.font = '13px ' + canvasFont;
  if (!drumMode) ctx.fillText('4/4',10,19);
}
function noteTextColor(color) {
  const rgb = Number.parseInt(color.slice(1),16);
  const brightness = (rgb >> 16) * 0.299 + ((rgb >> 8) & 255) * 0.587 + (rgb & 255) * 0.114;
  return brightness < 140 ? '#ffffff' : '#141622';
}
roll.addEventListener('scroll',() => paint());


function touchPair(touches) {
  const [first,second] = touches;
  const bounds = roll.getBoundingClientRect();
  return {
    x: Math.max(trackGutter(),(first.clientX + second.clientX) / 2 - bounds.left),
    y: Math.max(0,(first.clientY + second.clientY) / 2 - bounds.top),
    distance: Math.max(1,Math.hypot(first.clientX - second.clientX,first.clientY - second.clientY))
  };
}
roll.addEventListener('touchstart', event => {
  if (event.touches.length === 1) skipPinchClick = false;
  if (touchEdit || event.touches.length !== 2) return;
  const center = touchPair(event.touches);
  pinch = {
    distance:center.distance, scale:step / baseStep,
    column:(roll.scrollLeft + center.x - trackGutter()) / trackStep(),
    pitch:(roll.scrollTop + center.y - trackTop()) / trackRow()
  };
  skipPinchClick = true;
  if (event.cancelable) event.preventDefault();
}, {passive:false});
roll.addEventListener('touchmove', event => {
  if (!pinch || event.touches.length !== 2) return;
  if (event.cancelable) event.preventDefault();
  const center = touchPair(event.touches);
  const scale = Math.min(1.65,Math.max(0.65,pinch.scale * center.distance / pinch.distance));
  step = baseStep * scale;
  row = baseRow * scale;
  paint();
  roll.scrollLeft = pinch.column * trackStep() + trackGutter() - center.x;
  roll.scrollTop = pinch.pitch * trackRow() + trackTop() - center.y;
  paint();
}, {passive:false});
for (const type of ['touchend','touchcancel']) roll.addEventListener(type, event => {
  if (event.touches.length < 2) pinch = undefined;
});

function showPlayhead() {
  const x = trackGutter() + cursor * trackStep() - roll.scrollLeft;
  playhead.style.left = x + 'px';
  playhead.style.visibility = drag || (x >= trackGutter() && x < roll.clientWidth) ? 'visible' : 'hidden';
  playhead.setAttribute('aria-valuemax', total() - 1);
  playhead.setAttribute('aria-valuenow', Math.min(total() - 1, Math.floor(cursor)));
  playhead.setAttribute('aria-valuetext', Math.floor(cursor / 16) + 1 + '마디 ' + (Math.floor(cursor % 16 / 4) + 1) + '박');
}

function timelinePosition(clientX) {
  return (clientX - roll.getBoundingClientRect().left - trackGutter() + roll.scrollLeft) / trackStep();
}
function seek(clientX, offset) {
  const raw = Math.min(total() - 0.01, Math.max(0, timelinePosition(clientX - offset)));
  const bar = Math.min(total() - 16, Math.round(raw / 16) * 16);
  cursor = $('snap').getAttribute('aria-pressed') === 'true' && Math.abs(raw - bar) * trackStep() <= 14 ? bar : raw;
  if (clientX >= roll.getBoundingClientRect().right - 18 && raw < total() - 0.01) roll.scrollLeft += 18;
  if (clientX <= roll.getBoundingClientRect().left + trackGutter() + 18) roll.scrollLeft -= 18;
  showPlayhead();
}

function notesAt(position, notes = project.notes) {
  return [...new Set(notes.filter(note => note.start <= position && note.start + note.length > position)
    .map(note => note.midi))];
}
for (const target of [playhead, timeline]) {
  target.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0 || event.clientX < roll.getBoundingClientRect().left + trackGutter()) return;
    event.preventDefault();
    playhead.focus({preventScroll:true});
    const offset = target === playhead ? event.clientX - playhead.getBoundingClientRect().left - playhead.offsetWidth / 2 : 0;
    drag = {id:event.pointerId, offset, x:event.clientX, moving:false, resume:false};
    target.setPointerCapture(event.pointerId);
  });
  target.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.moving) {
      if (Math.abs(event.clientX - drag.x) < 5) return;
      drag.moving = true;
      drag.resume = playing;
      if (playing) stop();
    }
    seek(event.clientX,drag.offset);
  });
  const finish = event => {
    if (drag?.id !== event.pointerId) return;
    const {resume,moving,offset} = drag;
    drag = undefined;
    if (event.type === 'pointerup' && !moving) {
      const position = timelinePosition(event.clientX);
      const notes = position >= 0 && position < total() ? notesAt(position,activeNotes()) : [];
      if (notes.length) void preview(notes,drumMode);
      else if (position >= 0 && position < total() && target === timeline) {
        const restart = playing;
        if (restart) stop();
        seek(event.clientX,offset);
        if (restart) $('play').click();
      }
    }
    showPlayhead();
    if (resume) $('play').click();
  };
  target.addEventListener('pointerup', finish);
  target.addEventListener('pointercancel', finish);
  target.addEventListener('lostpointercapture', finish);
}

playhead.addEventListener('keydown', event => {
  if (event.key === 'Enter') {
    event.preventDefault();
    event.stopPropagation();
    const notes = notesAt(cursor,activeNotes());
    if (notes.length) void preview(notes,drumMode);
    return;
  }
  const change = {'ArrowLeft':-1,'ArrowRight':1,'PageUp':-16,'PageDown':16}[event.key];
  if (change === undefined && event.key !== 'Home' && event.key !== 'End') return;
  event.preventDefault();
  const resume = playing;
  if (resume) stop();
  cursor = event.key === 'Home' ? 0 : event.key === 'End' ? total() - 1 : clamp(cursor + change, 0, total() - 1);
  followPlayhead();
  showPlayhead();
  if (resume) $('play').click();
});

function followPlayhead() {
  const x = cursor * trackStep() - roll.scrollLeft;
  if (x < 0 || x > roll.clientWidth - trackGutter() - 28) {
    roll.scrollLeft = Math.max(0, cursor * trackStep() - 32);
  }
}

function sound(midi, when, duration) {
  const oscillator = audio.createOscillator();
  const envelope = audio.createGain();
  const filter = audio.createBiquadFilter();
  const finish = when + duration + 0.09;
  oscillator.type = 'triangle';
  oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
  filter.type = 'lowpass';
  filter.frequency.value = 3200;
  envelope.gain.setValueAtTime(0.001,when);
  envelope.gain.exponentialRampToValueAtTime(0.105,when + 0.009);
  envelope.gain.exponentialRampToValueAtTime(0.038,when + Math.min(0.25,duration));
  envelope.gain.exponentialRampToValueAtTime(0.001,finish);
  oscillator.connect(filter).connect(envelope).connect(dryBus);
  oscillator.start(when); oscillator.stop(finish);
  voices.add(oscillator);
  oscillator.onended = () => { voices.delete(oscillator); oscillator.disconnect(); filter.disconnect(); envelope.disconnect(); };
  return oscillator;
}
function soundDrum(midi, when) {
  const drum = drumsByMidi.get(midi);
  const envelope = audio.createGain();
  const finish = when + drum.duration;
  let source, filter;
  if (drum.filter) {
    source = audio.createBufferSource();
    source.buffer = drumNoise;
    filter = audio.createBiquadFilter();
    filter.type = drum.filter;
    filter.frequency.value = drum.frequency;
    source.connect(filter).connect(envelope);
  } else {
    source = audio.createOscillator();
    source.frequency.setValueAtTime(drum.frequency,when);
    source.frequency.exponentialRampToValueAtTime(drum.tail,finish);
    source.connect(envelope);
  }
  envelope.gain.setValueAtTime(0.001,when);
  envelope.gain.linearRampToValueAtTime(drum.filter ? 0.23 : 0.32,when + 0.004);
  envelope.gain.exponentialRampToValueAtTime(0.001,finish);
  envelope.connect(drumBus);
  source.start(when);
  source.stop(finish);
  voices.add(source);
  source.onended = () => {
    voices.delete(source);
    source.disconnect();
    filter?.disconnect();
    envelope.disconnect();
  };
  return source;
}
async function enableAudio() {
  if (!audio) {
    audio = new AudioContext();
    masterGain = audio.createGain();
    masterGain.gain.value = volumeControl.valueAsNumber / 100;
    masterGain.connect(audio.destination);
    dryBus = audio.createGain();
    dryBus.connect(masterGain);
    drumBus = audio.createGain();
    drumBus.gain.value = Number(project.drumsEnabled);
    drumBus.connect(masterGain);
    drumNoise = audio.createBuffer(1,Math.ceil(audio.sampleRate * 0.5),audio.sampleRate);
    const noise = drumNoise.getChannelData(0);
    for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1;

    const convolver = audio.createConvolver();
    const length = Math.round(audio.sampleRate * 1.2);
    const impulse = audio.createBuffer(2,length,audio.sampleRate);
    for (let channel = 0; channel < impulse.numberOfChannels; channel++) {
      const samples = impulse.getChannelData(channel);
      for (let index = 0; index < length; index++) {
        samples[index] = (Math.random() * 2 - 1) * (1 - index / length) ** 3;
      }
    }
    convolver.buffer = impulse;
    reverbGain = audio.createGain();
    reverbGain.gain.value = reverbEnabled ? 0.3 : 0;
    dryBus.connect(convolver).connect(reverbGain).connect(masterGain);
  }
  await audio.resume();
}
async function preview(notes, drums = false) {
  if (drums && !project.drumsEnabled) return;
  const request = ++previewRequest;
  try {
    await enableAudio();
    if (request !== previewRequest || (drums && !project.drumsEnabled)) return;
    const now = audio.currentTime;
    for (const voice of previewVoices) if (voices.has(voice)) voice.stop(now);
    previewVoices = notes.map(midi => drums ? soundDrum(midi,now + 0.015) : sound(midi,now + 0.015,0.48));
  } catch { setStatus('오디오를 시작하지 못했어요. 재생 버튼을 다시 눌러보세요.'); }
}
function stop() {
  clearInterval(timer);
  playing = false;
  previewRequest++;
  previewVoices = [];
  for (const voice of voices) voice.stop();
  setPlayIcon(false);
  paint();
}
function setPlayIcon(active) {
  const label = active ? '일시정지' : '재생';
  $('play').setAttribute('aria-label', label);
  $('play').title = label + ' (Space)';
  $('play').dataset.playing = active;
  $('playIcon').setAttribute('href', active ? '#icon-pause' : '#icon-play');
}
function tick() {
  const now = audio.currentTime;
  const elapsed = (now - anchor) / seconds();
  if (!project.loop && elapsed >= total()) {
    cursor = 0;
    stop();
    return;
  }
  while (anchor + next * seconds() < now + 0.10 && (project.loop || next < total())) {
    const start = next % total();
    const when = anchor + next * seconds();
    if (when >= now - 0.05) {
      for (const note of project.notes) {
        if (note.start === start) sound(note.midi,Math.max(now,when),Math.min(note.length,total() - start) * seconds());
      }
      if (project.drumsEnabled) {
        for (const hit of project.drums) {
          if (hit.start === start) soundDrum(hit.midi,Math.max(now,when));
        }
      }
    }
    next++;
  }
  cursor = Math.max(0,elapsed) % total();
  followPlayhead();
  showPlayhead();
}
$('play').onclick = async () => {
  if (playing) { stop(); return; }
  try { await enableAudio(); } catch { setStatus('오디오를 시작하지 못했어요.'); return; }
  if (playing || signal.aborted) return;
  const start = Math.floor(cursor);
  next = start;
  anchor = audio.currentTime + 0.05 - cursor * seconds();
  for (const note of project.notes) {
    const remaining = Math.min(note.start + note.length,total()) - cursor;
    if (note.start < cursor && note.start !== start && remaining > 0) sound(note.midi,audio.currentTime + 0.05,remaining * seconds());
    if (note.start === start && start < cursor && remaining > 0) sound(note.midi,audio.currentTime + 0.05,remaining * seconds());
  }
  if (start < cursor) next++;
  setPlayIcon(true);
  playing = true;
  tick();
  if (playing) timer = setInterval(tick,32);
};
$('reset').onclick = () => {
  const restart = playing;
  cursor = 0; roll.scrollLeft = 0; stop();
  if (restart) $('play').click();
};
function captureEditor() {
  project.editor = Object.fromEntries(Object.keys(defaultEditor).map(id => [id,$(id).value]));
}
$('title').oninput = () => {
  project.title = $('title').value.trim() || '새 진행';
  saveProject();
};
$('title').onchange = () => { $('title').value = project.title; };
for (const id of ['bpm','bars']) {
  const field = $(id);
  field.oninput = () => {
    if (field.value && field.validity.valid) applyNumericSetting(id,field.valueAsNumber);
  };
  field.onchange = () => {
    const fallback = id === 'bpm' ? defaultBpm : 4;
    const value = clamp(field.valueAsNumber || fallback,Number(field.min),Number(field.max));
    applyNumericSetting(id,value);
    field.value = value;
  };
}
function applyNumericSetting(id,value) {
  if (project[id] === value) return;
  project[id] = value;
  cursor = 0;
  stop();
  if (id === 'bars') {
    for (const entry of noteHistory) delete entry.expandedTo;
    const bar = Math.min(Number($('bar').value),project.bars);
    selectOptions($('bar'), Array.from({length:project.bars}, (_,i) => [i + 1,i + 1]));
    $('bar').value = bar;
    captureEditor();
  }
  saveProject();
}
$('loop').onclick = () => {
  const restart = playing;
  if (restart) stop();
  project.loop = !project.loop;
  $('loop').setAttribute('aria-pressed', project.loop);
  saveProject();
  if (restart) $('play').click();
};
$('snap').onclick = () => {
  const button = $('snap');
  project.snap = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', project.snap);
  saveProject();
};
function toggleSettings(open) {
  $('settings').hidden = !open;
  $('settingsToggle').setAttribute('aria-expanded', open);
  $('settingsToggle').setAttribute('aria-label', open ? '상세 설정 닫기' : '상세 설정');
  $('settingsToggle').title = open ? '상세 설정 닫기' : '상세 설정';
  $('settingsIcon').setAttribute('href', open ? '#icon-close' : '#icon-settings');
}
function syncDrumControls() {
  $('drumQuick').setAttribute('aria-pressed', drumMode);
  $('drumMode').setAttribute('aria-pressed',drumMode);
  $('drumPlayback').setAttribute('aria-pressed',project.drumsEnabled);
  canvas.setAttribute('aria-label',drumMode ? 'MIDI 드럼 그리드' : '피아노 롤');
  if (drumBus) drumBus.gain.setTargetAtTime(Number(project.drumsEnabled),audio.currentTime,0.006);
}
$('drumMode').onclick = () => {
  if (!drumMode) pianoScroll = roll.scrollTop;
  const column = roll.scrollLeft / trackStep();
  drumMode = !drumMode;
  selectedNotes.clear();
  noteDrag = undefined;
  syncDrumControls();
  paint();
  roll.scrollLeft = column * trackStep();
  roll.scrollTop = drumMode ? 0 : pianoScroll;
};
$('drumPlayback').onclick = () => {
  project.drumsEnabled = !project.drumsEnabled;
  syncDrumControls();
  saveProject();
};
$('settingsToggle').onclick = () => toggleSettings($('settings').hidden);
root.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('export').open && !$('settings').hidden) {
    toggleSettings(false);
    $('settingsToggle').focus();
    return;
  }
  if ($('chorderScreen').hidden || event.defaultPrevented || event.isComposing || event.altKey || $('export').open) return;
  const target = event.target;
  if (target.isContentEditable || target.closest?.('input, textarea, select')) return;
  if ((event.ctrlKey || event.metaKey) && !event.shiftKey) {
    if (event.code === 'KeyZ' && noteHistory.length && !noteDrag) {
      event.preventDefault();
      if (!event.repeat) undoNoteEdit();
    } else if (event.code === 'KeyC' && selectedNotes.size) {
      event.preventDefault();
      if (!event.repeat) copySelection();
    } else if (event.code === 'KeyV' && copiedNotes.length) {
      event.preventDefault();
      if (!event.repeat) pasteSelection();
    }
    return;
  }
  if (event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key === 'Delete' && selectedNotes.size && !noteDrag) {
    event.preventDefault();
    if (!event.repeat) deleteSelection();
    return;
  }
  const space = event.code === 'Space';
  if (!space && event.code !== 'NumpadEnter') return;
  const focusedButton = target.closest?.('button:focus-visible');
  if (space && focusedButton && focusedButton !== $('play')) return;
  event.preventDefault();
  if (!event.repeat) $(space ? 'play' : 'reset').click();
});
for (const id of Object.keys(defaultEditor)) $(id).onchange = () => {
  if (id === 'role') refreshPalette();
  if (['root','rootOctave','quality'].includes(id)) refreshPreset();
  captureEditor();
  saveProject();
};
$('memo').oninput = () => {
  project.memo = $('memo').value;
  saveProject();
};
$('color').onchange = () => {
  project.colors[$('role').value] = $('color').value;
  refreshPalette();
  saveProject();
  paint();
};
$('addColor').onclick = () => {
  const field = $('hexColor');
  const color = '#' + field.value.trim().replace(/^#/,'').toUpperCase();
  if (!hexPattern.test(color)) {
    field.setCustomValidity('6자리 HEX 색상 코드를 입력하세요. 예: #2AFEB7');
    field.reportValidity();
    return;
  }
  const updated = [...new Set([...palette,color])];
  try { vault.setItem(paletteKey,JSON.stringify(updated)); }
  catch { setStatus('색상을 저장하지 못했어요.'); return; }
  palette.add(color);
  refreshPalette();
  field.value = '';
  setStatus(color + ' 색상을 팔레트에 저장했어요.');
};
$('hexColor').oninput = () => $('hexColor').setCustomValidity('');
$('hexColor').onkeydown = event => {
  if (event.key === 'Enter' && !event.isComposing) {
    event.preventDefault();
    $('addColor').click();
  }
};
function appendNote(midi,start,role) {
  project.notes.push({midi,start,role,length:Math.min(Number($('length').value),total() - start)});
}
function gridPoint(event) {
  const bounds = canvas.getBoundingClientRect();
  return {x:event.clientX - bounds.left,y:event.clientY - bounds.top};
}
function pianoGrab(x,y) {
  if (drumMode || $('mode').value !== 'draw' || x < roll.scrollLeft + pianoGutter || y < roll.scrollTop) return;
  const position = (x - pianoGutter) / step;
  const midi = pianoRows[Math.floor(y / row)];
  const note = project.notes.findLast(note => note.midi === midi && note.start <= position &&
    position < Math.min(total(),note.start + note.length));
  if (!note) return;
  const edge = pianoGutter + Math.min(total(),note.start + note.length) * step;
  if (edge - x <= Math.min(7,step / 3)) return {mode:'resize',note};
  if (selectedNotes.has(note)) return {mode:'move',note};
}
canvas.addEventListener('pointerdown', event => {
  skipGridClick = false;
  if ((!touchEdit && event.pointerType !== 'mouse') || !event.isPrimary || event.button !== 0) return;
  const {x,y} = gridPoint(event);
  if (x < roll.scrollLeft + trackGutter() || x >= trackGutter() + trackSteps() * trackStep() ||
      y < Math.max(roll.scrollTop,trackTop()) || y >= trackTop() + activeRows().length * trackRow()) return;
  canvas.focus({preventScroll:true});
  const grab = pianoGrab(x,y);
  noteDrag = {id:event.pointerId,x,y,...grab};
  if (grab?.mode === 'move') {
    noteDrag.notes = [...selectedNotes].filter(note => note.start < total());
  }
  canvas.setPointerCapture(event.pointerId);
});
function dragNotes(event) {
  if (!touchEdit && event.pointerType !== 'mouse') return;
  const {x,y} = gridPoint(event);
  if (noteDrag?.id !== event.pointerId) {
    const mode = pianoGrab(x,y)?.mode;
    canvas.style.cursor = mode === 'resize' ? 'ew-resize' : mode === 'move' ? 'move' : '';
    return;
  }
  const dx = x - noteDrag.x;
  const dy = y - noteDrag.y;
  if (!noteDrag.box && !noteDrag.changes && (noteDrag.mode === 'resize' ? Math.abs(dx) : Math.hypot(dx,dy)) < 5) return;
  if (noteDrag.mode === 'resize') {
    const note = noteDrag.note;
    const visibleLength = Math.min(note.length,total() - note.start);
    const length = clamp(visibleLength + dx / step,1,total() - note.start);
    noteDrag.changes = new Map();
    if (length !== visibleLength) noteDrag.changes.set(note,{...note,length});
    paint();
    return;
  }
  if (noteDrag.mode === 'move') {
    const notes = noteDrag.notes;
    const earliest = Math.min(...notes.map(note => note.start));
    const latest = Math.max(...notes.map(note => Math.min(total(),note.start + note.length)));
    const lowest = Math.min(...notes.map(note => note.midi));
    const highest = Math.max(...notes.map(note => note.midi));
    const time = clamp(dx / step,-earliest,total() - latest);
    const pitch = clamp(-dy / row,lowNote - lowest,highNote - highest);
    noteDrag.changes = new Map();
    if (time || pitch) {
      for (const note of notes) {
        const start = note.start + time;
        noteDrag.changes.set(note,{...note,start,midi:note.midi + pitch,length:Math.min(note.length,total() - start)});
      }
    }
    paint();
    return;
  }
  const left = Math.max(trackGutter(), Math.min(x,noteDrag.x));
  const right = Math.min(trackGutter() + trackSteps() * trackStep(), Math.max(x,noteDrag.x));
  const top = Math.max(trackTop(), Math.min(y,noteDrag.y));
  const bottom = Math.min(trackTop() + activeRows().length * trackRow(), Math.max(y,noteDrag.y));
  noteDrag.box = {left,top,right,bottom};
  selectedNotes = new Set(activeNotes().filter(note => {
    const noteX = trackGutter() + note.start * trackStep();
    const noteY = trackTop() + activeRows().indexOf(note.midi) * trackRow();
    const end = trackGutter() + Math.min(total(),note.start + note.length) * trackStep();
    return note.start < total() && noteX < right && end > left && noteY < bottom && noteY + trackRow() > top;
  }));
  paint();
}
canvas.addEventListener('pointermove', dragNotes);
canvas.addEventListener('pointerleave', () => { canvas.style.cursor = ''; });
function finishNoteDrag(event) {
  if (noteDrag?.id !== event.pointerId) return;
  const commit = event.type === 'pointerup';
  if (commit) dragNotes(event);
  const {box,mode,changes} = noteDrag;
  skipGridClick = Boolean(box || mode);
  noteDrag = undefined;
  if (commit && changes?.size) {
    const occupied = new Set(project.notes.filter(note => !changes.has(note)).map(note => note.start + '/' + note.midi));
    if (mode === 'move' && [...changes.values()].some(note => occupied.has(note.start + '/' + note.midi))) {
      setStatus('같은 위치에 이미 놓인 음이 있어요.');
    } else {
      rememberNoteEdit();
      for (const [note,change] of changes) Object.assign(note,change);
      saveProject();
    }
  }
  if (skipGridClick) paint();
}
canvas.addEventListener('pointerup', finishNoteDrag);
canvas.addEventListener('pointercancel', finishNoteDrag);
canvas.addEventListener('lostpointercapture', finishNoteDrag);

function rememberNoteEdit(track = activeTrack(), expandedTo) {
  noteHistory.push({track,notes:structuredClone(project[track]),bars:project.bars,expandedTo});
  if (noteHistory.length > 50) noteHistory.shift();
}
function deleteSelection() {
  const track = activeTrack();
  const notes = activeNotes().filter(note => !selectedNotes.has(note));
  const count = activeNotes().length - notes.length;
  if (!count) return;
  rememberNoteEdit(track);
  project[track] = notes;
  selectedNotes.clear();
  saveProject();
  paint();
  if (!saveFailed) setStatus(count + '개 노트를 삭제했어요.');
}
function undoNoteEdit() {
  const edit = noteHistory.pop();
  const restoreBars = edit.expandedTo === project.bars;
  const resume = restoreBars && playing;
  if (resume) stop();
  project[edit.track] = edit.notes;
  selectedNotes.clear();
  if (restoreBars) {
    project.bars = edit.bars;
    cursor = Math.min(cursor,total() - 1);
    syncProject();
    captureEditor();
  } else {
    paint();
  }
  saveProject();
  if (!saveFailed) setStatus('노트 편집을 되돌렸어요.');
  if (resume) $('play').click();
}
function copySelection() {
  const notes = [...selectedNotes].filter(note => note.start < total());
  if (!notes.length) return;
  const first = Math.min(...notes.map(note => note.start));
  copiedDrumMode = drumMode;
  copiedNotes = notes.map(note => ({
    ...note,start:note.start - first,length:Math.min(note.length,total() - note.start)
  }));
  setStatus(copiedNotes.length + '개 노트를 복사했어요.');
}
function pasteSelection() {
  if (copiedDrumMode !== drumMode) {
    setStatus('복사한 트랙의 편집 모드에서 붙여넣을 수 있어요.');
    return;
  }
  const start = clamp(cursor,0,total() - 1);
  const notes = copiedNotes.map(note => ({...note,start:note.start + start}));
  const end = Math.max(...notes.map(note => note.start + note.length));
  const bars = Math.max(project.bars,Math.ceil(end / 16));
  if (bars > maxBars) {
    setStatus('16마디 안에 모두 들어오는 위치로 옮겨 붙여넣으세요.');
    return;
  }
  const occupied = new Set(activeNotes().map(note => note.start + '/' + note.midi));
  const inserted = notes.filter(note => !occupied.has(note.start + '/' + note.midi));
  if (!inserted.length) {
    setStatus('이 위치에 같은 음이 이미 있어요.');
    return;
  }
  const extend = bars > project.bars;
  const resume = playing && extend;
  if (resume) stop();
  rememberNoteEdit(activeTrack(),extend ? bars : undefined);
  project.bars = bars;
  activeNotes().push(...inserted);
  selectedNotes = new Set(inserted);
  if (extend) syncProject(); else paint();
  saveProject();
  if (!saveFailed) {
    const skipped = notes.length - inserted.length;
    setStatus(inserted.length + '개 노트를 붙여넣었어요.' + (skipped ? ' 같은 위치의 음 ' + skipped + '개는 건너뛰었어요.' : ''));
  }
  if (resume) $('play').click();
}
canvas.addEventListener('click',event => {
  if (skipPinchClick && event.pointerType !== 'mouse') return;
  if (skipGridClick) {
    skipGridClick = false;
    return;
  }
  const {x,y} = gridPoint(event);
  const midi = activeRows()[Math.floor((y - trackTop()) / trackRow())];
  if (midi === undefined) return;
  if (x < roll.scrollLeft + trackGutter()) { void preview([midi],drumMode); return; }
  const start = Math.floor((x - trackGutter()) / trackStep());
  if (start >= trackSteps()) return;
  selectedNotes.clear();
  if (drumMode) {
    const bars = Math.floor(start / 16) + 1;
    const extend = bars > project.bars;
    const index = project.drums.findIndex(hit => hit.midi === midi && hit.start === start);
    rememberNoteEdit('drums',extend ? bars : undefined);
    if (extend && playing) stop();
    if (extend) project.bars = bars;
    if (index < 0 || extend) {
      if (index < 0) project.drums.push({midi,start,length:1});
      void preview([midi],true);
    } else {
      project.drums.splice(index,1);
    }
    if (extend) syncProject(); else paint();
    saveProject();
    return;
  }
  $('bar').value = Math.floor(start / 16) + 1;
  $('beat').value = Math.floor(start % 16 / 4) + 1;
  captureEditor();
  const role = $('role').value;
  const found = project.notes.map(note => note.midi === midi && note.start <= start && note.start + note.length > start).lastIndexOf(true);
  if ($('mode').value === 'paint') {
    if (found >= 0) {
      if (project.notes[found].role !== role) rememberNoteEdit();
      project.notes[found].role = role;
      void preview([midi]);
    }
  } else if (found >= 0) {
    rememberNoteEdit();
    project.notes.splice(found,1);
  } else {
    rememberNoteEdit();
    appendNote(midi,start,role); void preview([midi]);
  }
  saveProject();
  paint();
});
function presetRoot(octave) {
  return (Number(octave) + 1) * 12 + Number($('root').value);
}
function voicing(octave = $('rootOctave').value, inversion = Number($('inversion').value)) {
  const root = presetRoot(octave);
  const notes = qualities[$('quality').value].map(interval => root + interval);
  for (let turn = 0; turn < inversion; turn++) notes.push(notes.shift() + 12);
  return {root,notes};
}
function refreshPreset(octave = $('rootOctave').value, inversion = $('inversion').value) {
  const octaves = [2,3,4,5].filter(value => voicing(value,0).notes.at(-1) <= highNote);
  selectOptions($('rootOctave'), octaves.map(value => [value,label(presetRoot(value))]));
  $('rootOctave').value = octaves.includes(Number(octave)) ? octave : defaultEditor.rootOctave;
  const options = [];
  const intervals = qualities[$('quality').value];
  for (let turn = 0; turn < intervals.length; turn++) {
    const {notes} = voicing($('rootOctave').value,turn);
    if (notes.at(-1) > highNote) break;
    const name = turn ? turn + '전위' : '기본형';
    options.push([turn,name + ' · ' + notes.map(label).join(' ')]);
  }
  selectOptions($('inversion'),options);
  $('inversion').value = clamp(Number(inversion),0,options.length - 1);
}
$('audition').onclick = () => void preview(voicing().notes);
$('hearBeat').onclick = () => {
  const start = (Number($('bar').value) - 1) * 16 + (Number($('beat').value) - 1) * 4;
  const notes = notesAt(start);
  if (notes.length) void preview(notes);
  else setStatus('선택한 박에 재생할 음이 없어요.');
};
$('insert').onclick = () => {
  const {root,notes} = voicing();
  const start = (Number($('bar').value) - 1) * 16 + (Number($('beat').value) - 1) * 4;
  const inserted = notes.filter(midi => !project.notes.some(note => note.start === start && note.midi === midi));
  if (inserted.length) rememberNoteEdit('notes');
  for (const midi of inserted) appendNote(midi,start,midi % 12 === root % 12 ? 'root' : 'chord');
  saveProject();
  void preview(notes);
  paint();
};
function saveProject(showConfirmation = false) {
  const saved = library[project.id];
  const listingChanged = !saved || saved.title !== project.title || saved.rating !== project.rating;
  try {
    const updated = {...library,[project.id]:structuredClone(project)};
    vault.setItem(storageKey,JSON.stringify(updated));
    library = updated;

    vault.setItem(activeKey,project.id);
    saveFailed = false;
    if (listingChanged) refreshLibrary();
    if (showConfirmation) vault.flush();
  } catch {
    saveFailed = true;
    setStatus('저장하지 못했어요. 브라우저 저장 공간을 확인하세요.');
  }
}
$('save').onclick = () => {
  saveProject(true);
};
function openProject(nextProject, save = true) {
  noteHistory.length = 0;
  cursor = 0;
  selectedNotes.clear();
  roll.scrollLeft = 0;
  project = nextProject;
  setStatus('');
  stop(); syncProject();
  if (save) saveProject();
}
function canSwitch() {
  return !saveFailed || confirm('자동 저장에 실패했어요. 다른 진행을 열까요?');
}
$('new').onclick = () => { if (canSwitch()) openProject(makeProject()); };
$('library').onchange = () => {
  const item = library[$('library').value];
  if (item && canSwitch()) openProject(loadProject(item)); else refreshLibrary();
};
$('deleteProject').onclick = () => {
  const saved = library[project.id];
  if (!saved || !confirm('“' + saved.title + '” 진행을 삭제할까요?')) return;
  const updated = {...library};
  delete updated[saved.id];
  try {
    vault.setItem(storageKey,JSON.stringify(updated));
  } catch {
    setStatus('진행을 삭제하지 못했어요. 브라우저 저장 공간을 확인하세요.');
    return;
  }
  library = updated;

  saveFailed = false;
  const nextProject = Object.values(library)[0];
  // A deleted active ID falls back to the first saved project on reload.
  openProject(nextProject ? loadProject(nextProject) : makeProject(),false);
  setStatus('진행을 삭제했어요.');
};
function download(blob,name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url),60000);
}
$('jpg').onclick = async () => {
  await fontReady;
  const picture = document.createElement('canvas');
  paint(picture,true);
  picture.toBlob(blob => {
    if (blob) download(blob,project.title + '.jpg');
    else setStatus('JPG를 만들지 못했어요.');
  },'image/jpeg',0.93);
};
function feedback() {
  const roleNames = {top:'Top Note',bass:'Bass',root:'Root',leading:'Leading Tone'};
  const groups = new Map();
  const notes = project.notes.filter(note => note.start < total()).sort((a,b) => a.start - b.start || a.midi - b.midi);
  for (const note of notes) {
    const duration = Math.min(note.length,total() - note.start);
    const key = note.start + '/' + duration;
    if (!groups.has(key)) groups.set(key,{start:note.start,duration,notes:[]});
    groups.get(key).notes.push(note);
  }
  const events = [...groups.values()].map(({start,duration,notes}) => {
    const bar = Math.floor(start / 16) + 1;
    const beat = Math.floor(start % 16 / 4) + 1;
    const lines = [
      'Bar ' + bar + ' | Beat ' + beat + ' +' + start % 4 + '/16',
      'Duration: ' + duration + '/16',
      'Notes: ' + notes.map(note => label(note.midi)).join(' '),
      'MIDI: ' + notes.map(note => note.midi).join(' ')
    ];
    const assignedRoles = notes.filter(note => roleNames[note.role])
      .map(note => label(note.midi) + ' (' + roleNames[note.role] + ')');
    if (assignedRoles.length) lines.push('Roles: ' + assignedRoles.join(', '));
    return lines.join('\n');
  });
  const header = ['Project: ' + project.title,'BPM: ' + project.bpm,'Time Signature: 4/4','Pitch Reference: C4=MIDI60'].join('\n');
  const hits = project.drums.filter(hit => hit.start < total())
    .sort((a,b) => a.start - b.start || a.midi - b.midi)
    .map(hit => 'Bar ' + (Math.floor(hit.start / 16) + 1) + ' | Beat ' +
      (Math.floor(hit.start % 16 / 4) + 1) + ' +' + hit.start % 4 + '/16 | ' +
      drumsByMidi.get(hit.midi).name + ' (MIDI ' + hit.midi + ')');
  return [header,'Track: Chord Synth',...events,...(hits.length ? ['Track: MIDI Drum',...hits] : [])].join('\n\n');
}
$('feedback').onclick = () => {
  $('prompt').value = feedback();
  $('exportStatus').textContent = '';
  $('export').showModal();
};
$('close').onclick = () => $('export').close();
$('txt').onclick = () => download(new Blob([$('prompt').value],{type:'text/plain;charset=utf-8'}),project.title+'.txt');
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('prompt').value);
    $('exportStatus').textContent = '복사했어요.';
  } catch {
    $('prompt').focus(); $('prompt').select();
    $('exportStatus').textContent = '선택된 텍스트를 직접 복사하세요.';
  }
};
syncProject();
$('roll').scrollTop = row * 17;
const fontReady = Promise.all([document.fonts.load('400 13px Pretendard'), document.fonts.load('700 22px Pretendard')])
  .then(() => paint(), () => {});

$('drumQuick').onclick = () => $('drumMode').click();
$('undo').onclick = () => { if(noteHistory.length && !noteDrag) undoNoteEdit(); };
$('remove').onclick = deleteSelection;
$('duplicate').onclick = () => { if(selectedNotes.size) copySelection(); };
$('paste').onclick = () => { if(copiedNotes.length) pasteSelection(); };
$('touch').onclick = () => {
  touchEdit = !touchEdit;
  $('touch').setAttribute('aria-pressed',touchEdit);
  roll.style.touchAction = touchEdit ? 'none' : '';
  setStatus(touchEdit ? '드래그로 선택 · 이동 · 길이 조절' : '스크롤 · 두 손가락 확대');
};
$('backup').onclick = () => {
  const projects = {...library,[project.id]:project};
  download(new Blob([JSON.stringify({format:'CHORDER',version:1,projects})],{type:'application/json'}),'CHORDER.json');
};
$('restore').onclick = () => $('file').click();
$('file').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if(!file) return;
  try {
    if(file.size > 4000000) throw Error();
    const source = JSON.parse(await file.text());
    if(signal.aborted) return;
    // MyKit snapshots also contain unrelated private data. Read only the CHORDER slot.
    const items = source.values instanceof Array ? JSON.parse(source.values[0]) :
      source.notes ? [source] : source.projects ?? source;
    const imported = Object.values(items).map(item => {
      const integer = (n,min,max) => Number.isInteger(n) && n>=min && n<=max;
      if(typeof item.title!=='string' || !integer(item.bars,1,16) || !integer(item.bpm,30,300) ||
         !Array.isArray(item.notes) || !Array.isArray(item.drums ?? []) ||
         ![item.loop,item.snap,item.drumsEnabled].every(v=>v==null || typeof v==='boolean') ||
         !integer(item.rating??0,0,5) || typeof (item.memo??'')!=='string') throw Error();
      const check = (n,drum) => {
        if(!integer(n.start,0,255) || !integer(n.length,1,256) ||
           (drum ? !drumsByMidi.has(n.midi) : !integer(n.midi,36,84)||!Object.hasOwn(roles,n.role))) throw Error();
        return {midi:n.midi,start:n.start,length:n.length,...(drum?{}:{role:n.role})};
      };
      const next = makeProject();
      for(const role of Object.keys(roles)) {
        const color = item.colors?.[role];
        if(typeof color==='string' && hexPattern.test(color)) next.colors[role]=color;
      }
      for(const field of Object.keys(defaultEditor)) {
        const value=String(item.editor?.[field]);
        if(field==='bar' ? integer(+value,1,item.bars) :
           field==='inversion' ? integer(+value,0,3) :
           field==='rootOctave' ? integer(+value,2,5) :
           [...$(field).options].some(option=>option.value===value)) next.editor[field]=value;
      }
      return {...next,title:item.title,bars:item.bars,bpm:item.bpm,memo:item.memo??'',rating:item.rating??0,
        loop:item.loop??true,snap:item.snap??true,drumsEnabled:item.drumsEnabled??true,
        notes:item.notes.map(n=>check(n,false)),drums:(item.drums??[]).map(n=>check(n,true))};
    });
    if(!imported.length) throw Error();
    if(!confirm(imported.length+'개 진행을 새 사본으로 추가할까요?')) return;
    for(const item of imported) library[item.id]=item;
    refreshLibrary();
    openProject(imported[0]);
    vault.flush();
  } catch { setStatus('CHORDER 백업 형식을 확인하세요.'); }
};
const observer = new ResizeObserver(()=>paint());
observer.observe(roll);
signal.addEventListener('abort',()=>{
  observer.disconnect();
  stop();
  clearTimeout(statusTimer);
  audio?.close();
},{once:true});
}
