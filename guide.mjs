export const GUIDE_KEY = 'chebaturkin.todo-list.guide.v2';

const steps = [
  {
    title: 'Привет, я Рыжик',
    text: 'Это «Твой Задачник», тестовый проект Тимофея Чебатуркина. Помогу разобрать список и довести побольше дел до галочки. Начнём?',
  },
  {
    title: 'Запиши, пока помнишь',
    text: 'Для задачи хватит названия. Если важно, когда за неё взяться, нажми «Запланировать» и выбери дату или время.',
    target: '#task-form',
  },
  {
    title: 'Посмотри, что на день',
    text: 'Листай неделю и нажми на дату. Останутся дела на этот день. Повторное нажатие вернёт весь список.',
    target: '.calendar',
  },
  {
    title: 'Одно дело с плеч',
    text: 'Нажми галочку или смахни задачу вправо. Свайп влево открывает удаление, его можно отменить. По нажатию на название откроются детали.',
    target: '.task-panel',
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

export function createGuide({ reducedMotion, showPreview }) {
  const root = document.documentElement;
  const workspace = document.querySelector('.workspace');
  const undoToast = document.querySelector('#undo-toast');
  const dialog = document.querySelector('#guide-dialog');
  const guideMascot = document.querySelector('#guide-mascot');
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
    next.textContent = step === 0 ? 'Покажи' : step === steps.length - 1 ? 'Начать' : 'Дальше';
    if (step && takeFocus) title.focus({ preventScroll: true });

    if (highlighted && takeFocus) {
      const area = highlighted.getBoundingClientRect();
      if (area.top < 18 || area.top + Math.min(area.height, 122) > dialog.getBoundingClientRect().top - 14) {
        highlighted.scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
      }
    }
  }

  next.addEventListener('click', () => {
    if (!step) {
      dockMascot();
    } else if (step === steps.length - 1) {
      dialog.close();
    } else {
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

  function react(message) {
    if (dialog.open) return;
    if (!reducedMotion.matches) {
      stage.classList.remove('mascot-stage--reacting');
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

  function reactToAdd(remaining) {
    addCount += 1;
    if (remaining === 5) react('Пять дел. Для начала хватит одного.');
    else if (remaining === 8) react('Восемь дел. Что из этого займёт две минуты?');
    else if (addCount % 3 === 1) react(addLines[Math.floor(addCount / 3) % addLines.length]);
    else react();
  }

  function reactToCheck(remaining, total) {
    if (remaining === 1 && total > 2) {
      react(lastLines[lastCount % lastLines.length]);
      lastCount += 1;
    } else if (total >= 4 && remaining === Math.floor(total / 2)) {
      react('Половина позади. Дальше уже короче.');
    }
  }

  root.classList.remove('intro-pending');
  start();
  return { reactToAdd, reactToCheck };
}
