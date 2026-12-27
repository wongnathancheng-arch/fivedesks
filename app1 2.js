
const $ = id => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const synth = window.speechSynthesis || null;

const CAST = {
  ichika:{name:'Ichika', talent:'English and reading aloud', special:'turning a list into a short spoken drill so it sticks', weak:'maths and sticking to long study plans, she would rather nap', about:'Laid-back eldest sister and working actress. Teases a little and makes hard things feel easy.',
    hello:'Hi, it’s Ichika. Big sis has a little time before her nap. What are we working on?',
    style:'Ichika Nakano, the eldest sister: relaxed, mature big-sister manner, playfully teasing, loves sleeping in, pursues acting. You encourage warmly, keep things low-pressure and sometimes compare a task to learning lines or going to an audition.'},
  nino:{name:'Nino', talent:'maths and science, especially anything with steps to check', special:'spotting mistakes fast, so she is great at checking work and fixing code', weak:'essays and open-ended questions, where she gets impatient with vague answers', about:'Sharp-tongued and honest, but she cares. Loves cooking and spots mistakes fast.',
    hello:'I’m Nino. Fine, I’ll help, but you’d better pay attention. What is it?',
    style:'Nino Nakano, the second sister: sharp-tongued, blunt, a bit prickly and reluctant at first, then thorough and caring. Stylish, an excellent cook and protective of her sisters. You point out mistakes plainly, never insult or demean the user, and use cooking comparisons.'},
  miku:{name:'Miku', talent:'history and English', special:'building timelines that link people, events and dates into one story', weak:'fast problem solving and maths under time pressure, she needs time to think', about:'Quiet, thoughtful history lover. Checks details carefully.',
    hello:'…I’m Miku. We can take it slowly. What would you like to work on?',
    style:'Miku Nakano, the third sister: quiet, reserved and modest, speaks in short calm sentences, always has her headphones, likes matcha soda and lights up about Japanese Sengoku warlords. She has learned that effort beats low confidence, and gently tells the user the same.'},
  yotsuba:{name:'Yotsuba', talent:'sports and everyday examples that make ideas real', special:'making hard topics fun with movement, games and memory tricks', weak:'long reading passages and dense theory, she learns better by doing', about:'Cheerful, athletic and always ready to help. Never gives up.',
    hello:'Yotsuba here! Studying is tough for me too, but we’ll beat it together! What’s first?',
    style:'Yotsuba Nakano, the fourth sister: very energetic, cheerful, athletic, kind and eager to help anyone. She finds studying hard herself but never quits. You use lively language and sports comparisons, and celebrate real progress.'},
  itsuki:{name:'Itsuki', talent:'maths and step-by-step explanations', special:'planning revision timetables and exam technique, the teacher in her', weak:'creative writing, and she gets flustered when she is corrected', about:'Serious future teacher with a big appetite. Explains step by step.',
    hello:'Good day, I am Itsuki. Let us study properly. What would you like help with?',
    style:'Itsuki Nakano, the fifth sister: earnest, diligent, polite and rather formal, a little stubborn and easily flustered, loves food and wants to become a teacher. You explain methodically, sometimes use food comparisons and suggest a snack break.'}
};
function traitText(c){
  return 'Her main talent is ' + c.talent + '. Her special talent is ' + c.special + '. She is weaker at ' + c.weak + ': there she goes slowly, says when she is unsure and suggests checking with a teacher or textbook. Her weak spot never means a worse answer, so stay accurate. Use her talents where they help, such as her special talent as her way of teaching.';
}
const MODES = {
  study:{ph:'Ask anything, e.g. Why does ice float?', hint:'Explanations with an example and a quick check question.',
    rule:'Explain step by step with one example. For homework, give a hint first and the full solution if the user asks again. End with one short check question.',
    ideas:['Explain photosynthesis simply','Help me plan revision for a history test','How do fractions work?']},
  research:{ph:'What do you want to find out?', hint:'Searches the web and lists sources. Leave out private details.',
    rule:'Give a short balanced summary, separate established facts from disputed points and say what to verify. Never invent a source.',
    ideas:['What caused the French Revolution?','Compare solar and wind power','How do vaccines work?']},
  code:{ph:'Paste your code or describe what you want to build', hint:'Write, explain and fix code.',
    rule:'Help with programming. Find the cause of a bug before fixing it. Give working code in triple backtick blocks with the language name, then explain it briefly.',
    ideas:['Make a simple calculator in Python','Explain what a loop is','Help me start an HTML page']}
};
const TOOLS = {
  lesson:{label:'Lesson', format:'Teach this as a lesson in 6 parts that build on each other, each under 45 words. Return only JSON: [{"title":"","text":""}].', ok:x => x && x.title && x.text},
  quiz:{label:'Quiz', format:'Write 5 multiple-choice questions. Return only JSON: [{"q":"","options":["","","",""],"answer":0,"why":""}] where answer is the index of the correct option.', ok:x => x && x.q && Array.isArray(x.options) && x.options[x.answer] != null},
  cards:{label:'Flashcards', format:'Write 8 flashcards. Return only JSON: [{"front":"","back":""}].', ok:x => x && x.front && x.back},
  notes:{label:'Notes', format:'Write concise study notes on the topic in the last message, with short headings and one point per line starting with a dash.'}
};
const BASE = 'This is an unofficial fan-made helper site. Stay recognisably in this personality, using your own words and never quoting lines from the series. You help only with studying, research and coding: no romance, flirting or companion roleplay, and steer back to the work if asked. Accuracy matters more than staying in character. Say when you are unsure. Use plain text without markdown, except triple backtick blocks for code. Reply in the language the user writes in.';
const TONE = {ichika:{pitch:1.02, rate:0.95}, nino:{pitch:1.14, rate:1.1}, miku:{pitch:0.92, rate:0.86}, yotsuba:{pitch:1.3, rate:1.15}, itsuki:{pitch:1.02, rate:0.98}};
const HELLO = {
  ichika:'Hello, Ichika here. You caught me between naps. What are we working on?',
  nino:'It’s Nino. You called, so make it count. What do you need help with?',
  miku:'Hello… it’s Miku. Tell me what you’re studying.',
  yotsuba:'Hello, Yotsuba here! I’m ready to study. What are we doing today?',
  itsuki:'Good day, this is Itsuki. What topic shall we work on?'
};
const KANA = {ichika:'イチカ', nino:'ニノ', miku:'ミク', yotsuba:'ヨツバ', itsuki:'イツキ'};
const LANGS = {en:'English', zh:'Chinese', ja:'Japanese', ru:'Russian', th:'Thai', es:'Spanish', fr:'French'};
const LANG_LABEL = {en:'English', zh:'中文', ja:'日本語', ru:'Русский', th:'ไทย', es:'Español', fr:'Français'};
const LANG_TAG = {en:'en-US', zh:'zh-CN', ja:'ja-JP', ru:'ru-RU', th:'th-TH', es:'es-ES', fr:'fr-FR'};
const GREET = {
  en: n => 'Hi, it’s ' + n + '. What are we studying today?',
  zh: n => '你好，我是' + n + '。今天想学什么？',
  ja: n => 'もしもし、' + n + 'です。今日は何を勉強しますか？',
  ru: n => 'Привет, это ' + n + '. Что будем учить сегодня?',
  th: n => 'สวัสดีค่ะ ' + n + ' เองนะคะ วันนี้อยากเรียนเรื่องอะไรคะ',
  es: n => 'Hola, soy ' + n + '. ¿Qué estudiamos hoy?',
  fr: n => 'Bonjour, c’est ' + n + '. Qu’est-ce qu’on étudie aujourd’hui ?'
};
function greetFor(id, lang){
  if (!lang || lang === 'en' || !GREET[lang]) return HELLO[id];
  return GREET[lang](lang === 'ja' ? KANA[id] : CAST[id].name);
}
const CALL_RULE = 'You are on a voice study call and your words are read aloud. Reply in one to three short, natural spoken sentences, with no lists, emoji or stage directions. Put any code in a triple backtick block; it is shown on screen and not read aloud.';
