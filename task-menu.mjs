const HOLD_DELAY = 460;
const HOLD_SLOP = 9;

export function createTaskMenu({ dialog, onAction, onOpen, isAvailable = () => true }) {
  const toggleLabel = dialog.querySelector('[data-action-label]');
  const details = dialog.querySelector('[data-task-action="details"]');
  let activeRow;
  let anchor;
  let hold;
  let suppressRelease = false;
  let frame = 0;

  function availableRow(element) {
    const row = element.closest?.('.task');
    return row && !row.closest('[hidden], [inert], dialog:not([open])') && isAvailable(row) ? row : null;
  }

  function cancelHold() {
    if (!hold) return;
    clearTimeout(hold.timer);
    hold = null;
  }

  function position() {
    if (!dialog.open || !anchor?.isConnected) return;
    const rect = anchor.getBoundingClientRect();
    const viewport = window.visualViewport;
    const body = getComputedStyle(document.body);
    const leftEdge = (viewport?.offsetLeft ?? 0) + Math.max(8, parseFloat(body.paddingLeft));
    const topEdge = (viewport?.offsetTop ?? 0) + Math.max(8, parseFloat(body.paddingTop));
    const rightEdge = (viewport?.offsetLeft ?? 0) + (viewport?.width ?? document.documentElement.clientWidth) -
      Math.max(8, parseFloat(body.paddingRight));
    const bottomEdge = (viewport?.offsetTop ?? 0) + (viewport?.height ?? innerHeight) -
      Math.max(8, parseFloat(body.paddingBottom));
    const coach = activeRow.closest('#guide-dialog');
    const aboveCoach = coach ? coach.getBoundingClientRect().top - 8 : 0;
    const practiceFits = aboveCoach - topEdge >= 54;
    const limit = practiceFits ? aboveCoach : bottomEdge;
    dialog.style.maxWidth = Math.max(0, rightEdge - leftEdge) + 'px';
    dialog.style.maxHeight = Math.max(0, limit - topEdge) + 'px';
    const width = dialog.offsetWidth;
    const height = dialog.offsetHeight;
    const below = rect.bottom + 5;
    const above = rect.top - height - 5;
    const useAbove = practiceFits || (below + height > bottomEdge && above >= topEdge);
    const top = practiceFits ? aboveCoach - height : useAbove ? above : below;
    dialog.dataset.side = useAbove ? 'above' : 'below';
    dialog.style.left = Math.max(leftEdge, Math.min(rect.right - width, rightEdge - width)) + 'px';
    dialog.style.top = Math.max(topEdge, Math.min(top, limit - height)) + 'px';
  }

  function schedulePosition() {
    if (!dialog.open || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      position();
    });
  }

  function items() {
    return [...dialog.querySelectorAll('[role=menuitem]:not([hidden])')];
  }

  function release(restoreFocus) {
    const button = anchor;
    if (button) button.setAttribute('aria-expanded', 'false');
    activeRow?.removeAttribute('data-menu-open');
    anchor = null;
    activeRow = null;
    if (restoreFocus && button?.isConnected && !button.closest('[inert]')) button.focus({ preventScroll: true });
  }

  function close(restoreFocus = true) {
    cancelHold();
    if (dialog.open) dialog.close();
    release(restoreFocus);
  }

  dialog.addEventListener('close', () => {
    if (!dialog.open && anchor) release(true);
  });

  function open(row, { last = false, keyboard = false } = {}) {
    const button = row.querySelector('.task__edit');
    if (!button || button.hidden || !isAvailable(row)) return;
    if (activeRow === row && dialog.open) return;
    if (dialog.open) close(false);

    activeRow = row;
    anchor = button;
    row.dataset.menuOpen = '';
    button.setAttribute('aria-expanded', 'true');
    const checked = row.querySelector('.task__toggle').checked;
    toggleLabel.textContent = checked ? 'Вернуть в работу' : 'Отметить выполненной';
    details.hidden = row.hasAttribute('data-practice-task');
    dialog.toggleAttribute('data-keyboard', keyboard);
    dialog.show();
    position();
    const visible = items();
    (last ? visible.at(-1) : visible[0]).focus({ preventScroll: true });
    onOpen?.();
  }

  document.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary) {
      cancelHold();
      return;
    }
    cancelHold();
    suppressRelease = false;
    const row = availableRow(event.target);
    if (dialog.open && !dialog.contains(event.target) && row !== activeRow) close(false);
    if (!row || event.button !== 0 || !event.target.closest('.task__label')) return;

    hold = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      timer: setTimeout(() => {
        hold = null;
        if (!row.isConnected || !availableRow(row)) return;
        suppressRelease = true;
        open(row);
      }, HOLD_DELAY),
    };
  }, { capture: true, passive: true });

  document.addEventListener('pointermove', (event) => {
    if (event.pointerId === hold?.id &&
        Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > HOLD_SLOP) cancelHold();
  }, { passive: true });
  for (const type of ['pointerup', 'pointercancel']) {
    document.addEventListener(type, (event) => {
      if (event.pointerId === hold?.id) cancelHold();
    }, { passive: true });
  }
  window.addEventListener('blur', cancelHold);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) close(false);
  });
  window.addEventListener('scroll', () => {
    cancelHold();
    schedulePosition();
  }, { passive: true, capture: true });
  window.addEventListener('resize', schedulePosition);
  window.visualViewport?.addEventListener('resize', schedulePosition);
  window.visualViewport?.addEventListener('scroll', schedulePosition);

  document.addEventListener('contextmenu', (event) => {
    const row = availableRow(event.target);
    if (!row) return;
    event.preventDefault();
    cancelHold();
    suppressRelease = true;
    open(row);
  });

  document.addEventListener('click', (event) => {
    if (suppressRelease && event.isTrusted && event.detail > 0) {
      suppressRelease = false;
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    const row = availableRow(event.target);
    if (!row) return;
    if (event.target.closest('.task__edit')) {
      if (row === activeRow) close();
      else open(row, { keyboard: event.detail === 0 });
    } else if (row === activeRow && event.target.closest('.task__label')) {
      event.preventDefault();
      close();
    }
  }, { capture: true });

  dialog.addEventListener('click', (event) => {
    const button = event.target.closest('[data-task-action]');
    if (!button || !activeRow) return;
    const row = activeRow;
    const action = button.dataset.taskAction;
    close(action !== 'details');
    onAction(action, row);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && dialog.open) {
      event.preventDefault();
      close();
      return;
    }
    const button = event.target.closest('.task__edit');
    if (!button || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    const row = availableRow(button);
    if (!row) return;
    event.preventDefault();
    open(row, { last: event.key === 'ArrowUp', keyboard: true });
  });

  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Tab') {
      close();
      return;
    }
    dialog.setAttribute('data-keyboard', '');
    const visible = items();
    const current = visible.indexOf(document.activeElement);
    const target = {
      ArrowDown: (current + 1) % visible.length,
      ArrowUp: (current - 1 + visible.length) % visible.length,
      Home: 0,
      End: visible.length - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    visible[target].focus({ preventScroll: true });
  });

  return { open, close, get row() { return activeRow; } };
}
