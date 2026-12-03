import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';
import {
  db,
  getSettingsObject,
  hashPassword,
  normalizeName,
  UPLOADS_DIR,
  verifyPassword,
} from './server/db.ts';
import {
  requireAdmin,
  requireAuth,
  requireTeam,
  signToken,
} from './server/auth.ts';
import type { AuthenticatedRequest } from './server/auth.ts';

const PORT = 3000;
const VALID_ROLES = new Set(['Batsman', 'Bowler', 'All-Rounder', 'Wicketkeeper']);

interface TeamRow {
  id: number;
  team_code: string;
  team_name: string;
  normalized_name: string;
  password_hash: string;
  salt: string;
  logo_url: string;
  captain_name: string;
  captain_mobile: string;
  captain_photo_url: string;
  vice_captain_name: string;
  registration_status: string;
  admin_note: string;
  roster_locked: number;
  payment_method: string;
  payment_status: string;
  payment_receipt_url: string;
  payment_tx_ref: string;
  payment_note: string;
  advance_paid_amount: number;
  remaining_paid: number;
  submitted_at: string;
  approved_at: string;
  finalized_at: string;
  created_at: string;
  updated_at: string;
}

interface PlayerRow {
  id: number;
  team_id: number;
  sort_order: number;
  is_captain: number;
  is_vice_captain: number;
  full_name: string;
  role: string;
  photo_url: string;
}

interface AdminRow {
  id: number;
  admin_code: string;
  full_name: string;
  role: string;
  password_hash: string;
  salt: string;
  created_at: string;
}

// SSE clients for real-time status broadcasts
const sseClients = new Set<Response>();

function broadcastUpdate(scope: 'teams' | 'settings' | 'restricted' | 'admins') {
  const payload = `data: ${JSON.stringify({ type: 'update', scope, ts: Date.now() })}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

function getRestrictedNamesSet(): Map<string, string> {
  const rows = db.prepare('SELECT full_name, normalized_name FROM restricted_players').all() as Array<{
    full_name: string;
    normalized_name: string;
  }>;
  const map = new Map<string, string>();
  for (const r of rows) {
    map.set(r.normalized_name, r.full_name);
  }
  return map;
}

function hydrateTeam(row: TeamRow) {
  const players = db
    .prepare(
      'SELECT id, team_id, sort_order, is_captain, is_vice_captain, full_name, role, photo_url FROM players WHERE team_id = ? ORDER BY sort_order ASC, id ASC'
    )
    .all(row.id) as unknown as PlayerRow[];

  const restrictedMap = getRestrictedNamesSet();
  const restrictedMatches: string[] = [];
  for (const p of players) {
    const matched = restrictedMap.get(normalizeName(p.full_name));
    if (matched && !restrictedMatches.includes(matched)) {
      restrictedMatches.push(matched);
    }
  }
  if (row.captain_name) {
    const capMatch = restrictedMap.get(normalizeName(row.captain_name));
    if (capMatch && !restrictedMatches.includes(capMatch)) {
      restrictedMatches.push(capMatch);
    }
  }
  if (row.vice_captain_name) {
    const vcMatch = restrictedMap.get(normalizeName(row.vice_captain_name));
    if (vcMatch && !restrictedMatches.includes(vcMatch)) {
      restrictedMatches.push(vcMatch);
    }
  }

  return {
    id: row.id,
    team_code: row.team_code,
    team_name: row.team_name,
    logo_url: row.logo_url,
    captain_name: row.captain_name,
    captain_mobile: row.captain_mobile || '',
    captain_photo_url: row.captain_photo_url,
    vice_captain_name: row.vice_captain_name,
    registration_status: row.registration_status,
    admin_note: row.admin_note,
    roster_locked: Boolean(row.roster_locked),
    payment_method: row.payment_method,
    payment_status: row.payment_status,
    payment_receipt_url: row.payment_receipt_url,
    payment_tx_ref: row.payment_tx_ref,
    payment_note: row.payment_note,
    advance_paid_amount: row.advance_paid_amount,
    remaining_paid: Boolean(row.remaining_paid),
    submitted_at: row.submitted_at,
    approved_at: row.approved_at,
    finalized_at: row.finalized_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    players: players.map((p) => ({
      id: p.id,
      team_id: p.team_id,
      sort_order: p.sort_order,
      is_captain: Boolean(p.is_captain),
      is_vice_captain: Boolean(p.is_vice_captain),
      full_name: p.full_name,
      role: p.role,
      photo_url: p.photo_url,
    })),
    restricted_matches: restrictedMatches,
  };
}

function recordAudit(
  adminAuth: { sub: number; code: string },
  action: string,
  details: string,
  teamId: number | null = null,
  teamCode = ''
) {
  db.prepare(
    'INSERT INTO audit_logs (team_id, team_code, admin_id, admin_code, action, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(teamId, teamCode, adminAuth.sub, adminAuth.code, action, details, new Date().toISOString());
}

function sanitizeImageUrl(url: unknown): string {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^\/api\/media\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(trimmed)) {
    return trimmed;
  }
  return '';
}

function detectImageExtension(buf: Buffer): '.jpg' | '.png' | '.webp' | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return '.jpg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return '.png';
  }
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return '.webp';
  }
  return null;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Real-time event stream
  app.get('/api/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`data: ${JSON.stringify({ type: 'connected' })}\n\n`);
    sseClients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  // Public tournament settings & A-Level restricted players list
  app.get('/api/settings', (_req: Request, res: Response) => {
    res.json(getSettingsObject());
  });

  app.get('/api/restricted-players', (_req: Request, res: Response) => {
    const rows = db
      .prepare('SELECT id, full_name, reason, created_at, updated_at FROM restricted_players ORDER BY full_name ASC')
      .all();
    res.json({ players: rows });
  });

  // Safe static media serving with strict filename & path confinement
  app.get('/api/media/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(filename)) {
      res.status(400).json({ error: 'Invalid media identifier.' });
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(403).json({ error: 'Forbidden path.' });
      return;
    }
    if (!fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(resolved);
  });

  // Authenticated image upload
  app.post('/api/uploads', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const dataUrl = req.body?.dataUrl;
    if (typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'Image data is required.' });
      return;
    }
    const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
    if (!match) {
      res.status(400).json({ error: 'Only JPG, PNG, or WEBP images are supported.' });
      return;
    }
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > 3 * 1024 * 1024) {
      res.status(400).json({ error: 'Image size must be under 3 MB.' });
      return;
    }
    const ext = detectImageExtension(buffer);
    if (!ext) {
      res.status(400).json({ error: 'Uploaded file is not a valid image.' });
      return;
    }
    const filename = `${crypto.randomUUID()}${ext}`;
    const dest = path.resolve(UPLOADS_DIR, filename);
    if (!dest.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(403).json({ error: 'Invalid upload destination.' });
      return;
    }
    fs.writeFileSync(dest, buffer);
    res.status(201).json({ url: `/api/media/${filename}` });
  });

  // --- TEAM AUTH ---
  app.post('/api/auth/team/register', (req: Request, res: Response) => {
    const teamName = typeof req.body?.team_name === 'string' ? req.body.team_name.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword = typeof req.body?.confirm_password === 'string' ? req.body.confirm_password : '';

    if (teamName.length < 2 || teamName.length > 60) {
      res.status(400).json({ error: 'Team Name must be between 2 and 60 characters.' });
      return;
    }
    if (password.length < 6 || password.length > 72) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const normalized = normalizeName(teamName);
    const existing = db.prepare('SELECT id FROM teams WHERE normalized_name = ?').get(normalized) as
      | { id: number }
      | undefined;
    if (existing) {
      res.status(409).json({ error: 'A team with this name is already registered. Duplicate teams are not allowed.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const now = new Date().toISOString();

    const maxIdRow = db.prepare('SELECT COALESCE(MAX(id), 0) as max_id FROM teams').get() as { max_id: number };
    const nextNum = 101 + maxIdRow.max_id;
    const teamCode = `DCC-${nextNum}`;

    const result = db
      .prepare(
        `INSERT INTO teams (
          team_code, team_name, normalized_name, password_hash, salt,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(teamCode, teamName, normalized, hash, salt, now, now);

    const teamId = Number(result.lastInsertRowid);
    const row = db.prepare('SELECT * FROM teams WHERE id = ?').get(teamId) as unknown as TeamRow;
    const token = signToken({ sub: teamId, role: 'team', code: teamCode });

    broadcastUpdate('teams');
    res.status(201).json({
      role: 'team',
      token,
      team: hydrateTeam(row),
    });
  });

  app.post('/api/auth/team/login', (req: Request, res: Response) => {
    const teamIdInput = typeof req.body?.team_id === 'string' ? req.body.team_id.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!teamIdInput || !password) {
      res.status(400).json({ error: 'Team ID and Password are required.' });
      return;
    }

    const row = db
      .prepare('SELECT * FROM teams WHERE UPPER(team_code) = UPPER(?) OR normalized_name = ?')
      .get(teamIdInput, normalizeName(teamIdInput)) as unknown as TeamRow | undefined;

    if (!row || !verifyPassword(password, row.password_hash, row.salt)) {
      res.status(401).json({ error: 'Invalid Team ID or Password.' });
      return;
    }

    const token = signToken({ sub: row.id, role: 'team', code: row.team_code });
    res.json({
      role: 'team',
      token,
      team: hydrateTeam(row),
    });
  });

  // --- ADMIN AUTH ---
  app.post('/api/auth/admin/login', (req: Request, res: Response) => {
    const adminIdInput = typeof req.body?.admin_id === 'string' ? req.body.admin_id.trim().toUpperCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!adminIdInput || !password) {
      res.status(400).json({ error: 'Admin ID and Password are required.' });
      return;
    }

    const adminRow = db
      .prepare('SELECT * FROM admins WHERE UPPER(admin_code) = ?')
      .get(adminIdInput) as unknown as AdminRow | undefined;

    if (!adminRow || !verifyPassword(password, adminRow.password_hash, adminRow.salt)) {
      res.status(401).json({ error: 'Invalid Admin credentials.' });
      return;
    }

    const token = signToken({ sub: adminRow.id, role: 'admin', code: adminRow.admin_code });
    res.json({
      role: 'admin',
      token,
      admin: {
        id: adminRow.id,
        admin_code: adminRow.admin_code,
        full_name: adminRow.full_name,
        role: adminRow.role,
        created_at: adminRow.created_at,
      },
    });
  });

  // --- TEAM CAPTAIN ROUTES ---
  app.get('/api/teams/me', requireTeam, (req: AuthenticatedRequest, res: Response) => {
    const row = db.prepare('SELECT * FROM teams WHERE id = ?').get(req.auth!.sub) as unknown as TeamRow | undefined;
    if (!row) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }
    res.json({ team: hydrateTeam(row), settings: getSettingsObject() });
  });

  app.put('/api/teams/me/profile', requireTeam, (req: AuthenticatedRequest, res: Response) => {
    const row = db.prepare('SELECT * FROM teams WHERE id = ?').get(req.auth!.sub) as unknown as TeamRow | undefined;
    if (!row) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }
    if (row.roster_locked) {
      res.status(403).json({
        error: 'Team profile and player details are locked after submission. Contact an administrator for changes.',
      });
      return;
    }

    const teamName = typeof req.body?.team_name === 'string' ? req.body.team_name.trim() : row.team_name;
    const captainName = typeof req.body?.captain_name === 'string' ? req.body.captain_name.trim() : '';
    const captainMobileRaw = typeof req.body?.captain_mobile === 'string' ? req.body.captain_mobile.trim() : '';
    const captainMobileDigits = captainMobileRaw.replace(/[\s-]/g, '');
    const viceCaptainName =
      typeof req.body?.vice_captain_name === 'string' ? req.body.vice_captain_name.trim() : '';
    const logoUrl = sanitizeImageUrl(req.body?.logo_url);
    const captainPhotoUrl = sanitizeImageUrl(req.body?.captain_photo_url);

    if (teamName.length < 2 || teamName.length > 60) {
      res.status(400).json({ error: 'Team Name must be between 2 and 60 characters.' });
      return;
    }
    if (captainName.length < 2 || captainName.length > 60) {
      res.status(400).json({ error: 'Captain Name is required (2–60 characters).' });
      return;
    }
    if (!/^0\d{9,12}$/.test(captainMobileDigits)) {
      res.status(400).json({
        error: 'Captain Mobile Number must start with 0 (e.g. 0300-1234567).',
      });
      return;
    }
    if (!captainPhotoUrl) {
      res.status(400).json({ error: 'Captain Photograph is required.' });
      return;
    }
    if (viceCaptainName.length < 2 || viceCaptainName.length > 60) {
      res.status(400).json({ error: 'Vice Captain Name is required (2–60 characters).' });
      return;
    }

    const normalized = normalizeName(teamName);
    const dup = db
      .prepare('SELECT id FROM teams WHERE normalized_name = ? AND id != ?')
      .get(normalized, row.id) as { id: number } | undefined;
    if (dup) {
      res.status(409).json({ error: 'Another team already uses this Team Name.' });
      return;
    }

    const restricted = getRestrictedNamesSet();
    if (restricted.has(normalizeName(captainName))) {
      res.status(400).json({
        error: `${captainName} is on the A-Level Restricted Players list and cannot participate in this B-Level tournament.`,
      });
      return;
    }
    if (restricted.has(normalizeName(viceCaptainName))) {
      res.status(400).json({
        error: `${viceCaptainName} is on the A-Level Restricted Players list and cannot participate in this B-Level tournament.`,
      });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE teams SET
        team_name = ?, normalized_name = ?, logo_url = ?,
        captain_name = ?, captain_mobile = ?, captain_photo_url = ?, vice_captain_name = ?,
        updated_at = ?
      WHERE id = ?`
    ).run(teamName, normalized, logoUrl, captainName, captainMobileRaw, captainPhotoUrl, viceCaptainName, now, row.id);

    // Ensure Captain (#1) and Vice Captain (#2) exist or stay synced in players table
    const existingPlayers = db
      .prepare('SELECT * FROM players WHERE team_id = ? ORDER BY sort_order ASC, id ASC')
      .all(row.id) as unknown as PlayerRow[];

    if (existingPlayers.length === 0) {
      db.prepare(
        `INSERT INTO players (team_id, sort_order, is_captain, is_vice_captain, full_name, role, photo_url, created_at, updated_at)
         VALUES (?, 1, 1, 0, ?, 'All-Rounder', ?, ?, ?)`
      ).run(row.id, captainName, captainPhotoUrl, now, now);
      db.prepare(
        `INSERT INTO players (team_id, sort_order, is_captain, is_vice_captain, full_name, role, photo_url, created_at, updated_at)
         VALUES (?, 2, 0, 1, ?, 'Batsman', '', ?, ?)`
      ).run(row.id, viceCaptainName, now, now);
    } else {
      const cap = existingPlayers.find((p) => p.is_captain === 1) || existingPlayers[0];
      if (cap) {
        db.prepare('UPDATE players SET full_name = ?, photo_url = ?, updated_at = ? WHERE id = ?').run(
          captainName,
          captainPhotoUrl,
          now,
          cap.id
        );
      }
      const vc = existingPlayers.find((p) => p.is_vice_captain === 1) || existingPlayers[1];
      if (vc) {
        db.prepare('UPDATE players SET full_name = ?, updated_at = ? WHERE id = ?').run(
          viceCaptainName,
          now,
          vc.id
        );
      } else {
        db.prepare(
          `INSERT INTO players (team_id, sort_order, is_captain, is_vice_captain, full_name, role, photo_url, created_at, updated_at)
           VALUES (?, 2, 0, 1, ?, 'Batsman', '', ?, ?)`
        ).run(row.id, viceCaptainName, now, now);
      }
    }

    const updated = db.prepare('SELECT * FROM teams WHERE id = ?').get(row.id) as unknown as TeamRow;
    broadcastUpdate('teams');
    res.json({ team: hydrateTeam(updated) });
  });

  app.put('/api/teams/me/players', requireTeam, (req: AuthenticatedRequest, res: Response) => {
    const row = db.prepare('SELECT * FROM teams WHERE id = ?').get(req.auth!.sub) as unknown as TeamRow | undefined;
    if (!row) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }
    if (row.roster_locked) {
      res.status(403).json({
        error: 'Player list is locked after submission. Only authorized administrators can edit locked rosters.',
      });
      return;
    }

    const rawPlayers = req.body?.players;
    if (!Array.isArray(rawPlayers)) {
      res.status(400).json({ error: 'Players array is required.' });
      return;
    }
    if (rawPlayers.length === 0) {
      res.status(400).json({ error: 'At least the Captain and Vice Captain must be listed.' });
      return;
    }
    if (rawPlayers.length > 15) {
      res.status(400).json({ error: 'Maximum 15 players are allowed per team.' });
      return;
    }

    const restricted = getRestrictedNamesSet();
    const seenNames = new Set<string>();
    const cleanPlayers: Array<{
      sort_order: number;
      is_captain: number;
      is_vice_captain: number;
      full_name: string;
      role: string;
      photo_url: string;
    }> = [];

    for (let i = 0; i < rawPlayers.length; i++) {
      const p = rawPlayers[i] || {};
      const fullName = typeof p.full_name === 'string' ? p.full_name.trim() : '';
      const role = typeof p.role === 'string' ? p.role.trim() : '';
      const photoUrl = sanitizeImageUrl(p.photo_url);

      if (fullName.length < 2 || fullName.length > 60) {
        res.status(400).json({ error: `Player #${i + 1} full name must be 2–60 characters.` });
        return;
      }
      if (!VALID_ROLES.has(role)) {
        res.status(400).json({ error: `Player #${i + 1} has an invalid role.` });
        return;
      }
      const norm = normalizeName(fullName);
      if (seenNames.has(norm)) {
        res.status(400).json({ error: `Duplicate player name in squad: ${fullName}.` });
        return;
      }
      if (restricted.has(norm)) {
        res.status(400).json({
          error: `${fullName} is an A-Level restricted player and is strictly not allowed in this B-Level tournament.`,
        });
        return;
      }
      const resolvedPhotoUrl = i === 0 && !photoUrl ? row.captain_photo_url : photoUrl;
      if (!resolvedPhotoUrl) {
        res.status(400).json({
          error: `Player #${i + 1} (${fullName}) photograph is required. Only Team Logo is optional.`,
        });
        return;
      }
      seenNames.add(norm);
      cleanPlayers.push({
        sort_order: i + 1,
        is_captain: i === 0 ? 1 : 0,
        is_vice_captain: i === 1 ? 1 : 0,
        full_name: fullName,
        role,
        photo_url: resolvedPhotoUrl,
      });
    }

    const now = new Date().toISOString();
    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM players WHERE team_id = ?').run(row.id);
      const insertStmt = db.prepare(
        `INSERT INTO players (team_id, sort_order, is_captain, is_vice_captain, full_name, role, photo_url, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const cp of cleanPlayers) {
        insertStmt.run(
          row.id,
          cp.sort_order,
          cp.is_captain,
          cp.is_vice_captain,
          cp.full_name,
          cp.role,
          cp.photo_url,
          now,
          now
        );
      }
      // Keep team profile captain/VC names synced with player 1 & 2
      if (cleanPlayers[0]) {
        db.prepare('UPDATE teams SET captain_name = ?, updated_at = ? WHERE id = ?').run(
          cleanPlayers[0].full_name,
          now,
          row.id
        );
      }
      if (cleanPlayers[1]) {
        db.prepare('UPDATE teams SET vice_captain_name = ?, updated_at = ? WHERE id = ?').run(
          cleanPlayers[1].full_name,
          now,
          row.id
        );
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const updated = db.prepare('SELECT * FROM teams WHERE id = ?').get(row.id) as unknown as TeamRow;
    broadcastUpdate('teams');
    res.json({ team: hydrateTeam(updated) });
  });

  app.post('/api/teams/me/submit', requireTeam, (req: AuthenticatedRequest, res: Response) => {
    const row = db.prepare('SELECT * FROM teams WHERE id = ?').get(req.auth!.sub) as unknown as TeamRow | undefined;
    if (!row) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }
    if (row.roster_locked && row.registration_status !== 'Rejected') {
      res.status(400).json({ error: 'Team registration has already been submitted and locked.' });
      return;
    }
    if (!row.captain_name || !row.captain_mobile || !row.captain_photo_url || !row.vice_captain_name) {
      res.status(400).json({ error: 'Please complete the Team Profile Form (including Captain mobile number starting with 0) before submitting.' });
      return;
    }

    const players = db
      .prepare('SELECT * FROM players WHERE team_id = ? ORDER BY sort_order ASC')
      .all(row.id) as unknown as PlayerRow[];
    if (players.length < 2) {
      res.status(400).json({ error: 'Please register at least Captain and Vice Captain before submitting.' });
      return;
    }
    if (players.length > 15) {
      res.status(400).json({ error: 'Maximum 15 players allowed.' });
      return;
    }

    const restricted = getRestrictedNamesSet();
    for (const p of players) {
      if (!p.photo_url) {
        res.status(400).json({
          error: `Player ${p.full_name} photograph is required. Every player must have a photograph before submission.`,
        });
        return;
      }
      if (restricted.has(normalizeName(p.full_name))) {
        res.status(400).json({
          error: `Restricted A-Level player detected (${p.full_name}). Please remove them before submitting.`,
        });
        return;
      }
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE teams SET
        registration_status = 'Pending Approval',
        roster_locked = 1,
        admin_note = '',
        submitted_at = ?,
        updated_at = ?
      WHERE id = ?`
    ).run(now, now, row.id);

    const updated = db.prepare('SELECT * FROM teams WHERE id = ?').get(row.id) as unknown as TeamRow;
    broadcastUpdate('teams');
    res.json({ team: hydrateTeam(updated) });
  });

  app.post('/api/teams/me/payment', requireTeam, (req: AuthenticatedRequest, res: Response) => {
    const row = db.prepare('SELECT * FROM teams WHERE id = ?').get(req.auth!.sub) as unknown as TeamRow | undefined;
    if (!row) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }
    if (row.registration_status !== 'Approved' && row.registration_status !== 'Finalized') {
      res.status(403).json({ error: 'Payment is only unlocked after Admin approves your team registration.' });
      return;
    }

    const method = typeof req.body?.payment_method === 'string' ? req.body.payment_method.trim() : '';
    const receiptUrl = sanitizeImageUrl(req.body?.payment_receipt_url);
    const txRef = typeof req.body?.payment_tx_ref === 'string' ? req.body.payment_tx_ref.trim().slice(0, 80) : '';

    if (method !== 'JazzCash' && method !== 'Easypaisa') {
      res.status(400).json({ error: 'Please select JazzCash or Easypaisa.' });
      return;
    }
    if (!receiptUrl) {
      res.status(400).json({ error: 'Please upload your payment receipt photograph.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE teams SET
        payment_method = ?,
        payment_receipt_url = ?,
        payment_tx_ref = ?,
        payment_status = 'Under Verification',
        payment_note = '',
        updated_at = ?
      WHERE id = ?`
    ).run(method, receiptUrl, txRef, now, row.id);

    const updated = db.prepare('SELECT * FROM teams WHERE id = ?').get(row.id) as unknown as TeamRow;
    broadcastUpdate('teams');
    res.json({ team: hydrateTeam(updated) });
  });

  // --- ADMIN ROUTES ---
  app.get('/api/admin/overview', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    const teamRows = db.prepare('SELECT * FROM teams ORDER BY id DESC').all() as unknown as TeamRow[];
    const teams = teamRows.map(hydrateTeam);

    const restrictedPlayers = db
      .prepare('SELECT id, full_name, reason, created_at, updated_at FROM restricted_players ORDER BY full_name ASC')
      .all();

    const admins = db
      .prepare('SELECT id, admin_code, full_name, role, created_at FROM admins ORDER BY id ASC')
      .all();

    const auditLogs = db
      .prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100')
      .all();

    const settings = getSettingsObject();

    const totalPlayers = teams.reduce((acc, t) => acc + t.players.length, 0);
    const pendingTeams = teams.filter((t) => t.registration_status === 'Pending Approval').length;
    const approvedTeams = teams.filter(
      (t) => t.registration_status === 'Approved' || t.registration_status === 'Finalized'
    ).length;
    const finalizedTeams = teams.filter((t) => t.registration_status === 'Finalized').length;
    const rejectedTeams = teams.filter((t) => t.registration_status === 'Rejected').length;
    const totalAdvanceCollected = teams.reduce(
      (acc, t) => acc + (t.payment_status === 'Payment Approved' ? t.advance_paid_amount || settings.advance_fee : 0),
      0
    );
    const totalRemainingDue = teams
      .filter((t) => (t.registration_status === 'Approved' || t.registration_status === 'Finalized') && !t.remaining_paid)
      .reduce((acc, t) => {
        const paid = t.payment_status === 'Payment Approved' ? t.advance_paid_amount || settings.advance_fee : 0;
        return acc + Math.max(0, settings.total_fee - paid);
      }, 0);

    res.json({
      stats: {
        total_teams: teams.length,
        pending_teams: pendingTeams,
        approved_teams: approvedTeams,
        finalized_teams: finalizedTeams,
        rejected_teams: rejectedTeams,
        total_players: totalPlayers,
        total_advance_collected: totalAdvanceCollected,
        total_remaining_due: totalRemainingDue,
      },
      teams,
      restricted_players: restrictedPlayers,
      settings,
      admins,
      audit_logs: auditLogs,
    });
  });

  app.post('/api/admin/teams/:id/decision', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const id = Number.parseInt(String(req.params.id), 10);
    const action = typeof req.body?.action === 'string' ? req.body.action : '';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : '';

    const row = db.prepare('SELECT * FROM teams WHERE id = ?').get(id) as unknown as TeamRow | undefined;
    if (!row) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }

    const now = new Date().toISOString();
    if (action === 'approve') {
      db.prepare(
        `UPDATE teams SET registration_status = 'Approved', roster_locked = 1, admin_note = ?, approved_at = ?, updated_at = ? WHERE id = ?`
      ).run(note, now, now, id);
      recordAudit(
        { sub: req.auth!.sub, code: req.auth!.code },
        'TEAM_APPROVED',
        `Approved team registration${note ? `: ${note}` : ''}`,
        id,
        row.team_code
      );
    } else if (action === 'reject') {
      db.prepare(
        `UPDATE teams SET registration_status = 'Rejected', roster_locked = 0, admin_note = ?, updated_at = ? WHERE id = ?`
      ).run(note || 'Registration rejected by Admin.', now, id);
      recordAudit(
        { sub: req.auth!.sub, code: req.auth!.code },
        'TEAM_REJECTED',
        `Rejected team registration${note ? `: ${note}` : ''}`,
        id,
        row.team_code
      );
    } else if (action === 'finalize') {
      if (row.payment_status !== 'Payment Approved') {
        res.status(400).json({ error: 'Verify and approve the advance payment receipt before finalizing the team.' });
        return;
      }
      db.prepare(
        `UPDATE teams SET registration_status = 'Finalized', roster_locked = 1, admin_note = ?, finalized_at = ?, updated_at = ? WHERE id = ?`
      ).run(note, now, now, id);
      recordAudit(
        { sub: req.auth!.sub, code: req.auth!.code },
        'TEAM_FINALIZED',
        'Finalized tournament entry after advance payment approval',
        id,
        row.team_code
      );
    } else {
      res.status(400).json({ error: 'Invalid decision action.' });
      return;
    }

    const updated = db.prepare('SELECT * FROM teams WHERE id = ?').get(id) as unknown as TeamRow;
    broadcastUpdate('teams');
    res.json({ team: hydrateTeam(updated) });
  });

  app.post('/api/admin/teams/:id/lock', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const id = Number.parseInt(String(req.params.id), 10);
    const locked = Boolean(req.body?.locked);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 200) : '';

    const row = db.prepare('SELECT * FROM teams WHERE id = ?').get(id) as unknown as TeamRow | undefined;
    if (!row) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare('UPDATE teams SET roster_locked = ?, updated_at = ? WHERE id = ?').run(locked ? 1 : 0, now, id);
    recordAudit(
      { sub: req.auth!.sub, code: req.auth!.code },
      locked ? 'ROSTER_LOCKED' : 'ROSTER_UNLOCKED',
      `${locked ? 'Locked' : 'Unlocked'} squad roster${reason ? ` (${reason})` : ''}`,
      id,
      row.team_code
    );

    const updated = db.prepare('SELECT * FROM teams WHERE id = ?').get(id) as unknown as TeamRow;
    broadcastUpdate('teams');
    res.json({ team: hydrateTeam(updated) });
  });

  app.put('/api/admin/teams/:id/players', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const id = Number.parseInt(String(req.params.id), 10);
    const row = db.prepare('SELECT * FROM teams WHERE id = ?').get(id) as unknown as TeamRow | undefined;
    if (!row) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }

    const rawPlayers = req.body?.players;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 200) : 'Admin correction';
    if (!Array.isArray(rawPlayers) || rawPlayers.length === 0 || rawPlayers.length > 15) {
      res.status(400).json({ error: 'Squad must contain between 1 and 15 players.' });
      return;
    }

    const cleanPlayers: Array<{
      sort_order: number;
      is_captain: number;
      is_vice_captain: number;
      full_name: string;
      role: string;
      photo_url: string;
    }> = [];

    for (let i = 0; i < rawPlayers.length; i++) {
      const p = rawPlayers[i] || {};
      const fullName = typeof p.full_name === 'string' ? p.full_name.trim() : '';
      const role = typeof p.role === 'string' ? p.role.trim() : '';
      const photoUrl = sanitizeImageUrl(p.photo_url);
      if (fullName.length < 2 || fullName.length > 60) {
        res.status(400).json({ error: `Player #${i + 1} name must be 2–60 characters.` });
        return;
      }
      if (!VALID_ROLES.has(role)) {
        res.status(400).json({ error: `Player #${i + 1} has an invalid role.` });
        return;
      }
      cleanPlayers.push({
        sort_order: i + 1,
        is_captain: i === 0 ? 1 : 0,
        is_vice_captain: i === 1 ? 1 : 0,
        full_name: fullName,
        role,
        photo_url: photoUrl,
      });
    }

    const now = new Date().toISOString();
    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM players WHERE team_id = ?').run(id);
      const insertStmt = db.prepare(
        `INSERT INTO players (team_id, sort_order, is_captain, is_vice_captain, full_name, role, photo_url, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const cp of cleanPlayers) {
        insertStmt.run(id, cp.sort_order, cp.is_captain, cp.is_vice_captain, cp.full_name, cp.role, cp.photo_url, now, now);
      }
      if (cleanPlayers[0]) {
        db.prepare('UPDATE teams SET captain_name = ?, updated_at = ? WHERE id = ?').run(
          cleanPlayers[0].full_name,
          now,
          id
        );
      }
      if (cleanPlayers[1]) {
        db.prepare('UPDATE teams SET vice_captain_name = ?, updated_at = ? WHERE id = ?').run(
          cleanPlayers[1].full_name,
          now,
          id
        );
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    recordAudit(
      { sub: req.auth!.sub, code: req.auth!.code },
      'ADMIN_EDITED_ROSTER',
      `Updated squad (${cleanPlayers.length} players): ${reason}`,
      id,
      row.team_code
    );

    const updated = db.prepare('SELECT * FROM teams WHERE id = ?').get(id) as unknown as TeamRow;
    broadcastUpdate('teams');
    res.json({ team: hydrateTeam(updated) });
  });

  app.post('/api/admin/teams/:id/payment', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const id = Number.parseInt(String(req.params.id), 10);
    const action = typeof req.body?.action === 'string' ? req.body.action : '';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : '';

    const row = db.prepare('SELECT * FROM teams WHERE id = ?').get(id) as unknown as TeamRow | undefined;
    if (!row) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }

    const settings = getSettingsObject();
    const now = new Date().toISOString();

    if (action === 'approve') {
      const amountInput = Number(req.body?.advance_paid_amount);
      const paidAmount = Number.isFinite(amountInput) && amountInput >= 0 ? Math.round(amountInput) : settings.advance_fee;
      db.prepare(
        `UPDATE teams SET payment_status = 'Payment Approved', advance_paid_amount = ?, payment_note = ?, updated_at = ? WHERE id = ?`
      ).run(paidAmount, note, now, id);
      recordAudit(
        { sub: req.auth!.sub, code: req.auth!.code },
        'PAYMENT_APPROVED',
        `Approved advance payment of Rs. ${paidAmount.toLocaleString()}${note ? ` (${note})` : ''}`,
        id,
        row.team_code
      );
    } else if (action === 'approve_and_finalize') {
      const amountInput = Number(req.body?.advance_paid_amount);
      const paidAmount = Number.isFinite(amountInput) && amountInput >= 0 ? Math.round(amountInput) : settings.advance_fee;
      db.prepare(
        `UPDATE teams SET
          payment_status = 'Payment Approved',
          advance_paid_amount = ?,
          payment_note = ?,
          registration_status = 'Finalized',
          roster_locked = 1,
          finalized_at = ?,
          updated_at = ?
        WHERE id = ?`
      ).run(paidAmount, note, now, now, id);
      recordAudit(
        { sub: req.auth!.sub, code: req.auth!.code },
        'PAYMENT_APPROVED_AND_FINALIZED',
        `Verified Rs. ${paidAmount.toLocaleString()} advance payment and granted tournament entry`,
        id,
        row.team_code
      );
    } else if (action === 'reject') {
      db.prepare(
        `UPDATE teams SET payment_status = 'Payment Rejected', payment_note = ?, updated_at = ? WHERE id = ?`
      ).run(note || 'Receipt invalid or payment not received.', now, id);
      recordAudit(
        { sub: req.auth!.sub, code: req.auth!.code },
        'PAYMENT_REJECTED',
        `Rejected payment receipt${note ? `: ${note}` : ''}`,
        id,
        row.team_code
      );
    } else if (action === 'mark_remaining_paid') {
      db.prepare('UPDATE teams SET remaining_paid = 1, updated_at = ? WHERE id = ?').run(now, id);
      recordAudit(
        { sub: req.auth!.sub, code: req.auth!.code },
        'REMAINING_FEE_PAID',
        'Marked remaining tournament fee as fully paid',
        id,
        row.team_code
      );
    } else if (action === 'unmark_remaining_paid') {
      db.prepare('UPDATE teams SET remaining_paid = 0, updated_at = ? WHERE id = ?').run(now, id);
      recordAudit(
        { sub: req.auth!.sub, code: req.auth!.code },
        'REMAINING_FEE_UNPAID',
        'Reverted remaining fee status to unpaid',
        id,
        row.team_code
      );
    } else {
      res.status(400).json({ error: 'Invalid payment action.' });
      return;
    }

    const updated = db.prepare('SELECT * FROM teams WHERE id = ?').get(id) as unknown as TeamRow;
    broadcastUpdate('teams');
    res.json({ team: hydrateTeam(updated) });
  });

  app.post('/api/admin/teams', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const teamName = typeof req.body?.team_name === 'string' ? req.body.team_name.trim() : '';
    const captainName = typeof req.body?.captain_name === 'string' ? req.body.captain_name.trim() : '';
    const captainMobile = typeof req.body?.captain_mobile === 'string' ? req.body.captain_mobile.trim() : '';
    const viceCaptainName = typeof req.body?.vice_captain_name === 'string' ? req.body.vice_captain_name.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (teamName.length < 2 || teamName.length > 60) {
      res.status(400).json({ error: 'Team Name must be between 2 and 60 characters.' });
      return;
    }
    if (captainMobile && !/^0\d{9,12}$/.test(captainMobile.replace(/[\s-]/g, ''))) {
      res.status(400).json({ error: 'Captain mobile number must start with 0 (e.g. 0300-1234567).' });
      return;
    }
    if (password.length < 6 || password.length > 72) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    const normalized = normalizeName(teamName);
    const existing = db.prepare('SELECT id FROM teams WHERE normalized_name = ?').get(normalized) as
      | { id: number }
      | undefined;
    if (existing) {
      res.status(409).json({ error: 'A team with this name already exists.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const now = new Date().toISOString();
    const maxIdRow = db.prepare('SELECT COALESCE(MAX(id), 0) as max_id FROM teams').get() as { max_id: number };
    const teamCode = `DCC-${101 + maxIdRow.max_id}`;

    const result = db
      .prepare(
        `INSERT INTO teams (
          team_code, team_name, normalized_name, password_hash, salt,
          captain_name, captain_mobile, vice_captain_name, registration_status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        teamCode,
        teamName,
        normalized,
        hash,
        salt,
        captainName,
        captainMobile,
        viceCaptainName,
        captainName && viceCaptainName ? 'Approved' : 'Draft',
        now,
        now
      );

    const teamId = Number(result.lastInsertRowid);
    if (captainName) {
      db.prepare(
        `INSERT INTO players (team_id, sort_order, is_captain, is_vice_captain, full_name, role, photo_url, created_at, updated_at)
         VALUES (?, 1, 1, 0, ?, 'All-Rounder', '', ?, ?)`
      ).run(teamId, captainName, now, now);
    }
    if (viceCaptainName) {
      db.prepare(
        `INSERT INTO players (team_id, sort_order, is_captain, is_vice_captain, full_name, role, photo_url, created_at, updated_at)
         VALUES (?, 2, 0, 1, ?, 'Batsman', '', ?, ?)`
      ).run(teamId, viceCaptainName, now, now);
    }

    recordAudit(
      { sub: req.auth!.sub, code: req.auth!.code },
      'ADMIN_CREATED_TEAM',
      `Created team ${teamName} (${teamCode})`,
      teamId,
      teamCode
    );

    const row = db.prepare('SELECT * FROM teams WHERE id = ?').get(teamId) as unknown as TeamRow;
    broadcastUpdate('teams');
    res.status(201).json({ team: hydrateTeam(row) });
  });

  app.put('/api/admin/teams/:id/profile', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const id = Number.parseInt(String(req.params.id), 10);
    const row = db.prepare('SELECT * FROM teams WHERE id = ?').get(id) as unknown as TeamRow | undefined;
    if (!row) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }

    const teamName = typeof req.body?.team_name === 'string' ? req.body.team_name.trim() : row.team_name;
    const captainName = typeof req.body?.captain_name === 'string' ? req.body.captain_name.trim() : row.captain_name;
    const captainMobile =
      typeof req.body?.captain_mobile === 'string' ? req.body.captain_mobile.trim() : row.captain_mobile;
    const viceCaptainName =
      typeof req.body?.vice_captain_name === 'string' ? req.body.vice_captain_name.trim() : row.vice_captain_name;

    if (teamName.length < 2 || teamName.length > 60) {
      res.status(400).json({ error: 'Team Name must be 2–60 characters.' });
      return;
    }
    if (captainMobile && !/^0\d{9,12}$/.test(captainMobile.replace(/[\s-]/g, ''))) {
      res.status(400).json({ error: 'Captain mobile number must start with 0 (e.g. 0300-1234567).' });
      return;
    }

    const normalized = normalizeName(teamName);
    const dup = db
      .prepare('SELECT id FROM teams WHERE normalized_name = ? AND id != ?')
      .get(normalized, id) as { id: number } | undefined;
    if (dup) {
      res.status(409).json({ error: 'Another team already uses this Team Name.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      'UPDATE teams SET team_name = ?, normalized_name = ?, captain_name = ?, captain_mobile = ?, vice_captain_name = ?, updated_at = ? WHERE id = ?'
    ).run(teamName, normalized, captainName, captainMobile, viceCaptainName, now, id);

    recordAudit(
      { sub: req.auth!.sub, code: req.auth!.code },
      'ADMIN_EDITED_TEAM_PROFILE',
      `Updated profile for ${teamName} (Captain: ${captainName || '—'}, VC: ${viceCaptainName || '—'})`,
      id,
      row.team_code
    );

    const updated = db.prepare('SELECT * FROM teams WHERE id = ?').get(id) as unknown as TeamRow;
    broadcastUpdate('teams');
    res.json({ team: hydrateTeam(updated) });
  });

  app.put('/api/admin/teams/:id/password', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const id = Number.parseInt(String(req.params.id), 10);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 6 || password.length > 72) {
      res.status(400).json({ error: 'Team password must be at least 6 characters.' });
      return;
    }

    const row = db.prepare('SELECT * FROM teams WHERE id = ?').get(id) as unknown as TeamRow | undefined;
    if (!row) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const now = new Date().toISOString();
    db.prepare('UPDATE teams SET password_hash = ?, salt = ?, updated_at = ? WHERE id = ?').run(
      hash,
      salt,
      now,
      id
    );

    recordAudit(
      { sub: req.auth!.sub, code: req.auth!.code },
      'ADMIN_RESET_TEAM_PASSWORD',
      `Reset login password for ${row.team_name} (${row.team_code})`,
      id,
      row.team_code
    );
    res.json({ ok: true });
  });

  app.delete('/api/admin/teams/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const id = Number.parseInt(String(req.params.id), 10);
    const row = db.prepare('SELECT * FROM teams WHERE id = ?').get(id) as unknown as TeamRow | undefined;
    if (!row) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }
    db.prepare('DELETE FROM teams WHERE id = ?').run(id);
    recordAudit(
      { sub: req.auth!.sub, code: req.auth!.code },
      'TEAM_DELETED',
      `Removed team ${row.team_name} (${row.team_code})`,
      null,
      row.team_code
    );
    broadcastUpdate('teams');
    res.json({ ok: true });
  });

  // --- RESTRICTED A-LEVEL PLAYERS CRUD ---
  app.post('/api/admin/restricted-players', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const fullName = typeof req.body?.full_name === 'string' ? req.body.full_name.trim() : '';
    const reason = typeof req.body?.reason === 'string' && req.body.reason.trim() ? req.body.reason.trim() : 'A-Level Player';

    if (fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'Player name must be 2–80 characters.' });
      return;
    }
    const normalized = normalizeName(fullName);
    const existing = db.prepare('SELECT id FROM restricted_players WHERE normalized_name = ?').get(normalized) as
      | { id: number }
      | undefined;
    if (existing) {
      res.status(409).json({ error: 'This player is already on the restricted list.' });
      return;
    }

    const now = new Date().toISOString();
    const result = db
      .prepare('INSERT INTO restricted_players (full_name, normalized_name, reason, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run(fullName, normalized, reason, now, now);

    recordAudit(
      { sub: req.auth!.sub, code: req.auth!.code },
      'RESTRICTED_PLAYER_ADDED',
      `Added ${fullName} to A-Level restricted list`
    );
    broadcastUpdate('restricted');
    res.status(201).json({
      player: {
        id: Number(result.lastInsertRowid),
        full_name: fullName,
        reason,
        created_at: now,
        updated_at: now,
      },
    });
  });

  app.put('/api/admin/restricted-players/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const id = Number.parseInt(String(req.params.id), 10);
    const fullName = typeof req.body?.full_name === 'string' ? req.body.full_name.trim() : '';
    const reason = typeof req.body?.reason === 'string' && req.body.reason.trim() ? req.body.reason.trim() : 'A-Level Player';

    if (fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'Player name must be 2–80 characters.' });
      return;
    }
    const normalized = normalizeName(fullName);
    const dup = db
      .prepare('SELECT id FROM restricted_players WHERE normalized_name = ? AND id != ?')
      .get(normalized, id) as { id: number } | undefined;
    if (dup) {
      res.status(409).json({ error: 'Another restricted entry already uses that name.' });
      return;
    }

    const now = new Date().toISOString();
    const info = db
      .prepare('UPDATE restricted_players SET full_name = ?, normalized_name = ?, reason = ?, updated_at = ? WHERE id = ?')
      .run(fullName, normalized, reason, now, id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Restricted player entry not found.' });
      return;
    }

    recordAudit(
      { sub: req.auth!.sub, code: req.auth!.code },
      'RESTRICTED_PLAYER_UPDATED',
      `Updated A-Level restricted entry to ${fullName}`
    );
    broadcastUpdate('restricted');
    res.json({ ok: true });
  });

  app.delete('/api/admin/restricted-players/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const id = Number.parseInt(String(req.params.id), 10);
    const existing = db.prepare('SELECT full_name FROM restricted_players WHERE id = ?').get(id) as
      | { full_name: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Restricted player entry not found.' });
      return;
    }
    db.prepare('DELETE FROM restricted_players WHERE id = ?').run(id);
    recordAudit(
      { sub: req.auth!.sub, code: req.auth!.code },
      'RESTRICTED_PLAYER_REMOVED',
      `Removed ${existing.full_name} from A-Level restricted list`
    );
    broadcastUpdate('restricted');
    res.json({ ok: true });
  });

  // --- TOURNAMENT SETTINGS ---
  app.put('/api/admin/settings', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const totalFee = Number.parseInt(String(req.body?.total_fee ?? ''), 10);
    const advanceFee = Number.parseInt(String(req.body?.advance_fee ?? ''), 10);
    const accountTitle = typeof req.body?.account_title === 'string' ? req.body.account_title.trim() : '';
    const bankWallet = typeof req.body?.bank_wallet === 'string' ? req.body.bank_wallet.trim() : '';
    const accountNumber = typeof req.body?.account_number === 'string' ? req.body.account_number.trim() : '';
    const jazzcashNumber = typeof req.body?.jazzcash_number === 'string' ? req.body.jazzcash_number.trim() : '';
    const easypaisaNumber = typeof req.body?.easypaisa_number === 'string' ? req.body.easypaisa_number.trim() : '';
    const dueType = typeof req.body?.remaining_due_type === 'string' ? req.body.remaining_due_type : 'before_tournament';
    const dueValue = typeof req.body?.remaining_due_value === 'string' ? req.body.remaining_due_value.trim() : '';

    if (!Number.isFinite(totalFee) || totalFee < 0) {
      res.status(400).json({ error: 'Total fee must be a valid non-negative number.' });
      return;
    }
    if (!Number.isFinite(advanceFee) || advanceFee < 0 || advanceFee > totalFee) {
      res.status(400).json({ error: 'Advance fee must be between 0 and Total Fee.' });
      return;
    }
    if (!accountTitle) {
      res.status(400).json({ error: 'Account Title is required.' });
      return;
    }
    if (!['before_tournament', 'after_matches', 'specific_date'].includes(dueType)) {
      res.status(400).json({ error: 'Invalid remaining fee due rule.' });
      return;
    }

    const upsert = db.prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    );
    const entries: Array<[string, string]> = [
      ['total_fee', String(totalFee)],
      ['advance_fee', String(advanceFee)],
      ['account_title', accountTitle],
      ['bank_wallet', bankWallet || 'JazzCash / Easypaisa'],
      ['account_number', accountNumber],
      ['jazzcash_number', jazzcashNumber],
      ['easypaisa_number', easypaisaNumber],
      ['remaining_due_type', dueType],
      ['remaining_due_value', dueValue],
    ];
    for (const [k, v] of entries) {
      upsert.run(k, v);
    }

    recordAudit(
      { sub: req.auth!.sub, code: req.auth!.code },
      'SETTINGS_UPDATED',
      `Updated payment/fee settings (Total Rs. ${totalFee}, Advance Rs. ${advanceFee}, Title: ${accountTitle})`
    );
    broadcastUpdate('settings');
    res.json({ settings: getSettingsObject() });
  });

  // --- MULTIPLE ADMIN ACCOUNTS MANAGEMENT ---
  app.post('/api/admin/admins', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const adminCode = typeof req.body?.admin_code === 'string' ? req.body.admin_code.trim().toUpperCase() : '';
    const fullName = typeof req.body?.full_name === 'string' ? req.body.full_name.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = req.body?.role === 'Super Admin' ? 'Super Admin' : 'Admin';

    if (!/^[A-Z0-9_-]{3,24}$/.test(adminCode)) {
      res.status(400).json({ error: 'Admin ID must be 3–24 uppercase letters, numbers, underscores, or hyphens.' });
      return;
    }
    if (fullName.length < 2 || fullName.length > 60) {
      res.status(400).json({ error: 'Full Name must be 2–60 characters.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Admin password must be at least 6 characters.' });
      return;
    }

    const exists = db.prepare('SELECT id FROM admins WHERE UPPER(admin_code) = ?').get(adminCode) as
      | { id: number }
      | undefined;
    if (exists) {
      res.status(409).json({ error: 'An admin account with this ID already exists.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const now = new Date().toISOString();
    const result = db
      .prepare('INSERT INTO admins (admin_code, full_name, role, password_hash, salt, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(adminCode, fullName, role, hash, salt, now);

    recordAudit(
      { sub: req.auth!.sub, code: req.auth!.code },
      'ADMIN_CREATED',
      `Created authorized admin account ${adminCode} (${fullName})`
    );
    broadcastUpdate('admins');
    res.status(201).json({
      admin: {
        id: Number(result.lastInsertRowid),
        admin_code: adminCode,
        full_name: fullName,
        role,
        created_at: now,
      },
    });
  });

  app.put('/api/admin/admins/:id/password', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const id = Number.parseInt(String(req.params.id), 10);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const target = db.prepare('SELECT admin_code FROM admins WHERE id = ?').get(id) as
      | { admin_code: string }
      | undefined;
    if (!target) {
      res.status(404).json({ error: 'Admin account not found.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    db.prepare('UPDATE admins SET password_hash = ?, salt = ? WHERE id = ?').run(hash, salt, id);
    recordAudit(
      { sub: req.auth!.sub, code: req.auth!.code },
      'ADMIN_PASSWORD_RESET',
      `Updated password for admin ${target.admin_code}`
    );
    res.json({ ok: true });
  });

  app.delete('/api/admin/admins/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const id = Number.parseInt(String(req.params.id), 10);
    if (id === req.auth!.sub) {
      res.status(400).json({ error: 'You cannot delete the currently signed-in admin account.' });
      return;
    }
    const countRow = db.prepare('SELECT COUNT(*) as count FROM admins').get() as { count: number };
    if (countRow.count <= 1) {
      res.status(400).json({ error: 'At least one authorized admin account must remain.' });
      return;
    }
    const target = db.prepare('SELECT admin_code FROM admins WHERE id = ?').get(id) as
      | { admin_code: string }
      | undefined;
    if (!target) {
      res.status(404).json({ error: 'Admin account not found.' });
      return;
    }
    db.prepare('DELETE FROM admins WHERE id = ?').run(id);
    recordAudit(
      { sub: req.auth!.sub, code: req.auth!.code },
      'ADMIN_REMOVED',
      `Removed admin account ${target.admin_code}`
    );
    broadcastUpdate('admins');
    res.json({ ok: true });
  });

  // Vite integration in development, static dist serving in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DHARTI CRICKET CLUB server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
