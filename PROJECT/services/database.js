/**
 * SQLite Database Module - Chat History & Encrypted API Key Storage
 */

const Database = require('better-sqlite3');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');

const DB_PATH = path.join(__dirname, '..', 'data', 'data.db');
const ALGORITHM = 'aes-256-gcm';

// Initialize database connection
const db = new Database(DB_PATH);
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

/**
 * Initialize database schema
 */
function initializeDatabase() {
  try {
    // Create chat sessions table
    db.exec(`
      CREATE TABLE IF NOT EXISTS chat_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sessionId TEXT UNIQUE NOT NULL,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        metadata TEXT
      );
    `);

    // Create chat messages table
    db.exec(`
      CREATE TABLE IF NOT EXISTS chat_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sessionId TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        chartRequest TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (sessionId) REFERENCES chat_sessions(sessionId)
      );
    `);

    // Create indexes for faster lookups
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_chat_messages_sessionId 
      ON chat_messages(sessionId);
      
      CREATE INDEX IF NOT EXISTS idx_chat_messages_createdAt 
      ON chat_messages(createdAt);
    `);

    // Create API keys table
    db.exec(`
      CREATE TABLE IF NOT EXISTS api_keys (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        keyName TEXT UNIQUE NOT NULL,
        encryptedKey TEXT NOT NULL,
        iv TEXT NOT NULL,
        authTag TEXT NOT NULL,
        description TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        lastUsed DATETIME,
        isActive INTEGER DEFAULT 1
      );
    `);

    console.log('  [database] SQLite database initialized at:', DB_PATH);
  } catch (error) {
    console.error('  [database] Initialization error:', error.message);
    throw error;
  }
}

/**
 * Derive encryption key from machine hostname + salt
 */
function deriveKey() {
  const hostname = require('os').hostname();
  const salt = 'rocket-dla-2024-spacex-crs16';
  return crypto.scryptSync(hostname + salt, 'rocket-salt', 32);
}

/**
 * Encrypt plaintext using AES-256-GCM
 */
function encryptValue(plaintext) {
  const key = deriveKey();
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return { encrypted, iv: iv.toString('hex'), authTag };
}

/**
 * Decrypt ciphertext using AES-256-GCM
 */
function decryptValue(data) {
  const key = deriveKey();
  const iv = Buffer.from(data.iv, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(Buffer.from(data.authTag, 'hex'));
  let decrypted = decipher.update(data.encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

/**
 * Chat Session Management
 */

function createChatSession(sessionId, metadata = null) {
  try {
    const stmt = db.prepare(`
      INSERT INTO chat_sessions (sessionId, metadata)
      VALUES (?, ?)
    `);
    stmt.run(sessionId, metadata ? JSON.stringify(metadata) : null);
    return sessionId;
  } catch (error) {
    console.error('  [database] Error creating chat session:', error.message);
    throw error;
  }
}

function getChatSession(sessionId) {
  try {
    const stmt = db.prepare(`
      SELECT * FROM chat_sessions WHERE sessionId = ?
    `);
    return stmt.get(sessionId);
  } catch (error) {
    console.error('  [database] Error retrieving chat session:', error.message);
    return null;
  }
}

function addChatMessage(sessionId, role, content, chartRequest = null) {
  try {
    // Ensure session exists
    if (!getChatSession(sessionId)) {
      createChatSession(sessionId);
    }

    const stmt = db.prepare(`
      INSERT INTO chat_messages (sessionId, role, content, chartRequest)
      VALUES (?, ?, ?, ?)
    `);
    const result = stmt.run(
      sessionId,
      role,
      content,
      chartRequest ? JSON.stringify(chartRequest) : null
    );

    // Update session updatedAt
    db.prepare(`
      UPDATE chat_sessions SET updatedAt = CURRENT_TIMESTAMP WHERE sessionId = ?
    `).run(sessionId);

    return result.lastInsertRowid;
  } catch (error) {
    console.error('  [database] Error adding chat message:', error.message);
    throw error;
  }
}

function getChatHistory(sessionId, limit = 50) {
  try {
    const stmt = db.prepare(`
      SELECT id, role, content, chartRequest, createdAt
      FROM chat_messages
      WHERE sessionId = ?
      ORDER BY createdAt DESC
      LIMIT ?
    `);
    const messages = stmt.all(sessionId, limit);
    
    // Parse chartRequest JSON and reverse order (oldest first)
    return messages
      .map(msg => ({
        ...msg,
        chartRequest: msg.chartRequest ? JSON.parse(msg.chartRequest) : null
      }))
      .reverse();
  } catch (error) {
    console.error('  [database] Error retrieving chat history:', error.message);
    return [];
  }
}

function clearChatHistory(sessionId) {
  try {
    db.prepare(`
      DELETE FROM chat_messages WHERE sessionId = ?
    `).run(sessionId);

    db.prepare(`
      UPDATE chat_sessions SET updatedAt = CURRENT_TIMESTAMP WHERE sessionId = ?
    `).run(sessionId);

    return true;
  } catch (error) {
    console.error('  [database] Error clearing chat history:', error.message);
    return false;
  }
}

/**
 * API Key Management
 */

function saveApiKey(keyName, apiKeyValue, description = null) {
  try {
    const { encrypted, iv, authTag } = encryptValue(apiKeyValue);
    
    const stmt = db.prepare(`
      INSERT INTO api_keys (keyName, encryptedKey, iv, authTag, description)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(keyName) DO UPDATE SET
        encryptedKey = excluded.encryptedKey,
        iv = excluded.iv,
        authTag = excluded.authTag,
        description = excluded.description,
        updatedAt = CURRENT_TIMESTAMP
    `);
    
    stmt.run(keyName, encrypted, iv, authTag, description);
    
    const preview = apiKeyValue.substring(0, 6) + '...' + apiKeyValue.substring(apiKeyValue.length - 4);
    console.log(`  [database] API key saved securely (${preview})`);
    return true;
  } catch (error) {
    console.error('  [database] Error saving API key:', error.message);
    throw error;
  }
}

function getApiKey(keyName = 'gemini') {
  try {
    const stmt = db.prepare(`
      SELECT encryptedKey, iv, authTag, isActive
      FROM api_keys
      WHERE keyName = ? AND isActive = 1
      LIMIT 1
    `);
    const row = stmt.get(keyName);
    
    if (!row) return null;
    
    const decrypted = decryptValue(row);
    
    // Update lastUsed timestamp
    db.prepare(`
      UPDATE api_keys SET lastUsed = CURRENT_TIMESTAMP WHERE keyName = ?
    `).run(keyName);
    
    return decrypted;
  } catch (error) {
    console.error('  [database] Error retrieving API key:', error.message);
    return null;
  }
}

function getApiKeyStatus(keyName = 'gemini') {
  try {
    const stmt = db.prepare(`
      SELECT 
        keyName,
        SUBSTR(encryptedKey, 1, 0) as dummy,
        createdAt,
        updatedAt,
        lastUsed,
        isActive,
        description
      FROM api_keys
      WHERE keyName = ?
      LIMIT 1
    `);
    const row = stmt.get(keyName);
    
    if (!row) return null;
    
    // Return without exposing encrypted data
    return {
      keyName: row.keyName,
      configured: true,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      lastUsed: row.lastUsed,
      isActive: row.isActive === 1,
      description: row.description
    };
  } catch (error) {
    console.error('  [database] Error retrieving API key status:', error.message);
    return null;
  }
}

function deleteApiKey(keyName = 'gemini') {
  try {
    db.prepare(`
      DELETE FROM api_keys WHERE keyName = ?
    `).run(keyName);
    
    console.log(`  [database] API key removed (${keyName})`);
    return true;
  } catch (error) {
    console.error('  [database] Error deleting API key:', error.message);
    throw error;
  }
}

/**
 * Export functions
 */
module.exports = {
  // Database initialization
  initializeDatabase,
  
  // Chat management
  createChatSession,
  getChatSession,
  addChatMessage,
  getChatHistory,
  clearChatHistory,
  
  // API key management
  saveApiKey,
  getApiKey,
  getApiKeyStatus,
  deleteApiKey,
  
  // Utilities
  encryptValue,
  decryptValue,
  deriveKey
};
