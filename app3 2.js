/* settings and motion */
const KEY = 'five-desks', PKEY = 'five-desks-prefs', FACES = 'five-desks-faces';
const DEFAULT_PREFS = {thinking:'default', theme:'light', themeChosen:false, uiLang:'', text:'standard', motion:'system', autoSpeak:false, ideas:true, speed:1, pitch:0, voices:{}};
let prefs = {...DEFAULT_PREFS, voices:{}};
try { const saved = JSON.parse(localStorage.getItem(PKEY) || 'null'); if (saved) prefs = {...DEFAULT_PREFS, ...saved, voices:{...(saved.voices || {})}}; } catch {}
if (!prefs.themeChosen) prefs.theme = 'light';
const savePrefs = () => { try { localStorage.setItem(PKEY, JSON.stringify(prefs)); } catch {} };
const reduceMq = matchMedia('(prefers-reduced-motion: reduce)');
const darkMq = matchMedia('(prefers-color-scheme: dark)');
const reduced = () => prefs.motion === 'reduce' || (prefs.motion !== 'full' && reduceMq.matches);
function applyPrefs(){
  const root = document.documentElement;
  root.dataset.theme = prefs.theme === 'auto' ? (darkMq.matches ? 'dark' : 'light') : prefs.theme;
  root.dataset.text = prefs.text;
  root.dataset.motion = reduced() ? 'reduce' : 'full';
}
[reduceMq, darkMq].forEach(m => (m.addEventListener ? m.addEventListener('change', applyPrefs) : m.addListener(applyPrefs)));
applyPrefs();

/* conversation state */
let state = {who:'ichika', mode:'study', chats:{}, q:'', lang:''};
let sample = null, canSearch = false, busy = false, ctl = null, timer = null, ready = false, fresh = null;
let faces = {}, pending = null;
try { faces = JSON.parse(localStorage.getItem(FACES)) || {}; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
const status = t => { $('status').textContent = t || ''; };

function avatar(id){
  if (!faces[id]) return el('span', CAST[id].name[0], 'av');
  const img = el('img', null, 'av'); img.src = faces[id]; img.alt = '';
  return img;
}
function drawSpot(){
  const spot = $('spot'), url = faces[state.who], name = CAST[state.who].name;
  spot.textContent = ''; spot.className = url ? 'face has' : 'face';
  if (url) { const img = el('img'); img.src = url; img.alt = ''; spot.append(img); }
  else spot.textContent = '+ Add face';
  spot.setAttribute('aria-label', (url ? 'Change' : 'Add') + ' picture for ' + name);
  $('removeFace').hidden = !url;
}
function closeCrop(){ pending = null; $('crop').hidden = true; }
function frame(){
  if (!pending) return;
  const img = pending.img, side = Math.min(img.naturalWidth, img.naturalHeight) / $('zoom').value;
  const x = (img.naturalWidth - side) * $('px').value, y = (img.naturalHeight - side) * $('py').value;
  const cv = $('preview'), g = cv.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height);
  g.drawImage(img, x, y, side, side, 0, 0, cv.width, cv.height);
}
function keepFaces(){
  let kept = true;
  try { localStorage.setItem(FACES, JSON.stringify(faces)); } catch { kept = false; }
  drawCast(); if (!busy) drawChat();
  status(kept ? '' : 'The change works now but could not be saved for next time.');
}
function copyButton(label, text){
  const b = el('button', label);
  b.onclick = () => navigator.clipboard.writeText(text).then(() => b.textContent = 'Copied', () => b.textContent = 'Select the text to copy');
  return b;
}
function listenButton(text){
  const b = el('button', '▶ Listen', 'listen');
  b.onclick = () => synth && synth.speaking ? hush() : speak(text);
  return b;
}
function fill(box, text){
  box.textContent = '';
  text.split('```').forEach((part, i) => {
    if (i % 2 === 0) { if (part.trim()) box.append(el('span', part.trim(), 'txt')); return; }
    const nl = part.indexOf('\n');
    const lang = nl >= 0 ? part.slice(0, nl).trim() : '';
    const code = part.slice(nl + 1).replace(/\n$/, '');
    const wrap = el('div', null, 'code'), bar = el('div', null, 'bar');
    bar.append(el('span', lang || 'code'), copyButton('Copy', code));
    wrap.append(bar, el('pre', code));
    box.append(wrap);
  });
}
function drawQuiz(box, m){
  box.textContent = '';
  m.data.forEach((item, n) => {
    const card = el('div', null, item === fresh ? 'qz now' : 'qz'); card.append(el('b', (n + 1) + '. ' + item.q));
    item.options.forEach((o, i) => {
      const b = el('button', o, 'opt');
      if (item.picked != null) {
        b.disabled = true;
        if (i === Number(item.answer)) { b.classList.add('good'); b.textContent = '✓ ' + o; }
        else if (i === item.picked) { b.classList.add('bad'); b.textContent = '✗ ' + o; }
      }
      b.onclick = () => { item.picked = i; fresh = item; save(); drawQuiz(box, m); fresh = null; rewardQuiz(m); };
      card.append(b);
    });
    if (item.picked != null && item.why) card.append(el('p', item.why));
    box.append(card);
  });
  if (m.data.every(x => x.picked != null))
    box.append(el('b', 'Score: ' + m.data.filter(x => x.picked === Number(x.answer)).length + ' / ' + m.data.length));
}
function drawCards(box, m, dir){
  box.textContent = '';
  const at = m.at || 0, c = m.data[at];
  const face = el('button', null, 'flash' + (dir ? (dir > 0 ? ' from-right' : ' from-left') : ''));
  const inner = el('span', null, 'inner'), front = el('span', c.front, 'side'), back = el('span', c.back, 'side back');
  back.setAttribute('aria-hidden', 'true');
  inner.append(front, back); face.append(inner);
  face.onclick = () => { const f = face.classList.toggle('flipped'); front.setAttribute('aria-hidden', f); back.setAttribute('aria-hidden', !f); };
  const go = d => { m.at = (at + d + m.data.length) % m.data.length; save(); drawCards(box, m, d); };
  const prev = el('button', 'Previous'), next = el('button', 'Next'), row = el('div', null, 'row');
  prev.onclick = () => go(-1); next.onclick = () => go(1);
  row.append(prev, next, el('span', (at + 1) + ' of ' + m.data.length + ' · tap the card to flip', 'mute'));
  box.append(face, row);
}
function drawLesson(box, m, playing){
  clearTimeout(timer); box.textContent = '';
  const at = m.at || 0, s = m.data[at], last = at === m.data.length - 1;
  if (last) playing = false;
  const screen = el('div', null, 'screen');
  screen.append(el('small', 'Part ' + (at + 1) + ' of ' + m.data.length), el('h3', s.title), el('div', s.text));
  const prog = el('div', null, 'prog'), done = el('i');
  done.style.setProperty('--from', at / m.data.length); done.style.setProperty('--to', (at + 1) / m.data.length);
  prog.append(done);
  const row = el('div', null, 'row');
  const play = el('button', playing ? 'Pause' : last ? 'Replay' : 'Play', 'primary');
  const back = el('button', 'Back'), next = el('button', 'Next');
  const goTo = (n, run) => { m.at = n; save(); drawLesson(box, m, run); };
  play.onclick = () => last ? goTo(0, true) : drawLesson(box, m, !playing);
  back.disabled = at === 0; next.disabled = last;
  back.onclick = () => goTo(at - 1); next.onclick = () => goTo(at + 1);
  row.append(play, back, next);
  box.append(screen, prog, row);
  if (playing) timer = setTimeout(() => { if (box.isConnected) goTo(at + 1, true); }, Math.max(5000, String(s.text).length * 65));
}
function show(body, m){
  if (m.kind === 'quiz') drawQuiz(body, m);
  else if (m.kind === 'cards') drawCards(body, m);
  else if (m.kind === 'lesson') drawLesson(body, m);
  else {
    fill(body, m.content);
    if (m.kind === 'notes') body.append(copyButton('Copy notes', m.content));
    if (m.role === 'assistant' && !m.pending && synth) body.append(listenButton(m.content));
  }
}
function addSources(box, list){
  const good = (list || []).filter(s => /^https?:\/\//i.test(s.url)).slice(0, 8);
  if (!good.length) return;
  const d = el('div', 'Sources', 'src');
  good.forEach(s => { const a = el('a', s.title || s.url); a.href = s.url; a.target = '_blank'; a.rel = 'noopener'; d.append(a); });
  box.append(d);
}
function bubble(m){
  const box = el('div', null, m.role === 'user' ? 'msg me' : 'msg');
  if (m.role !== 'user') { const who = el('span', null, 'who'); who.append(avatar(state.who), CAST[state.who].name); box.append(who); }
  const body = el('div'); box.append(body);
  $('log').append(box);
  show(body, m);
  addSources(box, m.sources);
  if (m.answer) box.append(answerRow(m));
  return {box, body};
}
function slide(box){
  let pill = box.querySelector('.pill');
  if (!pill) {
    pill = el('span', null, 'pill'); pill.setAttribute('aria-hidden', 'true'); box.prepend(pill);
    requestAnimationFrame(() => requestAnimationFrame(() => pill.classList.add('go')));
  }
  const on = box.querySelector('[aria-pressed=true]'), ok = !!(on && on.offsetWidth);
  box.classList.toggle('slid', ok);
  if (ok) Object.assign(pill.style, {width: on.offsetWidth + 'px', height: on.offsetHeight + 'px', transform: 'translate(' + on.offsetLeft + 'px,' + on.offsetTop + 'px)'});
}
function replay(node){ node.classList.remove('in'); void node.offsetWidth; node.classList.add('in'); }
const TINT = {
  ichika:{c:'#f2730c', d:'#c25d05'},
  nino:{c:'#e6418f', d:'#bf2f74'},
  miku:{c:'#1a7fe0', d:'#0d62b8'},
  yotsuba:{c:'#1fa35a', d:'#16854a'},
  itsuki:{c:'#e0283c', d:'#b81d2e'}
};
function tint(id){
  const t = TINT[id] || TINT.miku, s = document.documentElement.style;
  s.setProperty('--acc', t.c);
  s.setProperty('--acc-soft', t.c + '26');
  s.setProperty('--fill', t.c + '14');
  s.setProperty('--glow', t.c + '59');
  s.setProperty('--ring', t.c + '2e');
  s.setProperty('--press', t.d);
  s.setProperty('--wash', t.c + '29');
}
function pick(id){
  if (busy || id === state.who) return;
  hush(); state.who = id; save(); status(''); closeCrop(); drawAll();
  replay($('spot')); replay($('about')); replay($('log'));
}
function drawCast(){
  tint(state.who);
  const bar = $('cast');
  for (const [id, c] of Object.entries(CAST)) {
    let b = bar.querySelector('[data-who="' + id + '"]');
    if (!b) { b = el('button'); b.dataset.who = id; b.onclick = () => pick(id); bar.append(b); }
    b.replaceChildren(avatar(id), c.name);
    b.setAttribute('aria-pressed', id === state.who);
    b.disabled = busy;
  }
  $('name').textContent = CAST[state.who].name;
  $('callLabel').textContent = 'Call ' + CAST[state.who].name;
  $('about').textContent = CAST[state.who].about;
  drawTraits(CAST[state.who]);
  drawSpot();
  slide(bar);
}
function drawTraits(c){
  $('traits').replaceChildren(...[['Talent', c.talent], ['Special talent', c.special], ['Weaker at', c.weak]].map(([k, v]) => {
    const t = el('span', null, 'trait'); t.append(el('b', k + ': '), v); return t;
  }));
}
function drawModes(){
  const m = MODES[state.mode];
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === state.mode));
  $('q').placeholder = m.ph;
  $('hint').textContent = state.mode === 'research' && sample && !canSearch
    ? 'Web search is not available here, so answers have no sources. Check them.' : m.hint;
  slide($('modes'));
}
function drawChat(){
  clearTimeout(timer);
  $('log').textContent = '';
  bubble({role:'assistant', content:CAST[state.who].hello});
  const list = state.chats[state.who] || [];
  list.forEach(bubble);
  if (list.length || !prefs.ideas) return;
  const row = el('div'); row.id = 'ideas';
  MODES[state.mode].ideas.forEach(t => {
    const b = el('button', t);
    b.onclick = () => { $('q').value = state.q = tr(t); save(); $('q').focus(); };
    row.append(b);
  });
  $('log').append(row);
}
function drawAll(){ drawCast(); drawModes(); drawChat(); }
function setBusy(b){
  busy = b;
  $('send').disabled = b;
  document.querySelectorAll('[data-tool]').forEach(x => x.disabled = b);
  $('clear').disabled = b; $('stop').hidden = !b; $('callBtn').disabled = b;
  drawCast();
}
function explain(e, code){
  if (code === 'not_set') return 'Add your AI address, API key and model name in Settings first.';
  if (code === 'bad_key') return 'The address, key or model name was not accepted. Check them in Settings.';
  if (code === 'network') return 'Could not reach your AI address. Check the address and your connection.';
  if (code === 'rate_limited') return e.reason === 'usage_limit'
    ? 'Your Claude usage limit is used up. This page runs on your own limit, so try again after it resets.'
    : 'Too many requests at once. Wait a minute, then try again.';
  if (code === 'not_granted') return 'This page was not allowed to use Claude. Reload it and choose Allow when asked.';
  if (code === 'session_expired') return 'Your sign-in expired. Sign in to Claude again, then reload.';
  if (['sampling_disabled','capability_disabled','not_declared','capability_removed'].includes(code)) return 'Claude is not available for this account or in this view.';
  if (code === 'web_search_unavailable') return 'Web search is not available here. Try again to get an answer without it.';
  if (code === 'refused') return 'Claude would not answer this one. Try wording it differently.';
  if (code === 'invalid_json' || code === 'empty_completion') return 'The answer came back broken. Try again.';
  return 'Something went wrong while getting the answer. Try again.';
}
function notReady(){
  $('notice')?.remove();
  const n = bubble({role:'assistant', content: ready
    ? 'I cannot reach Claude from this view. Open the page on claude.ai while signed in, then reload.'
    : 'Still connecting to Claude. Wait a few seconds, then send again.'});
  n.box.id = 'notice';
  n.box.scrollIntoView({behavior: reduced() ? 'auto' : 'smooth', block: 'nearest'});
}
async function run(kind){
  if (busy) return;
  if (!sample) return notReady();
  const who = CAST[state.who], mode = state.mode, tool = TOOLS[kind];
  const list = state.chats[state.who] ||= [];
  const typed = $('q').value.trim();
  const last = [...list].reverse().find(m => m.role === 'user');
  const topic = typed || (tool && last ? last.topic || last.content : '');
  if (!topic) return status(tool ? 'Type a topic in the box first.' : 'Type a question first.');
  const history = list.slice(-10).map(({role, content}) => ({role, content}));
  const user = {role:'user', content: tool ? tool.label + ': ' + topic : topic, topic};
  $('ideas')?.remove();
  const mine = bubble(user);
  const out = bubble({role:'assistant', pending:true, content: tool ? who.name + ' is preparing your ' + tool.label.toLowerCase() + '… This can take up to a minute.' : 'Thinking… This can take up to a minute.'});
  $('q').value = ''; ctl = new AbortController(); setBusy(true);
  out.body.classList.add('wait');
  mine.box.scrollIntoView({behavior: reduced() ? 'auto' : 'smooth', block: 'start'});
  const searching = !tool && mode === 'research' && canSearch;
  status(searching ? 'Searching the web…' : '');
  const intro = 'You are ' + who.style + ' ' + traitText(who) + ' ' + BASE + (state.lang && LANGS[state.lang] ? ' Reply in ' + LANGS[state.lang] + '.' : '');
  const opts = {cache:false, signal:ctl.signal};
  if (prefs.thinking === 'complex') opts.modelTier = 'complex';
  try {
    let reply, cut = false;
    if (tool && tool.ok) {
      const data = await sample.json(intro + ' ' + tool.format + ' Keep facts accurate and write explanations in your personality. Use the language of the topic. Topic or material:\n' + topic, opts);
      const good = Array.isArray(data) ? data.filter(tool.ok) : [];
      if (!good.length) throw new Error('empty');
      reply = {role:'assistant', kind, data:good, content: tool.label + ' on ' + topic + ': ' + JSON.stringify(good)};
    } else {
      opts.onText = ({text}) => { out.body.classList.remove('wait'); fill(out.body, text); };
      if (searching) opts.webSearch = true;
      const rule = tool ? tool.format : MODES[mode].rule;
      const r = await sample([{role:'user', content:intro + ' ' + rule}, {role:'assistant', content:'Understood.'}, ...history, {role:'user', content:user.content}], opts);
      reply = {role:'assistant', content:r.text, sources:r.sources || [], answer:true};
      if (tool) reply.kind = kind;
      cut = r.truncated;
    }
    out.body.classList.remove('wait');
    show(out.body, reply); addSources(out.box, reply.sources);
    if (reply.answer) out.box.append(answerRow(reply));
    list.push(user, reply); state.q = ''; save();
    gainXp(tool ? 20 : 10, !tool);
    if (prefs.autoSpeak && !tool && reply.content) speak(reply.content);
    status(cut ? 'The answer was cut off. Send “continue” for the rest.' : '');
  } catch (e) {
    out.body.classList.remove('wait');
    if (ctl.signal.aborted) {
      mine.box.remove(); out.box.remove(); $('q').value = typed; status('Stopped.');
      if (!list.length) drawChat();
    } else {
      const code = (e && (e.code || e.name)) || 'unknown';
      if (code === 'web_search_unavailable') { canSearch = false; drawModes(); }
      const note = el('div', null, 'err'), again = el('button', 'Try again');
      note.setAttribute('role', 'alert');
      again.onclick = () => { if (busy) return; mine.box.remove(); out.box.remove(); $('q').value = topic; run(kind); };
      note.append(el('b', explain(e, code)), el('small', 'Error code: ' + code + (e && e.message ? ' (' + e.message + ')' : '')), again);
      out.body.textContent = '';
      if (e && e.text && code !== 'refused' && code !== 'invalid_json') fill(out.body, e.text);
      out.body.append(note);
      $('q').value = typed; status('');
      out.box.scrollIntoView({behavior: reduced() ? 'auto' : 'smooth', block: 'nearest'});
    }
  }
  setBusy(false);
}

/* settings */
const setSwitch = (b, on) => b.setAttribute('aria-checked', String(!!on));
function paintSliders(){
  $('speed').value = prefs.speed; $('pitch').value = prefs.pitch;
  $('speedOut').textContent = prefs.speed.toFixed(2).replace(/0$/, '') + '×';
  $('pitchOut').textContent = prefs.pitch === 0 ? 'Normal' : (prefs.pitch > 0 ? '+' : '') + prefs.pitch.toFixed(2);
}
function fillVoices(sel, current){
  const all = synth ? synth.getVoices() : [];
  sel.replaceChildren(new Option('Automatic', ''));
  const groups = {};
  all.forEach(v => (groups[v.lang.slice(0, 2).toLowerCase()] ||= []).push(v));
  Object.keys(groups).sort().forEach(k => {
    const og = document.createElement('optgroup');
    og.label = LANGS[k] || k.toUpperCase();
    groups[k].sort((a, b) => a.name.localeCompare(b.name)).forEach(v => og.append(new Option(v.name + ' (' + v.lang + ')', v.name)));
    sel.append(og);
  });
  sel.value = all.some(v => v.name === current) ? current : '';
}
function buildVoiceRows(){
  const box = $('voiceRows');
  box.replaceChildren();
  Object.entries(CAST).forEach(([id, c]) => {
    const row = el('div', null, 'item');
    const sel = el('select'); sel.dataset.voice = id; sel.setAttribute('aria-label', 'Voice for ' + c.name);
    fillVoices(sel, prefs.voices[id]);
    const test = el('button', 'Test', 'mini'); test.type = 'button'; test.dataset.test = id;
    row.append(el('span', c.name), sel, test);
    box.append(row);
  });
  paintVoiceNote();
}
function fillLangs(sel, value){
  sel.replaceChildren(new Option('Auto', ''), ...Object.keys(LANGS).map(k => new Option(LANG_LABEL[k], k)));
  sel.value = LANGS[value] ? value : '';
}
function setLang(v){
  state.lang = v; save();
  $('lang').value = v; $('answerLang').value = v;
  paintVoiceNote();
}
function paintVoiceNote(){
  const all = synth ? synth.getVoices() : [], lang = state.lang, note = $('voiceNote');
  if (!all.length) return note.textContent = 'No voices found on this device yet. Try again in a moment, or use another browser.';
  if (lang && !all.some(v => v.lang.toLowerCase().startsWith(lang))) return note.textContent = 'No ' + LANGS[lang] + ' voice found on this device. Add one in your device’s speech settings, or she will read it with another voice.';
  note.textContent = lang ? 'Answers are in ' + LANGS[lang] + '. Each sister reads them with a voice from your device.' : 'Voices come from your device. You can pick any voice for each sister.';
}
function langOf(text){
  if (/[\u0E00-\u0E7F]/.test(text)) return 'th-TH';
  if (/[\u3040-\u30ff]/.test(text)) return 'ja-JP';
  if (/[\u0400-\u04ff]/.test(text)) return 'ru-RU';
  if (/[\u4e00-\u9fff]/.test(text)) return 'zh-CN';
  return state.lang === 'es' || state.lang === 'fr' ? LANG_TAG[state.lang] : 'en-US';
}
function storageSize(){
  try {
    const bytes = new Blob([localStorage.getItem(KEY) || '', localStorage.getItem(FACES) || '', localStorage.getItem(PKEY) || '']).size;
    return bytes < 1024 ? bytes + ' bytes' : Math.round(bytes / 1024) + ' KB';
  } catch { return 'Not available'; }
}
function sure(btn, label, act){
  if (btn.dataset.sure) {
    clearTimeout(Number(btn.dataset.sure)); delete btn.dataset.sure;
    btn.textContent = btn.dataset.label; act(); return;
  }
  btn.dataset.label = btn.textContent;
  btn.dataset.sure = String(setTimeout(() => { delete btn.dataset.sure; btn.textContent = btn.dataset.label; }, 3500));
  btn.textContent = label;
}
function syncSettings(){
  $('thinking').value = prefs.thinking;
  setSwitch($('ideasSw'), prefs.ideas);
  setSwitch($('speakSw'), prefs.autoSpeak);
  document.querySelectorAll('[data-theme-set]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themeSet === prefs.theme)));
  document.querySelectorAll('[data-text-set]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.textSet === prefs.text)));
  $('motion').value = prefs.motion;
  paintSliders();
  buildVoiceRows();
  $('clearOne').textContent = 'Clear ' + CAST[state.who].name + '’s chat';
  $('storage').textContent = storageSize();
  $('apiUrl').value = ai.url; $('apiKey').value = ai.key; $('apiModel').value = ai.model;
}
function openSettings(){ syncSettings(); $('settings').showModal(); }

/* call state and voices */
let dict = null, dictChecked = false, micBlocked = '', onCall = false, callNo = 0, thinking = false;
let listening = false, heard = '', youLine = null, quiet = null, ringer = null, clock = null, started = 0;
let callCtl = null, speechRun = 0, queue = [], stopping = false, discard = false;
