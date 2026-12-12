import type { ProjectFile } from './types';

export interface ProjectTemplate {
  id: string;
  name: string;
  emoji: string;
  description: string;
  files: ProjectFile[];
}

const txt = (path: string, content: string, mimeType: string): ProjectFile => ({
  path,
  content,
  isBinary: false,
  mimeType,
});

const html = (path: string, content: string) => txt(path, content, 'text/html');
const css = (path: string, content: string) => txt(path, content, 'text/css');
const js = (path: string, content: string) => txt(path, content, 'application/javascript');

const BASE_RESET = `* { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, -apple-system, sans-serif; -webkit-tap-highlight-color: transparent; }`;

// ───────────────────────── Counter (the original starter) ─────────────────────────
const counter: ProjectFile[] = [
  html('index.html', `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no" />
  <title>My Android App</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <main class="card">
    <div class="badge">Compiled on Cloud</div>
    <h1>Hello Android!</h1>
    <p>Built 100% from my smartphone without a PC.</p>
    <button id="tapBtn">Tap Counter: 0</button>
  </main>
  <script src="app.js"><\/script>
</body>
</html>`),
  css('style.css', `${BASE_RESET}
body { min-height: 100vh; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg, #0f172a, #1e293b); color: #f8fafc; padding: 20px; }
.card { background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 20px; padding: 28px; text-align: center; width: 100%; max-width: 360px; }
.badge { display: inline-block; background: #10b98122; color: #34d399; font-size: 12px; font-weight: 600; padding: 4px 12px; border-radius: 99px; margin-bottom: 12px; }
h1 { font-size: 26px; margin-bottom: 8px; }
p { color: #94a3b8; font-size: 15px; margin-bottom: 24px; }
button { width: 100%; padding: 14px; font-size: 16px; font-weight: 600; border: none; border-radius: 12px; background: #10b981; color: #022c22; }`),
  js('app.js', `let count = 0;
const btn = document.getElementById('tapBtn');
btn.addEventListener('click', () => {
  count++;
  btn.textContent = 'Tap Counter: ' + count;
});`),
];

// ───────────────────────── Blank ─────────────────────────
const blank: ProjectFile[] = [
  html('index.html', `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no" />
  <title>New App</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <h1>Hello</h1>
  <script src="app.js"><\/script>
</body>
</html>`),
  css('style.css', `${BASE_RESET}
body { padding: 20px; background: #ffffff; color: #111827; }`),
  js('app.js', `// Your code here
`),
];

// ───────────────────────── To-Do list ─────────────────────────
const todo: ProjectFile[] = [
  html('index.html', `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no" />
  <title>To-Do</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <main class="wrap">
    <h1>✅ My Tasks</h1>
    <p id="summary" class="summary"></p>
    <form id="addForm">
      <input id="taskInput" type="text" placeholder="Add a new task..." autocomplete="off" />
      <button type="submit">Add</button>
    </form>
    <ul id="list"></ul>
    <button id="clearDone" class="ghost">Clear completed</button>
  </main>
  <script src="app.js"><\/script>
</body>
</html>`),
  css('style.css', `${BASE_RESET}
body { min-height: 100vh; background: #0f172a; color: #f1f5f9; padding: 20px; }
.wrap { max-width: 480px; margin: 0 auto; }
h1 { font-size: 26px; margin-bottom: 4px; }
.summary { color: #94a3b8; font-size: 14px; margin-bottom: 16px; }
form { display: flex; gap: 8px; margin-bottom: 16px; }
input[type=text] { flex: 1; padding: 13px 14px; font-size: 16px; border-radius: 12px; border: 1px solid #334155; background: #1e293b; color: #f1f5f9; outline: none; }
input[type=text]:focus { border-color: #10b981; }
form button { padding: 0 18px; font-size: 16px; font-weight: 700; border: none; border-radius: 12px; background: #10b981; color: #022c22; }
ul { list-style: none; display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px; }
li { display: flex; align-items: center; gap: 12px; background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 12px 14px; }
li.done span { text-decoration: line-through; color: #64748b; }
li span { flex: 1; word-break: break-word; }
li input { width: 20px; height: 20px; accent-color: #10b981; }
li button { background: none; border: none; color: #f87171; font-size: 18px; padding: 4px 8px; }
.ghost { width: 100%; padding: 12px; border-radius: 12px; border: 1px solid #334155; background: transparent; color: #94a3b8; font-size: 14px; }
.empty { text-align: center; color: #64748b; padding: 24px 0; }`),
  js('app.js', `const KEY = 'todo_items_v1';
let items = [];
try { items = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { items = []; }

const list = document.getElementById('list');
const summary = document.getElementById('summary');
const input = document.getElementById('taskInput');

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {}
}

function render() {
  list.innerHTML = '';
  if (items.length === 0) {
    list.innerHTML = '<li class="empty" style="justify-content:center;border:none;background:none">No tasks yet</li>';
  }
  items.forEach(function (item, i) {
    const li = document.createElement('li');
    if (item.done) li.className = 'done';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = item.done;
    cb.addEventListener('change', function () { item.done = cb.checked; save(); render(); });

    const label = document.createElement('span');
    label.textContent = item.text;

    const del = document.createElement('button');
    del.textContent = '✕';
    del.setAttribute('aria-label', 'Delete');
    del.addEventListener('click', function () { items.splice(i, 1); save(); render(); });

    li.appendChild(cb);
    li.appendChild(label);
    li.appendChild(del);
    list.appendChild(li);
  });
  const done = items.filter(function (x) { return x.done; }).length;
  summary.textContent = done + ' of ' + items.length + ' completed';
}

document.getElementById('addForm').addEventListener('submit', function (e) {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  items.unshift({ text: text, done: false });
  input.value = '';
  save();
  render();
});

document.getElementById('clearDone').addEventListener('click', function () {
  items = items.filter(function (x) { return !x.done; });
  save();
  render();
});

render();`),
];

// ───────────────────────── Tap Target game ─────────────────────────
const tapGame: ProjectFile[] = [
  html('index.html', `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Tap Target</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <div class="hud">
    <div>Score: <b id="score">0</b></div>
    <div>Time: <b id="time">30</b>s</div>
    <div>Best: <b id="best">0</b></div>
  </div>
  <div id="arena"></div>
  <div id="overlay">
    <h1>🎯 Tap Target</h1>
    <p id="msg">Tap the targets as fast as you can!</p>
    <button id="startBtn">Start</button>
  </div>
  <script src="app.js"><\/script>
</body>
</html>`),
  css('style.css', `${BASE_RESET}
html, body { height: 100%; overflow: hidden; background: #0b1020; color: #e5e7eb; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
.hud { position: fixed; top: 0; left: 0; right: 0; display: flex; justify-content: space-between; padding: 14px 18px; font-size: 16px; z-index: 5; background: rgba(11, 16, 32, 0.8); }
#arena { position: absolute; inset: 0; }
.target { position: absolute; width: 64px; height: 64px; border-radius: 50%; background: radial-gradient(circle at 35% 35%, #fda4af, #e11d48); box-shadow: 0 0 20px #e11d4888; animation: pop .18s ease-out; }
@keyframes pop { from { transform: scale(.3); opacity: 0; } to { transform: scale(1); opacity: 1; } }
#overlay { position: fixed; inset: 0; z-index: 10; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; background: rgba(11, 16, 32, 0.92); text-align: center; padding: 24px; }
#overlay h1 { font-size: 32px; }
#overlay p { color: #94a3b8; }
#overlay button { padding: 14px 40px; font-size: 18px; font-weight: 700; border: none; border-radius: 14px; background: #10b981; color: #022c22; }
#overlay.hidden { display: none; }`),
  js('app.js', `const arena = document.getElementById('arena');
const scoreEl = document.getElementById('score');
const timeEl = document.getElementById('time');
const bestEl = document.getElementById('best');
const overlay = document.getElementById('overlay');
const msg = document.getElementById('msg');
const startBtn = document.getElementById('startBtn');

const ROUND_SECONDS = 30;
let score = 0, timeLeft = ROUND_SECONDS, timer = null, running = false;
let best = 0;
try { best = parseInt(localStorage.getItem('tap_best') || '0', 10) || 0; } catch (e) {}
bestEl.textContent = best;

function spawn() {
  if (!running) return;
  arena.innerHTML = '';
  const size = 64;
  const x = Math.random() * (arena.clientWidth - size);
  const y = 60 + Math.random() * (arena.clientHeight - size - 60);
  const t = document.createElement('div');
  t.className = 'target';
  t.style.left = x + 'px';
  t.style.top = y + 'px';
  const hit = function (e) {
    e.preventDefault();
    if (!running) return;
    score++;
    scoreEl.textContent = score;
    if (navigator.vibrate) navigator.vibrate(15);
    spawn();
  };
  t.addEventListener('touchstart', hit, { passive: false });
  t.addEventListener('mousedown', hit);
  arena.appendChild(t);
}

function endGame() {
  running = false;
  clearInterval(timer);
  arena.innerHTML = '';
  if (score > best) {
    best = score;
    bestEl.textContent = best;
    try { localStorage.setItem('tap_best', String(best)); } catch (e) {}
    msg.textContent = 'New best score: ' + score + '! 🎉';
  } else {
    msg.textContent = 'Time up! You scored ' + score + '.';
  }
  startBtn.textContent = 'Play again';
  overlay.classList.remove('hidden');
}

function startGame() {
  score = 0;
  timeLeft = ROUND_SECONDS;
  scoreEl.textContent = 0;
  timeEl.textContent = timeLeft;
  overlay.classList.add('hidden');
  running = true;
  spawn();
  timer = setInterval(function () {
    timeLeft--;
    timeEl.textContent = timeLeft;
    if (timeLeft <= 0) endGame();
  }, 1000);
}

startBtn.addEventListener('click', startGame);`),
];

// ───────────────────────── Notes ─────────────────────────
const notes: ProjectFile[] = [
  html('index.html', `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no" />
  <title>Notes</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <header>
    <h1>📝 Notes</h1>
    <button id="newBtn">+ New</button>
  </header>
  <main>
    <div id="notesList"></div>
    <section id="editor" class="hidden">
      <input id="titleInput" type="text" placeholder="Title" autocomplete="off" />
      <textarea id="bodyInput" placeholder="Write something..."></textarea>
      <div class="row">
        <button id="deleteBtn" class="danger">Delete</button>
        <button id="doneBtn">Done</button>
      </div>
    </section>
  </main>
  <script src="app.js"><\/script>
</body>
</html>`),
  css('style.css', `${BASE_RESET}
body { min-height: 100vh; background: #faf7f2; color: #1f2937; }
header { display: flex; justify-content: space-between; align-items: center; padding: 16px 18px; background: #fff; border-bottom: 1px solid #e7e0d5; position: sticky; top: 0; }
h1 { font-size: 22px; }
header button, .row button { padding: 10px 16px; font-size: 15px; font-weight: 700; border: none; border-radius: 10px; background: #f59e0b; color: #422006; }
main { padding: 16px; max-width: 560px; margin: 0 auto; }
.note { background: #fff; border: 1px solid #e7e0d5; border-radius: 14px; padding: 14px 16px; margin-bottom: 10px; }
.note h3 { font-size: 16px; margin-bottom: 4px; }
.note p { font-size: 14px; color: #6b7280; white-space: pre-wrap; max-height: 3.6em; overflow: hidden; }
.empty { text-align: center; color: #9ca3af; padding: 40px 0; }
#editor { display: flex; flex-direction: column; gap: 10px; }
#editor input, #editor textarea { width: 100%; padding: 12px 14px; font-size: 16px; border-radius: 12px; border: 1px solid #e7e0d5; background: #fff; outline: none; }
#editor textarea { min-height: 50vh; resize: vertical; }
.row { display: flex; gap: 10px; justify-content: space-between; }
.danger { background: #fee2e2 !important; color: #b91c1c !important; }
.hidden { display: none !important; }`),
  js('app.js', `const KEY = 'notes_v1';
let notes = [];
try { notes = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { notes = []; }
let currentId = null;

const listEl = document.getElementById('notesList');
const editor = document.getElementById('editor');
const titleInput = document.getElementById('titleInput');
const bodyInput = document.getElementById('bodyInput');

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(notes)); } catch (e) {}
}

function renderList() {
  listEl.innerHTML = '';
  if (notes.length === 0) {
    listEl.innerHTML = '<div class="empty">No notes yet. Tap “+ New”.</div>';
    return;
  }
  notes.forEach(function (n) {
    const div = document.createElement('div');
    div.className = 'note';
    const h = document.createElement('h3');
    h.textContent = n.title || 'Untitled';
    const p = document.createElement('p');
    p.textContent = n.body;
    div.appendChild(h);
    div.appendChild(p);
    div.addEventListener('click', function () { openEditor(n.id); });
    listEl.appendChild(div);
  });
}

function openEditor(id) {
  currentId = id;
  const n = notes.find(function (x) { return x.id === id; });
  titleInput.value = n ? n.title : '';
  bodyInput.value = n ? n.body : '';
  listEl.classList.add('hidden');
  editor.classList.remove('hidden');
}

function closeEditor() {
  const title = titleInput.value.trim();
  const body = bodyInput.value;
  const idx = notes.findIndex(function (x) { return x.id === currentId; });
  if (!title && !body.trim()) {
    if (idx >= 0) notes.splice(idx, 1);
  } else if (idx >= 0) {
    notes[idx].title = title;
    notes[idx].body = body;
  } else {
    notes.unshift({ id: currentId, title: title, body: body });
  }
  save();
  currentId = null;
  editor.classList.add('hidden');
  listEl.classList.remove('hidden');
  renderList();
}

document.getElementById('newBtn').addEventListener('click', function () {
  openEditor('n' + Date.now());
});
document.getElementById('doneBtn').addEventListener('click', closeEditor);
document.getElementById('deleteBtn').addEventListener('click', function () {
  const idx = notes.findIndex(function (x) { return x.id === currentId; });
  if (idx >= 0) notes.splice(idx, 1);
  titleInput.value = '';
  bodyInput.value = '';
  closeEditor();
});

renderList();`),
];

export const TEMPLATES: ProjectTemplate[] = [
  { id: 'counter', name: 'Counter (Starter)', emoji: '👋', description: 'Simple hello screen with a tap counter.', files: counter },
  { id: 'blank', name: 'Blank', emoji: '📄', description: 'Empty index.html, style.css and app.js.', files: blank },
  { id: 'todo', name: 'To-Do List', emoji: '✅', description: 'Add, complete and delete tasks. Saved on the device.', files: todo },
  { id: 'game', name: 'Tap Target Game', emoji: '🎯', description: '30-second reflex game with best score.', files: tapGame },
  { id: 'notes', name: 'Notes', emoji: '📝', description: 'Simple notes app with local storage.', files: notes },
];

export function cloneTemplateFiles(id: string): ProjectFile[] {
  const t = TEMPLATES.find((x) => x.id === id) || TEMPLATES[0];
  return t.files.map((f) => ({ ...f }));
}

export const DEFAULT_FILES: ProjectFile[] = cloneTemplateFiles('counter');
