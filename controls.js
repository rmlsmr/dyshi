"use strict";

(() => {
  const root = document.documentElement;
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const themeButton = document.getElementById('theme-toggle');
  function store(key, value) {
    try { localStorage.setItem(key, value); } catch {}
  }
  function setTheme(night) {
    root.dataset.theme = night ? 'night' : 'day';
    themeMeta.content = night ? '#10182b' : '#f0f7ff';
    themeButton.setAttribute('aria-pressed', String(night));
    themeButton.setAttribute('aria-label', night ? 'Включить дневную тему' : 'Включить ночную тему');
  }
  setTheme(root.dataset.theme === 'night');
  themeButton.addEventListener('click', () => {
    setTheme(root.dataset.theme !== 'night');
    store('dyshi-theme', root.dataset.theme);
  });

  const action = document.getElementById('install-action');
  const status = document.getElementById('install-status');
  const standalone = matchMedia('(display-mode: standalone)');
  let pendingPrompt;
  let installed = false;
  let telegram;
  let homeStatus;
  let checkedAtClick = false;

  function tell(message) {
    status.textContent = message;
  }

  function connectTelegram() {
    if (telegram) return;
    const webApp = window.Telegram?.WebApp;
    if (!webApp || !(webApp.initData || (webApp.platform && webApp.platform !== 'unknown'))) return;
    telegram = webApp;
    if (!telegram.isVersionAtLeast?.('8.0')
      || typeof telegram.checkHomeScreenStatus !== 'function'
      || typeof telegram.addToHomeScreen !== 'function') {
      homeStatus = 'unsupported';
      return;
    }
    telegram.onEvent('homeScreenAdded', () => {
      homeStatus = 'added';
      tell('Ярлык Telegram добавлен на главный экран.');
    });
    telegram.onEvent('homeScreenFailed', () => {
      tell('Telegram не смог добавить ярлык.');
    });
    checkTelegram();
  }

  function checkTelegram() {
    try {
      telegram.checkHomeScreenStatus(result => {
        if (homeStatus !== 'added') homeStatus = result;
        if (!checkedAtClick) return;
        checkedAtClick = false;
        if (homeStatus === 'unsupported' || homeStatus === 'added') describeTelegram();
        else if (homeStatus === 'missed' || homeStatus === 'unknown') {
          tell('Ярлык Telegram доступен. Нажмите ещё раз, чтобы добавить.');
        }
      });
    } catch {
      homeStatus = 'unsupported';
      if (checkedAtClick) describeTelegram();
      checkedAtClick = false;
    }
  }

  function describeTelegram() {
    if (homeStatus === 'added') tell('Ярлык Telegram уже есть на главном экране.');
    else if (homeStatus === 'unsupported') tell('Этот клиент Telegram не поддерживает добавление ярлыка.');
  }

  function installTelegram() {
    if (homeStatus === 'missed' || homeStatus === 'unknown') {
      tell('Telegram может предложить добавить ярлык Mini App.');
      try {
        telegram.addToHomeScreen();
      } catch {
        tell('Telegram не смог открыть добавление ярлыка.');
      }
    } else if (homeStatus) {
      describeTelegram();
    } else {
      checkedAtClick = true;
      tell('Telegram пока не подтвердил, что добавление ярлыка доступно.');
      checkTelegram();
    }
  }

  document.getElementById('telegram-sdk').addEventListener('load', connectTelegram);
  connectTelegram();
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    pendingPrompt = event;
    if (!telegram && !action.disabled) tell('');
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    pendingPrompt = undefined;
    if (!telegram) tell('Приложение установлено.');
  });
  action.addEventListener('click', async () => {
    connectTelegram();
    if (telegram) {
      installTelegram();
      return;
    }
    if (installed || standalone.matches || navigator.standalone === true) {
      tell('Приложение уже установлено.');
      return;
    }
    if (!pendingPrompt) {
      tell('В этом браузере системное окно установки сейчас недоступно.');
      return;
    }
    const event = pendingPrompt;
    pendingPrompt = undefined;
    action.disabled = true;
    tell('');
    try {
      const choice = await event.prompt();
      if (choice?.outcome === 'dismissed' && !installed) tell('Установка отменена.');
    } catch {
      tell('Не удалось открыть системное окно установки.');
    } finally {
      action.disabled = false;
    }
  });
})();
