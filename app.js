/* ============================================================
   DECK APP — Main Application Logic
   ============================================================ */

(() => {
  'use strict';

  // ── Card Data ──────────────────────────────────────────────
  const SUITS = [
    { name: 'spades',   symbol: '♠', color: 'black' },
    { name: 'hearts',   symbol: '♥', color: 'red'   },
    { name: 'diamonds', symbol: '♦', color: 'red'   },
    { name: 'clubs',    symbol: '♣', color: 'black' },
  ];

  const RANKS = [
    { short: 'A',  name: 'Ace'   },
    { short: '2',  name: 'Two'   },
    { short: '3',  name: 'Three' },
    { short: '4',  name: 'Four'  },
    { short: '5',  name: 'Five'  },
    { short: '6',  name: 'Six'   },
    { short: '7',  name: 'Seven' },
    { short: '8',  name: 'Eight' },
    { short: '9',  name: 'Nine'  },
    { short: '10', name: 'Ten'   },
    { short: 'J',  name: 'Jack'  },
    { short: 'Q',  name: 'Queen' },
    { short: 'K',  name: 'King'  },
  ];

  const FACE_RANKS = ['J', 'Q', 'K'];
  const MAX_LENGTH = 120;

  // ── State ──────────────────────────────────────────────────
  let notes = {};
  let activeFilter = 'all';
  let currentlyEditing = null;
  let saveTimeout = null;

  // ── DOM References ─────────────────────────────────────────
  const grid = document.getElementById('cardGrid');
  const filterBtns = document.querySelectorAll('.filter-btn');

  // ── Persistence (file-backed via server) ───────────────────
  async function loadNotes() {
    try {
      const res = await fetch('/api/notes');
      notes = await res.json();
    } catch {
      notes = {};
    }
  }

  function scheduleSave() {
    clearTimeout(saveTimeout);
    saveTimeout = setTimeout(() => {
      fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(notes),
      }).catch(() => {});
    }, 300);
  }

  function cardKey(suit, rank) {
    return `${rank.short}_${suit.name}`;
  }

  // ── Dynamic Font Size ─────────────────────────────────────
  function noteFontSize(text) {
    const len = text.length;
    if (len === 0)  return '1.1rem';
    if (len <= 4)   return '1.5rem';
    if (len <= 10)  return '1.3rem';
    if (len <= 20)  return '1.1rem';
    if (len <= 40)  return '0.95rem';
    if (len <= 70)  return '0.88rem';
    return '0.82rem';
  }

  // ── Build Cards ────────────────────────────────────────────
  function buildDeck() {
    const fragment = document.createDocumentFragment();
    let index = 0;

    for (const suit of SUITS) {
      for (const rank of RANKS) {
        const key = cardKey(suit, rank);
        const note = notes[key] || '';
        const isFace = FACE_RANKS.includes(rank.short);
        const card = createCardElement(suit, rank, key, note, isFace, index);
        fragment.appendChild(card);
        index++;
      }
    }

    grid.innerHTML = '';
    grid.appendChild(fragment);
  }

  function createCardElement(suit, rank, key, note, isFace, index) {
    const el = document.createElement('div');
    el.className = `playing-card suit-${suit.color}${isFace ? ' face-card' : ''}${note ? ' has-note' : ''}`;
    el.dataset.key = key;
    el.dataset.suit = suit.name;
    el.style.setProperty('--i', index);
    el.setAttribute('title', `${rank.name} of ${capitalize(suit.name)}`);

    const fontSize = noteFontSize(note);

    const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const editHintText = isTouchDevice ? 'double-tap' : 'double-click';

    el.innerHTML = `
      <div class="card-corner card-corner-tl">
        <span class="card-rank">${rank.short}</span>
        <span class="card-suit-small">${suit.symbol}</span>
      </div>
      <div class="card-corner card-corner-br">
        <span class="card-rank">${rank.short}</span>
        <span class="card-suit-small">${suit.symbol}</span>
      </div>
      <div class="card-center">
        <span class="card-suit-large">${suit.symbol}</span>
        <span class="card-note-display" style="font-size:${fontSize}">${escapeHTML(note)}</span>
      </div>
      <span class="card-edit-hint">${editHintText}</span>
    `;

    el.addEventListener('dblclick', (e) => {
      e.preventDefault();
      startEditing(el, key);
    });

    return el;
  }

  // ── Inline Editing (contenteditable for true centering) ────
  function startEditing(cardEl, key) {
    if (currentlyEditing && currentlyEditing !== key) {
      finishEditing();
    }
    if (currentlyEditing === key) return;

    currentlyEditing = key;
    cardEl.classList.add('editing');

    const center = cardEl.querySelector('.card-center');
    const noteDisplay = cardEl.querySelector('.card-note-display');
    const note = notes[key] || '';

    // Hide the display text
    noteDisplay.style.display = 'none';

    // Create contenteditable div (vertically centered by flexbox)
    const editor = document.createElement('div');
    editor.className = 'card-inline-editor';
    editor.contentEditable = 'true';
    editor.setAttribute('role', 'textbox');
    editor.setAttribute('aria-label', 'Card note');
    editor.textContent = note;
    editor.style.fontSize = noteFontSize(note);
    center.appendChild(editor);

    // Focus and place cursor at end
    requestAnimationFrame(() => {
      editor.focus();
      // Place cursor at end
      const range = document.createRange();
      const sel = window.getSelection();
      if (editor.childNodes.length > 0) {
        range.selectNodeContents(editor);
        range.collapse(false);
      } else {
        range.setStart(editor, 0);
        range.collapse(true);
      }
      sel.removeAllRanges();
      sel.addRange(range);
    });

    // Dynamic font resize as user types
    editor.addEventListener('input', () => {
      // Enforce max length
      const text = editor.textContent || '';
      if (text.length > MAX_LENGTH) {
        editor.textContent = text.slice(0, MAX_LENGTH);
        // Re-place cursor at end
        const range = document.createRange();
        const sel = window.getSelection();
        range.selectNodeContents(editor);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
      }
      editor.style.fontSize = noteFontSize(editor.textContent || '');
    });

    // Save on blur
    editor.addEventListener('blur', () => {
      finishEditing();
    });

    // Prevent newlines, Escape to finish
    editor.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        editor.blur();
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        editor.blur();
      }
    });

    // Hide the edit hint while editing
    const hint = cardEl.querySelector('.card-edit-hint');
    if (hint) hint.style.display = 'none';
  }

  function finishEditing() {
    if (!currentlyEditing) return;

    const key = currentlyEditing;
    const cardEl = grid.querySelector(`[data-key="${key}"]`);
    if (!cardEl) { currentlyEditing = null; return; }

    const editor = cardEl.querySelector('.card-inline-editor');
    const noteDisplay = cardEl.querySelector('.card-note-display');
    const hint = cardEl.querySelector('.card-edit-hint');

    const value = editor ? (editor.textContent || '').trim() : '';

    // Update state
    if (value) {
      notes[key] = value;
    } else {
      delete notes[key];
    }

    // Update display
    noteDisplay.textContent = value;
    noteDisplay.style.fontSize = noteFontSize(value);
    noteDisplay.style.display = '';
    cardEl.classList.toggle('has-note', !!value);
    cardEl.classList.remove('editing');

    if (hint) hint.style.display = '';

    // Remove editor
    if (editor) editor.remove();

    currentlyEditing = null;
    scheduleSave();
  }

  // ── Filters ────────────────────────────────────────────────
  function applyFilter(filter) {
    activeFilter = filter;
    const cards = grid.querySelectorAll('.playing-card');
    cards.forEach(card => {
      if (filter === 'all' || card.dataset.suit === filter) {
        card.classList.remove('hidden');
      } else {
        card.classList.add('hidden');
      }
    });

    filterBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.filter === filter);
    });
  }

  // ── Utilities ──────────────────────────────────────────────
  function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function capitalize(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  // ── Event Listeners ────────────────────────────────────────
  // Click outside any card finishes editing
  document.addEventListener('mousedown', (e) => {
    if (!currentlyEditing) return;
    const cardEl = grid.querySelector(`[data-key="${currentlyEditing}"]`);
    if (cardEl && !cardEl.contains(e.target)) {
      finishEditing();
    }
  });

  // Filter buttons
  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => applyFilter(btn.dataset.filter));
  });

  // ── Init ───────────────────────────────────────────────────
  loadNotes().then(() => buildDeck());
})();
