const DEFAULT_REVEAL_WIDTH = 64;
const DEAD_ZONE = 10;
const REVEAL_THRESHOLD = 40;

export function bindTaskGestures(list, { allowMouse = false, canRevealDelete = () => true } = {}) {
  const revealWidth = parseFloat(getComputedStyle(list).getPropertyValue('--size-swipe-action')) || DEFAULT_REVEAL_WIDTH;
  let drag;
  let openRow;
  let pressedOnOpenRow = false;
  let suppressClick = false;
  let clickTimer;

  function moveRow(row, offset) {
    row.style.setProperty('--swipe-x', offset + 'px');
    row.dataset.swipe = offset < 0 ? 'remove' : offset > 0 ? 'check' : '';
  }

  function showDelete(row) {
    if (openRow && openRow !== row) closeDelete();
    openRow = row;
    row.dataset.swipeOpen = '';
    row.querySelector('.task__swipe-delete').hidden = false;
    moveRow(row, -revealWidth);
  }

  function focusRow(row) {
    const details = row.querySelector('.task__edit:not([hidden])');
    (details ?? row.querySelector('.task__toggle')).focus({ preventScroll: true });
  }

  function closeDelete() {
    if (!openRow) return;
    const row = openRow;
    const action = row.querySelector('.task__swipe-delete');
    const restoreFocus = document.activeElement === action;
    openRow = null;
    delete row.dataset.swipeOpen;
    action.hidden = true;
    moveRow(row, 0);
    if (restoreFocus && row.isConnected) focusRow(row);
  }

  document.addEventListener('pointerdown', (event) => {
    suppressClick = false;
    pressedOnOpenRow = Boolean(openRow?.contains(event.target) && event.target.closest('.task__surface'));
    if (openRow && !openRow.contains(event.target)) closeDelete();
  }, { capture: true });
  document.addEventListener('keydown', () => { pressedOnOpenRow = false; }, { capture: true });

  list.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || (event.pointerType === 'mouse' && (!allowMouse || event.button !== 0))) return;
    if (event.clientX < 16 || event.clientX > window.innerWidth - 16) return;
    const row = event.target.closest('.task:not([inert])');
    if (!row || event.target.closest('.task__swipe-delete')) return;

    const checkbox = row.querySelector('.task__toggle');
    const opened = openRow === row;
    row.toggleAttribute('data-swipe-restore', checkbox.checked);
    drag = {
      id: event.pointerId, row, checkbox, opened, startX: event.clientX, startY: event.clientY,
      width: row.clientWidth, offset: opened ? -revealWidth : 0, active: false,
    };
  });

  list.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.row.isConnected) {
      drag = null;
      return;
    }

    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;

    if (!drag.active) {
      if (Math.abs(dx) < DEAD_ZONE && Math.abs(dy) < DEAD_ZONE) return;
      if (Math.abs(dx) <= Math.abs(dy) * 1.25) {
        drag = null;
        return;
      }

      drag.active = true;
      drag.row.dataset.swipeDragging = '';
      drag.row.setPointerCapture(event.pointerId);
    }

    const distance = dx - Math.sign(dx) * DEAD_ZONE;
    const limit = Math.min(140, drag.width * 0.49);
    const raw = drag.opened ? Math.min(0, -revealWidth + distance) : distance;
    drag.offset = Math.max(-106, Math.min(limit, raw));
    moveRow(drag.row, drag.offset);
  });

  function end(event, cancelled = false) {
    if (drag?.id !== event.pointerId) return;
    const { row, checkbox, opened, active, width, offset } = drag;
    drag = null;
    if (!active) return;

    delete row.dataset.swipeDragging;
    if (!cancelled) {
      suppressClick = true;
      clearTimeout(clickTimer);
      clickTimer = setTimeout(() => { suppressClick = false; }, 350);
    }

    if (cancelled) {
      moveRow(row, opened ? -revealWidth : 0);
      return;
    }

    if (offset < -REVEAL_THRESHOLD && canRevealDelete()) {
      showDelete(row);
      return;
    }

    if (opened) closeDelete();
    else {
      moveRow(row, 0);
      if (offset >= Math.min(108, Math.max(65, width * 0.28))) checkbox.click();
    }
  }

  list.addEventListener('pointerup', (event) => end(event));
  list.addEventListener('pointercancel', (event) => end(event, true));
  list.addEventListener('lostpointercapture', (event) => {
    if (event.target === drag?.row) end(event, true);
  });

  list.addEventListener('click', (event) => {
    if (!event.isTrusted || event.detail === 0) return;
    const hitsOpenSurface = openRow?.contains(event.target) && event.target.closest('.task__surface');
    if (!suppressClick && !hitsOpenSurface) return;
    if (hitsOpenSurface) closeDelete();
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { capture: true });

  list.addEventListener('focusin', (event) => {
    if (!pressedOnOpenRow && openRow?.contains(event.target) && event.target.matches(':focus-visible, .task__toggle') &&
        event.target.closest('.task__surface')) closeDelete();
  });

  list.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && openRow) {
      const row = openRow;
      closeDelete();
      focusRow(row);
      event.preventDefault();
    }
  });

  return { closeDelete, showDelete };
}
