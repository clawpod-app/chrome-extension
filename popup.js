const API_BASE = 'https://clawpod.app/api/v1';
let refreshTimer = null;

const TELEGRAM_SVG = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z"/></svg>`;
const DISCORD_SVG = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.317 4.37a19.791 19.791 0 00-4.885-1.515.074.074 0 00-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 00-5.487 0 12.64 12.64 0 00-.617-1.25.077.077 0 00-.079-.037A19.736 19.736 0 003.677 4.37a.07.07 0 00-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 00.031.057 19.9 19.9 0 005.993 3.03.078.078 0 00.084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 00-.041-.106 13.107 13.107 0 01-1.872-.892.077.077 0 01-.008-.128 10.2 10.2 0 00.372-.292.074.074 0 01.077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 01.078.01c.12.098.246.198.373.292a.077.077 0 01-.006.127 12.299 12.299 0 01-1.873.892.077.077 0 00-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 00.084.028 19.839 19.839 0 006.002-3.03.077.077 0 00.032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 00-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg>`;

document.addEventListener('DOMContentLoaded', init);

async function init() {
  document.getElementById('open-options')?.addEventListener('click', (e) => {
    e.preventDefault();
    chrome.runtime.openOptionsPage();
  });

  document.getElementById('retry-btn')?.addEventListener('click', loadInstances);

  const { apiKey } = await chrome.storage.sync.get('apiKey');
  if (!apiKey) {
    showSection('no-key');
    return;
  }

  await loadInstances();
  startAutoRefresh();
}

function showSection(id) {
  ['no-key', 'loading', 'error', 'empty', 'instance-list'].forEach((s) => {
    document.getElementById(s).style.display = 'none';
  });
  document.getElementById(id).style.display = id === 'instance-list' ? 'flex' : 'block';
}

async function loadInstances() {
  showSection('loading');

  const { apiKey } = await chrome.storage.sync.get('apiKey');
  if (!apiKey) {
    showSection('no-key');
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/instances`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`HTTP ${res.status}: ${text}`);
    }

    const data = await res.json();
    const instances = data.instances || [];

    if (instances.length === 0) {
      showSection('empty');
      return;
    }

    renderInstances(instances);
    showSection('instance-list');
  } catch (err) {
    document.getElementById('error-message').textContent = err.message;
    showSection('error');
  }
}

function renderInstances(instances) {
  const list = document.getElementById('instance-list');
  list.innerHTML = '';

  // Sort: running first, then starting/creating, then error, then stopped
  const order = { running: 0, starting: 1, creating: 2, error: 3, stopped: 4, deleted: 5 };
  instances.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));

  instances.forEach((inst) => {
    const card = document.createElement('div');
    card.className = 'instance-card';

    const platformIcon = inst.platform === 'discord' ? DISCORD_SVG : TELEGRAM_SVG;
    const platformColor = inst.platform === 'discord' ? '#5865F2' : '#26A5E4';

    let actionsHtml = '';
    if (inst.status === 'stopped' || inst.status === 'error') {
      actionsHtml += `<button class="btn btn-success action-btn" data-id="${inst.id}" data-action="start">Start</button>`;
    }
    if (inst.status === 'running') {
      actionsHtml += `<button class="btn btn-danger action-btn" data-id="${inst.id}" data-action="stop">Stop</button>`;
      actionsHtml += `<button class="btn btn-secondary action-btn" data-id="${inst.id}" data-action="restart">Restart</button>`;
    }

    const errorHtml = inst.status === 'error' && inst.errorMessage
      ? `<div class="instance-error">${escapeHtml(inst.errorMessage)}</div>`
      : '';

    card.innerHTML = `
      <div class="instance-header">
        <span class="platform-icon" style="color: ${platformColor}">${platformIcon}</span>
        <span class="instance-name">@${escapeHtml(inst.botUsername || 'unnamed')}</span>
        <span class="status-badge status-${inst.status}">
          <span class="status-dot"></span>
          ${inst.status}
        </span>
      </div>
      <div class="instance-meta">${escapeHtml(inst.templateName || inst.templateSlug || '')}</div>
      ${errorHtml}
      <div class="instance-actions">${actionsHtml}</div>
    `;

    list.appendChild(card);
  });

  // Bind action buttons
  list.querySelectorAll('.action-btn').forEach((btn) => {
    btn.addEventListener('click', handleAction);
  });
}

async function handleAction(e) {
  const btn = e.currentTarget;
  const id = btn.dataset.id;
  const action = btn.dataset.action;

  btn.disabled = true;
  btn.textContent = action === 'start' ? 'Starting...' : action === 'stop' ? 'Stopping...' : 'Restarting...';

  const { apiKey } = await chrome.storage.sync.get('apiKey');

  try {
    const res = await fetch(`${API_BASE}/instances/${id}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action }),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Failed: ${text}`);
    }

    // Reload after short delay to let status update
    setTimeout(loadInstances, 1000);
  } catch (err) {
    btn.disabled = false;
    btn.textContent = action.charAt(0).toUpperCase() + action.slice(1);
    alert(`Error: ${err.message}`);
  }
}

function startAutoRefresh() {
  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = setInterval(loadInstances, 30000);
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
