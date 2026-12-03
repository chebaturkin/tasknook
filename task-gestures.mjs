const DEFAULT_REVEAL_WIDTH = 64;
const DEAD_ZONE = 10;
const REVEAL_THRESHOLD = 34;

export function bindTaskGestures(list, { allowMouse = false, canRevealDelete = () => true } = {}) {
  const styles = getComputedStyle(list);
  const revealWidth = parseFloat(styles.getPropertyValue('--size-swipe-action')) || DEFAULT_REVEAL_WIDTH;
  const settleDuration = parseFloat(styles.getPropertyValue('--motion-normal')) || 200;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const settling = new WeakMap();
  let drag;
  let openRow;
  let pressedOnOpenRow = false;
  let suppressClick = false;
  let clickTimer;
  let moveFrame = 0;

  function moveRow(row, offset) {
    row.style.setProperty('--swipe-x', offset + 'px');
    if (!offset) return;
    const direction = offset < 0 ? 'remove' : 'check';
    if (row.dataset.swipe !== direction) row.dataset.swipe = direction;
  }

  function cancelSettle(row) {
    clearTimeout(settling.get(row));
    settling.delete(row);
    delete row.dataset.swipeSettling;
  }

  function settleClosed(row) {
    cancelSettle(row);
    moveRow(row, 0);
    if (!row.dataset.swipe || reducedMotion.matches) {
      delete row.dataset.swipe;
      return;
    }
    row.dataset.swipeSettling = '';
    settling.set(row, setTimeout(() => {
      cancelSettle(row);
      delete row.dataset.swipe;
    }, settleDuration + 32));
  }

  function showDelete(row) {
    if (openRow && openRow !== row) closeDelete();
    cancelSettle(row);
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
    settleClosed(row);
    if (restoreFocus && row.isConnected) focusRow(row);
  }

  document.addEventListener('pointerdown', (event) => {
    if (drag && !event.isPrimary && event.pointerType === 'touch') {
      end(drag.id, true);
      return;
    }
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
      width: row.clientWidth, offset: 0, distance: 0, origin: 0, active: false,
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

      const surface = drag.row.querySelector('.task__surface');
      const transform = getComputedStyle(surface).transform;
      if (transform !== 'none') drag.origin = new DOMMatrixReadOnly(transform).m41;
      try {
        drag.row.setPointerCapture(event.pointerId);
      } catch {
        drag = null;
        return;
      }
      drag.active = true;
      cancelSettle(drag.row);
      drag.row.dataset.swipeDragging = '';
    }

    const distance = Math.sign(dx) * Math.max(0, Math.abs(dx) - DEAD_ZONE);
    drag.distance = distance;
    const limit = Math.min(revealWidth + 18, drag.width * 0.35);
    const translated = drag.origin + distance;
    const raw = drag.opened ? Math.min(0, translated) : translated;
    drag.offset = Math.max(-revealWidth - 10, Math.min(limit, raw));
    if (!moveFrame) {
      moveFrame = requestAnimationFrame(() => {
        moveFrame = 0;
        if (drag?.active) moveRow(drag.row, drag.offset);
      });
    }
  });

  function end(pointerId, cancelled = false) {
    if (drag?.id !== pointerId) return;
    const { row, checkbox, opened, active, width, distance } = drag;
    drag = null;
    if (!active) return;

    cancelAnimationFrame(moveFrame);
    moveFrame = 0;
    delete row.dataset.swipeDragging;
    if (row.hasPointerCapture(pointerId)) row.releasePointerCapture(pointerId);
    suppressClick = true;
    clearTimeout(clickTimer);
    clickTimer = setTimeout(() => { suppressClick = false; }, 350);

    if (cancelled) {
      if (opened) moveRow(row, -revealWidth);
      else settleClosed(row);
      return;
    }

    if (opened) {
      if (distance >= REVEAL_THRESHOLD) closeDelete();
      else showDelete(row);
      return;
    }

    if (distance <= -REVEAL_THRESHOLD && canRevealDelete()) {
      showDelete(row);
      return;
    }

    settleClosed(row);
    if (distance >= Math.min(76, Math.max(54, width * 0.24))) checkbox.click();
  }

  list.addEventListener('pointerup', (event) => end(event.pointerId));
  list.addEventListener('pointercancel', (event) => end(event.pointerId, true));
  list.addEventListener('lostpointercapture', (event) => {
    if (event.target === drag?.row) end(event.pointerId, true);
  });
  function cancelDrag() {
    if (drag) end(drag.id, true);
  }
  window.addEventListener('blur', cancelDrag);
  window.addEventListener('resize', cancelDrag);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelDrag();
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
