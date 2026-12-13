const KEY = 'notes_v1';
const SETTINGS_KEY = 'notes_settings_v1';

let notes = [];
try {
  notes = JSON.parse(localStorage.getItem(KEY) || '[]');
  notes = notes.map(n => ({
    id: n.id,
    title: n.title || '',
    body: n.body || '',
    updatedAt: n.updatedAt || Date.now(),
    pinned: !!n.pinned,
    color: n.color || ''
  }));
} catch (e) {
  notes = [];
}

let settings = { theme: 'dark', accent: 'indigo' };
try {
  const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
  if (s.theme) settings.theme = s.theme;
  if (s.accent) settings.accent = s.accent;
} catch (e) {}

let currentId = null;
let currentColor = '';
let currentPinned = false;
let searchQuery = '';

const listView = document.getElementById('listView');
const editorView = document.getElementById('editorView');
const notesList = document.getElementById('notesList');
const emptyState = document.getElementById('emptyState');
const noteCount = document.getElementById('noteCount');
const titleInput = document.getElementById('titleInput');
const bodyInput = document.getElementById('bodyInput');
const searchBar = document.getElementById('searchBar');
const searchInput = document.getElementById('searchInput');
const clearSearchBtn = document.getElementById('clearSearch');
const pinBtn = document.getElementById('pinBtn');
const settingsOverlay = document.getElementById('settingsOverlay');

function applySettings() {
  document.documentElement.setAttribute('data-theme', settings.theme);
  document.documentElement.setAttribute('data-accent', settings.accent);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.content = settings.theme === 'light' ? '#f4f6fb' : '#0b1220';
  }
  // highlight active theme/accent buttons
  document.querySelectorAll('.theme-option').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.theme === settings.theme);
  });
  document.querySelectorAll('.accent-swatch').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.accent === settings.accent);
  });
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (e) {}
  applySettings();
}

function saveNotes() {
  try {
    localStorage.setItem(KEY, JSON.stringify(notes));
  } catch (e) {}
}

function formatDate(ts) {
  const d = new Date(ts);
  const now = new Date();
  const diff = now - d;
  const dayMs = 86400000;
  if (diff < 60000) return 'Just now';
  if (diff < 3600000) return Math.floor(diff / 60000) + 'm ago';
  if (diff < dayMs && d.getDate() === now.getDate()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  if (diff < dayMs * 2) {
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (d.getDate() === yesterday.getDate()) return 'Yesterday';
  }
  if (diff < dayMs * 7) return d.toLocaleDateString([], { weekday: 'short' });
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function wordCount(text) {
  const t = (text || '').trim();
  if (!t) return '0 words';
  const n = t.split(/\s+/).length;
  return n + (n === 1 ? ' word' : ' words');
}

function getFiltered() {
  if (!searchQuery) return notes;
  const q = searchQuery.toLowerCase();
  return notes.filter(n =>
    (n.title || '').toLowerCase().includes(q) ||
    (n.body || '').toLowerCase().includes(q)
  );
}

function renderList() {
  const filtered = getFiltered();
  notesList.innerHTML = '';

  noteCount.textContent = notes.length === 0
    ? 'No notes'
    : notes.length + (notes.length === 1 ? ' note' : ' notes');

  if (filtered.length === 0) {
    emptyState.classList.remove('hidden');
    if (searchQuery) {
      emptyState.querySelector('h2').textContent = 'No results';
      emptyState.querySelector('p').textContent = 'Try a different search term';
    } else {
      emptyState.querySelector('h2').textContent = 'No notes yet';
      emptyState.querySelector('p').textContent = 'Tap the + button to create your first note';
    }
    return;
  }
  emptyState.classList.add('hidden');

  const pinned = filtered.filter(n => n.pinned).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const others = filtered.filter(n => !n.pinned).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

  function appendSection(label, list) {
    if (!list.length) return;
    if (label) {
      const lab = document.createElement('div');
      lab.className = 'section-label';
      lab.textContent = label;
      notesList.appendChild(lab);
    }
    list.forEach(n => {
      const card = document.createElement('div');
      card.className = 'note-card';
      if (n.color) card.setAttribute('data-color', n.color);
      card.setAttribute('role', 'button');
      card.tabIndex = 0;

      const h = document.createElement('h3');
      h.textContent = n.title || 'Untitled';

      const p = document.createElement('p');
      p.textContent = n.body || 'No content';

      const meta = document.createElement('div');
      meta.className = 'note-meta';
      meta.innerHTML = `<span>${formatDate(n.updatedAt || Date.now())}</span><span class="dot"></span><span>${wordCount(n.body)}</span>`;

      card.appendChild(h);
      card.appendChild(p);
      card.appendChild(meta);

      if (n.pinned) {
        const badge = document.createElement('div');
        badge.className = 'pin-badge';
        badge.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6a3 3 0 0 0-6 0z" fill="currentColor"/></svg>`;
        card.appendChild(badge);
      }

      card.addEventListener('click', () => openEditor(n.id));
      card.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openEditor(n.id);
        }
      });
      notesList.appendChild(card);
    });
  }

  if (pinned.length && others.length) {
    appendSection('Pinned', pinned);
    appendSection('Others', others);
  } else {
    appendSection(null, [...pinned, ...others]);
  }
}

function updatePinUI() {
  pinBtn.classList.toggle('pinned', currentPinned);
}

function updateColorUI() {
  document.querySelectorAll('.color-dot').forEach(dot => {
    dot.classList.toggle('active', (dot.dataset.color || '') === (currentColor || ''));
  });
}

function openEditor(id) {
  currentId = id;
  const n = notes.find(x => x.id === id);
  titleInput.value = n ? n.title : '';
  bodyInput.value = n ? n.body : '';
  currentColor = n ? (n.color || '') : '';
  currentPinned = n ? !!n.pinned : false;
  updatePinUI();
  updateColorUI();

  listView.classList.add('hidden');
  editorView.classList.remove('hidden');
  setTimeout(() => {
    if (!titleInput.value) titleInput.focus();
    else bodyInput.focus();
  }, 40);
}

function persistCurrent(forceDeleteEmpty) {
  const title = titleInput.value.trim();
  const body = bodyInput.value;
  const idx = notes.findIndex(x => x.id === currentId);

  if (!title && !body.trim()) {
    if (forceDeleteEmpty && idx >= 0) notes.splice(idx, 1);
    return;
  }

  const payload = {
    id: currentId,
    title,
    body,
    updatedAt: Date.now(),
    pinned: currentPinned,
    color: currentColor
  };

  if (idx >= 0) {
    notes[idx] = payload;
  } else {
    notes.unshift(payload);
  }
  saveNotes();
}

function closeEditor() {
  persistCurrent(true);
  currentId = null;
  editorView.classList.add('hidden');
  listView.classList.remove('hidden');
  renderList();
}

function deleteCurrent() {
  const idx = notes.findIndex(x => x.id === currentId);
  if (idx >= 0) {
    notes.splice(idx, 1);
    saveNotes();
  }
  titleInput.value = '';
  bodyInput.value = '';
  currentId = null;
  editorView.classList.add('hidden');
  listView.classList.remove('hidden');
  renderList();
}

/* ===== Events ===== */
document.getElementById('fab').addEventListener('click', () => {
  openEditor('n' + Date.now());
});

document.getElementById('backBtn').addEventListener('click', closeEditor);
document.getElementById('doneBtn').addEventListener('click', closeEditor);

document.getElementById('deleteBtn').addEventListener('click', () => {
  if (confirm('Delete this note?')) deleteCurrent();
});

pinBtn.addEventListener('click', () => {
  currentPinned = !currentPinned;
  updatePinUI();
  persistCurrent(false);
});

document.querySelectorAll('.color-dot').forEach(dot => {
  dot.addEventListener('click', () => {
    currentColor = dot.dataset.color || '';
    updateColorUI();
    persistCurrent(false);
  });
});

document.getElementById('searchToggle').addEventListener('click', () => {
  const isHidden = searchBar.classList.contains('hidden');
  if (isHidden) {
    searchBar.classList.remove('hidden');
    searchInput.focus();
  } else {
    searchBar.classList.add('hidden');
    searchInput.value = '';
    searchQuery = '';
    clearSearchBtn.classList.add('hidden');
    renderList();
  }
});

searchInput.addEventListener('input', () => {
  searchQuery = searchInput.value.trim();
  clearSearchBtn.classList.toggle('hidden', !searchQuery);
  renderList();
});

clearSearchBtn.addEventListener('click', () => {
  searchInput.value = '';
  searchQuery = '';
  clearSearchBtn.classList.add('hidden');
  searchInput.focus();
  renderList();
});

/* Settings */
document.getElementById('settingsBtn').addEventListener('click', () => {
  settingsOverlay.classList.remove('hidden');
});

document.getElementById('closeSettings').addEventListener('click', () => {
  settingsOverlay.classList.add('hidden');
});

settingsOverlay.addEventListener('click', (e) => {
  if (e.target === settingsOverlay) settingsOverlay.classList.add('hidden');
});

document.querySelectorAll('.theme-option').forEach(btn => {
  btn.addEventListener('click', () => {
    settings.theme = btn.dataset.theme;
    saveSettings();
  });
});

document.querySelectorAll('.accent-swatch').forEach(btn => {
  btn.addEventListener('click', () => {
    settings.accent = btn.dataset.accent;
    saveSettings();
  });
});

/* Auto-save on blur */
function autoSave() {
  if (!currentId) return;
  const title = titleInput.value.trim();
  const body = bodyInput.value;
  if (title || body.trim()) persistCurrent(false);
}
titleInput.addEventListener('blur', autoSave);
bodyInput.addEventListener('blur', autoSave);

/* Init */
applySettings();
renderList();
