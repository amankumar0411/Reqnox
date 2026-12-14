import { reqnoxClient } from '../shared/api/reqnoxClient';
import {
  getAuthBundle,
  setLocal,
  STORAGE_KEYS,
} from '../shared/storage/extensionStorage';

const ALARM_NAME = 'reqnox-notification-poll';

async function syncNotificationBadge(): Promise<void> {
  try {
    const { refreshToken, accessToken } = await getAuthBundle();
    if (!refreshToken && !accessToken) {
      await chrome.action.setBadgeText({ text: '' });
      return;
    }
    const inbox = await reqnoxClient.listNotifications(false);
    await setLocal(STORAGE_KEYS.UNREAD_NOTIFICATIONS, inbox.unreadCount);
    const badge = inbox.unreadCount > 0 ? String(Math.min(inbox.unreadCount, 99)) : '';
    await chrome.action.setBadgeBackgroundColor({ color: '#8C1520' });
    await chrome.action.setBadgeText({ text: badge });
  } catch {
    // Ignore transient network errors when backend is offline
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  if (chrome.sidePanel?.setPanelBehavior) {
    try {
      await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
    } catch {
      // Ignore if unsupported in older Chrome
    }
  }
  await chrome.alarms.create(ALARM_NAME, { periodInMinutes: 1 });
  await syncNotificationBadge();
});

chrome.runtime.onStartup.addListener(async () => {
  await chrome.alarms.create(ALARM_NAME, { periodInMinutes: 1 });
  await syncNotificationBadge();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    void syncNotificationBadge();
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes[STORAGE_KEYS.UNREAD_NOTIFICATIONS]) {
    const count = Number(changes[STORAGE_KEYS.UNREAD_NOTIFICATIONS].newValue ?? 0);
    void chrome.action.setBadgeText({ text: count > 0 ? String(Math.min(count, 99)) : '' });
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'SYNC_BADGE') {
    syncNotificationBadge()
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
  return false;
});
