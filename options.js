const API_BASE = 'https://clawpod.app/api/v1';

document.addEventListener('DOMContentLoaded', async () => {
  const keyInput = document.getElementById('api-key');
  const saveBtn = document.getElementById('save-btn');
  const testBtn = document.getElementById('test-btn');
  const statusEl = document.getElementById('status');

  // Load saved key
  const { apiKey } = await chrome.storage.sync.get('apiKey');
  if (apiKey) {
    keyInput.value = apiKey;
  }

  saveBtn.addEventListener('click', async () => {
    const key = keyInput.value.trim();
    if (!key) {
      showStatus('error', 'Please enter an API key.');
      return;
    }

    await chrome.storage.sync.set({ apiKey: key });
    showStatus('success', 'API key saved successfully.');
  });

  testBtn.addEventListener('click', async () => {
    const key = keyInput.value.trim();
    if (!key) {
      showStatus('error', 'Please enter an API key first.');
      return;
    }

    testBtn.disabled = true;
    testBtn.textContent = 'Testing...';
    showStatus('info', 'Connecting to ClawPod...');

    try {
      const res = await fetch(`${API_BASE}/instances`, {
        headers: { Authorization: `Bearer ${key}` },
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      }

      const data = await res.json();
      const count = (data.instances || []).length;
      showStatus('success', `Connection successful! Found ${count} bot instance${count !== 1 ? 's' : ''}.`);
    } catch (err) {
      showStatus('error', `Connection failed: ${err.message}`);
    } finally {
      testBtn.disabled = false;
      testBtn.textContent = 'Test Connection';
    }
  });

  function showStatus(type, message) {
    statusEl.className = `status-message ${type}`;
    statusEl.textContent = message;
  }
});
