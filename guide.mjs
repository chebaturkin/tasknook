import { animatePanelEntry, bindDialogDismissal, createPanelDisclosure, resizePanel } from './disclosures.mjs';

export const GUIDE_KEY = 'chebaturkin.todo-list.guide.v5';

const steps = [
  {
    title: 'Привет, я Рыжик',
    text: 'Этот задачник сделал Тимофей Чебатуркин. Я покажу, как записать дело, назначить день и отметить готовое.',
    button: 'Начать обучение',
  },
  {
    title: 'Дело на конкретный день',
    text: 'Открой план задачи, чтобы выбрать дату и время.',
    target: '#composer-plan summary',
    button: 'Открыть план',
    action: 'Здесь же можно указать примерную длительность.',
    next: 'К календарю',
  },
  {
    title: 'Задачи на день',
    text: 'Выбери дату в календаре. В списке останутся задачи на этот день.',
    target: '#calendar-viewport',
    button: 'Выбрать день',
    action: 'Чтобы снова увидеть весь список, нажми «Все дни».',
    next: 'К отметке',
  },
  {
    title: 'Кактус можно вычеркнуть',
    text: 'Нажми на название или галочку, чтобы отметить дело.',
    button: 'Отметить задачу',
    action: 'Кактус полит. Ещё одно нажатие вернёт задачу в работу.',
    next: 'К меню задачи',
  },
  {
    title: 'Меню задачи',
    text: 'Нажми на значок справа и выбери «Удалить».',
    button: 'Открыть меню',
    action: 'После удаления нажми «Отменить», если передумаешь.',
    next: 'К моим задачам',
  },
];

const addLines = [
  'Записал.',
  'Дело в списке.',
  'Записал. Без клякс.',
];
const lastLines = [
  'Осталось одно. Потом чай.',
  'Осталась одна галочка.',
  'До перерыва одно дело.',
];

export function createGuide({ reducedMotion, plannerDisclosure, taskMenu, showPreview, getSelectedDate, restoreDate }) {
  const root = document.documentElement;
  const style = getComputedStyle(root);
  const sceneDuration = parseFloat(style.getPropertyValue('--motion-scene')) || 480;
  const easing = style.getPropertyValue('--ease').trim();
  const popupDuration = parseFloat(style.getPropertyValue('--motion-normal')) || 200;
  const workspace = document.querySelector('.workspace');
  const undoToast = document.querySelector('#undo-toast');
  const dialog = document.querySelector('#guide-dialog');
  const dismiss = bindDialogDismissal(dialog, reducedMotion);
  const guideMascot = document.querySelector('#guide-mascot');
  const greeting = document.querySelector('#guide-greeting');
  const spotlight = document.querySelector('#guide-spotlight');
  const opening = spotlight.firstElementChild;
  const guideRegions = [...workspace.children];
  const entryRow = document.querySelector('.composer__row');
  const calendarHeader = document.querySelector('.calendar__header');
  const practice = document.querySelector('#guide-practice');
  const practiceDisclosure = createPanelDisclosure(practice, { reducedMotion });
  const practiceList = document.querySelector('#guide-practice-list');
  const plan = document.querySelector('#composer-plan');
  const planToggle = plan.querySelector('summary');
  const planFields = plan.querySelector('.plan-fields');
  const planIcons = plan.querySelector('.icon-field');
  const calendar = document.querySelector('#week-days');
  const practiceRow = document.querySelector('#task-template').content.firstElementChild.cloneNode(true);
  const practiceCheck = practiceRow.querySelector('.task__toggle');
  practiceRow.querySelector('.task__title').textContent = 'Полить кактус';
  const practiceButton = practiceRow.querySelector('.task__edit');
  practiceButton.setAttribute('aria-label', 'Действия с учебной задачей');
  const practiceIcon = practiceButton.querySelector('.task__icon');
  practiceIcon.dataset.icon = 'cup';
  practiceIcon.hidden = false;
  practiceCheck.setAttribute('aria-label', 'Отметить учебную задачу');
  practiceList.append(practiceRow);
  const title = document.querySelector('#guide-title');
  const text = document.querySelector('#guide-text');
  const indicator = document.querySelector('#guide-step');
  const story = title.parentElement;
  const next = document.querySelector('#guide-next');
  const back = document.querySelector('#guide-back');
  const backDisclosure = createPanelDisclosure(back, { reducedMotion, trigger: next, layout: 'inline' });
  const replay = document.querySelector('#replay');
  const replayToggle = document.querySelector('#replay-toggle');
  const replayOptions = document.querySelector('#replay-options');
  const replayDisclosure = createPanelDisclosure(replayOptions, { reducedMotion, trigger: replayToggle, layout: 'floating' });
  const stage = document.querySelector('#mascot-stage');
  const hostMascot = stage.querySelector('.page-header__mascot');
  const pose = stage.querySelector('.mascot__jump');
  const eyes = stage.querySelector('.mascot__eyes');
  const hand = stage.querySelector('.mascot__arm--right');
  const line = document.querySelector('#mascot-line');
  const phrase = line.querySelector('.mascot-line__phrase');
  let step = 0;
  let previousDate = '';
  let previousPlanOpen = false;
  let previousScroll = 0;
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
  let previousPhrase;
  let lastLine = 0;
  let lastMotion = 0;
  let mascotMotion;
  let expressionMotion;
  let lessonHop;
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
    docking?.cancel();
    lessonHop?.cancel();
    clearGreeting();
    returnFocus = replaying ? replayToggle : document.activeElement;
    previousDate = getSelectedDate();
    previousPlanOpen = plannerDisclosure.isOpen;
    previousScroll = window.scrollY;
    attemptedPlan = false;
    attemptedDate = false;
    practiceCheck.checked = false;
    practiceRow.hidden = false;
    window.scrollTo({ top: 0, behavior: 'instant' });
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

  function revealWorkspace() {
    root.classList.remove('intro-stage');
    workspace.inert = false;
    if (!reducedMotion.matches) {
      workspace.animate([{ opacity: 0 }, { opacity: 1 }], { duration: popupDuration, easing });
    }
  }

  function setGuideRegion(target) {
    for (const region of guideRegions) {
      const current = Boolean(target && region.contains(target));
      region.inert = Boolean(target) && !current;
    }
    const teachingPlan = Boolean(target && plan.contains(target));
    entryRow.inert = teachingPlan;
    planIcons.inert = teachingPlan;
    calendarHeader.inert = Boolean(target && calendar.closest('.calendar').contains(target));
  }

  function beginCoach() {
    if (dialog.dataset.mode !== 'intro') return;
    const source = guideMascot.getBoundingClientRect();
    dialog.dataset.mode = 'coach';
    revealWorkspace();
    step = 1;
    renderStep();
    if (reducedMotion.matches || !source.width) return;

    const target = guideMascot.getBoundingClientRect();
    const x = source.left + (source.width - target.width) / 2 - target.left;
    const y = source.top + (source.height - target.height) / 2 - target.top;
    dialog.dataset.arriving = '';
    docking = guideMascot.animate([
      { transform: `translate(${x}px, ${y}px) scale(${source.width / target.width})` },
      { transform: 'none' },
    ], { duration: sceneDuration, easing });
    const arrived = () => { delete dialog.dataset.arriving; };
    docking.finished.then(arrived, arrived);
  }

  function renderStep() {
    const current = steps[step];
    if (taskMenu.row === practiceRow) taskMenu.close(false);
    highlighted = current.target ? document.querySelector(current.target) : null;
    if (step) setGuideRegion(highlighted ?? practice);
    indicator.textContent = step ? step + ' из ' + (steps.length - 1) : '';
    title.textContent = current.title;
    text.textContent = current.text;
    backDisclosure.setOpen(step > 1, { animate: Boolean(step) });
    practiceDisclosure.setOpen(step >= 3, { animate: Boolean(step) });
    next.textContent = current.button;
    ready = step === 0;
    if (step === 1 && plannerDisclosure.isOpen) {
      attemptedPlan = true;
      plannerDisclosure.setOpen(false, { animate: false });
    }
    if (step === 2 && getSelectedDate()) {
      attemptedDate = true;
      restoreDate('');
    }
    practiceRow.dataset.practiceTask = step === 4 ? 'ready' : 'locked';
    practiceButton.inert = step !== 4;
    practiceButton.setAttribute('aria-hidden', String(step !== 4));
    if (step >= 3) {
      practiceCheck.checked = step === 4;
      practiceRow.hidden = false;
      practiceRow.classList.remove('task--just-done');
    }

    if (!step) return;
    title.focus({ preventScroll: true });
    if (highlighted) {
      const area = highlighted.getBoundingClientRect();
      if (area.top < visibleTop() || area.bottom > dialog.getBoundingClientRect().top - 12) {
        window.scrollBy({ top: area.top - visibleTop() - 12, behavior: 'instant' });
      }
    }
    scheduleSpotlight();
    animatePanelEntry(story, reducedMotion);
  }

  function allowNext() {
    if (ready) return;
    ready = true;
    next.textContent = steps[step].next;
    text.textContent = steps[step].action;
    scheduleSpotlight();
  }

  function scheduleSpotlight() {
    if (frame || !dialog.open || dialog.dataset.mode !== 'coach') return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (dialog.open && dialog.dataset.mode === 'coach') positionSpotlight();
    });
  }

  function visibleTop() {
    return (window.visualViewport?.offsetTop ?? 0) + Math.max(8, parseFloat(getComputedStyle(document.body).paddingTop));
  }

  function positionSpotlight() {
    spotlight.hidden = false;
    opening.hidden = !highlighted;
    if (!highlighted) return;
    const rect = highlighted.getBoundingClientRect();
    const includeFields = step === 1 && plannerDisclosure.isOpen && ready;
    const fields = includeFields ? planFields.getBoundingClientRect() : rect;
    const left = Math.max(0, Math.min(rect.left, fields.left) - 5);
    const top = Math.max(visibleTop(), rect.top - 5);
    const right = Math.min(document.documentElement.clientWidth, Math.max(rect.right, fields.right) + 5);
    const planBottom = includeFields ? Math.min(fields.bottom, plan.getBoundingClientRect().bottom) : rect.bottom;
    const bottom = Math.min(Math.max(rect.bottom, planBottom) + 5, dialog.getBoundingClientRect().top - 8);
    opening.hidden = bottom <= top;
    if (opening.hidden) return;
    const bounds = [left, top, right - left, bottom - top].map(Math.round);
    if (bounds.join(' ') === openingBounds) return;
    openingBounds = bounds.join(' ');
    opening.style.width = bounds[2] + 'px';
    opening.style.height = bounds[3] + 'px';
    opening.style.transform = `translate(${bounds[0]}px, ${bounds[1]}px)`;
  }

  window.addEventListener('scroll', scheduleSpotlight, { passive: true });
  window.addEventListener('resize', scheduleSpotlight);
  window.visualViewport?.addEventListener('resize', scheduleSpotlight);
  window.visualViewport?.addEventListener('scroll', scheduleSpotlight);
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

  planToggle.addEventListener('click', (event) => {
    if (step !== 1 || dialog.dataset.mode !== 'coach') return;
    attemptedPlan = true;
    requestAnimationFrame(() => {
      if (step !== 1 || dialog.dataset.mode !== 'coach') return;
      allowNext();
      if (plannerDisclosure.isOpen) {
        const overflow = planFields.getBoundingClientRect().bottom - dialog.getBoundingClientRect().top + 12;
        const available = planToggle.getBoundingClientRect().top - visibleTop() - 12;
        const shift = Math.min(overflow, available);
        if (shift > 1) window.scrollBy({ top: shift, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
      }
      scheduleSpotlight();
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
    practiceDisclosure.setOpen(false);
    allowNext();
    next.focus({ preventScroll: true });
  }

  next.addEventListener('click', (event) => {
    if (dialog.hasAttribute('data-closing')) return;
    if (!ready) {
      if (step === 1) planToggle.click();
      if (step === 2) calendar.querySelector('[tabindex="0"]')?.click();
      if (step === 3) practiceCheck.click();
      if (step === 4) taskMenu.open(practiceRow, { keyboard: event.detail === 0 });
      return;
    }
    if (!step) {
      beginCoach();
    } else if (step === steps.length - 1) {
      dismiss();
    } else {
      if (step === 1) plannerDisclosure.setOpen(false, { animate: false });
      step += 1;
      renderStep();
    }
  });
  back.addEventListener('click', () => {
    if (step <= 1 || dialog.hasAttribute('data-closing')) return;
    step -= 1;
    renderStep();
  });

  document.querySelector('#guide-skip').addEventListener('click', dismiss);
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    const interruptedIntro = dialog.dataset.mode === 'intro';
    markSeen();
    docking?.cancel();
    lessonHop?.cancel();
    clearGreeting();
    docking = null;
    delete dialog.dataset.mode;
    spotlight.hidden = true;
    openingBounds = '';
    setGuideRegion(null);
    undoToast.inert = false;
    practiceRow.classList.remove('task--just-done');
    if (taskMenu.row === practiceRow) taskMenu.close(false);
    if (attemptedPlan) plannerDisclosure.setOpen(previousPlanOpen, { animate: false });
    if (attemptedDate) restoreDate(previousDate);
    highlighted = null;
    document.body.classList.remove('guide-open');
    if (interruptedIntro) revealWorkspace();
    window.scrollTo({ top: previousScroll, behavior: 'instant' });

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
    if (open === replayDisclosure.isOpen) return;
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
      dismiss();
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
    if (dialog.open && !document.querySelector('#edit-dialog[open], #planner-picker[open], #celebration[open]')) dismiss();
  });

  function speak(message) {
    if (phrase.textContent === message) return;
    previousPhrase?.remove();
    if (!reducedMotion.matches) {
      const outgoing = document.createElement('span');
      outgoing.className = 'mascot-line__outgoing';
      outgoing.setAttribute('aria-hidden', 'true');
      outgoing.textContent = phrase.textContent;
      line.append(outgoing);
      previousPhrase = outgoing;
      const animation = outgoing.animate([{ opacity: 0.75 }, { opacity: 0 }], { duration: 140, easing });
      const clear = () => outgoing.remove();
      animation.finished.then(clear, clear);
    }
    resizePanel(line, () => { phrase.textContent = message; }, reducedMotion);
    animatePanelEntry(phrase, reducedMotion, { duration: popupDuration, offset: '0.13rem' });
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
        check: 'translate(2px, 2px) rotate(8deg) scale(1.035, 0.965)',
      };
      mascotMotion = pose.animate([
        { transform: 'none' },
        { transform: poses[mood], offset: 0.36 },
        { transform: 'none' },
      ], { duration: mood === 'check' ? 350 : 380, delay: mood === 'check' ? 55 : 0, easing: 'cubic-bezier(.21,.78,.32,1)' });
      const expression = mood === 'wave' ? hand : eyes;
      if (mood === 'wave') {
        expressionMotion = expression.animate([
          { transform: 'rotate(-32deg)' },
          { transform: 'rotate(-84deg)', offset: 0.37 },
          { transform: 'rotate(-65deg)', offset: 0.63 },
          { transform: 'rotate(-32deg)' },
        ], { duration: 480, easing: 'ease-in-out' });
      } else if (mood === 'wink' || mood === 'check') {
        expressionMotion = expression.animate([
          { transform: 'none' },
          { transform: 'scaleY(0.12)', offset: 0.46 },
          { transform: 'none' },
        ], { duration: 210, delay: mood === 'check' ? 105 : 0, easing: 'ease-in-out' });
      }
    }
    if (!message || (!direct && Date.now() - lastLine < 650)) return;
    lastLine = Date.now();
    speak(message);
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
    guideMascot.removeAttribute('data-greeted');
    greeting.textContent = '';
  }

  guideMascot.addEventListener('click', () => {
    if (!dialog.open) return;
    clearGreeting();
    lessonHop?.cancel();
    greetingTimer = setTimeout(clearGreeting, 950);
    if (reducedMotion.matches) {
      greeting.textContent = 'Рыжик машет лапой.';
      guideMascot.dataset.greeted = '';
      return;
    }
    greeting.textContent = 'Рыжик подпрыгнул.';
    lessonHop = guideMascot.querySelector('.mascot__jump').animate([
      { translate: '0 0' },
      { translate: '0 -9px', offset: 0.45 },
      { translate: '0 0' },
    ], { duration: 370, easing: 'ease-in-out' });
  });

  function reactToAdd(remaining, icon) {
    addCount += 1;
    if (remaining === 5) react('Пять дел. Берём одно.');
    else if (remaining === 8) react('Восемь дел. Начнём с мелочи?');
    else if (icon === 'cup') react('Чай? Я за.', 'wink');
    else react(addLines[(addCount - 1) % addLines.length], 'nod');
  }

  function reactToCheck(remaining, total) {
    if (!remaining) {
      react('Всё сделано. Можно выдохнуть.', 'wave', true);
    } else if (remaining === 1 && total > 2) {
      react(lastLines[lastCount % lastLines.length], 'peek');
      lastCount += 1;
    } else if (total >= 4 && remaining === Math.floor(total / 2)) {
      react('Половина уже с галочками.', 'wave');
    } else {
      const replies = ['Галочка на месте.', 'Одним делом меньше.', 'Записал в готовое.'];
      react(replies[remaining % replies.length], 'check', true);
    }
  }

  function reactToReopen() {
    react(reopenCount++ % 2 ? 'Это дело ещё с нами.' : 'Снова в работе. Бывает.', 'peek');
  }

  function reactToUndo() {
    react(undoCount++ % 2 ? 'Задача снова в списке.' : 'Вернул. Корзина переживёт.', 'wave');
  }

  function reactToDay(date, count) {
    react(!date ? 'Весь список перед нами.' : count ? 'Вот дела на этот день.' : 'На этот день пока свободно.', 'nod');
  }

  root.classList.remove('intro-pending');
  start();
  return { reactToAdd, reactToCheck, reactToReopen, reactToUndo, reactToDay, handlePracticeAction };
}
