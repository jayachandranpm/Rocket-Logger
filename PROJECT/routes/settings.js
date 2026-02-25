/**
 * Settings Routes  -  API key management with AES-256 encryption
 */

const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const SETTINGS_FILE = path.join(__dirname, '..', 'data', '.settings.enc');
const ALGORITHM = 'aes-256-gcm';

/* Derive a machine-specific key from hostname + a static salt.
   This is NOT enterprise-grade HSM security, but is a reasonable
   approach for a local dev tool -- the key never leaves the machine. */
function deriveKey() {
  const hostname = require('os').hostname();
  const salt = 'rocket-dla-2024-spacex-crs16';
  return crypto.scryptSync(hostname + salt, 'rocket-salt', 32);
}

function encrypt(plaintext) {
  const key = deriveKey();
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return { iv: iv.toString('hex'), encrypted, authTag };
}

function decrypt(data) {
  const key = deriveKey();
  const iv = Buffer.from(data.iv, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(Buffer.from(data.authTag, 'hex'));
  let decrypted = decipher.update(data.encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

function loadSettings() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const raw = fs.readFileSync(SETTINGS_FILE, 'utf8');
      return JSON.parse(raw);
    }
  } catch (e) {
    console.error('  [settings] Failed to load settings:', e.message);
  }
  return null;
}

function saveSettings(settings) {
  const dir = path.dirname(SETTINGS_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), 'utf8');
}

/* Callback set by server.js to re-init chatbot when key changes */
let onApiKeyChanged = null;
router.setOnApiKeyChanged = (cb) => { onApiKeyChanged = cb; };

/* Get the currently stored API key (decrypted), for internal use */
router.getStoredApiKey = () => {
  const settings = loadSettings();
  if (!settings || !settings.geminiApiKey) return null;
  try {
    return decrypt(settings.geminiApiKey);
  } catch (e) {
    console.error('  [settings] Decryption failed:', e.message);
    return null;
  }
};

/* GET /api/settings/status  -  check if a key is configured */
router.get('/status', (_, res) => {
  const settings = loadSettings();
  const hasKey = !!(settings && settings.geminiApiKey);
  let keyPreview = '';
  if (hasKey) {
    try {
      const key = decrypt(settings.geminiApiKey);
      keyPreview = key.substring(0, 6) + '...' + key.substring(key.length - 4);
    } catch (_) {
      keyPreview = 'decryption-error';
    }
  }
  res.json({
    hasKey,
    keyPreview,
    encryption: 'AES-256-GCM',
    updatedAt: settings?.updatedAt || null,
  });
});

/* POST /api/settings/api-key  -  save encrypted API key */
router.post('/api-key', (req, res) => {
  try {
    const { apiKey } = req.body;
    if (!apiKey || typeof apiKey !== 'string' || apiKey.trim().length < 10) {
      return res.status(400).json({ error: 'Invalid API key. Must be at least 10 characters.' });
    }

    const trimmed = apiKey.trim();
    const encrypted = encrypt(trimmed);

    let settings = loadSettings() || {};
    settings.geminiApiKey = encrypted;
    settings.updatedAt = new Date().toISOString();
    saveSettings(settings);

    /* Re-initialise chatbot with new key */
    if (onApiKeyChanged) onApiKeyChanged(trimmed);

    const preview = trimmed.substring(0, 6) + '...' + trimmed.substring(trimmed.length - 4);
    console.log(`  [settings] API key saved and encrypted (${preview})`);
    res.json({ success: true, keyPreview: preview, encryption: 'AES-256-GCM' });
  } catch (e) {
    console.error('  [settings] Save error:', e);
    res.status(500).json({ error: 'Failed to save API key: ' + e.message });
  }
});

/* DELETE /api/settings/api-key  -  remove stored API key */
router.delete('/api-key', (_, res) => {
  try {
    let settings = loadSettings() || {};
    delete settings.geminiApiKey;
    settings.updatedAt = new Date().toISOString();
    saveSettings(settings);

    /* Re-init chatbot without key (fallback mode) */
    if (onApiKeyChanged) onApiKeyChanged(null);

    console.log('  [settings] API key removed');
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'Failed to remove API key: ' + e.message });
  }
});

module.exports = router;
