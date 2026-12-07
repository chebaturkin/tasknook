import { requestDialogClose } from './disclosures.mjs';

const SDK_URL = 'https://telegram.org/js/telegram-web-app.js?65';
const SESSION_KEY = 'chebaturkin.todo-list.telegram';

export function initTelegram() {
  let webApp;
  const attach = () => {
    const client = window.Telegram?.WebApp;
    if (!client || (!client.initData && (!client.platform || client.platform === 'unknown'))) return;
    webApp = client;
    setupClient(client);
  };

  if (window.Telegram?.WebApp) attach();
  else if (isTelegramLaunch()) {
    const script = document.createElement('script');
    script.src = SDK_URL;
    script.async = true;
    script.addEventListener('load', attach, { once: true });
    document.head.append(script);
  }

  return {
    acknowledge() {
      if (webApp?.isVersionAtLeast('6.1')) webApp.HapticFeedback?.selectionChanged?.();
    },
    completeTask() {
      if (webApp?.isVersionAtLeast('6.1')) webApp.HapticFeedback?.impactOccurred('light');
    },
    celebrate() {
      if (webApp?.isVersionAtLeast('6.1')) webApp.HapticFeedback?.notificationOccurred?.('success');
    },
  };
}

function isTelegramLaunch() {
  const launch = new URLSearchParams(window.location.hash.slice(1));
  const fromTelegram = launch.has('tgWebAppVersion') && launch.has('tgWebAppPlatform');
  try {
    if (fromTelegram) window.sessionStorage.setItem(SESSION_KEY, '1');
    return fromTelegram || window.sessionStorage.getItem(SESSION_KEY) === '1';
  } catch {
    return fromTelegram;
  }
}

function setupClient(client) {
  const root = document.documentElement;
  root.classList.add('telegram-mini-app');
  const updateInsets = () => {
    for (const side of ['top', 'right', 'bottom', 'left']) {
      const deviceInset = client.safeAreaInset?.[side] ?? 0;
      const contentInset = client.contentSafeAreaInset?.[side] ?? 0;
      root.style.setProperty('--telegram-' + side, (deviceInset + contentInset) + 'px');
    }
  };
  updateInsets();
  client.onEvent('safeAreaChanged', updateInsets);
  client.onEvent('contentSafeAreaChanged', updateInsets);

  const paper = getComputedStyle(root).getPropertyValue('--color-page').trim();
  if (client.isVersionAtLeast('6.10')) client.setHeaderColor(paper);
  if (client.isVersionAtLeast('6.1')) client.setBackgroundColor?.(paper);
  if (client.isVersionAtLeast('7.10')) client.setBottomBarColor?.(paper);
  if (client.isVersionAtLeast('7.7')) client.disableVerticalSwipes?.();

  client.ready();
  client.expand();
  if (client.isVersionAtLeast('8.0') && !client.isFullscreen && client.requestFullscreen) {
    client.onEvent('fullscreenFailed', () => client.expand());
    client.requestFullscreen();
  }

  if (client.isVersionAtLeast('6.1')) bindBackButton(client.BackButton);
}

function bindBackButton(back) {
  if (!back) return;
  const topDialog = () => document.querySelector('#planner-picker[open]') ??
    document.querySelector('dialog[open]:modal, #task-actions[open]') ?? document.querySelector('dialog[open]');
  const sync = () => { if (topDialog()) back.show(); else back.hide(); };
  back.onClick(() => requestDialogClose(topDialog()));
  const observer = new MutationObserver(sync);
  for (const dialog of document.querySelectorAll('dialog')) {
    observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  sync();
}
