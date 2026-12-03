import { createPanelDisclosure } from './disclosures.mjs';

export const GUIDE_KEY = 'chebaturkin.todo-list.guide.v5';

const steps = [
  {
    title: 'Привет, я Рыжик',
    text: 'Это тестовый проект Тимофея Чебатуркина. Я тут помогаю доводить дела до галочки.',
  },
  {
    title: 'Когда сделать?',
    text: 'Нажми «Запланировать». Там дата и время.',
    target: '#composer-plan summary',
    action: 'Дата и время здесь.',
  },
  {
    title: 'Дела на день',
    text: 'Нажми на дату. Останутся дела на этот день.',
    target: '#calendar-viewport',
    action: 'Показываю выбранный день.',
  },
  {
    title: 'Поставь галочку',
    text: 'Нажми на название или галочку в учебной строке.',
    action: 'Галочка на месте. Как раз вовремя для кактуса.',
  },
  {
    title: 'Действия по нажатию',
    text: 'Удержи строку или нажми «…» справа. Выбери «Удалить».',
    action: 'Учебное дело закрыто. В своём списке удаление можно отменить.',
  },
];

const addLines = [
  'Записал. Почти ровно.',
  'Есть. Можно забыть.',
  'Записал. Без клякс.',
];
const lastLines = [
  'Ещё одно. Чайник в курсе.',
  'Одно дело. Я уже с кружкой.',
  'Последнюю галочку берегу.',
];

export function createGuide({ reducedMotion, plannerDisclosure, taskMenu, showPreview, getSelectedDate, restoreDate }) {
  const root = document.documentElement;
  const sceneDuration = parseFloat(getComputedStyle(root).getPropertyValue('--motion-scene')) || 640;
  const workspace = document.querySelector('.workspace');
  const undoToast = document.querySelector('#undo-toast');
  const dialog = document.querySelector('#guide-dialog');
  const guideMascot = document.querySelector('#guide-mascot');
  const greeting = document.querySelector('#guide-greeting');
  const spotlight = document.querySelector('#guide-spotlight');
  const opening = spotlight.firstElementChild;
  const guideRegions = [...workspace.children];
  const entryRow = document.querySelector('.composer__row');
  const calendarHeader = document.querySelector('.calendar__header');
  const pointer = document.querySelector('#guide-pointer');
  const practice = document.querySelector('#guide-practice');
  const practiceList = document.querySelector('#guide-practice-list');
  const plan = document.querySelector('#composer-plan');
  const calendar = document.querySelector('#week-days');
  const practiceRow = document.querySelector('#task-template').content.firstElementChild.cloneNode(true);
  const practiceCheck = practiceRow.querySelector('.task__toggle');
  practiceRow.querySelector('.task__title').textContent = 'Полить кактус';
  const practiceButton = practiceRow.querySelector('.task__edit');
  practiceButton.setAttribute('aria-label', 'Действия с учебной задачей');
  practiceCheck.setAttribute('aria-label', 'Отметить учебную задачу');
  practiceList.append(practiceRow);
  const title = document.querySelector('#guide-title');
  const text = document.querySelector('#guide-text');
  const indicator = document.querySelector('#guide-step');
  const next = document.querySelector('#guide-next');
  const back = document.querySelector('#guide-back');
  const replay = document.querySelector('#replay');
  const replayToggle = document.querySelector('#replay-toggle');
  const replayOptions = document.querySelector('#replay-options');
  const replayDisclosure = createPanelDisclosure(replayOptions, { reducedMotion, trigger: replayToggle });
  const stage = document.querySelector('#mascot-stage');
  const hostMascot = stage.querySelector('.page-header__mascot');
  const pose = stage.querySelector('.mascot__jump');
  const eyes = stage.querySelector('.mascot__eyes');
  const hand = stage.querySelector('.mascot__arm--right');
  const line = document.querySelector('#mascot-line');
  let step = 0;
  let previousDate = '';
  let previousPlanOpen = false;
  let attemptedPlan = false;
  let attemptedDate = false;
  let frame = 0;
  let openingBounds = '';
  let ready = false;
  let reopenCount = 0;
  let undoCount = 0;
  let highlighted;
  let returnFocus;
  let docking;
  let entranceTimer;
  let lineTimer;
  let lastLine = 0;
  let lastMotion = 0;
  let mascotMotion;
  let expressionMotion;
  let lessonHop;
  let pointerRide;
  let pointerTarget;
  let greetingActor;
  let greetingTimer;
  let greetedAt = 0;
  let reply = 0;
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
    if (document.querySelector('#edit-dialog[open], #planner-picker[open], #celebration[open]')) return;
    if (!replaying && (hasSeen() || document.activeElement?.matches('input, textarea, select'))) return;
    clearTimeout(entranceTimer);
    docking?.cancel();
    lessonHop?.cancel();
    pointerRide?.cancel();
    pointerTarget = null;
    clearGreeting();
    clearLine();
    returnFocus = replaying ? replayToggle : document.activeElement;
    previousDate = getSelectedDate();
    previousPlanOpen = plannerDisclosure.isOpen;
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
  }

  function revealWorkspace(docking = false) {
    root.classList.remove('intro-stage');
    workspace.inert = docking;
    undoToast.inert = docking;
    if (reducedMotion.matches) return;
    root.classList.add('intro-reveal');
    entranceTimer = setTimeout(() => root.classList.remove('intro-reveal'), 780);
  }

  function setGuideRegion(target) {
    for (const region of guideRegions) {
      const current = Boolean(target && region.contains(target));
      region.classList.toggle('guide-region', current);
      region.inert = Boolean(target) && !current;
    }
    entryRow.inert = Boolean(target && plan.contains(target));
    calendarHeader.inert = Boolean(target && calendar.closest('.calendar').contains(target));
  }

  function anchorMascot(rect) {
    const size = 48;
    const width = document.documentElement.clientWidth;
    const body = getComputedStyle(document.body);
    const safeTop = parseFloat(body.paddingTop);
    const rightEdge = width - parseFloat(body.paddingRight);
    if (rect.right < rightEdge - size - 13) {
      return { x: rect.right + 7, y: Math.max(safeTop + 4, rect.top + (rect.height - size) / 2), size };
    }
    const x = Math.max(8, Math.min(rect.right - size, rightEdge - size - 5));
    const above = rect.top - size - 4;
    if (above >= safeTop + 4) return { x, y: above, size };

    const below = rect.bottom + 5;
    const limit = dialog.dataset.mode === 'coach' ? dialog.getBoundingClientRect().top : innerHeight;
    if (below + size < limit) return { x, y: below, size };
    return actionMascotAnchor();
  }

  function actionMascotAnchor() {
    const actions = next.parentElement.getBoundingClientRect();
    return { x: actions.left, y: actions.top + (actions.height - 48) / 2, size: 48 };
  }

  async function dockMascot() {
    if (dialog.dataset.mode !== 'intro') return;
    const source = guideMascot.getBoundingClientRect();
    const destination = anchorMascot(plan.querySelector('summary').getBoundingClientRect());
    dialog.dataset.mode = 'docking';
    revealWorkspace(true);

    if (!reducedMotion.matches && source.width) {
      const x = destination.x + (destination.size - source.width) / 2 - source.x;
      const y = destination.y + (destination.size - source.height) / 2 - source.y;
      const scale = destination.size / source.width;
      docking = guideMascot.animate([
        { transform: 'translate(0, 0) scale(1)' },
        { transform: 'translate(' + x * 0.3 + 'px, ' + (y * 0.3 - 25) + 'px) scale(0.94) rotate(-8deg)', offset: 0.3 },
        { transform: 'translate(' + x + 'px, ' + y + 'px) scale(' + scale + ')' },
      ], { duration: sceneDuration, easing: 'cubic-bezier(.36,.1,.25,1)', fill: 'forwards' });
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
    workspace.inert = false;
    step = 1;
    const active = document.activeElement;
    renderStep(active === document.body || dialog.contains(active));
  }

  function renderStep(takeFocus = true) {
    const current = steps[step];
    highlighted?.classList.remove('guide-target');
    highlighted = current.target ? document.querySelector(current.target) : null;
    highlighted?.classList.add('guide-target');
    if (step) setGuideRegion(highlighted ?? practice);
    indicator.textContent = step ? step + ' / ' + (steps.length - 1) : '';
    title.textContent = current.title;
    text.textContent = current.text;
    back.hidden = step <= 1;
    practice.hidden = step < 3;
    next.textContent = step === 0 ? 'Покажи' : step === steps.length - 1 ? 'Начать' : 'Дальше';
    ready = step === 0;
    next.disabled = !ready;
    if (step === 1 && plannerDisclosure.isOpen) {
      attemptedPlan = true;
      plannerDisclosure.setOpen(false, { animate: false });
    }
    if (step === 2 && getSelectedDate()) {
      attemptedDate = true;
      restoreDate('');
    }
    practiceRow.dataset.practiceTask = step === 4 ? 'ready' : 'locked';
    practiceButton.hidden = step !== 4;
    if (step === 3 || step === 4) {
      practiceCheck.checked = step === 4;
      practiceRow.hidden = false;
    }
    if (taskMenu.row === practiceRow) taskMenu.close(false);

    if (step && takeFocus) title.focus({ preventScroll: true });
    if (highlighted && takeFocus) {
      const area = highlighted.getBoundingClientRect();
      const usableTop = parseFloat(getComputedStyle(document.body).paddingTop) + 10;
      if (area.top < usableTop || area.bottom > dialog.getBoundingClientRect().top - 14) {
        window.scrollBy({ top: area.top - usableTop - 12, behavior: 'instant' });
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
    spotlight.hidden = false;
    spotlight.classList.toggle('guide-spotlight--practice', !highlighted);
    if (highlighted) {
      const left = Math.round(Math.max(0, rect.left - 5));
      const top = Math.round(Math.max(0, rect.top - 5));
      const width = Math.round(Math.min(document.documentElement.clientWidth - left, rect.width + 10));
      const height = Math.max(0, Math.round(Math.min(innerHeight - top, rect.height + 10)));
      const nextBounds = [left, top, width, height].join(' ');
      if (nextBounds !== openingBounds) {
        opening.style.width = width + 'px';
        opening.style.height = height + 'px';
        opening.style.transform = 'translate(' + left + 'px, ' + top + 'px)';
        openingBounds = nextBounds;
      }
    }
    const { x, y } = highlighted ? anchorMascot(rect) : actionMascotAnchor();
    const before = !pointer.hidden && pointerTarget !== target && !reducedMotion.matches ?
      pointer.getBoundingClientRect() : null;
    pointerTarget = target;
    pointer.hidden = false;
    pointer.style.transform = 'translate(' + x + 'px, ' + y + 'px)';
    pointer.classList.toggle('guide-pointer--pushed', ready);
    if (before) {
      pointerRide?.cancel();
      const dx = before.left - x;
      const dy = before.top - y;
      if (Math.hypot(dx, dy) < 10) return;
      pointerRide = pointer.animate([
        { translate: dx + 'px ' + dy + 'px' },
        { translate: dx * 0.48 + 'px ' + (dy * 0.48 - 12) + 'px', offset: 0.53 },
        { translate: '0px 0px' },
      ], { duration: 380, easing: 'cubic-bezier(.27,.69,.36,1)' });
    }
  }

  window.addEventListener('scroll', scheduleSpotlight, { passive: true });
  window.addEventListener('resize', scheduleSpotlight);
  window.visualViewport?.addEventListener('resize', scheduleSpotlight);
  const spotlightObserver = new ResizeObserver(scheduleSpotlight);
  spotlightObserver.observe(plan);
  spotlightObserver.observe(dialog);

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
      setGuideRegion(plan);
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
  function handlePracticeAction(action) {
    if (step !== 4) return;
    if (action === 'toggle') {
      practiceCheck.click();
      return;
    }
    if (action !== 'delete') return;
    practiceRow.hidden = true;
    practice.hidden = true;
    allowNext();
    next.focus({ preventScroll: true });
  }

  next.addEventListener('click', () => {
    if (!ready) return;
    if (!step) {
      dockMascot();
    } else if (step === steps.length - 1) {
      dialog.close();
    } else {
      if (step === 1 && attemptedPlan) plannerDisclosure.setOpen(previousPlanOpen, { animate: false });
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
    const interruptedIntro = ['intro', 'docking'].includes(dialog.dataset.mode);
    markSeen();
    docking?.cancel();
    lessonHop?.cancel();
    pointerRide?.cancel();
    pointerTarget = null;
    clearGreeting();
    docking = null;
    delete dialog.dataset.mode;
    spotlight.hidden = true;
    openingBounds = '';
    pointer.hidden = true;
    setGuideRegion(null);
    undoToast.inert = false;
    practiceRow.classList.remove('task--just-done');
    if (taskMenu.row === practiceRow) taskMenu.close(false);
    if (attemptedPlan) plannerDisclosure.setOpen(previousPlanOpen, { animate: false });
    if (attemptedDate) restoreDate(previousDate);
    highlighted?.classList.remove('guide-target');
    highlighted = null;
    document.body.classList.remove('guide-open');
    if (interruptedIntro) revealWorkspace();

    if (!returnFocus || document.querySelector('#edit-dialog[open], #planner-picker[open], #celebration[open]')) return;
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

  function setReplayOpen(open, animate = true) {
    replayDisclosure.setOpen(open, { animate });
    replayToggle.setAttribute('aria-expanded', String(open));
  }

  replayToggle.addEventListener('click', () => setReplayOpen(!replayDisclosure.isOpen));
  document.querySelector('#replay-guide').addEventListener('click', () => {
    setReplayOpen(false, false);
    start(true);
  });
  document.querySelector('#replay-finale').addEventListener('click', () => {
    setReplayOpen(false, false);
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
    if (replayDisclosure.isOpen) {
      setReplayOpen(false);
      replayToggle.focus();
      return;
    }
    if (dialog.open && !document.querySelector('#edit-dialog[open], #planner-picker[open], #celebration[open]')) dialog.close();
  });

  function clearLine() {
    clearTimeout(lineTimer);
    stage.classList.remove('mascot-stage--speaking');
    line.textContent = '';
  }

  function react(message, mood = 'hop', direct = false) {
    if (dialog.open) return;
    if (!reducedMotion.matches && Date.now() - lastMotion > 240) {
      lastMotion = Date.now();
      mascotMotion?.cancel();
      expressionMotion?.cancel();

      const poses = {
        hop: 'translateY(-5px) rotate(6deg) scale(0.98, 1.035)',
        nod: 'translateY(2px) rotate(5deg) scale(1.02, 0.96)',
        peek: 'translateX(3px) rotate(8deg)',
        wink: 'rotate(-3deg)',
        wave: 'rotate(-5deg) translateX(1px)',
      };
      mascotMotion = pose.animate([
        { transform: 'none' },
        { transform: poses[mood], offset: 0.4 },
        { transform: 'none' },
      ], { duration: 380, easing: 'cubic-bezier(.21,.78,.32,1)' });
      const expression = mood === 'wave' ? hand : eyes;
      if (mood === 'wave') {
        expressionMotion = expression.animate([
          { transform: 'rotate(-32deg)' },
          { transform: 'rotate(-84deg)', offset: 0.37 },
          { transform: 'rotate(-65deg)', offset: 0.63 },
          { transform: 'rotate(-32deg)' },
        ], { duration: 480, easing: 'ease-in-out' });
      } else if (mood === 'wink') {
        expressionMotion = expression.animate([
          { transform: 'none' },
          { transform: 'scaleY(0.12)', offset: 0.46 },
          { transform: 'none' },
        ], { duration: 210, easing: 'ease-in-out' });
      }
    }
    if (!message || (!direct && Date.now() - lastLine < 6000)) return;

    lastLine = Date.now();
    clearLine();
    line.textContent = message;
    stage.classList.add('mascot-stage--speaking');
    lineTimer = setTimeout(clearLine, 4400);
  }

  hostMascot.addEventListener('click', () => {
    if (Date.now() - greetedAt < 480) return;
    greetedAt = Date.now();
    const lines = [
      'Я тут. Начнём с одного дела?',
      'На связи. Лапы на месте.',
      'Одну минуту. Ищу карандаш.',
      'Список под присмотром.',
    ];
    react(lines[reply % lines.length], 'nod', true);
    reply += 1;
  });

  function clearGreeting() {
    clearTimeout(greetingTimer);
    greetingActor?.removeAttribute('data-greeted');
    greeting.textContent = '';
  }

  for (const actor of [guideMascot, pointer]) {
    actor.addEventListener('click', () => {
      if (!dialog.open || dialog.dataset.mode === 'docking') return;
      clearGreeting();
      lessonHop?.cancel();
      greetingActor = actor;
      const still = reducedMotion.matches;
      greeting.textContent = still ? 'Рыжик машет лапой.' : 'Рыжик подпрыгнул.';
      greetingTimer = setTimeout(clearGreeting, 950);
      if (still) {
        actor.dataset.greeted = '';
        return;
      }
      lessonHop = actor.querySelector('.mascot__jump').animate([
        { translate: '0 0', scale: '1' },
        { translate: '0 -11px', scale: '0.97 1.06', offset: 0.42 },
        { translate: '0 1px', scale: '1.035 0.95', offset: 0.76 },
        { translate: '0 0', scale: '1' },
      ], { duration: 390, easing: 'cubic-bezier(.21,.78,.32,1)' });
    });
  }

  function reactToAdd(remaining, icon) {
    addCount += 1;
    if (remaining === 5) react('Пять дел. Берём одно.');
    else if (remaining === 8) react('Восемь дел. Начнём с мелочи?');
    else if (addCount % 3 === 1) react(addLines[Math.floor(addCount / 3) % addLines.length], 'nod');
    else if (icon === 'cup') react('Чай? Я за.', 'wink');
    else react('', 'nod');
  }

  function reactToCheck(remaining, total) {
    if (remaining === 1 && total > 2) {
      react(lastLines[lastCount % lastLines.length], 'peek');
      lastCount += 1;
    } else if (total >= 4 && remaining === Math.floor(total / 2)) {
      react('Половина уже с галочками.', 'wave');
    } else react('', 'wink');
  }

  function reactToReopen() {
    if (reopenCount++ % 3 === 0) react('Снова в работе. Бывает.', 'peek');
    else react('', 'nod');
  }

  function reactToUndo() {
    if (undoCount++ % 3 === 0) react('Вернул. Корзина переживёт.', 'wave');
  }

  root.classList.remove('intro-pending');
  start();
  return { reactToAdd, reactToCheck, reactToReopen, reactToUndo, handlePracticeAction };
}
