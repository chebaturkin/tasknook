const collapsed = {
  height: '0px',
  marginTop: '0px',
  marginBottom: '0px',
  paddingTop: '0px',
  paddingBottom: '0px',
  borderTopWidth: '0px',
  borderBottomWidth: '0px',
};

function measure(element) {
  const style = getComputedStyle(element);
  return {
    height: element.getBoundingClientRect().height + 'px',
    marginTop: style.marginTop,
    marginBottom: style.marginBottom,
    paddingTop: style.paddingTop,
    paddingBottom: style.paddingBottom,
    borderTopWidth: style.borderTopWidth,
    borderBottomWidth: style.borderBottomWidth,
  };
}

function createDisclosure(content, { reducedMotion, isVisible, setVisible, trigger }) {
  const style = getComputedStyle(content);
  const duration = parseFloat(style.getPropertyValue('--motion-normal')) || 200;
  const easing = style.getPropertyValue('--ease').trim() || 'ease';
  let transition;

  function isOpen() {
    return transition?.open ?? isVisible();
  }

  function setOpen(open, { animate = true } = {}) {
    if (open === isOpen() && (!transition || animate)) return;

    const shouldAnimate = animate && !reducedMotion.matches && typeof content.animate === 'function';
    const previous = transition;
    const from = shouldAnimate && previous ? measure(content) : null;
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
    const expanded = measure(content);
    const start = from ?? (open ? collapsed : expanded);
    const end = open ? expanded : collapsed;
    if (start.height === end.height) {
      setVisible(open);
      return;
    }

    const frame = { boxSizing: 'border-box', minHeight: '0px', overflow: 'hidden' };
    const animation = content.animate(
      [{ ...frame, ...start }, { ...frame, ...end }],
      { duration, easing, fill: 'both' },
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

export function createPanelDisclosure(panel, { reducedMotion, trigger }) {
  return createDisclosure(panel, {
    reducedMotion,
    trigger,
    isVisible: () => !panel.hidden,
    setVisible: (open) => { panel.hidden = !open; },
  });
}

const panelEntries = new WeakMap();

export function animatePanelEntry(panel, reducedMotion) {
  panelEntries.get(panel)?.cancel();
  if (reducedMotion.matches || typeof panel.animate !== 'function') return;

  const style = getComputedStyle(panel);
  const duration = parseFloat(style.getPropertyValue('--motion-normal')) || 200;
  const easing = style.getPropertyValue('--ease').trim() || 'ease-out';
  const offset = style.getPropertyValue('--popup-offset').trim() || '0.3rem';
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
