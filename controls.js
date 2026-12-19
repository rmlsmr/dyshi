"use strict";

(() => {
  const root = document.documentElement;
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const themeButton = document.getElementById('theme-toggle');
  function store(key, value) {
    try { localStorage.setItem(key, value); } catch {}
  }
  function load(key) {
    try { return localStorage.getItem(key); } catch { return null; }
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

  const offer = document.getElementById('install-offer');
  const help = document.getElementById('install-help');
  const action = document.getElementById('install-action');
  const standalone = matchMedia('(display-mode: standalone)');
  const key = 'dyshi-install-offer-v1';
  let dismissed = load(key) !== null;
  let pendingPrompt;
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const desktopChromium = !ios && !android && /Chrome|Edg\//.test(ua);
  const safariVersion = Number(ua.match(/Version\/(\d+)/)?.[1]);
  const macSafari = !ios && /Macintosh/.test(ua) && /Safari/.test(ua)
    && !/Chrome|Edg\//.test(ua) && safariVersion >= 17;
  const manual = ios ? 'Откройте в Safari → «Поделиться» → «На экран Домой».'
    : android ? 'Откройте в Chrome → ⋮ → «Установить» или «Добавить на главный экран».'
    : macSafari ? 'В Safari откройте «Файл» → «Добавить в Dock».'
    : desktopChromium ? 'В меню браузера найдите «Установить» или «Сохранить и поделиться».'
    : '';
  function updateOffer() {
    offer.hidden = dismissed || standalone.matches || navigator.standalone === true
      || !(pendingPrompt || manual);
  }
  function dismiss() {
    dismissed = true;
    pendingPrompt = undefined;
    store(key, 'dismissed');
    updateOffer();
  }
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    if (dismissed || standalone.matches || navigator.standalone === true) return;
    pendingPrompt = event;
    updateOffer();
  });
  window.addEventListener('appinstalled', dismiss);
  standalone.addEventListener?.('change', updateOffer);
  document.getElementById('install-dismiss').addEventListener('click', dismiss);
  action.addEventListener('click', async () => {
    if (!pendingPrompt) {
      if (manual) {
        help.textContent = manual;
        help.hidden = false;
      }
      return;
    }
    const event = pendingPrompt;
    pendingPrompt = undefined;
    action.disabled = true;
    try {
      await event.prompt();
      await event.userChoice;
      dismiss();
    } catch {
      if (manual) {
        help.textContent = manual;
        help.hidden = false;
      } else {
        updateOffer();
      }
    } finally {
      action.disabled = false;
    }
  });
  updateOffer();
})();
