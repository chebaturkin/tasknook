const collapsed = {
  block: { height: '0px', marginTop: '0px', marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px', borderTopWidth: '0px', borderBottomWidth: '0px', opacity: 0 },
  inline: { width: '0px', marginLeft: '0px', marginRight: '0px', paddingLeft: '0px', paddingRight: '0px', borderLeftWidth: '0px', borderRightWidth: '0px', opacity: 0 },
  floating: { opacity: 0, translate: '0 var(--popup-offset)' },
};

function measure(element, layout) {
  const style = getComputedStyle(element);
  if (layout === 'floating') return { opacity: style.opacity, translate: style.translate };
  const rect = element.getBoundingClientRect();
  const size = layout === 'block' ? 'height' : 'width';
  const values = Object.fromEntries(Object.keys(collapsed[layout]).map((property) => [property, style[property]]));
  values[size] = rect[size] + 'px';
  return values;
}

function createDisclosure(content, { reducedMotion, isVisible, setVisible, trigger, layout = 'block' }) {
  const style = getComputedStyle(content);
  const duration = parseFloat(style.getPropertyValue('--motion-normal')) || 200;
  const exitDuration = parseFloat(style.getPropertyValue('--motion-fast')) || 140;
  const easing = style.getPropertyValue('--ease').trim() || 'ease';
  let transition;

  function isOpen() {
    return transition?.open ?? isVisible();
  }

  function setOpen(open, { animate = true } = {}) {
    if (open === isOpen() && (!transition || animate)) return;

    const shouldAnimate = animate && !reducedMotion.matches && typeof content.animate === 'function';
    const previous = transition;
    const from = shouldAnimate && previous ? measure(content, layout) : null;
    transition = null;
    previous?.animation.cancel();

    if (!open && content.contains(document.activeElement)) {
      trigger?.focus({ preventScroll: true });
    }
    content.inert = !open;

    if (!shouldAnimate) {
      setVisible(open);
      return;
    }

    if (open) setVisible(true);
    const expanded = measure(content, layout);
    const start = from ?? (open ? collapsed[layout] : expanded);
    const end = open ? expanded : collapsed[layout];
    if (layout !== 'floating' && start.height === end.height && start.width === end.width) {
      setVisible(open);
      return;
    }

    const frame = layout === 'floating' ? {} : { boxSizing: 'border-box', minHeight: '0px', minWidth: '0px', overflow: 'clip' };
    const animation = content.animate(
      [{ ...frame, ...start }, { ...frame, ...end }],
      { duration: !open && layout === 'floating' ? exitDuration : duration, easing, fill: 'both' },
    );
    transition = { open, animation };

    function finish() {
      if (transition?.animation !== animation) return;
      transition = null;
      setVisible(open);
      animation.cancel();
    }
    animation.finished.then(finish, finish);
  }

  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches && transition) setOpen(transition.open, { animate: false });
  });

  return { get isOpen() { return isOpen(); }, setOpen };
}

export function createDetailsDisclosure(details, { reducedMotion }) {
  const summary = details.querySelector(':scope > summary');
  const content = details.querySelector(':scope > .composer__content');
  if (!summary || !content) {
    return {
      get isOpen() { return details.open; },
      setOpen(open) { details.open = open; },
    };
  }

  const disclosure = createDisclosure(content, {
    reducedMotion,
    isVisible: () => details.open,
    setVisible: (open) => { details.open = open; },
    trigger: summary,
  });
  summary.addEventListener('click', (event) => {
    if (event.defaultPrevented) return;
    event.preventDefault();
    disclosure.setOpen(!disclosure.isOpen);
  });
  return disclosure;
}

export function createPanelDisclosure(panel, { reducedMotion, trigger, layout }) {
  return createDisclosure(panel, {
    reducedMotion,
    trigger,
    layout,
    isVisible: () => !panel.hidden,
    setVisible: (open) => { panel.hidden = !open; },
  });
}

const panelEntries = new WeakMap();
const panelResizes = new WeakMap();

export function animatePanelEntry(panel, reducedMotion, { duration: time, offset: distance } = {}) {
  panelEntries.get(panel)?.cancel();
  if (reducedMotion.matches || typeof panel.animate !== 'function') return;

  const style = getComputedStyle(panel);
  const duration = time ?? (parseFloat(style.getPropertyValue('--motion-normal')) || 200);
  const easing = style.getPropertyValue('--ease').trim() || 'ease-out';
  const offset = distance ?? (style.getPropertyValue('--popup-offset').trim() || '0.3rem');
  const animation = panel.animate(
    [{ opacity: 0.55, translate: '0 ' + offset }, { opacity: 1, translate: 'none' }],
    { duration, easing },
  );
  panelEntries.set(panel, animation);

  function clear() {
    if (panelEntries.get(panel) === animation) panelEntries.delete(panel);
  }
  animation.finished.then(clear, clear);
  return animation;
}

export function resizePanel(panel, update, reducedMotion, { animate = true, duration: time } = {}) {
  const move = animate && !reducedMotion.matches && typeof panel.animate === 'function';
  const before = move ? panel.getBoundingClientRect().height : 0;
  panelResizes.get(panel)?.cancel();
  update();
  if (!move) return;

  const after = panel.getBoundingClientRect().height;
  if (Math.abs(before - after) < 2) return;
  const style = getComputedStyle(panel);
  const duration = time ?? (parseFloat(style.getPropertyValue('--motion-normal')) || 200);
  const frames = [before, after].map((height) => ({ height: height + 'px', overflow: 'clip' }));
  const animation = panel.animate(frames, { duration, easing: style.getPropertyValue('--ease').trim() || 'ease' });
  panelResizes.set(panel, animation);
  const clear = () => { if (panelResizes.get(panel) === animation) panelResizes.delete(panel); };
  animation.finished.then(clear, clear);
}

// Keep the native top layer and its focus trap until the exit finishes.
export function bindDialogDismissal(dialog, reducedMotion) {
  let exit;

  function dismiss() {
    if (!dialog.open || exit) return;
    if (reducedMotion.matches || typeof dialog.animate !== 'function') {
      dialog.close();
      return;
    }

    const style = getComputedStyle(dialog);
    const start = { opacity: style.opacity, translate: style.translate };
    const duration = parseFloat(style.getPropertyValue('--motion-fast')) || 140;
    const easing = style.getPropertyValue('--ease').trim() || 'ease';
    const offset = style.getPropertyValue('--popup-offset').trim() || '0.3rem';
    dialog.dataset.closing = '';
    const animation = dialog.animate([start, { opacity: 0, translate: '0 ' + offset }], { duration, easing, fill: 'forwards' });
    exit = animation;
    const finish = () => {
      if (exit !== animation) return;
      exit = null;
      dialog.close();
      delete dialog.dataset.closing;
      animation.cancel();
    };
    animation.finished.then(finish, finish);
  }

  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismiss();
  });
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) exit?.cancel();
  });
  return dismiss;
}

export function requestDialogClose(dialog) {
  if (!dialog?.open) return;
  if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
}
