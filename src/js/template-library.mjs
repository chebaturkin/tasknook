import { animatePanelEntry, bindDialogDismissal, resizePanel } from './disclosures.mjs';
import { getTemplate, TEMPLATE_IDS, templateLink } from './templates.mjs';

export function createTemplateLibrary({ incomingTemplate, input, reducedMotion, taskCount, isImported, importPlan, didImport, showTasks }) {
  const dialog = document.querySelector('#template-library');
  const heading = dialog.querySelector('#template-heading');
  const intro = dialog.querySelector('#template-intro');
  const catalog = dialog.querySelector('#template-catalog');
  const preview = dialog.querySelector('#template-preview');
  const list = dialog.querySelector('#template-tasks');
  const importButton = dialog.querySelector('#template-import');
  const shareButton = dialog.querySelector('#template-share');
  const status = dialog.querySelector('#template-status');
  const copy = dialog.querySelector('#template-copy');
  const linkField = dialog.querySelector('#template-link');
  const back = dialog.querySelector('#template-back');
  const dismiss = bindDialogDismissal(dialog, reducedMotion);
  let planId;
  let openingButton;
  let pending = false;
  let alreadyAdded = false;
  let goToTasks = false;
  let accepted;
  let dialogVisit = 0;
  let cameFromLink = Boolean(incomingTemplate);

  catalog.append(...TEMPLATE_IDS.map((id) => {
    const template = getTemplate(id);
    const button = document.createElement('button');
    const title = document.createElement('strong');
    const count = document.createElement('span');
    const arrow = document.createElement('span');
    button.className = 'template-library__choice';
    button.type = 'button';
    button.dataset.planId = id;
    title.textContent = template.title;
    count.textContent = taskCount(template.tasks.length);
    arrow.textContent = '›';
    arrow.setAttribute('aria-hidden', 'true');
    button.append(title, count, arrow);
    return button;
  }));

  function open(id, button) {
    openingButton = button;
    show(id);
    dialog.showModal();
    heading.focus({ preventScroll: true });
    animatePanelEntry(dialog, reducedMotion);
  }

  function show(id) {
    const template = getTemplate(id);
    dialogVisit += 1;
    planId = id;
    pending = false;
    alreadyAdded = false;
    resizePanel(dialog, () => {
      heading.textContent = template?.title ?? 'Шаблоны';
      intro.textContent = template?.description ?? 'Открой список, чтобы добавить его себе или поделиться.';
      catalog.hidden = Boolean(template);
      preview.hidden = !template;
      back.hidden = !openingButton;
      copy.hidden = true;
      shareButton.removeAttribute('aria-disabled');
      message('');
      if (!template) return;
      let previousDay;
      list.replaceChildren(...template.tasks.map(({ title, day }, index) => {
        const row = document.createElement('li');
        const text = document.createElement('span');
        text.className = 'template-library__task';
        text.textContent = title;
        if (day !== undefined && (index === 0 || day !== previousDay)) {
          const date = document.createElement('span');
          date.className = 'template-library__date';
          date.textContent = day === 0 ? 'Сегодня' : 'Завтра';
          row.append(date);
        }
        row.append(text);
        previousDay = day;
        return row;
      }));
      refresh();
    }, reducedMotion, { animate: dialog.open });
    dialog.scrollTop = 0;
    if (dialog.open) {
      animatePanelEntry(template ? preview : catalog, reducedMotion, { offset: '0.2rem' });
      heading.focus({ preventScroll: true });
    }
  }

  function message(text) {
    status.hidden = !text;
    status.textContent = text;
  }

  function refresh() {
    if (!planId) return;
    const wasAdded = alreadyAdded;
    try { alreadyAdded = isImported(planId); } catch { /* The confirm action can report storage errors. */ }
    importButton.textContent = pending || accepted ? 'добавляю…' : alreadyAdded ? 'к задачам' : 'Добавить ' + taskCount(getTemplate(planId).tasks.length);
    importButton.setAttribute('aria-disabled', String(Boolean(pending || accepted)));
    importButton.setAttribute('aria-busy', String(pending));
    if (alreadyAdded && !wasAdded && !accepted) message('этот план уже был добавлен.');
  }

  for (const id of ['empty-template-library', 'footer-template-library']) {
    const trigger = document.getElementById(id);
    trigger.addEventListener('click', () => open(null, trigger));
  }
  catalog.addEventListener('click', (event) => {
    const button = event.target.closest('[data-plan-id]');
    if (button) show(button.dataset.planId);
  });
  back.addEventListener('click', () => {
    const previous = planId;
    show(null);
    catalog.querySelector(`[data-plan-id="${previous}"]`)?.focus({ preventScroll: true });
  });
  dialog.querySelector('[data-template-close]').addEventListener('click', dismiss);
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dismiss();
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    if (cameFromLink) {
      const clean = new URL(location.href);
      clean.searchParams.delete('plan');
      clean.searchParams.delete('tgWebAppStartParam');
      history.replaceState(null, '', clean);
      cameFromLink = false;
    }
    if (accepted) didImport(accepted);
    else if (goToTasks) showTasks();
    else if (!openingButton || openingButton.hidden || openingButton.inert) input.closest('form').querySelector('[type=submit]').focus({ preventScroll: true });
    else openingButton.focus({ preventScroll: true });
    accepted = null;
    goToTasks = false;
    openingButton = null;
    planId = null;
  });

  importButton.addEventListener('click', async () => {
    if (!planId || pending || accepted || dialog.hasAttribute('data-closing')) return;
    if (alreadyAdded) {
      goToTasks = true;
      dismiss();
      return;
    }
    const id = planId;
    const visit = dialogVisit;
    pending = true;
    refresh();
    message('');
    try {
      const commit = () => {
        if (!dialog.open || dialog.hasAttribute('data-closing') || visit !== dialogVisit) return;
        const entries = importPlan(id);
        if (!entries.length) return;
        accepted = entries;
        dismiss();
      };
      if (navigator.locks?.request) await navigator.locks.request('tasknook-template-' + id, commit);
      else commit();
    } catch {
      if (visit === dialogVisit && dialog.open) message('Сохранить задачи не удалось. Попробуй ещё раз.');
    } finally {
      if (visit === dialogVisit) {
        pending = false;
        refresh();
      }
    }
  });

  shareButton.addEventListener('click', async () => {
    if (!planId || shareButton.hasAttribute('aria-disabled')) return;
    const visit = dialogVisit;
    const link = templateLink(planId, location.href, document.documentElement.classList.contains('telegram-mini-app'));
    const data = { title: getTemplate(planId).title + ' · Твой Задачник', url: link };
    shareButton.setAttribute('aria-disabled', 'true');
    message('');
    try {
      if (navigator.canShare?.(data)) {
        try {
          await navigator.share(data);
          return;
        } catch (error) {
          if (error.name === 'AbortError') return;
        }
      }
      if (visit !== dialogVisit || !dialog.open) return;
      try {
        await navigator.clipboard.writeText(link);
        if (visit === dialogVisit && dialog.open) message('Ссылка скопирована.');
      } catch {
        if (visit !== dialogVisit || !dialog.open) return;
        linkField.value = link;
        copy.hidden = false;
        linkField.focus();
        linkField.select();
      }
    } finally {
      if (visit === dialogVisit) shareButton.removeAttribute('aria-disabled');
    }
  });

  if (incomingTemplate) open(incomingTemplate);
  return { refresh };
}
