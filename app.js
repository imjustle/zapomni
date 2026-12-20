'use strict';

const tg = window.Telegram?.WebApp;
tg?.ready();
tg?.expand();

const icons = {
  layers: '<rect x="7" y="6" width="13" height="14" rx="3"/><path d="M16 3H6a3 3 0 0 0-3 3v10"/>',
  cards: '<rect x="4" y="5" width="16" height="14" rx="3"/><path d="M8 10h8m-8 4h5"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H5m6-6-6 6 6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 10-12h-7z"/>'
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
document.querySelectorAll('[data-icon]').forEach(element => {
  element.innerHTML = icon(element.dataset.icon);
});

const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const day = 86400000;
const minute = 60000;
const storageKey = 'zapomni.v1';
const ratings = ['Bad', 'Good', 'Very good'];
const escape = text => String(text).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

function newCard(text) {
  return { id: crypto.randomUUID(), text, due: 0, interval: 0 };
}

function load() {
  const saved = localStorage.getItem(storageKey);
  if (saved) return JSON.parse(saved);
  return {
    active: 'sample',
    decks: [{
      id: 'sample', name: 'Английские слова',
      cards: ['bloom', 'curious', 'harvest', 'gentle', 'wander', 'spark', 'bright', 'wonder'].map(newCard)
    }]
  };
}

let state = load();
let view = 'home';
let session;
const activeDeck = () => state.decks.find(deck => deck.id === state.active);
const dueCards = deck => deck.cards.filter(card => card.due <= Date.now());
const formatDate = timestamp => new Intl.DateTimeFormat('ru', {
  day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'
}).format(timestamp);

function save() {
  localStorage.setItem(storageKey, JSON.stringify(state));
}

function go(next) {
  if (dialog.open) dialog.close();
  view = next;
  render();
  window.scrollTo(0, 0);
}

function button(label, action, glyph, classes = '', attr = '') {
  return `<button class="button ${classes}" data-action="${action}" ${attr}>${glyph ? icon(glyph) : ''}${label}</button>`;
}

function home(deck) {
  const due = dueCards(deck).length;
  return `
    <section class="hero">
      <div class="hero-copy">
        <span class="eyebrow"><span class="dot"></span> Интервальное повторение</span>
        <h1>Пора<br>повторить.</h1>
        <p>Оценивай, насколько хорошо помнишь слово. Мы подберём время следующего повторения.</p>
        <button class="button primary start" data-action="start" ${deck.cards.length ? '' : 'disabled'}>Старт ${icon('arrow')}</button>
      </div>
      <div class="art" aria-hidden="true">
        <span class="spark">✦</span><span class="spark second">✧</span>
        <div class="stack">
          <div class="art-card art-back"></div><div class="art-card art-middle"></div>
          <div class="art-card art-front"><span class="tile-icon">${icon('bolt')}</span><div><strong>bloom</strong><small>Карточка для повторения</small></div></div>
        </div>
      </div>
    </section>
    <div class="board">
      <section class="panel">
        <div class="panel-heading"><h2>Текущая колода</h2></div>
        <div class="row deck-row">
          <span class="tile-icon">${icon('layers')}</span>
          <div class="grow"><strong>${escape(deck.name)}</strong><span class="muted">Карточек: ${deck.cards.length}</span></div>
          ${button('', 'manage', 'chevron', 'icon-button', 'aria-label="Открыть текущую колоду"')}
        </div>
        <div class="actions">
          ${button('Выбрать колоду', 'choose', 'cards')}
          ${button('Создать колоду', 'create', 'plus')}
        </div>
      </section>
      <section class="panel">
        <div class="panel-heading"><h2>Повторение</h2></div>
        <div class="stats">
          <div class="stat">${icon('bolt')}<strong>${due}</strong><span class="muted">Готовы сейчас</span></div>
          <div class="stat">${icon('clock')}<strong>${deck.cards.length - due}</strong><span class="muted">На потом</span></div>
        </div>
      </section>
    </div>`;
}

function manage(deck) {
  return `<div class="narrow">
    <div class="toolbar">${button('На главную', 'home', 'back')}</div>
    <section class="panel">
      <div class="panel-heading"><h2 class="grow">${escape(deck.name)}</h2></div>
      ${button('Добавить слово', 'add', 'plus', 'primary')}
      ${deck.cards.length
        ? `<ul class="words">${deck.cards.map(card => `<li class="row">
            <span class="grow">${escape(card.text)}</span>
            ${button('', 'remove', 'trash', 'icon-button remove', `data-card-id="${escape(card.id)}" aria-label="Удалить карточку: ${escape(card.text)}"`)}
          </li>`).join('')}</ul>`
        : '<p class="muted" style="margin-top: 15px">Добавь первое слово или фразу.</p>'}
    </section></div>`;
}

function nextIntervals(card) {
  return [
    10 * minute,
    Math.min(365 * day, Math.max(day, Math.round(card.interval * 1.8 / day) * day)),
    Math.min(730 * day, Math.max(4 * day, Math.round(card.interval * 3 / day) * day))
  ];
}

function study(deck) {
  const card = session.cards[session.index];
  const toolbar = `<div class="toolbar">${button('На главную', 'home', 'back')}<strong class="grow">${escape(deck.name)}</strong></div>`;
  if (!card) {
    const nextDue = Math.min(...deck.cards.map(item => item.due));
    return `<div class="narrow">${toolbar}<section class="panel finish">
      <span class="tile-icon">${icon('check')}</span>
      <h2>${session.index ? 'Повторение завершено' : 'Пока всё повторено'}</h2>
      <p class="muted">${Number.isFinite(nextDue) ? `Следующее повторение — ${formatDate(nextDue)}` : 'Добавь карточки в колоду, чтобы начать.'}</p>
      ${button(session.index ? 'Готово' : 'На главную', 'home', 'arrow', 'primary')}
    </section></div>`;
  }
  const intervals = nextIntervals(card);
  return `<div class="narrow">${toolbar}
    <p class="muted">Карточка ${session.index + 1} из ${session.cards.length}</p>
    <progress class="progress" value="${session.index}" max="${session.cards.length}" aria-label="Прогресс повторения"></progress>
    <section class="study-card" aria-live="polite"><h1>${escape(card.text)}</h1></section>
    <div class="rating">${ratings.map((rating, index) => {
      const interval = intervals[index];
      const hint = index === 0 ? '10 мин' : `${interval / day} дн.`;
      return button(`${rating}<span class="muted">${hint}</span>`, 'rate', '', index === 2 ? 'primary' : '', `data-rating="${index}"`);
    }).join('')}</div>
  </div>`;
}

function render() {
  const deck = activeDeck();
  app.innerHTML = view === 'study' ? study(deck) : view === 'manage' ? manage(deck) : home(deck);
  if (view === 'home') tg?.BackButton?.hide();
  else tg?.BackButton?.show();
}

function showDialog(title, content) {
  dialog.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${title}</h2>
    ${button('', 'close', 'close', 'close icon-button', 'aria-label="Закрыть"')}</div>${content}`;
  dialog.showModal();
  dialog.querySelector('input, textarea')?.focus();
}

function showForm(mode) {
  const create = mode === 'create';
  showDialog(create ? 'Создать колоду' : 'Добавить слово', `<form data-mode="${mode}">
    <label class="field">${create ? 'Название колоды' : 'Слово или фраза'}
      ${create
        ? '<input name="value" required maxlength="80" placeholder="Например, испанский">'
        : '<textarea name="value" required maxlength="500" rows="3" placeholder="Например, buenos días"></textarea>'}
    </label>
    <div class="actions"><button type="submit" class="button primary">${create ? 'Создать' : 'Добавить'}</button></div>
  </form>`);
}

dialog.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  const field = form.elements.value;
  const value = field.value.trim();
  if (!value) {
    field.setCustomValidity('Введи текст.');
    field.reportValidity();
    return;
  }
  if (form.dataset.mode === 'create') {
    const deck = { id: crypto.randomUUID(), name: value, cards: [] };
    state.decks.push(deck);
    state.active = deck.id;
    save();
    go('manage');
  } else {
    activeDeck().cards.push(newCard(value));
    save();
    render();
    field.value = '';
    field.focus();
  }
});

dialog.addEventListener('input', event => event.target.setCustomValidity(''));

document.addEventListener('click', event => {
  const trigger = event.target.closest('button[data-action]');
  if (!trigger) return;
  const deck = activeDeck();
  switch (trigger.dataset.action) {
    case 'home': go('home'); break;
    case 'manage': go('manage'); break;
    case 'close': dialog.close(); break;
    case 'create': showForm('create'); break;
    case 'add': showForm('add'); break;
    case 'remove': {
      const card = deck.cards.find(item => item.id === trigger.dataset.cardId);
      if (!card) break;
      showDialog('Удалить карточку?', `
        <p class="remove-preview">${escape(card.text)}</p>
        <div class="actions">
          ${button('Отмена', 'close', '', '', 'autofocus')}
          ${button('Удалить', 'confirm-remove', 'trash', 'remove', `data-card-id="${escape(card.id)}"`)}
        </div>`);
      break;
    }
    case 'confirm-remove': {
      const index = deck.cards.findIndex(card => card.id === trigger.dataset.cardId);
      if (index === -1) break;
      deck.cards.splice(index, 1);
      save();
      dialog.close();
      render();
      const removeButtons = app.querySelectorAll('[data-action="remove"]');
      (removeButtons[Math.min(index, removeButtons.length - 1)] ?? app.querySelector('[data-action="add"]')).focus();
      break;
    }
    case 'choose':
      showDialog('Выбрать колоду', `<div class="deck-options">${state.decks.map(item =>
        button(`<span class="grow">${escape(item.name)}</span>${item.id === deck.id ? icon('check') : ''}`,
          'select', '', item.id === deck.id ? 'primary' : '',
          `data-deck-id="${escape(item.id)}" aria-pressed="${item.id === deck.id}"`)
      ).join('')}</div>`);
      break;
    case 'select':
      state.active = trigger.dataset.deckId;
      save();
      go('home');
      break;
    case 'start':
      session = { cards: dueCards(deck), index: 0 };
      go('study');
      break;
    case 'rate': {
      const card = session.cards[session.index];
      const index = Number(trigger.dataset.rating);
      card.interval = nextIntervals(card)[index];
      card.due = Date.now() + card.interval;
      session.index++;
      save();
      tg?.HapticFeedback?.selectionChanged();
      render();
      app.querySelector('.rating button, .finish button')?.focus();
      break;
    }
  }
});

tg?.BackButton?.onClick(() => {
  if (dialog.open) dialog.close();
  else go('home');
});

save();
render();
window.setInterval(() => {
  if (view === 'home' && !dialog.open && !app.contains(document.activeElement)) render();
}, 30000);
