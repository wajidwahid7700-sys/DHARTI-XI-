import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_PATH = path.join(DATA_DIR, 'tournament.db');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_code TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'Admin',
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS restricted_players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    normalized_name TEXT NOT NULL UNIQUE,
    reason TEXT NOT NULL DEFAULT 'A-Level Player',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS teams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    team_code TEXT NOT NULL UNIQUE,
    team_name TEXT NOT NULL,
    normalized_name TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    logo_url TEXT NOT NULL DEFAULT '',
    captain_name TEXT NOT NULL DEFAULT '',
    captain_mobile TEXT NOT NULL DEFAULT '',
    captain_photo_url TEXT NOT NULL DEFAULT '',
    vice_captain_name TEXT NOT NULL DEFAULT '',
    registration_status TEXT NOT NULL DEFAULT 'Draft',
    admin_note TEXT NOT NULL DEFAULT '',
    roster_locked INTEGER NOT NULL DEFAULT 0,
    payment_method TEXT NOT NULL DEFAULT '',
    payment_status TEXT NOT NULL DEFAULT 'Payment Pending',
    payment_receipt_url TEXT NOT NULL DEFAULT '',
    payment_tx_ref TEXT NOT NULL DEFAULT '',
    payment_note TEXT NOT NULL DEFAULT '',
    advance_paid_amount INTEGER NOT NULL DEFAULT 0,
    remaining_paid INTEGER NOT NULL DEFAULT 0,
    submitted_at TEXT NOT NULL DEFAULT '',
    approved_at TEXT NOT NULL DEFAULT '',
    finalized_at TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    is_captain INTEGER NOT NULL DEFAULT 0,
    is_vice_captain INTEGER NOT NULL DEFAULT 0,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL,
    photo_url TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    team_id INTEGER,
    team_code TEXT NOT NULL DEFAULT '',
    admin_id INTEGER NOT NULL,
    admin_code TEXT NOT NULL,
    action TEXT NOT NULL,
    details TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

const teamCols = db.prepare('PRAGMA table_info(teams)').all() as Array<{ name: string }>;
if (!teamCols.some((c) => c.name === 'captain_mobile')) {
  db.exec("ALTER TABLE teams ADD COLUMN captain_mobile TEXT NOT NULL DEFAULT '';");
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const { hash } = hashPassword(password, salt);
  const hashBuf = Buffer.from(hash, 'hex');
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (hashBuf.length !== storedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(hashBuf, storedBuf);
}

const defaultSettings: Record<string, string> = {
  total_fee: '3000',
  advance_fee: '1500',
  account_title: 'Abdul Wajid',
  bank_wallet: 'JazzCash / Easypaisa',
  account_number: '0300-0000000',
  jazzcash_number: '0300-0000000',
  easypaisa_number: '0345-0000000',
  remaining_due_type: 'after_matches',
  remaining_due_value: '1',
  jwt_secret: crypto.randomBytes(32).toString('hex'),
};

const insertSettingStmt = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
for (const [k, v] of Object.entries(defaultSettings)) {
  insertSettingStmt.run(k, v);
}

// One-time migration to set remaining fee due after 1 match if still on initial default
const migratedRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('migration_after_1_match') as
  | { value: string }
  | undefined;
if (!migratedRow) {
  const curType = db.prepare('SELECT value FROM settings WHERE key = ?').get('remaining_due_type') as
    | { value: string }
    | undefined;
  const curVal = db.prepare('SELECT value FROM settings WHERE key = ?').get('remaining_due_value') as
    | { value: string }
    | undefined;
  if (curType?.value === 'before_tournament' && !curVal?.value) {
    db.prepare('UPDATE settings SET value = ? WHERE key = ?').run('after_matches', 'remaining_due_type');
    db.prepare('UPDATE settings SET value = ? WHERE key = ?').run('1', 'remaining_due_value');
  }
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('migration_after_1_match', '1');
}

// Seed initial authorized admin account strictly on backend if none exists
const adminCountRow = db.prepare('SELECT COUNT(*) as count FROM admins').get() as { count: number };
if (adminCountRow.count === 0) {
  const initialAdminId = (process.env.ADMIN_ID || 'DHARTI').trim().toUpperCase();
  const initialAdminPassword = process.env.ADMIN_PASSWORD || 'ADMIN@123';
  const { hash, salt } = hashPassword(initialAdminPassword);
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO admins (admin_code, full_name, role, password_hash, salt, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(initialAdminId, 'Dharti Tournament Admin', 'Super Admin', hash, salt, now);
}

export function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16) {
    return process.env.SESSION_SECRET.trim();
  }
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('jwt_secret') as
    | { value: string }
    | undefined;
  return row ? row.value : defaultSettings.jwt_secret;
}

export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function getSettingsObject() {
  const rows = db
    .prepare("SELECT key, value FROM settings WHERE key NOT IN ('jwt_secret', 'migration_after_1_match')")
    .all() as Array<{
    key: string;
    value: string;
  }>;
  const map: Record<string, string> = {};
  for (const r of rows) {
    map[r.key] = r.value;
  }
  const total_fee = Math.max(0, Number.parseInt(map.total_fee || '3000', 10) || 0);
  const advance_fee = Math.max(0, Math.min(total_fee, Number.parseInt(map.advance_fee || '1500', 10) || 0));
  return {
    total_fee,
    advance_fee,
    remaining_fee: Math.max(0, total_fee - advance_fee),
    account_title: map.account_title || 'Abdul Wajid',
    bank_wallet: map.bank_wallet || 'JazzCash / Easypaisa',
    account_number: map.account_number || '',
    jazzcash_number: map.jazzcash_number || '',
    easypaisa_number: map.easypaisa_number || '',
    remaining_due_type: (map.remaining_due_type || 'before_tournament') as
      | 'before_tournament'
      | 'after_matches'
      | 'specific_date',
    remaining_due_value: map.remaining_due_value || '',
  };
}
