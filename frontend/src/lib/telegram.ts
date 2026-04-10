type TelegramUser = {
  first_name: string;
  id: number;
  username?: string;
};

type TelegramWebApp = {
  expand: () => void;
  initData: string;
  ready: () => void;
  initDataUnsafe?: {
    user?: TelegramUser;
  };
};

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

export const initializeTelegramApp = () => {
  const webApp = window.Telegram?.WebApp;

  if (!webApp) {
    return;
  }

  webApp.ready();
  webApp.expand();
};

export const getTelegramUser = () => {
  return window.Telegram?.WebApp?.initDataUnsafe?.user;
};

export const getTelegramInitData = () => {
  return window.Telegram?.WebApp?.initData ?? "";
};
