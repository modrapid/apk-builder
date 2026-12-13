const KEY = 'notes_v1';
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

renderList();