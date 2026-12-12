const KEY = 'todo_items_v1';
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

render();