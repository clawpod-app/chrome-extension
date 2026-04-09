const API_BASE = 'https://clawpod.app/api/v1';
const ALARM_NAME = 'clawpod-health-check';
const CHECK_INTERVAL_MINUTES = 5;

// Store previous statuses to detect changes
let previousStatuses = {};

// Set up alarm on install/startup
chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: CHECK_INTERVAL_MINUTES });
  checkHealth();
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: CHECK_INTERVAL_MINUTES });
  checkHealth();
});

// Handle alarm
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    checkHealth();
  }
});

async function checkHealth() {
  const { apiKey } = await chrome.storage.sync.get('apiKey');
  if (!apiKey) {
    setBadge('', '#6b7280');
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/instances`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    if (!res.ok) {
      setBadge('!', '#ef4444');
      return;
    }

    const data = await res.json();
    const instances = data.instances || [];

    if (instances.length === 0) {
      setBadge('', '#6b7280');
      return;
    }

    // Check for status changes to error
    const currentStatuses = {};
    instances.forEach((inst) => {
      currentStatuses[inst.id] = inst.status;

      // Notify if status changed to error
      if (
        previousStatuses[inst.id] &&
        previousStatuses[inst.id] !== 'error' &&
        inst.status === 'error'
      ) {
        sendNotification(inst);
      }
    });
    previousStatuses = currentStatuses;

    // Update badge based on overall status
    const hasError = instances.some((i) => i.status === 'error');
    const hasRunning = instances.some((i) => i.status === 'running');
    const allStopped = instances.every((i) => i.status === 'stopped' || i.status === 'deleted');

    if (hasError) {
      const errorCount = instances.filter((i) => i.status === 'error').length;
      setBadge(String(errorCount), '#ef4444');
    } else if (hasRunning) {
      const runningCount = instances.filter((i) => i.status === 'running').length;
      setBadge(String(runningCount), '#22c55e');
    } else if (allStopped) {
      setBadge('', '#6b7280');
    } else {
      setBadge('...', '#eab308');
    }
  } catch (err) {
    setBadge('!', '#ef4444');
  }
}

function setBadge(text, color) {
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color });
}

function sendNotification(instance) {
  const botName = instance.botUsername ? `@${instance.botUsername}` : 'A bot';
  const errorMsg = instance.errorMessage || 'Unknown error';

  chrome.notifications.create(`clawpod-error-${instance.id}`, {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: 'ClawPod Bot Error',
    message: `${botName} (${instance.platform}) has entered error state: ${errorMsg}`,
    priority: 2,
  });
}

// Listen for notification clicks - open dashboard
chrome.notifications.onClicked.addListener((notificationId) => {
  if (notificationId.startsWith('clawpod-error-')) {
    chrome.tabs.create({ url: 'https://clawpod.app/settings/bot' });
  }
});
