function hush(){ speechRun++; queue = []; synth?.cancel(); }
function voiceFor(lang, id){
  const all = synth ? synth.getVoices() : [];
  const fam = lang.slice(0, 2).toLowerCase();
  const chosen = all.find(v => v.name === prefs.voices[id]);
  if (chosen) return chosen;
  const same = all.filter(v => v.lang.toLowerCase().startsWith(fam));
  const female = same.filter(v => /female|samantha|karen|moira|tessa|zira|aria|jenny|sonia|libby|natasha|google us english|kyoko|nanami|haruka|ayumi|kanya|premwadee|narisa/i.test(v.name));
  const pool = female.length ? female : same;
  return pool.length ? pool[Object.keys(CAST).indexOf(id) % pool.length] : null;
}
function toneFor(id){
  const t = TONE[id] || TONE.ichika;
  return {pitch: Math.min(2, Math.max(0, t.pitch + prefs.pitch)), rate: t.rate * prefs.speed};
}
function speak(text, done = () => {}, id = state.who){
  hush();
  if (!synth) return done();
  let plain = text.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/^\s*(#+|>|[-*•])\s+/gm, '').replace(/\*\*|`|\p{Extended_Pictographic}/gu, '').replace(/_/g, ' ').trim();
  const lang = langOf(plain);
  if (text.includes('```') && lang === 'en-US') plain += ' The code is on your screen.';
  const parts = (plain.match(/[^\n]+?(?:[.!?](?=\s|$)|[。！？]|$)/gm) || [])
    .flatMap(x => x.trim().match(/.{1,180}(\s|$)|.{1,180}/g) || []).map(x => x.trim()).filter(Boolean);
  if (!parts.length) return done();
  const mine = speechRun, voice = voiceFor(lang, id), tone = toneFor(id);
  let left = parts.length;
  const over = () => { if (mine === speechRun && --left === 0) done(); };
  queue = parts.map(part => {
    const u = new SpeechSynthesisUtterance(part);
    u.lang = voice ? voice.lang : lang; if (voice) u.voice = voice;
    u.pitch = tone.pitch; u.rate = tone.rate; u.onend = u.onerror = over;
    return u;
  });
  queue.forEach(u => synth.speak(u));
}

/* call */
const scrollCaps = () => { $('captions').scrollTop = $('captions').scrollHeight; };
const canTalk = () => !!dict && !micBlocked;
const idleText = () => canTalk() ? 'Tap the mic to talk' : 'Type to talk';
const micOn = on => $('mic').setAttribute('aria-pressed', on);
function phase(mode, text){
  $('call').dataset.mode = mode; $('callStatus').textContent = text;
  const busyNow = mode === 'thinking' || mode === 'ringing';
  $('mic').disabled = busyNow;
  document.querySelectorAll('#callIdeas button').forEach(b => b.disabled = busyNow);
}
function paintTime(){
  const t = Math.floor((Date.now() - started) / 1000);
  $('callTime').textContent = String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
}
function connect(){
  clearTimeout(ringer);
  if (started) return;
  started = Date.now(); paintTime(); clock = setInterval(paintTime, 1000);
}
function micUI(){
  const ok = canTalk();
  $('mic').hidden = !ok;
  $('kbd').hidden = !ok;
  $('callForm').hidden = ok;
  $('micNote').textContent = ok ? 'Tap the mic and talk, or pick a question.'
    : micBlocked || (dictChecked ? 'Voice input does not work in this app or browser. Type below and she will still answer out loud.' : 'Getting the microphone ready…');
  if (!synth) $('micNote').textContent = 'This browser cannot play voices, so her replies show as text.';
}
function caption(role, text){
  const box = el('div', null, role === 'user' ? 'cap me' : 'cap');
  const body = el('div'); fill(body, text); box.append(body);
  $('captions').append(box); scrollCaps();
  return body;
}
function subText(text){
  const t = text.replace(/```[\s\S]*?(```|$)/g, ' (code is in the transcript) ').replace(/\s+/g, ' ').trim();
  return t.length > 260 ? t.slice(0, 257) + '…' : t;
}
function say(text){
  const no = callNo;
  phase('speaking', 'Speaking…');
  $('subtitle').textContent = subText(text);
  speak(text, () => { if (onCall && no === callNo && !thinking) phase('idle', idleText()); });
}
function startCall(){
  if (busy || onCall) return;
  const id = state.who, who = CAST[id];
  onCall = true; callNo++; thinking = false; heard = ''; youLine = null; started = 0;
  $('callWho').textContent = who.name;
  $('panelName').textContent = who.name;
  $('subtitle').textContent = '';
  $('callIdeas').replaceChildren(...MODES[state.mode].ideas.map(t => { const b = el('button', t); b.onclick = () => ask(tr(t)); return b; }));
  $('callFace').textContent = '';
  if (faces[id]) { const img = el('img'); img.src = faces[id]; img.alt = ''; $('callFace').append(img); }
  else $('callFace').textContent = who.name[0];
  $('captions').textContent = ''; $('callText').value = ''; $('callTime').textContent = '';
  $('lang').value = LANGS[state.lang] ? state.lang : '';
  micOn(false); phase('ringing', 'Calling…'); micUI();
  $('call').showModal();
  if (synth) { hush(); const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); }
  ringer = setTimeout(() => {
    connect();
    const hello = greetFor(id, $('lang').value);
    caption('assistant', hello); say(hello);
  }, 1400);
}
function dropMic(){
  if (!dict || !dict.active()) return;
  clearTimeout(quiet); discard = true; heard = ''; youLine?.parentElement.remove(); youLine = null; listening = false; micOn(false);
  dict.stop().catch(() => {}).finally(() => { discard = false; heard = ''; });
}
function ask(text){
  if (thinking || !onCall) return;
  dropMic(); turn(text);
}
async function turn(text, line){
  if (thinking || !onCall) return;
  connect(); hush();
  if (line) line.textContent = text; else caption('user', text);
  if (!sample) {
    caption('assistant', ready ? 'I cannot reach Claude from this view. Open the page on claude.ai while signed in.' : 'Still connecting. Try again in a few seconds.');
    return phase('idle', idleText());
  }
  const no = callNo, who = CAST[state.who], list = state.chats[state.who] ||= [];
  const history = list.slice(-10).map(({role, content}) => ({role, content}));
  const lang = $('lang').value;
  const rules = 'You are ' + who.style + ' ' + traitText(who) + ' ' + BASE + ' ' + CALL_RULE + (lang ? ' Reply in ' + LANGS[lang] + '.' : '');
  thinking = true; callCtl = new AbortController(); phase('thinking', 'Thinking…');
  const body = caption('assistant', '…');
  try {
    const r = await sample([{role:'user', content:rules}, {role:'assistant', content:'Understood.'}, ...history, {role:'user', content:text}],
      {cache:false, signal:callCtl.signal, onText:u => { fill(body, u.text); scrollCaps(); }});
    if (no !== callNo) return;
    fill(body, r.text); scrollCaps();
    list.push({role:'user', content:text}, {role:'assistant', content:r.text}); save();
    thinking = false; say(r.text);
  } catch (e) {
    if (no !== callNo) return;
    thinking = false;
    const code = (e && (e.code || e.name)) || 'unknown';
    body.textContent = explain(e || {}, code) + ' (' + code + ')';
    phase('idle', idleText());
  }
}
function hear(text){
  if (!onCall || !listening || discard || !text.trim()) return;
  if (!youLine) youLine = caption('user', '');
  youLine.textContent = text.trim(); scrollCaps();
  clearTimeout(quiet); quiet = setTimeout(stopAndSend, 2500);
}
function sendHeard(){
  clearTimeout(quiet);
  const text = heard.trim() || (youLine ? youLine.textContent.trim() : ''), line = youLine;
  heard = ''; youLine = null; listening = false; micOn(false);
  if (!onCall) return;
  if (!text) { if (!thinking) phase('idle', idleText()); return; }
  turn(text, line);
}
async function stopAndSend(){
  clearTimeout(quiet);
  if (stopping || !dict) return;
  stopping = true;
  try { await dict.stop(); } catch {}
  stopping = false;
  sendHeard();
}

/* study space: stats, focus timer, sounds, exam, shelf, commands */
const SKEY = 'five-desks-stats', DAY = 864e5, POMO = {focus: 25 * 60, break: 5 * 60}, ARC = 2 * Math.PI * 54;
const DEFAULT_STATS = {xp:0, lastDay:'', streak:0, best:0, focusMin:0, exam:'', saved:[], noiseVol:0.5};
let stats = {...DEFAULT_STATS};
try { stats = {...DEFAULT_STATS, ...(JSON.parse(localStorage.getItem(SKEY)) || {})}; } catch {}
const saveStats = () => { try { localStorage.setItem(SKEY, JSON.stringify(stats)); } catch {} };
const dayKey = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const put = (id, text) => { const n = $(id); if (n.textContent !== text) n.textContent = text; };
const levelOf = xp => Math.floor(xp / 100) + 1;

/* toast and confetti */
let toastT = 0;
function toast(text){
  const t = $('toast');
  t.textContent = text; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200);
}
let cvRaf = 0;
function confetti(){
  if (reduced()) return;
  const cv = $('confetti'), g = cv.getContext('2d');
  cv.width = innerWidth; cv.height = innerHeight; cv.hidden = false;
  const cols = ['#0071e3', '#ff6b6b', '#ffd166', '#06d6a0', '#a78bfa', '#ffffff'];
  const bits = Array.from({length: 140}, () => ({
    x: innerWidth / 2 + (Math.random() - .5) * 160, y: innerHeight * .4,
    vx: (Math.random() - .5) * 14, vy: -(Math.random() * 13 + 5),
    s: Math.random() * 7 + 5, a: Math.random() * 6, da: (Math.random() - .5) * .3,
    c: cols[Math.floor(Math.random() * cols.length)]
  }));
  const t0 = performance.now();
  cancelAnimationFrame(cvRaf);
  const step = now => {
    g.clearRect(0, 0, cv.width, cv.height);
    for (const b of bits) {
      b.vy += .38; b.vx *= .99; b.x += b.vx; b.y += b.vy; b.a += b.da;
      g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.fillStyle = b.c;
      g.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); g.restore();
    }
    if (now - t0 < 2800) cvRaf = requestAnimationFrame(step);
    else { g.clearRect(0, 0, cv.width, cv.height); cv.hidden = true; }
  };
  cvRaf = requestAnimationFrame(step);
}

/* xp and streak */
function liveStreak(){
  return stats.lastDay === dayKey() || stats.lastDay === dayKey(new Date(Date.now() - DAY)) ? stats.streak : 0;
}
function paintStats(){
  put('sLevel', 'Level ' + levelOf(stats.xp));
  put('sXp', stats.xp + ' XP');
  $('sBar').style.width = (stats.xp % 100) + '%';
  put('sStreak', liveStreak() + '-day streak');
  put('sFocus', stats.focusMin + ' min focused');
}
function gainXp(n, quiet){
  const today = dayKey();
  if (stats.lastDay !== today) {
    stats.streak = stats.lastDay === dayKey(new Date(Date.now() - DAY)) ? stats.streak + 1 : 1;
    stats.lastDay = today;
    stats.best = Math.max(stats.best, stats.streak);
  }
  const before = levelOf(stats.xp);
  stats.xp += n; saveStats(); paintStats();
  const after = levelOf(stats.xp);
  if (after > before) { confetti(); toast('Level up! You reached level ' + after + '.'); }
  else if (!quiet) toast('+' + n + ' XP');
}
function rewardQuiz(m){
  if (m.rewarded || !m.data.every(x => x.picked != null) || m.data.some(x => x.picked !== Number(x.answer))) return;
  m.rewarded = true; save(); gainXp(50, true); confetti(); toast('Perfect score! +50 XP');
}

/* focus timer */
let tm = {phase:'focus', left:POMO.focus, running:false, endAt:0, id:0};
function paintTimer(){
  const total = POMO[tm.phase];
  put('tTime', String(Math.floor(tm.left / 60)).padStart(2, '0') + ':' + String(tm.left % 60).padStart(2, '0'));
  put('tPhase', tm.phase === 'focus' ? 'Focus' : 'Break');
  $('tRing').style.strokeDashoffset = (ARC * tm.left / total) + 'px';
  $('tRing').style.opacity = tm.left < total ? '1' : '0';
  put('tGo', tm.running ? 'Pause' : tm.left < total ? 'Resume' : 'Start');
}
function stopTm(){ clearInterval(tm.id); tm.id = 0; tm.running = false; }
function tmTick(){
  tm.left = Math.max(0, Math.ceil((tm.endAt - Date.now()) / 1000));
  if (tm.left === 0) return finishTm();
  paintTimer();
}
function toggleTm(){
  fxCtx();
  if (tm.running) { tmTick(); stopTm(); }
  else if (tm.left > 0) { tm.endAt = Date.now() + tm.left * 1000; tm.running = true; tm.id = setInterval(tmTick, 250); }
  paintTimer();
}
function resetTm(){ stopTm(); tm = {...tm, phase:'focus', left:POMO.focus}; paintTimer(); }
function skipTm(){
  stopTm();
  const phase = tm.phase === 'focus' ? 'break' : 'focus';
  tm = {...tm, phase, left:POMO[phase]}; paintTimer();
}
function finishTm(){
  stopTm(); chime();
  if (tm.phase === 'focus') {
    stats.focusMin += POMO.focus / 60; gainXp(25, true);
    tm = {...tm, phase:'break', left:POMO.break};
    toast(CAST[state.who].name + ' says: Break time. Stretch and drink some water.');
  } else {
    tm = {...tm, phase:'focus', left:POMO.focus};
    toast('Break over. Back to work.');
  }
  paintTimer();
}

/* sounds */
let fx = null, noiseSrc = null, noiseAmp = null;
function fxCtx(){
  if (!fx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; fx = new C(); }
  if (fx.state === 'suspended') fx.resume();
  return fx;
}
function chime(){
  const a = fxCtx(); if (!a) return;
  [660, 880, 990].forEach((hz, i) => {
    const t = a.currentTime + i * 0.28, o = a.createOscillator(), g = a.createGain();
    o.type = 'sine'; o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.95);
  });
}
function noiseBuffer(a, kind){
  const len = a.sampleRate * 4, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0), p = [0, 0, 0, 0, 0, 0, 0];
  let brown = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'brown') { brown = (brown + 0.02 * w) / 1.02; d[i] = brown * 3.5; }
    else if (kind === 'rain') {
      p[0] = 0.99886 * p[0] + w * 0.0555179; p[1] = 0.99332 * p[1] + w * 0.0750759; p[2] = 0.969 * p[2] + w * 0.153852;
      p[3] = 0.8665 * p[3] + w * 0.3104856; p[4] = 0.55 * p[4] + w * 0.5329522; p[5] = -0.7616 * p[5] - w * 0.016898;
      d[i] = (p[0] + p[1] + p[2] + p[3] + p[4] + p[5] + p[6] + w * 0.5362) * 0.11; p[6] = w * 0.115926;
    } else d[i] = w * 0.5;
  }
  return buf;
}
function setNoise(kind){
  if (noiseSrc) { noiseSrc.stop(); noiseSrc.disconnect(); noiseAmp.disconnect(); noiseSrc = null; noiseAmp = null; }
  const a = kind === 'off' ? null : fxCtx();
  if (!a) return;
  const src = a.createBufferSource(), amp = a.createGain();
  src.buffer = noiseBuffer(a, kind); src.loop = true;
  amp.gain.value = stats.noiseVol * 0.4;
  src.connect(amp).connect(a.destination); src.start();
  noiseSrc = src; noiseAmp = amp;
}

/* exam countdown */
function paintExam(){
  if (!stats.exam) return put('examOut', 'Set a date');
  const [y, m, d] = stats.exam.split('-').map(Number), today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((new Date(y, m - 1, d) - today) / DAY);
  if (days > 0) return put('examOut', days === 1 ? '1 day left' : days + ' days left');
  if (days === 0) return put('examOut', 'Exam day! You have got this.');
  put('examOut', days === -1 ? 'Exam was 1 day ago' : 'Exam was ' + (-days) + ' days ago');
}

/* shelf and exports */
function paintShelfCount(){ put('shelfBtn', 'Shelf (' + stats.saved.length + ')'); }
function saveAnswer(m, btn){
  if (stats.saved.some(x => x.text === m.content)) return;
  stats.saved.unshift({who: state.who, at: Date.now(), text: m.content});
  stats.saved.length = Math.min(stats.saved.length, 200);
  saveStats(); paintShelfCount();
  if (btn) { btn.textContent = 'Saved'; btn.disabled = true; }
  toast('Saved to your shelf.');
}
function answerRow(m){
  const row = el('div', null, 'answer-tools');
  const again = text => () => { if (busy) return; $('q').value = text; run(); };
  const simpler = el('button', 'Simpler'), deeper = el('button', 'Go deeper'), draw = el('button', 'Draw it'), quiz = el('button', 'Quiz me on this'), keep = el('button', 'Save');
  simpler.onclick = again('Explain that more simply, in a few short sentences.');
  deeper.onclick = again('Go deeper on that, with one more worked example.');
  quiz.onclick = () => { if (!busy) run('quiz'); };
  keep.onclick = () => saveAnswer(m, keep);
  if (stats.saved.some(x => x.text === m.content)) { keep.textContent = 'Saved'; keep.disabled = true; }
  draw.onclick = () => { if (busy) return; $('q').value = DRAW_PROMPT; run(); };
  row.append(simpler, deeper, draw, quiz, keep);
  return row;
}
function openShelf(){ paintShelf(); $('shelf').showModal(); }
function paintShelf(){
  const box = $('shelfList');
  box.textContent = '';
  if (!stats.saved.length) return box.append(el('p', 'Nothing saved yet. Tap Save under an answer.', 'note'));
  stats.saved.forEach((s, i) => {
    const card = el('div', null, 'shelfcard'), who = el('span', null, 'who');
    who.append(avatar(s.who), CAST[s.who].name, el('small', ' · ' + new Date(s.at).toLocaleDateString(LANG_TAG[uiLang()] || 'en-US', {month: 'short', day: 'numeric'}), 'mute'));
    const body = el('div'); fill(body, s.text);
    const row = el('div', null, 'row'), del = el('button', 'Delete');
    del.onclick = () => { stats.saved.splice(i, 1); saveStats(); paintShelfCount(); paintShelf(); };
    row.append(copyButton('Copy', s.text), del);
    card.append(who, body, row);
    box.append(card);
  });
}
let downloads = null;
(async () => {
  try { downloads = window.claude ? await window.claude.use('downloads') : null; } catch {}
})();
function download(name, text){
  if (downloads) { downloads.save({filename: name, data: text}).catch(() => {}); return; }
  const url = URL.createObjectURL(new Blob([text], {type: 'text/markdown'}));
  const a = el('a'); a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
function exportShelf(){
  if (!stats.saved.length) return toast('Nothing saved yet. Tap Save under an answer.');
  download('five-desks-shelf.md', '# Five Desks shelf\n\n' + stats.saved.map(s => '## ' + CAST[s.who].name + ' · ' + dayKey(new Date(s.at)) + '\n\n' + s.text).join('\n\n') + '\n');
}
function exportChat(){
  const list = state.chats[state.who] || [];
  if (!list.length) return toast('Nothing to export yet.');
  const who = CAST[state.who].name;
  download('five-desks-' + state.who + '-chat.md', '# Chat with ' + who + '\n\n' + list.map(m => (m.role === 'user' ? '**You:** ' : '**' + who + ':** ') + m.content).join('\n\n') + '\n');
}

/* command palette */
let palItems = [], palIdx = 0;
function commands(){
  const cmds = [];
  for (const [id, c] of Object.entries(CAST)) cmds.push(['Switch to ' + c.name, () => pick(id)]);
  for (const k of Object.keys(MODES)) cmds.push(['Mode: ' + k[0].toUpperCase() + k.slice(1), () => { state.mode = k; save(); drawModes(); if (!busy) drawChat(); }]);
  for (const k of Object.keys(TOOLS)) cmds.push(['Tool: ' + TOOLS[k].label, () => run(k)]);
  cmds.push(
    ['Start a voice call', startCall],
    ['Start or pause focus timer', toggleTm],
    ['Reset focus timer', resetTm],
    ['Open shelf', openShelf],
    ['Export chat', exportChat],
    ['New chat', () => $('clear').click()],
    ['Open settings', openSettings],
    ['Set exam date', () => $('examDate').focus()],
    ['Focus the question box', () => $('q').focus()]
  );
  return cmds;
}
function openPalette(){ $('palQ').value = ''; paintPal(''); $('palette').showModal(); $('palQ').focus(); }
function paintPal(q){
  const needle = q.trim().toLowerCase();
  palItems = commands().filter(([label]) => !needle || label.toLowerCase().includes(needle) || tr(label).toLowerCase().includes(needle));
  palIdx = 0;
  const box = $('palList');
  box.textContent = '';
  if (!palItems.length) return box.append(el('p', 'No matching commands.', 'note'));
  palItems.forEach(([label], i) => {
    const b = el('button', label);
    b.setAttribute('role', 'option');
    b.onclick = () => runPal(i);
    b.onmouseenter = () => { palIdx = i; markPal(); };
    box.append(b);
  });
  markPal();
}
function markPal(){
  const btns = $('palList').querySelectorAll('button');
  btns.forEach((b, i) => b.classList.toggle('on', i === palIdx));
  if (btns[palIdx]) btns[palIdx].scrollIntoView({block: 'nearest'});
}
function runPal(i){
  const item = palItems[i];
  if (!item) return;
  $('palette').close();
  item[1]();
}

/* wiring: study space */
$('tGo').onclick = toggleTm; $('tSkip').onclick = skipTm; $('tReset').onclick = resetTm;
$('noise').onchange = e => setNoise(e.target.value);
$('noiseVol').oninput = e => { stats.noiseVol = Number(e.target.value); saveStats(); if (noiseAmp) noiseAmp.gain.value = stats.noiseVol * 0.4; };
$('examDate').onchange = e => { stats.exam = e.target.value; saveStats(); paintExam(); };
$('shelfBtn').onclick = openShelf;
$('shelfDone').onclick = () => $('shelf').close();
$('shelfExport').onclick = exportShelf;
$('exportChat').onclick = exportChat;
$('palBtn').onclick = openPalette;
$('palQ').oninput = e => paintPal(e.target.value);
$('palQ').onkeydown = e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (!palItems.length) return;
    palIdx = (palIdx + (e.key === 'ArrowDown' ? 1 : -1) + palItems.length) % palItems.length;
    markPal();
  } else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); runPal(palIdx); }
};
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k') return;
  if ($('call').open || $('settings').open || $('shelf').open) return;
  e.preventDefault();
  if ($('palette').open) $('palette').close(); else openPalette();
});

/* standalone AI: any chat endpoint in OpenAI style, set by the viewer */
let ai = {url:'', key:'', model:''};
try { ai = {...ai, ...(JSON.parse(localStorage.getItem('five-desks-ai')) || {})}; } catch {}
function aiErr(code, msg){ const e = new Error(msg || code); e.code = code; return e; }
async function aiChat(messages, opts = {}){
  if (!ai.url || !ai.key || !ai.model) throw aiErr('not_set');
  let res;
  try {
    res = await fetch(ai.url.replace(/\/+$/, '') + '/chat/completions', {
      method: 'POST', signal: opts.signal, cache: 'no-store',
      headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + ai.key},
      body: JSON.stringify({model: ai.model, messages})
    });
  } catch (e) { if (e.name === 'AbortError') throw e; throw aiErr('network', e.message); }
  if (res.status === 429) throw aiErr('rate_limited');
  if (!res.ok) throw aiErr('bad_key', 'HTTP ' + res.status);
  const data = await res.json().catch(() => null);
  const choice = data && data.choices && data.choices[0];
  if (!choice || !choice.message) throw aiErr('empty_completion');
  return {text: String(choice.message.content || '').trim(), truncated: choice.finish_reason === 'length', sources: []};
}
function makeSample(){
  const s = (messages, opts) => aiChat(messages, opts);
  s.json = async (prompt, opts) => {
    const r = await aiChat([{role:'user', content: prompt + '\nReturn only valid JSON, with no other text.'}], opts);
    const t = r.text.replace(/^```(json)?/i, '').replace(/```$/, '').trim();
    const a = t.indexOf('['), b = t.lastIndexOf(']');
    try { return JSON.parse(a >= 0 && b > a ? t.slice(a, b + 1) : t); } catch { throw aiErr('invalid_json'); }
  };
  s.limits = async () => ({webSearch: false});
  return s;
}
const aiKeys = {apiUrl:'url', apiKey:'key', apiModel:'model'};
Object.entries(aiKeys).forEach(([id, k]) => $(id).addEventListener('change', e => {
  ai[k] = e.target.value.trim();
  try { localStorage.setItem('five-desks-ai', JSON.stringify(ai)); } catch {}
}));

/* wiring: main page */
$('send').onclick = () => run();
$('spot').onclick = () => $('file').click();
$('file').onchange = e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  const url = URL.createObjectURL(file), img = new Image(), who = state.who;
  const bad = () => status('That picture could not be read. Try a JPG or PNG.');
  img.onload = () => {
    URL.revokeObjectURL(url);
    if (!img.naturalWidth || who !== state.who) return bad();
    pending = {img, who};
    $('zoom').value = 1; $('px').value = 0.5; $('py').value = 0.3;
    $('crop').hidden = false; frame(); status('');
  };
  img.onerror = () => { URL.revokeObjectURL(url); bad(); };
  img.src = url;
};
for (const id of ['zoom','px','py']) $(id).oninput = frame;
$('saveFace').onclick = () => { if (!pending) return; faces[pending.who] = $('preview').toDataURL('image/jpeg', 0.92); closeCrop(); keepFaces(); };
$('cancelFace').onclick = closeCrop;
$('removeFace').onclick = () => { delete faces[state.who]; closeCrop(); keepFaces(); };
document.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => run(b.dataset.tool));
$('stop').onclick = () => ctl && ctl.abort();
$('clear').onclick = () => { state.chats[state.who] = []; save(); status(''); drawChat(); };
$('q').oninput = e => { state.q = e.target.value; save(); };
$('q').onkeydown = e => {
  if (e.key !== 'Enter' || e.isComposing) return;
  if (e.ctrlKey || e.metaKey || (!e.shiftKey && matchMedia('(pointer: fine)').matches)) { e.preventDefault(); run(); }
};
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { state.mode = b.dataset.mode; save(); drawModes(); if (!busy) drawChat(); });

/* wiring: settings */
$('gear').onclick = openSettings;
$('setDone').onclick = () => $('settings').close();
$('thinking').onchange = e => { prefs.thinking = e.target.value; savePrefs(); };
$('ideasSw').onclick = () => { prefs.ideas = !prefs.ideas; savePrefs(); setSwitch($('ideasSw'), prefs.ideas); if (!busy) drawChat(); };
$('speakSw').onclick = () => { prefs.autoSpeak = !prefs.autoSpeak; savePrefs(); setSwitch($('speakSw'), prefs.autoSpeak); };
document.querySelectorAll('[data-theme-set]').forEach(b => b.onclick = () => { prefs.theme = b.dataset.themeSet; prefs.themeChosen = true; savePrefs(); applyPrefs(); syncSettings(); });
document.querySelectorAll('[data-text-set]').forEach(b => b.onclick = () => { prefs.text = b.dataset.textSet; savePrefs(); applyPrefs(); syncSettings(); });
$('motion').onchange = e => { prefs.motion = e.target.value; savePrefs(); applyPrefs(); };
$('voiceRows').onchange = e => { const id = e.target.dataset.voice; if (!id) return; prefs.voices[id] = e.target.value; savePrefs(); };
$('voiceRows').onclick = e => { const id = e.target.dataset.test; if (!id || !synth) return; speak(greetFor(id, state.lang), undefined, id); };
$('speed').oninput = e => { prefs.speed = Number(e.target.value); savePrefs(); paintSliders(); };
$('pitch').oninput = e => { prefs.pitch = Number(e.target.value); savePrefs(); paintSliders(); };
$('clearOne').onclick = e => sure(e.currentTarget, 'Tap again to clear this chat', () => { state.chats[state.who] = []; save(); status(''); drawChat(); syncSettings(); });
$('clearAll').onclick = e => sure(e.currentTarget, 'Tap again to delete every chat', () => { state.chats = {}; save(); drawChat(); syncSettings(); });
$('clearFaces').onclick = e => sure(e.currentTarget, 'Tap again to remove every picture', () => { faces = {}; keepFaces(); syncSettings(); });
$('resetPrefs').onclick = e => sure(e.currentTarget, 'Tap again to reset settings', () => { prefs = {...DEFAULT_PREFS, voices:{}}; savePrefs(); applyPrefs(); syncSettings(); });

/* wiring: call */
$('callBtn').onclick = startCall;
$('kbd').onclick = () => { const f = $('callForm'); f.hidden = !f.hidden; $('kbd').setAttribute('aria-expanded', String(!f.hidden)); if (!f.hidden) $('callText').focus(); };
$('transBtn').onclick = () => { const c = $('captions'), show = c.hidden; c.hidden = !show; $('transBtn').setAttribute('aria-pressed', String(show)); };
$('mic').onclick = () => {
  if (!dict) return;
  if (dict.active()) return stopAndSend();
  if (thinking) return;
  connect(); hush(); heard = ''; youLine = null; listening = true;
  const lang = $('lang').value;
  dict.start(lang ? {language: LANG_TAG[lang]} : {}).catch(e => {
    if (!onCall || e.code === 'stopped') return;
    micOn(false);
    if (e.code === 'not_granted') micBlocked = 'The microphone was not allowed. Type below and she will still answer out loud.';
    else if (e.code === 'unavailable' && !lang) micBlocked = 'Voice input is not available here. Type below and she will still answer out loud.';
    micUI();
    phase('idle', e.code === 'unavailable' && lang ? 'No voice input for that language. Try Auto.' : micBlocked ? 'Type to talk' : 'The mic did not start. Tap to try again.');
  });
  micOn(true); phase('listening', 'Listening…');
};
$('callForm').onsubmit = e => {
  e.preventDefault();
  const text = $('callText').value.trim();
  if (!text || thinking || !onCall) return;
  $('callText').value = '';
  dropMic();
  turn(text);
};
$('lang').onchange = e => { setLang(e.target.value); if (dict && dict.active()) stopAndSend(); };
$('answerLang').onchange = e => setLang(e.target.value);
$('uiLang').onchange = e => { prefs.uiLang = e.target.value; savePrefs(); translatePage(); };
$('end').onclick = () => $('call').close();
$('call').onclose = () => {
  onCall = false; callNo++; thinking = false;
  clearTimeout(ringer); clearTimeout(quiet); clearInterval(clock);
  hush(); callCtl?.abort(); heard = ''; youLine = null; listening = false;
  if (dict && dict.active()) dict.stop().catch(() => {});
  drawChat();
};

/* start */
const watch = new ResizeObserver(list => list.forEach(x => slide(x.target)));
watch.observe($('cast')); watch.observe($('modes'));
function start(kept){
  try { state = {...state, ...JSON.parse(localStorage.getItem(KEY) || '{}')}; } catch {}
  if (kept && kept.chats) state = kept;
  if (!CAST[state.who]) state.who = 'ichika';
  if (!MODES[state.mode]) state.mode = 'study';
  if (state.tier === 'complex' && !localStorage.getItem(PKEY)) { prefs.thinking = 'complex'; savePrefs(); }
  fillLangs($('lang'), state.lang); fillLangs($('answerLang'), state.lang);
  fillUI();
  $('q').value = state.q || '';
  drawAll();
  paintStats(); paintExam(); paintTimer(); paintShelfCount();
  $('noiseVol').value = stats.noiseVol; $('examDate').value = stats.exam || '';
}
window.claude?.hot?.snapshot(() => state);
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
if (synth) { synth.onvoiceschanged = () => { if ($('settings').open) buildVoiceRows(); }; synth.getVoices(); }

(async () => {
  sample = makeSample();
  ready = true;
  if (sample) { try { canSearch = !!(await sample.limits()).webSearch; } catch {} }
  setBusy(busy);
  drawModes();
  if (!sample) status('The AI is not available in this view. Open the page on claude.ai while signed in.');
})();
(async () => {
  try { dict = window.claude ? await window.claude.use('dictation') : null; } catch {}
  dictChecked = true;
  if (dict) {
    dict.onPartial(({text}) => { if (text) hear(heard + text); });
    dict.onFinal(({text}) => { heard += text; hear(heard); });
    dict.onState(({state:mic, reason}) => {
      if (!onCall || mic !== 'idle') return;
      micOn(false);
      if (reason === 'stopped') return;
      if (heard.trim() || youLine) sendHeard();
      else if ($('call').dataset.mode === 'listening') phase('idle', idleText());
    });
  }
  if (onCall) micUI();
})();

/* Draw it: the sister can answer with one simple picture (SVG) */
if (typeof UI_TEXT !== 'undefined') {
  UI_TEXT.zh['Draw it'] = '画一画';
  UI_TEXT.ja['Draw it'] = '絵で見せて';
  UI_TEXT.ru['Draw it'] = 'Нарисовать';
}
const DRAW_PROMPT = 'Draw one very simple picture that explains your last answer. Reply with only one SVG image, starting with <svg viewBox="0 0 320 220" xmlns="http://www.w3.org/2000/svg"> and using simple shapes and short labels. No other text.';
function cleanSvg(text){
  const m = String(text || '').match(/<svg[\s\S]*?<\/svg>/i);
  if (!m) return null;
  let s = m[0]
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|xlink:href)\s*=\s*("\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '');
  if (!/xmlns=/.test(s)) s = s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  return s;
}
const showBeforeDraw = show;
show = function(body, m){
  const svg = m && m.role === 'assistant' && !m.pending ? cleanSvg(m.content) : null;
  if (!svg) return showBeforeDraw(body, m);
  const img = document.createElement('img');
  img.alt = 'Drawing';
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  img.style.cssText = 'display:block;max-width:100%;height:auto;background:#fff;border-radius:12px;margin:6px 0';
  const rest = String(m.content).replace(/<svg[\s\S]*?<\/svg>/i, '').replace(/```[a-z]*/gi, '').trim();
  fill(body, rest);
  body.prepend(img);
};
