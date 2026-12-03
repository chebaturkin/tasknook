import { bindTaskGestures } from './task-gestures.mjs';

export const GUIDE_KEY = 'chebaturkin.todo-list.guide.v3';

const steps = [
  {
    title: 'Привет, я Рыжик',
    text: 'Это «Твой Задачник», тестовый проект Тимофея Чебатуркина. Я помогу разобрать список и довести побольше дел до галочки.',
  },
  {
    title: 'Договоримся о времени',
    text: 'Для новой задачи хватит названия. Нажми «Запланировать» и посмотри, где указать день и время.',
    target: '#composer-plan summary',
    action: 'Планирование открыто.',
  },
  {
    title: 'Соберём дела на день',
    text: 'Нажми на любой день. Календарь поставит его по центру и покажет дела на эту дату.',
    target: '#calendar-viewport',
    action: 'День выбран.',
  },
  {
    title: 'Попробуй свайп вправо',
    text: 'Смахни учебную задачу вправо, чтобы отметить её. Мышью можно потянуть строку, а с клавиатуры — поставить галочку.',
    action: 'Задача выполнена.',
  },
  {
    title: 'Теперь свайп влево',
    text: 'Смахни ту же строку влево и нажми на корзину. В твоём списке удаление можно будет отменить.',
    action: 'Учебная задача убрана.',
  },
];

const addLines = [
  'Записал. Теперь можно не держать это в голове.',
  'На бумаге… ладно, почти.',
  'Есть. Один пункт уже вышел из головы.',
];
const lastLines = [
  'Осталось одно. Почти можно выдохнуть.',
  'Ещё один пункт, и список можно закрыть.',
  'Вижу финиш. Куда положить галочку?',
];

export function createGuide({ reducedMotion, showPreview, getSelectedDate, restoreDate }) {
  const root = document.documentElement;
  const workspace = document.querySelector('.workspace');
  const undoToast = document.querySelector('#undo-toast');
  const dialog = document.querySelector('#guide-dialog');
  const guideMascot = document.querySelector('#guide-mascot');
  const spotlight = document.querySelector('#guide-spotlight');
  const pointer = document.querySelector('#guide-pointer');
  const practice = document.querySelector('#guide-practice');
  const practiceList = document.querySelector('#guide-practice-list');
  const alternative = document.querySelector('#guide-practice-delete');
  const plan = document.querySelector('#composer-plan');
  const calendar = document.querySelector('#week-days');
  const practiceRow = document.querySelector('#task-template').content.firstElementChild.cloneNode(true);
  const practiceCheck = practiceRow.querySelector('.task__toggle');
  const practiceDelete = practiceRow.querySelector('.task__swipe-delete');
  const exerciseTitle = document.createElement('span');
  exerciseTitle.className = 'task__edit task__body';
  exerciseTitle.tabIndex = -1;
  exerciseTitle.textContent = 'Полить цветы';
  practiceRow.querySelector('.task__edit').replaceWith(exerciseTitle);
  practiceCheck.setAttribute('aria-label', 'Отметить учебную задачу');
  practiceDelete.setAttribute('aria-label', 'Удалить учебную задачу');
  practiceList.append(practiceRow);
  const practiceGestures = bindTaskGestures(practiceList, {
    allowMouse: true,
    canRevealDelete: () => step === 4,
  });
  const title = document.querySelector('#guide-title');
  const text = document.querySelector('#guide-text');
  const indicator = document.querySelector('#guide-step');
  const next = document.querySelector('#guide-next');
  const back = document.querySelector('#guide-back');
  const replay = document.querySelector('#replay');
  const replayToggle = document.querySelector('#replay-toggle');
  const replayOptions = document.querySelector('#replay-options');
  const stage = document.querySelector('#mascot-stage');
  const line = document.querySelector('#mascot-line');
  let step = 0;
  let previousDate = '';
  let previousPlanOpen = false;
  let attemptedPlan = false;
  let attemptedDate = false;
  let frame = 0;
  let ready = false;
  let reopenCount = 0;
  let undoCount = 0;
  let highlighted;
  let returnFocus;
  let docking;
  let entranceTimer;
  let lineTimer;
  let lastLine = 0;
  let addCount = 0;
  let lastCount = 0;

  function markSeen() {
    try {
      localStorage.setItem(GUIDE_KEY, 'seen');
    } catch {
      // The guide still works when storage is disabled.
    }
  }

  function hasSeen() {
    try {
      return localStorage.getItem(GUIDE_KEY) === 'seen';
    } catch {
      return false;
    }
  }

  function start(replaying = false) {
    if (document.querySelector('#edit-dialog[open], #celebration[open]')) return;
    if (!replaying && (hasSeen() || document.activeElement?.matches('input, textarea, select'))) return;
    clearTimeout(entranceTimer);
    docking?.cancel();
    clearLine();
    returnFocus = replaying ? replayToggle : document.activeElement;
    previousDate = getSelectedDate();
    previousPlanOpen = plan.open;
    attemptedPlan = false;
    attemptedDate = false;
    practiceCheck.checked = false;
    practiceRow.hidden = false;
    window.scrollTo({ top: 0, behavior: 'instant' });
    root.classList.remove('intro-reveal');
    root.classList.add('intro-stage');
    workspace.inert = true;
    undoToast.inert = true;
    document.body.classList.add('guide-open');
    dialog.dataset.mode = 'intro';
    step = 0;
    renderStep();
    if (!dialog.open) dialog.show();
    title.focus({ preventScroll: true });
    markSeen();
  }

  function revealWorkspace() {
    root.classList.remove('intro-stage');
    workspace.inert = false;
    undoToast.inert = false;
    if (reducedMotion.matches) return;
    root.classList.add('intro-reveal');
    entranceTimer = setTimeout(() => root.classList.remove('intro-reveal'), 780);
  }

  async function dockMascot() {
    if (dialog.dataset.mode !== 'intro') return;
    const source = guideMascot.getBoundingClientRect();
    const destination = stage.querySelector('.page-header__mascot').getBoundingClientRect();
    dialog.dataset.mode = 'docking';
    revealWorkspace();

    if (!reducedMotion.matches && source.width && destination.width) {
      const x = destination.x + (destination.width - source.width) / 2 - source.x;
      const y = destination.y + (destination.height - source.height) / 2 - source.y;
      const scale = destination.width / source.width;
      docking = guideMascot.animate([
        { transform: 'translate(0, 0) scale(1)' },
        { transform: 'translate(' + x * 0.3 + 'px, ' + (y * 0.3 - 25) + 'px) scale(0.94) rotate(-8deg)', offset: 0.3 },
        { transform: 'translate(' + x + 'px, ' + y + 'px) scale(' + scale + ')' },
      ], { duration: 640, easing: 'cubic-bezier(.36,.1,.25,1)', fill: 'forwards' });
      try {
        await docking.finished;
      } catch {
        return;
      }
    }

    if (!dialog.open || dialog.dataset.mode !== 'docking') return;
    docking?.cancel();
    docking = null;
    dialog.dataset.mode = 'coach';
    step = 1;
    const active = document.activeElement;
    renderStep(active === document.body || dialog.contains(active));
  }

  function renderStep(takeFocus = true) {
    const current = steps[step];
    highlighted?.classList.remove('guide-target');
    highlighted = current.target ? document.querySelector(current.target) : null;
    highlighted?.classList.add('guide-target');
    indicator.textContent = step ? step + ' / ' + (steps.length - 1) : '';
    title.textContent = current.title;
    text.textContent = current.text;
    back.hidden = step <= 1;
    practice.hidden = step < 3;
    alternative.hidden = step !== 4;
    next.textContent = step === 0 ? 'Покажи' : step === steps.length - 1 ? 'Начать' : 'Дальше';
    ready = step === 0;
    next.disabled = !ready;
    if (step === 1 && plan.open) {
      attemptedPlan = true;
      plan.open = false;
    }
    if (step === 2 && getSelectedDate()) {
      attemptedDate = true;
      restoreDate('');
    }
    if (step === 3) practiceCheck.checked = false;
    if (step === 4) {
      practiceCheck.checked = true;
      practiceRow.hidden = false;
    }
    practiceGestures.closeDelete();

    if (step && takeFocus) title.focus({ preventScroll: true });
    if (highlighted && takeFocus) {
      const area = highlighted.getBoundingClientRect();
      const usableTop = parseFloat(getComputedStyle(document.body).paddingTop) + 10;
      if (area.top < usableTop || area.bottom > dialog.getBoundingClientRect().top - 14) {
        window.scrollBy({ top: area.top - usableTop - 14, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
      }
    }
    scheduleSpotlight();
  }

  function allowNext() {
    if (ready) return;
    ready = true;
    next.disabled = false;
    text.textContent = steps[step].action;
    scheduleSpotlight();
  }

  function scheduleSpotlight() {
    if (frame || !dialog.open || dialog.dataset.mode !== 'coach') return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!dialog.open || dialog.dataset.mode !== 'coach') return;
      positionSpotlight();
    });
  }

  function positionSpotlight() {
    const target = highlighted ?? practice;
    const rect = target.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const height = innerHeight;
    const left = Math.max(0, rect.left - 6);
    const top = Math.max(0, rect.top - 5);
    const right = Math.min(width, rect.right + 6);
    const bottom = Math.min(height, rect.bottom + 5);
    spotlight.hidden = false;
    spotlight.classList.toggle('guide-spotlight--practice', !highlighted);
    const radius = Math.max(0, Math.min(12, (right - left) / 2, (bottom - top) / 2));
    const opening = [
      'M', left + radius, top, 'H', right - radius, 'Q', right, top, right, top + radius,
      'V', bottom - radius, 'Q', right, bottom, right - radius, bottom,
      'H', left + radius, 'Q', left, bottom, left, bottom - radius,
      'V', top + radius, 'Q', left, top, left + radius, top, 'Z',
    ].join(' ');
    spotlight.style.clipPath = highlighted ?
      'path(evenodd, "M 0 0 H ' + width + ' V ' + height + ' H 0 Z ' + opening + '")' : '';
    const safeTop = parseFloat(getComputedStyle(document.body).paddingTop);
    const x = Math.max(8, Math.min(right - 43, width - 49));
    const y = Math.max(safeTop + 4, top - 48);
    pointer.hidden = false;
    pointer.style.transform = 'translate(' + x + 'px, ' + y + 'px)';
    pointer.classList.toggle('guide-pointer--pushed', ready);
  }

  window.addEventListener('scroll', scheduleSpotlight, { passive: true });
  window.addEventListener('resize', scheduleSpotlight);
  window.visualViewport?.addEventListener('resize', scheduleSpotlight);

  title.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab' || event.shiftKey || ready || !highlighted) return;
    const action = highlighted.matches('summary') ? highlighted :
      highlighted.querySelector('button[tabindex="0"]') ?? highlighted.querySelector('button');
    if (!action) return;
    event.preventDefault();
    action.focus({ preventScroll: true });
  });

  plan.querySelector('summary').addEventListener('click', (event) => {
    if (step !== 1 || dialog.dataset.mode !== 'coach') return;
    attemptedPlan = true;
    requestAnimationFrame(() => {
      if (step !== 1 || dialog.dataset.mode !== 'coach') return;
      highlighted?.classList.remove('guide-target');
      highlighted = plan;
      allowNext();
      if (!event.detail) next.focus({ preventScroll: true });
    });
  });
  calendar.addEventListener('click', (event) => {
    if (step !== 2 || dialog.dataset.mode !== 'coach' || !event.target.closest('.calendar-day')) return;
    attemptedDate = true;
    allowNext();
    if (!event.detail) next.focus({ preventScroll: true });
  });
  practiceCheck.addEventListener('change', () => {
    if (step !== 3 || !practiceCheck.checked) return;
    practiceRow.classList.add('task--just-done');
    allowNext();
  });
  alternative.addEventListener('click', () => {
    practiceGestures.showDelete(practiceRow);
    practiceDelete.focus({ preventScroll: true });
  });
  practiceDelete.addEventListener('click', () => {
    if (step !== 4) return;
    practiceGestures.closeDelete();
    practiceRow.hidden = true;
    alternative.hidden = true;
    allowNext();
    next.focus({ preventScroll: true });
  });

  next.addEventListener('click', () => {
    if (!ready) return;
    if (!step) {
      dockMascot();
    } else if (step === steps.length - 1) {
      dialog.close();
    } else {
      if (step === 1 && attemptedPlan) plan.open = previousPlanOpen;
      step += 1;
      renderStep();
    }
  });
  back.addEventListener('click', () => {
    if (step <= 1) return;
    step -= 1;
    renderStep();
  });

  document.querySelector('#guide-skip').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    const introSkipped = dialog.dataset.mode === 'intro';
    docking?.cancel();
    docking = null;
    delete dialog.dataset.mode;
    spotlight.hidden = true;
    pointer.hidden = true;
    practiceRow.classList.remove('task--just-done');
    if (attemptedPlan) plan.open = previousPlanOpen;
    if (attemptedDate) restoreDate(previousDate);
    highlighted?.classList.remove('guide-target');
    highlighted = null;
    document.body.classList.remove('guide-open');
    if (introSkipped) revealWorkspace();

    if (!returnFocus || document.querySelector('#edit-dialog[open], #celebration[open]')) return;
    const active = document.activeElement;
    if (active !== document.body && !dialog.contains(active) && isOnScreen(active)) return;

    const candidates = [
      returnFocus,
      document.querySelector('#task-form button[type=submit]'),
      ...document.querySelectorAll('.task__edit'),
      replayToggle,
    ];
    const control = candidates.find((candidate) => candidate !== document.body && isOnScreen(candidate));
    control?.focus({ preventScroll: true });
  });

  function isOnScreen(element) {
    if (!element?.isConnected) return false;
    const bounds = element.getBoundingClientRect();
    return bounds.height > 0 && bounds.top >= 0 && bounds.bottom <= innerHeight;
  }

  function setReplayOpen(open) {
    replayOptions.hidden = !open;
    replayToggle.setAttribute('aria-expanded', String(open));
  }

  replayToggle.addEventListener('click', () => setReplayOpen(replayOptions.hidden));
  document.querySelector('#replay-guide').addEventListener('click', () => {
    setReplayOpen(false);
    start(true);
  });
  document.querySelector('#replay-finale').addEventListener('click', () => {
    setReplayOpen(false);
    replayToggle.focus({ preventScroll: true });
    if (dialog.open) {
      returnFocus = null;
      dialog.close();
    }
    showPreview();
  });

  document.addEventListener('pointerdown', (event) => {
    if (!replay.contains(event.target)) setReplayOpen(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (!replayOptions.hidden) {
      setReplayOpen(false);
      replayToggle.focus();
      return;
    }
    if (dialog.open && !document.querySelector('#edit-dialog[open], #celebration[open]')) dialog.close();
  });

  function clearLine() {
    clearTimeout(lineTimer);
    stage.classList.remove('mascot-stage--speaking');
    line.textContent = '';
  }

  function react(message, mood = 'hop') {
    if (dialog.open) return;
    if (!reducedMotion.matches) {
      stage.classList.remove('mascot-stage--reacting');
      stage.dataset.mood = mood;
      void stage.offsetWidth;
      stage.classList.add('mascot-stage--reacting');
    }
    if (!message || Date.now() - lastLine < 6000) return;

    lastLine = Date.now();
    clearLine();
    line.textContent = message;
    stage.classList.add('mascot-stage--speaking');
    lineTimer = setTimeout(clearLine, 4400);
  }

  function reactToAdd(remaining, icon) {
    addCount += 1;
    if (remaining === 5) react('Пять дел. Для начала хватит одного.');
    else if (remaining === 8) react('Восемь дел. Что из этого займёт две минуты?');
    else if (addCount % 3 === 1) react(addLines[Math.floor(addCount / 3) % addLines.length], 'nod');
    else if (icon === 'cup') react('Чай в списке. Тут я двумя лапами за.', 'wink');
    else react('', 'nod');
  }

  function reactToCheck(remaining, total) {
    if (remaining === 1 && total > 2) {
      react(lastLines[lastCount % lastLines.length], 'peek');
      lastCount += 1;
    } else if (total >= 4 && remaining === Math.floor(total / 2)) {
      react('Половина позади. Дальше уже короче.', 'wave');
    } else react('', 'wink');
  }

  function reactToReopen() {
    if (reopenCount++ % 3 === 0) react('Вернули в список. Бывает, дело ещё не отпустило.', 'peek');
    else react('', 'nod');
  }

  function reactToUndo() {
    if (undoCount++ % 3 === 0) react('Поймал. Задача снова на месте.', 'wave');
  }

  root.classList.remove('intro-pending');
  start();
  return { reactToAdd, reactToCheck, reactToReopen, reactToUndo };
}
