/* ===================================================
   settings.js  --  API key management UI
   =================================================== */

const SettingsModule = (() => {

  async function loadStatus() {
    try {
      const res = await fetch('/api/settings/status');
      const data = await res.json();
      renderStatusBanner(data);
    } catch (e) {
      console.error('Settings load error:', e);
    }
  }

  function renderStatusBanner(data) {
    const banner = document.getElementById('api-key-status-banner');
    if (!banner) return;

    if (data.hasKey) {
      banner.innerHTML = `
        <div class="api-key-info connected">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
          <span>Connected -- Key: <strong>${data.keyPreview}</strong> (${data.encryption})</span>
        </div>`;
    } else {
      banner.innerHTML = `
        <div class="api-key-info disconnected">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
          <span>No API key configured -- AI Analyst runs in fallback mode</span>
        </div>`;
    }
  }

  async function saveApiKey() {
    const input = document.getElementById('settings-api-key');
    const statusEl = document.getElementById('settings-status');
    const key = input?.value.trim();

    if (!key || key.length < 10) {
      setStatus(statusEl, 'Enter a valid API key (min 10 chars)', 'error');
      return;
    }

    setStatus(statusEl, 'Encrypting and saving...', 'info');

    try {
      const res = await fetch('/api/settings/api-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: key })
      });
      const data = await res.json();

      if (data.error) {
        setStatus(statusEl, data.error, 'error');
        return;
      }

      setStatus(statusEl, 'Key saved and encrypted (' + data.encryption + ')', 'saved');
      input.value = '';
      loadStatus();

      /* Update AI badge */
      const badge = document.querySelector('.ai-badge');
      if (badge) badge.style.borderColor = 'rgba(16,185,129,0.5)';

      showNotification('API key encrypted and saved. AI Analyst is now active.', 'success');
    } catch (e) {
      setStatus(statusEl, 'Failed to save: ' + e.message, 'error');
    }
  }

  async function removeApiKey() {
    const statusEl = document.getElementById('settings-status');

    if (!confirm('Remove the stored API key? The AI Analyst will switch to fallback mode.')) return;

    try {
      const res = await fetch('/api/settings/api-key', { method: 'DELETE' });
      const data = await res.json();

      if (data.error) {
        setStatus(statusEl, data.error, 'error');
        return;
      }

      setStatus(statusEl, 'API key removed', 'info');
      loadStatus();
      showNotification('API key removed. AI Analyst is in fallback mode.', 'info');
    } catch (e) {
      setStatus(statusEl, 'Failed to remove: ' + e.message, 'error');
    }
  }

  function toggleKeyVisibility() {
    const input = document.getElementById('settings-api-key');
    const btn = document.getElementById('toggle-key-vis');
    if (!input || !btn) return;

    if (input.type === 'password') {
      input.type = 'text';
      btn.textContent = 'Hide';
    } else {
      input.type = 'password';
      btn.textContent = 'Show';
    }
  }

  function setStatus(el, msg, type) {
    if (!el) return;
    el.textContent = msg;
    el.className = 'settings-status ' + type;
    if (type === 'saved') {
      setTimeout(() => { el.textContent = ''; el.className = 'settings-status'; }, 5000);
    }
  }

  return { loadStatus, saveApiKey, removeApiKey, toggleKeyVisibility };
})();
