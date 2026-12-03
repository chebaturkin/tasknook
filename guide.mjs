export const GUIDE_KEY = 'chebaturkin.todo-list.guide.v1';

const steps = [
  {
    title: 'Привет, я Рыжик',
    text: 'Это «Задачник», тестовое задание Тимофея Чебатуркина. За три коротких шага покажу, как им пользоваться.',
  },
  {
    title: 'Добавь задачу',
    text: 'Введи название и нажми Enter или «Добавить». В деталях можно выбрать дату, время, длительность и иконку.',
    target: '#task-form',
  },
  {
    title: 'Выбери день',
    text: 'Листай календарь и нажми на дату, чтобы увидеть дела на день. Запланированную дату можно поменять внутри самой задачи.',
    target: '.calendar',
  },
  {
    title: 'Отметь или убери',
    text: 'Свайп вправо отмечает задачу или возвращает её в работу. Свайп влево открывает удаление, после него есть «Отменить». Название открывает задачу.',
    target: '.task-panel',
  },
];

export function createGuide({ reducedMotion, showPreview }) {
  const root = document.documentElement;
  const dialog = document.querySelector('#guide-dialog');
  const template = document.querySelector('#mascot-template');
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
  let openTimer;
  let entranceTimer;
  let lineTimer;
  let lastLine = 0;
  let firstAdd = true;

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
    clearTimeout(openTimer);
    clearTimeout(entranceTimer);
    clearLine();
    if (replaying) window.scrollTo({ top: 0, behavior: 'instant' });
    if (!reducedMotion.matches) {
      root.classList.remove('intro-playing');
      void root.offsetWidth;
      root.classList.add('intro-playing');
      entranceTimer = setTimeout(() => root.classList.remove('intro-playing'), 880);
    }

    openTimer = setTimeout(() => {
      if (document.querySelector('#edit-dialog[open], #celebration[open]')) return;
      if (!replaying && document.activeElement?.matches('input, textarea, select')) return;

      returnFocus = replaying ? replayToggle : document.activeElement;
      step = 0;
      if (!dialog.open) dialog.show();
      markSeen();
      document.body.classList.add('guide-open');
      renderStep();
    }, reducedMotion.matches ? 0 : 590);
  }

  function renderStep() {
    const current = steps[step];
    highlighted?.classList.remove('guide-target');
    highlighted = current.target ? document.querySelector(current.target) : null;
    highlighted?.classList.add('guide-target');

    guideMascot.replaceChildren(template.content.cloneNode(true));
    indicator.textContent = (step + 1) + ' / ' + steps.length;
    title.textContent = current.title;
    text.textContent = current.text;
    back.hidden = step === 0;
    next.textContent = step === steps.length - 1 ? 'Начать' : 'Дальше';
    title.focus({ preventScroll: true });

    if (highlighted) {
      const area = highlighted.getBoundingClientRect();
      if (area.top < 18 || area.top + Math.min(area.height, 115) > dialog.getBoundingClientRect().top - 14) {
        highlighted.scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
      }
    }
  }

  next.addEventListener('click', () => {
    if (step === steps.length - 1) dialog.close();
    else {
      step += 1;
      renderStep();
    }
  });
  back.addEventListener('click', () => {
    if (step > 0) {
      step -= 1;
      renderStep();
    }
  });
  document.querySelector('#guide-skip').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    highlighted?.classList.remove('guide-target');
    highlighted = null;
    document.body.classList.remove('guide-open');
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
    clearTimeout(openTimer);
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
    if (dialog.open || root.classList.contains('intro-playing')) return;
    if (!reducedMotion.matches) {
      stage.classList.remove('mascot-stage--reacting');
      void stage.offsetWidth;
      stage.classList.add('mascot-stage--reacting');
    }
    if (!message || Date.now() - lastLine < 6500) return;

    lastLine = Date.now();
    clearLine();
    line.textContent = message;
    stage.classList.add('mascot-stage--speaking');
    lineTimer = setTimeout(clearLine, 3800);
  }

  function reactToAdd(remaining) {
    const message = remaining === 5 ? 'Пять дел. Для начала хватит одного.' :
      remaining === 8 ? 'Восемь дел. Самое короткое, кажется, уже ждёт.' :
        firstAdd ? 'Записал. Одной мыслью меньше.' : '';
    firstAdd = false;
    react(message);
  }

  function reactToCheck(remaining, total) {
    if (remaining === 1 && total > 2) react('Осталось одно. Почти можно выдохнуть.');
  }

  root.classList.remove('intro-queued');
  if (!hasSeen()) start();
  return { reactToAdd, reactToCheck };
}
