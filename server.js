import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const UPLOAD_URL_RE = /^\/uploads\/[a-f0-9]{24}\.[a-z0-9]{2,5}$/;

// Any file can be uploaded. Media gets a real extension so browsers can play
// it; everything else is stored as .bin and served as a download, which keeps
// an uploaded .html or .svg from ever running on our origin.
const UPLOAD_EXTENSIONS = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/ogg': 'ogv',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
  'application/zip': 'zip',
  'application/x-zip-compressed': 'zip',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
};
const PORT = Number(process.env.PORT) || 3000;

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

/* ------------------------------------------------------------------ storage */

const emptyDb = {
  users: {},
  tokens: {},
  conversations: {},
  messages: [],
  reports: [],
  friendships: [],
  friendRequests: [],
  posts: [],
  emailAccounts: {},
  emailLinks: {},
  // Profile photos live in the cloud store next to the rest of the app data,
  // keyed by user id, so no extra Supabase column is needed.
  avatars: {},
};
let db = { ...emptyDb };
try {
  if (fs.existsSync(DB_FILE)) db = { ...emptyDb, ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) };
} catch {
  db = { ...emptyDb };
}

function normalizeDb() {
  for (const key of ['users', 'tokens', 'conversations', 'emailAccounts', 'emailLinks', 'avatars']) {
    if (!db[key] || typeof db[key] !== 'object') db[key] = {};
  }
  for (const key of ['messages', 'reports', 'friendships', 'friendRequests', 'posts']) {
    if (!Array.isArray(db[key])) db[key] = [];
  }
}
normalizeDb();

let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.writeFile(DB_FILE, JSON.stringify(db), () => {});
  }, 60);
  scheduleCloudSave();
}

// Render's web service has no persistent disk, so data/db.json is wiped on
// every deploy. Chats, posts and friendships are therefore mirrored to one
// jsonb row in Supabase and read back at boot, which is what keeps them alive
// across code changes.
const SUPA_STATE_ID = 'core';
// The store normally lives in one jsonb row. If that table was never created
// (an older schema.sql was run) the same JSON goes to a private Storage bucket
// instead, so posts, friends and chats still survive a deploy.
const SUPA_STATE_BUCKET = 'ntm-state';
const SUPA_STATE_OBJECT = 'state.json';
const SUPA_MEDIA_BUCKET = 'ntm-media';

const stateStatus = {
  mode: 'disk', // postgres | storage | disk
  ready: false,
  degraded: false,
  // True only once a cloud read succeeded. Until then nothing may be written:
  // a save that lands during boot (the SIGTERM handler of a new instance, for
  // example) would push this instance's empty disk copy over the real one.
  hydrated: false,
  // Supabase answered 400/404 for ntm_state, so the table really is missing
  // and Storage is the intended home rather than a blind fallback.
  tableMissing: false,
  loadedAt: null,
  lastSavedAt: null,
  loadError: '',
  lastError: '',
  storageError: '',
};

let cloudTimer = null;
let cloudSaving = false;
let cloudQueued = false;
let cloudRetryDelay = 0;
let stateBucketReady = false;
let mediaBucketReady = false;

function scheduleCloudSave(delay = 700) {
  if (!supabaseConfigured()) return;
  // Never write while we could not read: that is how an empty disk copy used
  // to overwrite the real cloud copy on boot.
  if (stateStatus.degraded) return;
  clearTimeout(cloudTimer);
  cloudTimer = setTimeout(() => { pushStateToSupabase(); }, delay);
}

/* ------------------------------------------------------ storage (S3) helper */

async function storageRequest(pathname, { method = 'GET', body, headers: extra = {} } = {}) {
  if (!supabaseConfigured()) return { ok: false, status: 0, text: 'not configured' };
  const headers = {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    ...extra,
  };
  try {
    const res = await fetch(`${SUPABASE_URL}/storage/v1/${pathname}`, { method, headers, body });
    const text = await res.text().catch(() => '');
    return { ok: res.ok, status: res.status, text };
  } catch (err) {
    return { ok: false, status: 0, text: String(err.message || err) };
  }
}

async function ensureBucket(name, isPublic) {
  if (name === SUPA_STATE_BUCKET && stateBucketReady) return true;
  if (name === SUPA_MEDIA_BUCKET && mediaBucketReady) return true;
  const created = await storageRequest('bucket', {
    method: 'POST',
    body: JSON.stringify({ id: name, name, public: isPublic }),
    headers: { 'Content-Type': 'application/json' },
  });
  // 400/409 means the bucket already exists, which is the normal case.
  const exists = created.ok || created.status === 400 || created.status === 409;
  const probe = exists ? null : await storageRequest(`object/${name}/${SUPA_STATE_OBJECT}`);
  const usable = exists || (probe && (probe.ok || probe.status === 404));
  if (usable) {
    if (name === SUPA_STATE_BUCKET) stateBucketReady = true;
    if (name === SUPA_MEDIA_BUCKET) mediaBucketReady = true;
    return true;
  }
  stateStatus.storageError = String(created.text || '').slice(0, 200);
  return false;
}

async function readStateFromStorage() {
  if (!(await ensureBucket(SUPA_STATE_BUCKET, false))) {
    return { ok: false, status: 0, detail: stateStatus.storageError || 'Supabase Storage is not reachable.' };
  }
  const res = await storageRequest(`object/${SUPA_STATE_BUCKET}/${SUPA_STATE_OBJECT}`);
  if (res.status === 404) return { ok: true, data: null };
  if (!res.ok) return { ok: false, status: res.status, detail: String(res.text).slice(0, 200) };
  try {
    return { ok: true, data: JSON.parse(res.text) };
  } catch {
    return { ok: false, status: res.status, detail: 'The saved store is not valid JSON.' };
  }
}

async function writeStateToStorage(snapshot) {
  if (!(await ensureBucket(SUPA_STATE_BUCKET, false))) {
    return { ok: false, status: 0, detail: stateStatus.storageError || 'Supabase Storage is not reachable.' };
  }
  const res = await storageRequest(`object/${SUPA_STATE_BUCKET}/${SUPA_STATE_OBJECT}`, {
    method: 'POST',
    body: JSON.stringify(snapshot),
    headers: { 'Content-Type': 'application/json', 'x-upsert': 'true' },
  });
  return { ok: res.ok, status: res.status, detail: res.ok ? '' : String(res.text).slice(0, 200) };
}

async function readStateFromPostgres() {
  const res = await supaRequest(`${SUPA_STATE}?select=data&id=eq.${q(SUPA_STATE_ID)}&limit=1`);
  if (!res.ok) return { ok: false, status: res.status, detail: res.detail };
  const row = Array.isArray(res.data) ? res.data[0] : null;
  return { ok: true, data: row && row.data && typeof row.data === 'object' ? row.data : null };
}

async function writeStateToPostgres(snapshot) {
  const res = await supaRequest(`${SUPA_STATE}?on_conflict=id`, {
    method: 'POST',
    body: [{ id: SUPA_STATE_ID, data: snapshot, updated_at: new Date().toISOString() }],
    prefer: 'resolution=merge-duplicates,return=minimal',
  });
  return { ok: res.ok, status: res.status, detail: res.ok ? '' : String(res.detail || '').slice(0, 200) };
}

async function pushStateToSupabase() {
  if (!supabaseConfigured() || stateStatus.degraded) return false;
  if (!stateStatus.hydrated) return false;
  if (cloudSaving) {
    cloudQueued = true;
    return false;
  }
  cloudSaving = true;
  let result = { ok: false, status: 0, detail: 'save did not run' };
  try {
    // Snapshot first: db keeps changing while the request is in flight.
    const snapshot = JSON.parse(JSON.stringify(db));
    result = stateStatus.mode === 'storage'
      ? await writeStateToStorage(snapshot)
      : await writeStateToPostgres(snapshot);

    // The ntm_state table may be missing (older schema). Keep saving to
    // Storage so posts and chats still survive the next deploy.
    if (!result.ok && stateStatus.mode === 'postgres' && [400, 404].includes(result.status)) {
      const fallback = await writeStateToStorage(snapshot);
      if (fallback.ok) {
        result = fallback;
        stateStatus.mode = 'storage';
        console.warn('ntm_state is missing — saving the store to Supabase Storage instead. Run supabase/schema.sql in the Supabase SQL editor to use Postgres.');
      }
    }

    if (result.ok) {
      stateStatus.lastSavedAt = Date.now();
      stateStatus.lastError = '';
      stateStatus.ready = true;
      cloudRetryDelay = 0;
    } else {
      stateStatus.lastError = result.detail || `save failed (${result.status || 'network error'})`;
      cloudRetryDelay = Math.min(cloudRetryDelay ? cloudRetryDelay * 2 : 2000, 60000);
      console.warn('Could not save the store to Supabase:', stateStatus.lastError, `— retrying in ${Math.round(cloudRetryDelay / 1000)}s`);
      scheduleCloudSave(cloudRetryDelay);
    }
  } catch (err) {
    stateStatus.lastError = String(err.message || err);
    console.warn('Could not save the store to Supabase', err.message);
  } finally {
    cloudSaving = false;
    if (cloudQueued) {
      cloudQueued = false;
      scheduleCloudSave(0);
    }
  }
  return result.ok;
}

// Render wipes uploads/ on every deploy, so each attachment is mirrored to a
// public Storage bucket and /uploads/:name redirects there when the disk copy
// is gone. That keeps old photos, videos and files opening after a release.
function uploadContentType(mime) {
  const safe = /^(image\/(png|jpeg|webp|gif|avif)|video\/(mp4|webm|quicktime|ogg)|audio\/(mpeg|mp4|wav|ogg)|application\/pdf|text\/plain)$/;
  return safe.test(mime) ? mime : 'application/octet-stream';
}

function mirrorUploadToStorage(name, mime, body) {
  if (!supabaseConfigured()) return;
  (async () => {
    try {
      if (!(await ensureBucket(SUPA_MEDIA_BUCKET, true))) return;
      const res = await storageRequest(`object/${SUPA_MEDIA_BUCKET}/${name}`, {
        method: 'POST',
        body,
        headers: { 'Content-Type': uploadContentType(mime), 'x-upsert': 'true' },
      });
      if (!res.ok) console.warn('Could not mirror upload to Supabase Storage', res.status, String(res.text).slice(0, 160));
    } catch (err) {
      console.warn('Could not mirror upload to Supabase Storage', err.message);
    }
  })();
}

function applyRemoteState(data) {
  db = { ...emptyDb, ...data };
  normalizeDb();
}

function storeSummary() {
  return `${Object.keys(db.users).length} users, ${db.messages.length} messages, ` +
    `${Object.keys(db.conversations).length} conversations, ${db.posts.length} posts, ` +
    `${db.friendships.length} friendships`;
}

async function loadStateFromCloud() {
  if (!supabaseConfigured()) {
    stateStatus.mode = 'disk';
    stateStatus.ready = false;
    stateStatus.loadError = 'Supabase is not configured on this server.';
    console.warn('Supabase is not configured — chats, posts and friends stay in data/db.json only and will be lost on the next deploy.');
    return;
  }

  // Read before writing. If every read fails we keep serving the local copy
  // but never overwrite the cloud copy with it.
  let pg = { ok: false, status: 0, detail: '' };
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, attempt * 700));
    pg = await readStateFromPostgres();
    if (pg.ok) break;
  }

  if (pg.ok) {
    stateStatus.mode = 'postgres';
    stateStatus.ready = true;
    stateStatus.degraded = false;
    stateStatus.hydrated = true;
    stateStatus.tableMissing = false;
    stateStatus.loadedAt = Date.now();
    stateStatus.loadError = '';
    stateStatus.lastError = '';
    if (pg.data) {
      applyRemoteState(pg.data);
      console.log(`Store loaded from Supabase Postgres: ${storeSummary()}`);
      return;
    }
    // No row yet. Storage may hold the store from a deploy made before the
    // table existed, so restore that before seeding from the local disk.
    const st = await readStateFromStorage();
    if (st.ok && st.data) {
      applyRemoteState(st.data);
      stateStatus.loadedAt = Date.now();
      console.log(`Store restored from Supabase Storage into Postgres: ${storeSummary()}`);
      await pushStateToSupabase();
      return;
    }
    console.log('Supabase store row is empty — starting from the local copy.');
    await pushStateToSupabase();
    return;
  }

  console.warn('Supabase table ntm_state is unavailable:', pg.detail || pg.status || 'unknown error');
  // 400/404 means the table was never created: Storage is then the real home.
  // Anything else (network blip, 5xx, a 401/403 key) means the row may still be
  // there and must not be replaced by an empty disk copy.
  const tableMissing = pg.status === 400 || pg.status === 404;
  stateStatus.tableMissing = tableMissing;

  let st = { ok: false, detail: '' };
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 700));
    st = await readStateFromStorage();
    if (st.ok) break;
  }
  if (st.ok) {
    stateStatus.mode = 'storage';
    stateStatus.hydrated = true;
    stateStatus.loadedAt = Date.now();
    stateStatus.loadError = '';
    stateStatus.lastError = '';
    if (st.data) {
      stateStatus.ready = true;
      stateStatus.degraded = false;
      applyRemoteState(st.data);
      console.log(`Store loaded from Supabase Storage: ${storeSummary()}`);
      return;
    }
    if (!tableMissing) {
      // The table could not be read *and* Storage is empty, so there is no
      // cloud copy to trust. Serving the empty local disk copy is fine, but
      // seeding the cloud with it could erase the row once Supabase recovers.
      stateStatus.mode = 'disk';
      stateStatus.ready = false;
      stateStatus.degraded = true;
      stateStatus.loadError = `Could not read ntm_state (${pg.detail || pg.status || 'unknown error'}) and Supabase Storage is empty, so nothing was written over the cloud copy.`;
      console.error('Not writing the empty local copy over the cloud store: ntm_state could not be read. Check SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY and the Supabase project status.');
      return;
    }
    stateStatus.ready = true;
    stateStatus.degraded = false;
    console.log('Supabase Storage is empty — starting from the local copy.');
    await pushStateToSupabase();
    return;
  }

  stateStatus.mode = 'disk';
  stateStatus.ready = false;
  stateStatus.degraded = true;
  stateStatus.loadError = `Cloud storage is not reachable (${pg.detail || st.detail || 'unknown error'}).`;
  console.error('Cloud storage is unavailable: posts, chats and friends made now will be lost on the next deploy. Run supabase/schema.sql in the Supabase SQL editor and check SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY.');
}

const id = (prefix) => prefix + crypto.randomBytes(9).toString('hex');

/* ---------------------------------------------------------------- accounts */
// Accounts live in Supabase (Postgres over its REST API). The in-memory maps
// stay the fast path for sockets; every write is mirrored to Supabase, and the
// maps are rebuilt from it at boot so logins survive restarts.

const SUPABASE_URL = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || '').trim();
const SUPA_USERS = 'ntm_users';
const SUPA_SESSIONS = 'ntm_sessions';
const SUPA_CODES = 'ntm_codes';
const SUPA_STATE = 'ntm_state';
const CODE_TTL_MS = 15 * 60 * 1000;
const CODE_MAX_ATTEMPTS = 6;
const AUTH_SECRET = String(process.env.AUTH_SECRET || '') || SUPABASE_KEY || 'ntm-dev-secret';

function supabaseConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

async function supaRequest(pathname, { method = 'GET', body, prefer } = {}) {
  if (!supabaseConfigured()) return { ok: false, status: 0, data: null, detail: 'Supabase is not configured.' };
  const headers = {
    apikey: SUPABASE_KEY,
    'Content-Type': 'application/json',
  };
  // Legacy service_role keys are JWTs and also go on Authorization. The newer
  // sb_secret_... keys are opaque and are only valid on the apikey header.
  if (SUPABASE_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SUPABASE_KEY}`;
  if (prefer) headers.Prefer = prefer;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${pathname}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    if (!res.ok) {
      console.warn('Supabase', method, pathname.split('?')[0], res.status, String(text).slice(0, 200));
      return { ok: false, status: res.status, data: null, detail: String(text).slice(0, 200) };
    }
    return { ok: true, status: res.status, data };
  } catch (err) {
    console.warn('Supabase request failed', err.message);
    return { ok: false, status: 0, data: null, detail: String(err.message || err).slice(0, 200) };
  }
}

async function supa(pathname, options) {
  const res = await supaRequest(pathname, options);
  return res.ok ? res.data : null;
}

// Which role the configured key carries. No secret is exposed: only the label
// (secret / publishable / the role inside a legacy JWT), which is what decides
// whether RLS lets the app through.
function supabaseKeyRole() {
  if (!SUPABASE_KEY) return 'missing';
  if (SUPABASE_KEY.startsWith('sb_secret_')) return 'secret';
  if (SUPABASE_KEY.startsWith('sb_publishable_')) return 'publishable';
  if (SUPABASE_KEY.startsWith('eyJ')) {
    try {
      const payload = JSON.parse(Buffer.from(SUPABASE_KEY.split('.')[1], 'base64url').toString('utf8'));
      return `jwt:${payload.role || 'unknown'}`;
    } catch { return 'jwt:unreadable'; }
  }
  return 'unknown';
}

const SUPABASE_KEY_ROLE = supabaseKeyRole();

// Lets /api/config say *why* Supabase is unusable instead of failing silently:
// a missing table, a rejected key and a wrong URL all look identical from the UI.
async function supaProbe() {
  if (!supabaseConfigured()) return { ok: false, reason: 'not configured' };
  const headers = { apikey: SUPABASE_KEY };
  if (SUPABASE_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SUPABASE_KEY}`;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${SUPA_USERS}?select=id&limit=1`, { headers });
    const text = await res.text().catch(() => '');
    if (res.ok) return { ok: true, status: res.status };
    let detail = '';
    try {
      const parsed = JSON.parse(text);
      detail = parsed.code || parsed.message || '';
    } catch { detail = text; }
    const report = { ok: false, status: res.status, detail: String(detail).slice(0, 140) };
    const all = `${report.detail} ${text}`;
    if (res.status === 403 && /42501|permission denied/i.test(all)) {
      report.hint = SUPABASE_KEY_ROLE === 'secret' || SUPABASE_KEY_ROLE === 'jwt:service_role'
        ? 'The key has the right role, so the tables are missing grants. Run the grant statements from supabase/schema.sql in the Supabase SQL editor.'
        : 'The Supabase key is not the service/secret key — copy the "secret" (service_role) key, not anon/publishable.';
    } else if (res.status === 401 || res.status === 403) {
      report.hint = 'Supabase rejected the key. Check SUPABASE_SERVICE_ROLE_KEY and that the latest deploy is live.';
    }
    return report;
  } catch (err) {
    return { ok: false, error: String(err.message || err).slice(0, 140) };
  }
}

const q = (value) => encodeURIComponent(String(value));

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  const [scheme, salt, hash] = String(stored || '').split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = crypto.scryptSync(String(password), salt, 64);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

function hashCode(email, code) {
  return crypto.createHash('sha256').update(`${email}:${code}:${AUTH_SECRET}`).digest('hex');
}

function findUserByEmail(email) {
  const wanted = String(email || '').toLowerCase();
  return Object.values(db.users).find((u) => String(u.email || '').toLowerCase() === wanted) || null;
}

function userRow(user) {
  return {
    id: user.id,
    name: user.nickname,
    email: user.email,
    age: user.age,
    about: user.about || '',
    hue: user.hue,
    password_hash: user.passwordHash,
    birthdate: user.birthdate || null,
    created_at: new Date(user.createdAt).toISOString(),
  };
}

function rowToUser(row) {
  return {
    id: row.id,
    nickname: row.name,
    email: row.email,
    age: Number(row.age) || 0,
    about: row.about || '',
    hue: Number(row.hue) || 260,
    passwordHash: row.password_hash,
    birthdate: row.birthdate,
    createdAt: row.created_at ? Date.parse(row.created_at) : Date.now(),
  };
}

async function loadAccounts() {
  if (!supabaseConfigured()) {
    console.warn('Supabase is not configured — accounts stay in data/db.json only.');
    return;
  }
  const users = await supa(`${SUPA_USERS}?select=*&limit=5000`);
  if (Array.isArray(users)) {
    for (const row of users) {
      const user = rowToUser(row);
      if (user.id) db.users[user.id] = user;
    }
  }
  const sessions = await supa(`${SUPA_SESSIONS}?select=token,user_id&limit=50000`);
  if (Array.isArray(sessions)) {
    for (const row of sessions) {
      if (row.token && db.users[row.user_id]) db.tokens[row.token] = row.user_id;
    }
  }
  persist();
  console.log(`Accounts loaded from Supabase: ${Array.isArray(users) ? users.length : 0} users`);
}

async function saveUser(user) {
  db.users[user.id] = user;
  persist();
  if (!supabaseConfigured()) return;
  await supa(`${SUPA_USERS}?on_conflict=id`, {
    method: 'POST',
    body: [userRow(user)],
    prefer: 'resolution=merge-duplicates,return=minimal',
  });
}

async function saveSessionRow(token, userId) {
  if (!supabaseConfigured()) return;
  await supa(`${SUPA_SESSIONS}?on_conflict=token`, {
    method: 'POST',
    body: [{ token, user_id: userId }],
    prefer: 'resolution=merge-duplicates,return=minimal',
  });
}

async function deleteSessionRow(token) {
  if (!token || !supabaseConfigured()) return;
  await supa(`${SUPA_SESSIONS}?token=eq.${q(token)}`, { method: 'DELETE' });
}

// A password change signs the account out everywhere else.
async function dropSessionsFor(userId) {
  if (!userId) return;
  for (const [token, id] of Object.entries(db.tokens)) {
    if (id === userId) delete db.tokens[token];
  }
  persist();
  if (supabaseConfigured()) {
    await supa(`${SUPA_SESSIONS}?user_id=eq.${q(userId)}`, { method: 'DELETE' });
  }
}

async function saveCode(row) {
  if (supabaseConfigured()) {
    await supa(`${SUPA_CODES}?on_conflict=email`, {
      method: 'POST',
      body: [row],
      prefer: 'resolution=merge-duplicates,return=minimal',
    });
    return;
  }
  db.signupCodes = db.signupCodes || {};
  db.signupCodes[row.email] = row;
  persist();
}

async function readCode(email) {
  if (supabaseConfigured()) {
    const rows = await supa(`${SUPA_CODES}?email=eq.${q(email)}&select=*&limit=1`);
    return Array.isArray(rows) && rows[0] ? rows[0] : null;
  }
  return (db.signupCodes && db.signupCodes[email]) || null;
}

async function updateCodeAttempts(row, attempts) {
  row.attempts = attempts;
  if (supabaseConfigured()) {
    await supa(`${SUPA_CODES}?email=eq.${q(row.email)}`, {
      method: 'PATCH',
      body: { attempts },
      prefer: 'return=minimal',
    });
    return;
  }
  db.signupCodes = db.signupCodes || {};
  db.signupCodes[row.email] = row;
  persist();
}

async function deleteCode(email) {
  if (supabaseConfigured()) {
    await supa(`${SUPA_CODES}?email=eq.${q(email)}`, { method: 'DELETE' });
    return;
  }
  if (db.signupCodes) delete db.signupCodes[email];
  persist();
}

function avatarFor(userId) {
  return (db.avatars && db.avatars[userId]) || '';
}

function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    nickname: u.nickname,
    about: u.about || '',
    age: u.age,
    hue: u.hue,
    avatar: avatarFor(u.id),
    joinedAt: u.createdAt,
    email: u.email || '',
  };
}

// What another signed-in user may see about someone: never the Gmail address.
function briefUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    nickname: u.nickname,
    about: u.about || '',
    age: u.age,
    hue: u.hue,
    avatar: avatarFor(u.id),
    joinedAt: u.createdAt,
  };
}

/* --------------------------------------------------------------------- age */

function ageFromBirthdate(value) {
  if (!value || typeof value !== 'string') return null;
  const d = new Date(value + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return null;
  const year = d.getUTCFullYear();
  if (year < 1900) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - year;
  const m = now.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age--;
  if (age < 0 || age > 120) return null;
  return age;
}

const RESEND_API_KEY = String(process.env.RESEND_API_KEY || '').trim();
const MAILJET_API_KEY = String(process.env.MAILJET_API_KEY || '').trim();
const MAILJET_SECRET_KEY = String(process.env.MAILJET_SECRET_KEY || '').trim();
const GOOGLE_CLIENT_ID = String(process.env.GOOGLE_CLIENT_ID || '').trim();
const GOOGLE_CLIENT_SECRET = String(process.env.GOOGLE_CLIENT_SECRET || '').trim();
const GOOGLE_REFRESH_TOKEN = String(process.env.GOOGLE_REFRESH_TOKEN || '').trim();
const EMAIL_FROM = String(process.env.EMAIL_FROM || 'Next To Meet <onboarding@resend.dev>').trim();
const emailHits = new Map();

// Gmail API through a Google Cloud console OAuth client wins, then Mailjet with a
// validated single sender, then Resend. Gmail and Mailjet both work on port 443,
// which Render's free plan allows (SMTP ports are blocked there).
const GMAIL_READY = Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET && GOOGLE_REFRESH_TOKEN);
const EMAIL_PROVIDER = GMAIL_READY
  ? 'gmail'
  : MAILJET_API_KEY && MAILJET_SECRET_KEY
    ? 'mailjet'
    : RESEND_API_KEY
      ? 'resend'
      : process.env.NODE_ENV !== 'production'
        ? 'console'
        : '';

function emailConfigured() {
  return Boolean(EMAIL_PROVIDER);
}

/* ----------------------------------------------------- email diagnostics */
// Sending is the one step that can fail without any trace in the UI: Gmail can
// reject the call, or accept it and bounce the message minutes later to the
// sender's inbox. Both are recorded here and reported from /api/config.

const emailLog = []; // newest last, last 20 attempts
let gmailScopeCache = '';

function maskEmail(value) {
  return String(value || '').replace(/^(.{1,3}).*(@.*)$/, '$1***$2');
}

function recordEmail({ to, ok, status = 0, id = '', error = '' }) {
  emailLog.push({
    at: Date.now(),
    to: maskEmail(to),
    ok: Boolean(ok),
    status,
    id: String(id || '').slice(0, 80),
    error: String(error || '').slice(0, 300),
  });
  if (emailLog.length > 20) emailLog.shift();
}

// Pull the plain-text body out of a Gmail message payload.
function messageText(payload) {
  if (!payload) return '';
  const chunks = [];
  const walk = (part) => {
    if (!part) return;
    if (part.body?.data && String(part.mimeType || '').startsWith('text/')) {
      try { chunks.push(Buffer.from(part.body.data, 'base64url').toString('utf8')); } catch { /* skip */ }
    }
    for (const child of part.parts || []) walk(child);
  };
  walk(payload);
  return chunks.join('\n');
}

function bounceReason(text, snippet) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const hit = lines.find((l) => /(5\.\d\.\d|550|551|552|553|554|does not exist|address not found|blocked|spam|quota)/i.test(l));
  return String(hit || snippet || 'no reason in the bounce').slice(0, 240);
}

let emailProbeCache = { at: 0, value: null };

async function emailProbe() {
  if (emailProbeCache.value && Date.now() - emailProbeCache.at < 60000) return emailProbeCache.value;
  const value = {
    provider: EMAIL_PROVIDER,
    from: EMAIL_FROM,
    token: GMAIL_READY ? 'not tried' : 'n/a',
    scopes: gmailScopeCache,
    sender: '',
    tokenError: '',
    bouncesReadable: false,
    bouncesError: '',
    bounces: [],
    recent: emailLog.slice(-10),
  };

  if (GMAIL_READY) {
    try {
      const token = await gmailAccessToken();
      value.token = 'ok';
      value.scopes = gmailScopeCache || value.scopes;
      const sender = await gmailSender(token);
      value.sender = sender.email;
      if (!looksLikeEmail(sender.email)) {
        value.tokenError = 'No usable From address: set EMAIL_FROM to "Name <address>" or give the token a gmail profile scope.';
      }

      // Bounces arrive as mail from mailer-daemon in the sending account's own
      // inbox, so they can only be read with a read scope on the token.
      const query = encodeURIComponent('from:mailer-daemon@googlemail.com newer_than:3d');
      const listRes = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=5&q=${query}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (listRes.ok) {
        const list = await listRes.json().catch(() => ({}));
        value.bouncesReadable = true;
        for (const msg of (list.messages || []).slice(0, 5)) {
          const one = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}?format=full`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!one.ok) continue;
          const data = await one.json().catch(() => ({}));
          const reason = bounceReason(messageText(data.payload), data.snippet || '');
          if (reason && !/no reason in the bounce/i.test(reason)) value.bounces.push({ id: msg.id, reason });
        }
      } else {
        value.bouncesError = `Could not read bounces: Gmail returned ${listRes.status}. The refresh token needs the gmail.readonly scope (re-run the OAuth Playground with gmail.send AND .../auth/gmail.readonly ticked).`;
      }
    } catch (err) {
      value.token = 'failed';
      value.tokenError = String(err.message || err).slice(0, 240);
    }
  }

  emailProbeCache = { at: Date.now(), value };
  return value;
}

function parseSender(value) {
  const m = String(value).match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1] || 'Next To Meet', email: m[2].trim() };
  return { name: 'Next To Meet', email: String(value).trim() };
}

function looksLikeEmail(value) {
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(String(value || '').trim());
}

// EMAIL_FROM should be "Name <address>". If it only holds a name, Gmail still needs
// a From address, so fall back to the account the refresh token belongs to.
let gmailSelfCache = '';

async function gmailSender(token) {
  const sender = parseSender(EMAIL_FROM);
  if (looksLikeEmail(sender.email)) return sender;
  if (!gmailSelfCache) {
    try {
      const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && looksLikeEmail(data.emailAddress)) gmailSelfCache = data.emailAddress;
    } catch { /* keep the configured value */ }
  }
  return { name: sender.name, email: gmailSelfCache || sender.email };
}

let gmailTokenCache = { token: '', expiresAt: 0 };

async function gmailAccessToken() {
  if (gmailTokenCache.token && gmailTokenCache.expiresAt > Date.now() + 30000) return gmailTokenCache.token;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
      refresh_token: GOOGLE_REFRESH_TOKEN,
      grant_type: 'refresh_token',
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || `Google token exchange failed (${res.status})`);
  }
  // A refresh response carries the scopes actually granted, which is how the
  // probe knows whether bounces (gmail.readonly) can be read at all.
  if (data.scope) gmailScopeCache = String(data.scope);
  gmailTokenCache = {
    token: data.access_token,
    expiresAt: Date.now() + (Number(data.expires_in) || 3500) * 1000,
  };
  return gmailTokenCache.token;
}

function gmailRaw({ to, subject, text, html, sender: chosen }) {
  const sender = chosen || parseSender(EMAIL_FROM);
  const boundary = `ntm-${crypto.randomBytes(10).toString('hex')}`;
  const wrap = (value) => Buffer.from(value).toString('base64').replace(/(.{76})/g, '$1\r\n');
  // Message-ID, Date and Reply-To make the code land in inboxes rather than
  // spam, which matters most for recipients other than the sending account.
  const domain = String(sender.email).split('@')[1] || 'gmail.com';
  const mime = [
    `From: ${sender.name} <${sender.email}>`,
    `To: ${to}`,
    `Subject: ${subject}`,
    `Message-ID: <${crypto.randomBytes(12).toString('hex')}@${domain}>`,
    `Date: ${new Date().toUTCString()}`,
    `Reply-To: ${sender.email}`,
    'Auto-Submitted: auto-generated',
    'X-Auto-Response-Suppress: All',
    'Content-Language: en',
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrap(text),
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrap(html),
    `--${boundary}--`,
    '',
  ].join('\r\n');
  return Buffer.from(mime).toString('base64url');
}

// Resolves to { ok } or { ok: false, status, error } so the auth routes can
// show the real reason instead of a generic "could not be sent".
async function sendWithGmail({ to, subject, html, text }) {
  let token;
  try {
    token = await gmailAccessToken();
  } catch (err) {
    return { ok: false, status: 0, error: `Google token exchange failed: ${String(err.message || err).slice(0, 200)}` };
  }
  const sender = await gmailSender(token);
  if (!looksLikeEmail(sender.email)) {
    return {
      ok: false,
      status: 0,
      error: 'No From address: EMAIL_FROM is not "Name <address>" and the token cannot read the Gmail profile. Set EMAIL_FROM on Render.',
    };
  }
  let res;
  try {
    res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw: gmailRaw({ to, subject, text, html, sender }) }),
    });
  } catch (err) {
    return { ok: false, status: 0, error: `Could not reach the Gmail API: ${String(err.message || err).slice(0, 200)}` };
  }
  const body = await res.text().catch(() => '');
  if (!res.ok) {
    let reason = body;
    try {
      const parsed = JSON.parse(body);
      reason = parsed.error?.message || parsed.error || body;
    } catch { /* plain text body */ }
    const error = `Gmail ${res.status}: ${String(reason || '').slice(0, 240)}`;
    if (res.status === 401 || res.status === 403) {
      console.warn('Gmail rejected the send — check the OAuth client, the gmail.send scope and that the refresh token is current:', error);
    } else {
      console.warn('Gmail send failed', error);
    }
    return { ok: false, status: res.status, error };
  }
  // An id here only means Gmail accepted the message; a later bounce is not
  // visible from the send response, so the probe reads the sender's inbox.
  let messageId = '';
  try { messageId = JSON.parse(body)?.id || ''; } catch { /* not JSON */ }
  console.log('Gmail accepted', maskEmail(to), messageId ? `id=${messageId}` : '');
  return { ok: true, status: res.status, id: messageId };
}

async function sendWithMailjet({ to, subject, html, text }) {
  const sender = parseSender(EMAIL_FROM);
  const auth = Buffer.from(`${MAILJET_API_KEY}:${MAILJET_SECRET_KEY}`).toString('base64');
  const res = await fetch('https://api.mailjet.com/v3.1/send', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      Messages: [{
        From: { Email: sender.email, Name: sender.name },
        To: [{ Email: to }],
        Subject: subject,
        TextPart: text,
        HTMLPart: html,
      }],
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    const error = `Mailjet ${res.status}: ${detail.slice(0, 240)}`;
    if (res.status === 401) {
      console.warn('Mailjet auth failed — check MAILJET_API_KEY and MAILJET_SECRET_KEY');
    } else if (res.status === 400) {
      console.warn('Mailjet rejected the message — EMAIL_FROM must be a sender address validated in Mailjet:', detail.slice(0, 300));
    } else {
      console.warn('Mailjet send failed', res.status, detail.slice(0, 300));
    }
    return { ok: false, status: res.status, error };
  }
  return { ok: true, status: res.status };
}

function normalizeEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  if (email.length < 5 || email.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return null;
  return email;
}

function emailRateLimited(email) {
  const now = Date.now();
  const hits = (emailHits.get(email) || []).filter((t) => now - t < 15 * 60 * 1000);
  hits.push(now);
  emailHits.set(email, hits);
  return hits.length > 5;
}

function mailEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// The code mail is deliberately small and plain. A branded, image-free block
// from an unknown personal Gmail reads like a phishing page to spam filters, so
// the message now looks like ordinary one-to-one mail.
function codeEmail({ to, name, code, purpose = 'signup' }) {
  const reset = purpose === 'reset';
  const subject = reset ? `${code} is your Next To Meet password reset code` : `${code} is your Next To Meet code`;
  const action = reset
    ? 'Enter it in the app together with a new password.'
    : 'Enter it in the app to finish creating your account.';
  const ignore = reset
    ? 'If you did not ask for a password reset, ignore this email — your password stays the same.'
    : 'If you did not sign up, ignore this email.';
  const why = reset
    ? 'You are receiving this because someone asked to reset the Next To Meet password for this address.'
    : 'You are receiving this because someone signed up to Next To Meet with this address.';
  const text = [
    `Hi ${name},`,
    '',
    reset ? `Your Next To Meet password reset code is ${code}` : `Your Next To Meet confirmation code is ${code}`,
    '',
    `${action} The code expires in 15 minutes.`,
    ignore,
    '',
    why,
  ].join('\n');
  const html = `
    <div style="font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#1d1d1f;padding:8px">
      <p style="margin:0 0 16px">Hi ${mailEscape(name)},</p>
      <p style="margin:0 0 16px">${reset ? 'Use this code to set a new password for your Next To Meet account:' : 'Here is your Next To Meet confirmation code:'}</p>
      <p style="margin:0 0 16px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:26px;letter-spacing:8px;font-weight:600">${code}</p>
      <p style="margin:0 0 16px">${action} The code expires in 15 minutes. ${ignore}</p>
      <p style="margin:24px 0 0;font-size:12px;color:#6e6e73">${why}</p>
    </div>`;
  return { to, subject, text, html };
}

async function sendMail({ to, subject, text, html }) {
  let result;
  try {
    if (EMAIL_PROVIDER === 'console') {
      // Local development only: no mail provider configured, print instead.
      console.log(`[dev email] to ${maskEmail(to)}\n${text}\n`);
      result = { ok: true, status: 0 };
    } else if (EMAIL_PROVIDER === 'gmail') {
      result = await sendWithGmail({ to, subject, text, html });
    } else if (EMAIL_PROVIDER === 'mailjet') {
      result = await sendWithMailjet({ to, subject, text, html });
    } else if (RESEND_API_KEY) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from: EMAIL_FROM, to: [to], subject, html, text }),
      });
      if (res.ok) {
        result = { ok: true, status: res.status };
      } else {
        const detail = await res.text().catch(() => '');
        console.warn('Resend send failed', res.status, detail.slice(0, 300));
        result = { ok: false, status: res.status, error: `Resend ${res.status}: ${detail.slice(0, 240)}` };
      }
    } else {
      result = { ok: false, status: 0, error: 'No email provider is configured on the server.' };
    }
  } catch (err) {
    console.warn('Email send error', err.message);
    result = { ok: false, status: 0, error: String(err.message || err).slice(0, 240) };
  }
  recordEmail({ to, ok: result.ok, status: result.status, id: result.id, error: result.error });
  return result;
}

async function newSessionFor(user) {
  const token = crypto.randomBytes(24).toString('hex');
  db.tokens[token] = user.id;
  persist();
  await saveSessionRow(token, user.id);
  return token;
}

const REPORT_REASONS = new Set([
  'nudity',
  'harassment',
  'underage',
  'spam',
  'violence',
  'impersonation',
  'other',
]);

/* -------------------------------------------------------------------- http */

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 1e6 });

app.use(express.json({ limit: '64kb' }));
app.use(express.static(PUBLIC_DIR));
app.use('/uploads', express.static(UPLOAD_DIR, {
  maxAge: '7d',
  setHeaders(res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
  },
}));
// A file uploaded before this instance started is not on the disk anymore
// (Render replaces it on every deploy), so serve the Storage mirror instead.
app.get('/uploads/:name', (req, res) => {
  const name = String(req.params.name || '');
  if (!/^[a-f0-9]{24}\.[a-z0-9]{2,5}$/.test(name) || !supabaseConfigured()) {
    return res.status(404).end();
  }
  res.redirect(302, `${SUPABASE_URL}/storage/v1/object/public/${SUPA_MEDIA_BUCKET}/${name}`);
});

function userFromRequest(req) {
  const raw = String(req.get('authorization') || '');
  const token = raw.startsWith('Bearer ') ? raw.slice(7) : '';
  const userId = db.tokens[token];
  return userId ? db.users[userId] || null : null;
}

function authError(res, status, message, extra = {}) {
  return res.status(status).json({ error: message, ...extra });
}

function passwordProblem(password, confirm) {
  if (typeof password !== 'string' || password.length < 8) return 'Use a password with at least 8 characters.';
  if (password.length > 200) return 'That password is too long.';
  if (password !== confirm) return 'The two passwords do not match.';
  return '';
}

app.post('/api/auth/signup', async (req, res) => {
  const name = String(req.body?.name || '').trim().replace(/\s+/g, ' ');
  const email = normalizeEmail(req.body?.email);
  const birthdate = String(req.body?.birthdate || '');
  const age = ageFromBirthdate(birthdate);
  const password = String(req.body?.password || '');
  const confirm = String(req.body?.confirmPassword || '');
  const agree = req.body?.agree === true;

  if (name.length < 2 || name.length > 24) return authError(res, 400, 'Pick a name with 2–24 characters.');
  if (!email) return authError(res, 400, 'Enter a valid Gmail address.');
  if (age === null) return authError(res, 400, 'Add your birthday to continue.');
  if (age < 18) return authError(res, 403, 'Next To Meet is for adults 18 and over.', { blocked: true });
  const pwProblem = passwordProblem(password, confirm);
  if (pwProblem) return authError(res, 400, pwProblem);
  if (!agree) return authError(res, 400, 'Agree to the community rules to create an account.');
  if (findUserByEmail(email)) return authError(res, 409, 'That Gmail already has an account — log in instead.');
  if (!emailConfigured()) return authError(res, 503, 'Sign-up email is not set up on this server yet.');
  if (emailRateLimited(email)) return authError(res, 429, 'Too many codes requested — try again in 15 minutes.');

  const code = String(crypto.randomInt(100000, 1000000));
  await saveCode({
    email,
    code_hash: hashCode(email, code),
    name,
    birthdate,
    age,
    password_hash: hashPassword(password),
    attempts: 0,
    expires_at: new Date(Date.now() + CODE_TTL_MS).toISOString(),
  });

  if (supabaseConfigured()) {
    const stored = await readCode(email);
    if (!stored) return authError(res, 502, 'Sign-up storage is not reachable — try again in a minute.');
  }

  const sent = await sendMail(codeEmail({ to: email, name, code }));
  if (!sent.ok) {
    await deleteCode(email);
    // The provider's own words, so a rejected send is not a mystery.
    return authError(res, 502, 'The code email could not be sent — try again.', {
      detail: sent.error || '',
      emailStatus: sent.status || 0,
    });
  }

  const payload = { pending: true, email };
  if (process.env.NODE_ENV !== 'production') payload.devCode = code;
  res.json(payload);
});

// A second code for the same sign-up, for when the first email never arrives.
const resendAt = new Map();

app.post('/api/auth/resend', async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!email) return authError(res, 400, 'Enter the Gmail you signed up with.');
  const wait = 45000 - (Date.now() - (resendAt.get(email) || 0));
  if (wait > 0) return authError(res, 429, `Wait ${Math.ceil(wait / 1000)}s before asking for another code.`);
  const row = await readCode(email);
  if (!row) return authError(res, 400, 'That sign-up expired — start again with this Gmail.');
  if (!emailConfigured()) return authError(res, 503, 'Sign-up email is not set up on this server yet.');
  if (emailRateLimited(email)) return authError(res, 429, 'Too many codes requested — try again in 15 minutes.');

  const code = String(crypto.randomInt(100000, 1000000));
  await saveCode({
    ...row,
    code_hash: hashCode(email, code),
    attempts: 0,
    expires_at: new Date(Date.now() + CODE_TTL_MS).toISOString(),
  });
  const stored = await readCode(email);
  if (!stored) return authError(res, 502, 'Sign-up storage is not reachable — try again in a minute.');

  const sent = await sendMail(codeEmail({ to: email, name: row.name, code }));
  if (!sent.ok) {
    return authError(res, 502, 'The code email could not be sent — try again.', {
      detail: sent.error || '',
      emailStatus: sent.status || 0,
    });
  }
  resendAt.set(email, Date.now());

  const payload = { pending: true, email };
  if (process.env.NODE_ENV !== 'production') payload.devCode = code;
  res.json(payload);
});

app.post('/api/auth/verify', async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const code = String(req.body?.code || '').replace(/\D/g, '');
  if (!email) return authError(res, 400, 'Enter the Gmail you signed up with.');
  if (code.length !== 6) return authError(res, 400, 'Enter the 6-digit code from the email.');

  const row = await readCode(email);
  if (!row) return authError(res, 400, 'That code expired — start sign-up again.');
  if (Date.parse(row.expires_at || '') < Date.now()) {
    await deleteCode(email);
    return authError(res, 400, 'That code expired — start sign-up again.');
  }
  if (Number(row.attempts) >= CODE_MAX_ATTEMPTS) {
    await deleteCode(email);
    return authError(res, 429, 'Too many wrong codes — start sign-up again.');
  }
  if (row.code_hash !== hashCode(email, code)) {
    await updateCodeAttempts(row, Number(row.attempts || 0) + 1);
    return authError(res, 400, 'That code is not right — check the email again.');
  }
  // A password-reset row has no password hash; it cannot create an account.
  if (!row.password_hash) {
    await deleteCode(email);
    return authError(res, 400, 'That code was for a password reset — use Forgot password.');
  }
  if (findUserByEmail(email)) {
    await deleteCode(email);
    return authError(res, 409, 'That Gmail already has an account — log in instead.');
  }

  const user = {
    id: id('u_'),
    nickname: row.name,
    email,
    age: Number(row.age) || 0,
    about: '',
    hue: crypto.randomInt(0, 360),
    passwordHash: row.password_hash,
    birthdate: row.birthdate,
    createdAt: Date.now(),
  };
  await saveUser(user);
  await deleteCode(email);
  const token = await newSessionFor(user);
  res.json({ token, user: publicUser(user) });
});

// A reset code reuses the same codes store as sign-up: the row simply has an
// empty password_hash, which is what marks it as a reset instead of a sign-up.
app.post('/api/auth/forgot', async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!email) return authError(res, 400, 'Enter the Gmail on your account.');
  // The reply is identical whether or not the address has an account, so this
  // route cannot be used to find out who is registered.
  const reply = { pending: true, email };
  const user = findUserByEmail(email);
  if (!user || !emailConfigured()) return res.json(reply);

  const key = `reset:${email}`;
  const wait = 45000 - (Date.now() - (resendAt.get(key) || 0));
  if (wait > 0) return authError(res, 429, `Wait ${Math.ceil(wait / 1000)}s before asking for another code.`);
  if (emailRateLimited(email)) return authError(res, 429, 'Too many codes requested — try again in 15 minutes.');

  const code = String(crypto.randomInt(100000, 1000000));
  await saveCode({
    email,
    code_hash: hashCode(email, code),
    name: user.nickname,
    birthdate: user.birthdate || '',
    age: Number(user.age) || 0,
    password_hash: '',
    attempts: 0,
    expires_at: new Date(Date.now() + CODE_TTL_MS).toISOString(),
  });
  if (supabaseConfigured() && !(await readCode(email))) {
    return authError(res, 502, 'Sign-up storage is not reachable — try again in a minute.');
  }

  const sent = await sendMail(codeEmail({ to: email, name: user.nickname, code, purpose: 'reset' }));
  if (!sent.ok) {
    await deleteCode(email);
    return authError(res, 502, 'The code email could not be sent — try again.', {
      detail: sent.error || '',
      emailStatus: sent.status || 0,
    });
  }
  resendAt.set(key, Date.now());
  if (process.env.NODE_ENV !== 'production') reply.devCode = code;
  res.json(reply);
});

app.post('/api/auth/reset', async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const code = String(req.body?.code || '').replace(/\D/g, '');
  const password = String(req.body?.password || '');
  const confirm = String(req.body?.confirmPassword || '');
  if (!email) return authError(res, 400, 'Enter the Gmail on your account.');
  if (code.length !== 6) return authError(res, 400, 'Enter the 6-digit code from the email.');
  const pwProblem = passwordProblem(password, confirm);
  if (pwProblem) return authError(res, 400, pwProblem);

  const row = await readCode(email);
  if (!row) return authError(res, 400, 'That code expired — ask for a new one.');
  if (Date.parse(row.expires_at || '') < Date.now()) {
    await deleteCode(email);
    return authError(res, 400, 'That code expired — ask for a new one.');
  }
  if (Number(row.attempts) >= CODE_MAX_ATTEMPTS) {
    await deleteCode(email);
    return authError(res, 429, 'Too many wrong codes — ask for a new one.');
  }
  if (row.code_hash !== hashCode(email, code)) {
    await updateCodeAttempts(row, Number(row.attempts || 0) + 1);
    return authError(res, 400, 'That code is not right — check the email again.');
  }
  if (row.password_hash) {
    // A sign-up row carries the pending password hash; a reset row has none.
    await deleteCode(email);
    return authError(res, 400, 'That code is for sign-up, not a password reset.');
  }

  const user = findUserByEmail(email);
  await deleteCode(email);
  if (!user) return authError(res, 404, 'That account no longer exists.');

  user.passwordHash = hashPassword(password);
  await saveUser(user);
  await dropSessionsFor(user.id);
  const token = await newSessionFor(user);
  res.json({ token, user: publicUser(user) });
});

app.post('/api/auth/login', async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const password = String(req.body?.password || '');
  if (!email || !password) return authError(res, 400, 'Enter your Gmail and password.');
  const user = findUserByEmail(email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return authError(res, 401, 'That Gmail or password is not right.');
  }
  const token = await newSessionFor(user);
  res.json({ token, user: publicUser(user) });
});

app.post('/api/auth/logout', async (req, res) => {
  const raw = String(req.get('authorization') || '');
  const token = raw.startsWith('Bearer ') ? raw.slice(7) : '';
  if (token && db.tokens[token]) {
    delete db.tokens[token];
    persist();
  }
  await deleteSessionRow(token);
  res.json({ ok: true });
});

app.get('/api/auth/me', (req, res) => {
  const user = userFromRequest(req);
  if (!user) return authError(res, 401, 'Not signed in.');
  res.json({ user: publicUser(user) });
});

app.patch('/api/profile', async (req, res) => {
  const user = userFromRequest(req);
  if (!user) return res.status(401).json({ error: 'Not signed in.' });
  const nickname = String(req.body?.nickname ?? user.nickname).trim().replace(/\s+/g, ' ');
  const about = String(req.body?.about ?? user.about).trim().slice(0, 160);
  if (nickname.length < 2 || nickname.length > 24) {
    return res.status(400).json({ error: 'Nickname must be 2–24 characters.' });
  }
  let avatar = avatarFor(user.id);
  if (typeof req.body?.avatar === 'string') {
    avatar = req.body.avatar.trim();
    // Only files this server uploaded, or an empty value to go back to initials.
    if (avatar && !/^\/uploads\/[a-f0-9]{24}\.[a-z0-9]{2,5}$/.test(avatar)) {
      return res.status(400).json({ error: 'That photo link is not valid.' });
    }
  }
  user.nickname = nickname;
  user.about = about;
  if (avatar) db.avatars[user.id] = avatar;
  else delete db.avatars[user.id];
  await saveUser(user);
  res.json({ user: publicUser(user) });
});

app.post('/api/upload', express.raw({ type: () => true, limit: '30mb' }), (req, res) => {
  const user = userFromRequest(req);
  if (!user) return res.status(401).json({ error: 'Not signed in.' });

  const mime = String(req.get('x-file-type') || '').toLowerCase().split(';')[0].trim() || 'application/octet-stream';
  const ext = UPLOAD_EXTENSIONS[mime] || 'bin';

  const body = req.body;
  if (!Buffer.isBuffer(body) || body.length === 0) {
    return res.status(400).json({ error: 'The file is empty.' });
  }

  let original = 'file.' + ext;
  try {
    original = decodeURIComponent(String(req.get('x-file-name') || ''));
  } catch { /* keep the fallback */ }
  original = original.replace(/[\\/\u0000-\u001f]/g, '').trim().slice(0, 120) || 'file.' + ext;

  const name = `${crypto.randomBytes(12).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), body);
  mirrorUploadToStorage(name, mime, body);
  res.json({ url: `/uploads/${name}`, mime, name: original, size: body.length });
});

/* ------------------------------------------------------------ people & feed */

app.get('/api/users/:id', (req, res) => {
  const me = userFromRequest(req);
  if (!me) return authError(res, 401, 'Not signed in.');
  const user = db.users[req.params.id];
  if (!user) return authError(res, 404, 'That account is not available.');

  const myFriends = friendIdsFor(me.id);
  const incoming = db.friendRequests.find(
    (r) => r.status === 'pending' && r.from === user.id && r.to === me.id
  );
  const sent = db.friendRequests.find(
    (r) => r.status === 'pending' && r.from === me.id && r.to === user.id
  );
  const direct = Object.values(db.conversations).find(
    (c) => (c.kind || 'direct') === 'direct' && c.members.includes(me.id) && c.members.includes(user.id)
  );

  res.json({
    profile: {
      ...briefUser(user),
      friend: myFriends.includes(user.id),
      incomingRequestId: incoming ? incoming.id : null,
      requested: Boolean(sent),
      friendCount: friendIdsFor(user.id).length,
      postCount: db.posts.filter((p) => p.authorId === user.id && canSeePost(p, me.id)).length,
      conversationId: direct ? direct.id : null,
    },
  });
});

function postAuthor(authorId) {
  return briefUser(db.users[authorId]) || { id: authorId, nickname: 'Former member', hue: 260, age: 0 };
}

const POST_VISIBILITIES = new Set(['public', 'friends', 'private']);

function normalizeVisibility(value) {
  return POST_VISIBILITIES.has(value) ? value : 'public';
}

function postVisibility(post) {
  return normalizeVisibility(post.visibility);
}

function canSeePost(post, viewerId) {
  const visibility = postVisibility(post);
  if (visibility === 'public') return true;
  if (!viewerId) return false;
  if (post.authorId === viewerId) return true;
  if (visibility === 'friends') return friendIdsFor(viewerId).includes(post.authorId);
  return false;
}

function serializePost(post, meId) {
  const likes = Array.isArray(post.likes) ? post.likes : [];
  return {
    id: post.id,
    text: post.text,
    at: post.at,
    author: postAuthor(post.authorId),
    media: post.media?.url
      ? {
        url: post.media.url,
        mime: String(post.media.mime || ''),
        name: String(post.media.name || ''),
        size: Number(post.media.size) || 0,
      }
      : null,
    visibility: postVisibility(post),
    likeCount: likes.length,
    likedByMe: Boolean(meId && likes.includes(meId)),
    mine: post.authorId === meId,
    comments: (post.comments || []).map((c) => ({
      id: c.id,
      text: c.text,
      at: c.at,
      author: postAuthor(c.authorId),
    })),
  };
}

app.get('/api/posts', (req, res) => {
  const me = userFromRequest(req);
  if (!me) return authError(res, 401, 'Not signed in.');
  const posts = [...db.posts]
    .filter((p) => canSeePost(p, me.id))
    .sort((a, b) => b.at - a.at)
    .slice(0, 60)
    .map((p) => serializePost(p, me.id));
  res.json({ posts });
});

app.post('/api/posts', (req, res) => {
  const me = userFromRequest(req);
  if (!me) return authError(res, 401, 'Not signed in.');
  const text = String(req.body?.text || '').trim().slice(0, 1000);
  const visibility = normalizeVisibility(req.body?.visibility);

  let media = null;
  const raw = req.body?.media;
  if (raw && raw.url) {
    const url = String(raw.url);
    if (!UPLOAD_URL_RE.test(url)) return authError(res, 400, 'That attachment could not be posted.');
    media = {
      url,
      mime: String(raw.mime || '').slice(0, 120),
      name: String(raw.name || '').slice(0, 120),
      size: Number(raw.size) || 0,
    };
  }
  if (text.length < 1 && !media) {
    return authError(res, 400, 'Write something or attach a photo, video or file before posting.');
  }

  const post = {
    id: id('p_'),
    authorId: me.id,
    text,
    media,
    visibility,
    likes: [],
    comments: [],
    at: Date.now(),
  };
  db.posts.push(post);
  if (db.posts.length > 3000) db.posts = db.posts.slice(-2000);
  persist();
  res.json({ post: serializePost(post, me.id) });
});

app.post('/api/posts/:id/like', (req, res) => {
  const me = userFromRequest(req);
  if (!me) return authError(res, 401, 'Not signed in.');
  const post = db.posts.find((p) => p.id === req.params.id);
  if (!post || !canSeePost(post, me.id)) return authError(res, 404, 'That post is no longer available.');
  post.likes = Array.isArray(post.likes) ? post.likes : [];
  const index = post.likes.indexOf(me.id);
  if (index >= 0) post.likes.splice(index, 1);
  else post.likes.push(me.id);
  persist();
  res.json({ post: serializePost(post, me.id) });
});

app.post('/api/posts/:id/comments', (req, res) => {
  const me = userFromRequest(req);
  if (!me) return authError(res, 401, 'Not signed in.');
  const post = db.posts.find((p) => p.id === req.params.id);
  if (!post || !canSeePost(post, me.id)) return authError(res, 404, 'That post is no longer available.');
  const text = String(req.body?.text || '').trim().slice(0, 500);
  if (!text) return authError(res, 400, 'Write a comment first.');
  post.comments = Array.isArray(post.comments) ? post.comments : [];
  post.comments.push({ id: id('cm_'), authorId: me.id, text, at: Date.now() });
  if (post.comments.length > 500) post.comments = post.comments.slice(-300);
  persist();
  res.json({ post: serializePost(post, me.id) });
});

// One shape for the persistence status, so the Settings row can poll it.
function stateSnapshot() {
  return {
    mode: stateStatus.mode,
    ready: stateStatus.ready,
    degraded: stateStatus.degraded,
    loadedAt: stateStatus.loadedAt,
    lastSavedAt: stateStatus.lastSavedAt,
    loadError: stateStatus.loadError,
    lastError: stateStatus.lastError,
    hint: stateStatus.ready
      ? ''
      : supabaseConfigured()
        ? 'Run supabase/schema.sql in the Supabase SQL editor, then restart the app.'
        : 'Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to this service on Render, then restart it.',
  };
}

// Cheap on purpose: the client reads it every few seconds while the app is open.
app.get('/api/state-status', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ state: stateSnapshot() });
});

app.get('/api/config', async (_req, res) => {
  // Token state, the From address actually used, the last sends and any bounce
  // notifications found in the sending inbox.
  const probe = await emailProbe();
  res.json({
    emailReady: emailConfigured(),
    emailProvider: EMAIL_PROVIDER,
    emailFrom: probe.sender || parseSender(EMAIL_FROM).email || '',
    emailProbe: probe,
    supabase: supabaseConfigured(),
    supabaseKeyRole: SUPABASE_KEY_ROLE,
    supabaseProbe: await supaProbe(),
    state: stateSnapshot(),
  });
});

app.get('/api/health', (_req, res) => res.json({ ok: true, users: Object.keys(db.users).length }));

/* ------------------------------------------------------------------ realtime */

const online = new Map(); // userId -> socketId
const queue = []; // { userId, socketId }
const rooms = new Map(); // roomId -> { id, members: [a, b], startedAt }
const userRoom = new Map(); // userId -> roomId
const lastPartner = new Map(); // userId -> userId
const calls = new Map(); // callId -> { id, from, to, video, state, startedAt }

const socketOf = (userId) => online.get(userId) || null;

function conversationFor(a, b) {
  const found = Object.values(db.conversations).find(
    (c) => (c.kind || 'direct') === 'direct' && c.members.includes(a) && c.members.includes(b)
  );
  if (found) return found;
  const conv = { id: id('c_'), kind: 'direct', members: [a, b], createdAt: Date.now(), updatedAt: Date.now() };
  db.conversations[conv.id] = conv;
  persist();
  return conv;
}

function dmPreview(message) {
  if (!message) return '';
  if (message.deleted) return 'Message deleted';
  if (message.kind === 'image') return 'Photo';
  if (message.kind === 'video') return 'Video';
  return String(message.text || '').slice(0, 140);
}

function serializeConversation(conv, meId) {
  const group = conv.kind === 'group';
  const otherId = group ? null : conv.members.find((m) => m !== meId);
  const messages = db.messages.filter(
    (m) => m.conversationId === conv.id && !(m.hiddenFor || []).includes(meId)
  );
  const last = messages[messages.length - 1] || null;
  if (group) {
    return {
      id: conv.id,
      group: true,
      name: conv.name || 'Group',
      owner: conv.owner === meId,
      members: conv.members.map((memberId) => briefUser(db.users[memberId])).filter(Boolean),
      partner: {
        id: conv.id,
        nickname: conv.name || 'Group',
        hue: Number(conv.hue) || 300,
        age: '',
        group: true,
      },
      online: conv.members.some((m) => m !== meId && online.has(m)),
      last,
      updatedAt: conv.updatedAt,
    };
  }
  return {
    id: conv.id,
    partner: publicUser(db.users[otherId]),
    online: online.has(otherId),
    last,
    updatedAt: conv.updatedAt,
  };
}

function conversationsFor(userId) {
  return Object.values(db.conversations)
    .filter((c) => c.members.includes(userId))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((c) => serializeConversation(c, userId))
    .filter((c) => c.partner);
}

function friendIdsFor(userId) {
  return db.friendships
    .filter((f) => f.members.includes(userId))
    .map((f) => f.members.find((m) => m !== userId))
    .filter(Boolean);
}

function friendStateFor(userId) {
  const friendRequests = db.friendRequests
    .filter((r) => r.to === userId && r.status === 'pending')
    .map((r) => ({ id: r.id, at: r.at, from: publicUser(db.users[r.from]) }))
    .filter((r) => r.from);
  const friendSent = db.friendRequests
    .filter((r) => r.from === userId && r.status === 'pending')
    .map((r) => r.to);
  const friendIds = friendIdsFor(userId);
  return {
    friends: friendIds,
    friendsDetail: friendIds.map((memberId) => briefUser(db.users[memberId])).filter(Boolean),
    friendRequests,
    friendSent,
  };
}

function removeFromQueue(userId) {
  for (let i = queue.length - 1; i >= 0; i--) {
    if (queue[i].userId === userId) queue.splice(i, 1);
  }
}

function enqueue(userId) {
  removeFromQueue(userId);
  const socketId = socketOf(userId);
  if (!socketId) return;
  queue.push({ userId, socketId });
  tryMatch();
}

function tryMatch() {
  for (let i = queue.length - 1; i >= 0; i--) {
    const q = queue[i];
    if (!online.has(q.userId) || userRoom.has(q.userId)) queue.splice(i, 1);
  }
  if (queue.length < 2) return;

  const pairFor = (strict) => {
    for (let i = 0; i < queue.length; i++) {
      for (let j = i + 1; j < queue.length; j++) {
        const a = queue[i];
        const b = queue[j];
        if (a.userId === b.userId) continue;
        if (strict && lastPartner.get(a.userId) === b.userId) continue;
        return [i, j];
      }
    }
    return null;
  };

  let pair = pairFor(true) || pairFor(false);
  while (pair) {
    const [i, j] = pair;
    const a = queue[i];
    const b = queue[j];
    queue.splice(j, 1);
    queue.splice(i, 1);
    createRoom(a.userId, b.userId);
    pair = queue.length >= 2 ? pairFor(true) || pairFor(false) : null;
  }
}

function createRoom(userA, userB) {
  const roomId = id('r_');
  rooms.set(roomId, { id: roomId, members: [userA, userB], startedAt: Date.now() });
  userRoom.set(userA, roomId);
  userRoom.set(userB, roomId);
  lastPartner.set(userA, userB);
  lastPartner.set(userB, userA);

  const initiator = crypto.randomInt(0, 2) === 0 ? userA : userB;
  for (const [me, other] of [[userA, userB], [userB, userA]]) {
    io.to('u:' + me).emit('match:found', {
      roomId,
      partner: publicUser(db.users[other]),
      initiator: initiator === me,
    });
  }
}

function endRoom(roomId, reasonByUser) {
  const room = rooms.get(roomId);
  if (!room) return null;
  rooms.delete(roomId);
  for (const member of room.members) {
    if (userRoom.get(member) === roomId) userRoom.delete(member);
  }
  return room;
}

function closeCallsFor(userId) {
  for (const call of [...calls.values()]) {
    if (call.from !== userId && call.to !== userId) continue;
    calls.delete(call.id);
    for (const uid of [call.from, call.to]) {
      if (uid !== userId) io.to('u:' + uid).emit('call:ended', { callId: call.id, reason: 'partner-left' });
    }
  }
}

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  const userId = db.tokens[token];
  const user = userId ? db.users[userId] : null;
  if (!user) return next(new Error('unauthorized'));
  socket.data.userId = user.id;
  next();
});

io.on('connection', (socket) => {
  const userId = socket.data.userId;
  const user = db.users[userId];
  if (!user) return socket.disconnect(true);

  online.set(userId, socket.id);
  socket.join('u:' + userId);

  socket.emit('session:ready', {
    user: publicUser(user),
    conversations: conversationsFor(userId),
    ...friendStateFor(userId),
  });
  socket.broadcast.emit('presence', { userId, online: true });

  const ack = (cb, payload) => {
    if (typeof cb === 'function') cb(payload);
  };

  /* -------------------------------------------------------------- matching */

  socket.on('queue:join', () => {
    if (userRoom.has(userId)) return;
    const position = queue.filter((q) => q.userId !== userId).length + 1;
    socket.emit('queue:searching', { position });
    enqueue(userId);
  });

  socket.on('queue:leave', () => {
    removeFromQueue(userId);
    socket.emit('queue:left');
  });

  const leaveCurrentRoom = (reason, requeue) => {
    const roomId = userRoom.get(userId);
    if (!roomId) return;
    const room = endRoom(roomId);
    if (!room) return;
    const partnerId = room.members.find((m) => m !== userId);
    removeFromQueue(partnerId);
    io.to('u:' + userId).emit('room:ended', { roomId, reason });
    if (partnerId) {
      io.to('u:' + partnerId).emit('room:ended', {
        roomId,
        reason: requeue ? 'partner-next' : 'partner-left',
      });
      if (requeue) {
        io.to('u:' + partnerId).emit('queue:searching', { position: 1 });
        enqueue(partnerId);
      } else {
        io.to('u:' + partnerId).emit('queue:left');
      }
    }
    if (requeue) {
      socket.emit('queue:searching', { position: 1 });
      enqueue(userId);
    }
  };

  socket.on('room:next', () => leaveCurrentRoom('next', true));
  socket.on('room:leave', () => leaveCurrentRoom('stopped', false));

  // Text chat inside a live match. Nothing is stored: it only exists while the
  // two people are in the same room.
  socket.on('room:message', ({ roomId, text } = {}, cb) => {
    const room = rooms.get(roomId);
    if (!room || !room.members.includes(userId) || userRoom.get(userId) !== roomId) {
      return ack(cb, { error: 'You are not in that call any more.' });
    }
    const body = String(text || '').trim().slice(0, 500);
    if (!body) return ack(cb, { error: 'Message is empty.' });
    const target = room.members.find((m) => m !== userId);
    if (target) {
      io.to('u:' + target).emit('room:message', { roomId, from: publicUser(user), text: body, at: Date.now() });
    }
    ack(cb, { ok: true });
  });

  socket.on('rtc:signal', ({ roomId, callId, data } = {}) => {
    if (!data) return;
    if (roomId) {
      const room = rooms.get(roomId);
      if (!room || !room.members.includes(userId)) return;
      if (userRoom.get(userId) !== roomId) return;
      const target = room.members.find((m) => m !== userId);
      if (target) io.to('u:' + target).emit('rtc:signal', { roomId, data });
      return;
    }
    if (callId) {
      const call = calls.get(callId);
      if (!call || (call.from !== userId && call.to !== userId)) return;
      const target = call.from === userId ? call.to : call.from;
      io.to('u:' + target).emit('rtc:signal', { callId, data });
    }
  });

  /* ------------------------------------------------------------------ chat */

  socket.on('chat:add', ({ targetId } = {}, cb) => {
    const target = db.users[targetId];
    if (!target || targetId === userId) return ack(cb, { error: 'That account is not available.' });
    const existing = Object.values(db.conversations).find(
      (c) => (c.kind || 'direct') === 'direct' && c.members.includes(userId) && c.members.includes(targetId)
    );
    if (!existing && !friendIdsFor(userId).includes(targetId)) {
      return ack(cb, { error: `Send ${target.nickname} a friend request first — a chat opens once they accept.` });
    }
    const conv = existing || conversationFor(userId, targetId);
    ack(cb, { conversation: serializeConversation(conv, userId) });
    io.to('u:' + targetId).emit('conversation:new', serializeConversation(conv, targetId));
    socket.emit('conversation:new', serializeConversation(conv, userId));
  });

  socket.on('dm:history', ({ conversationId } = {}, cb) => {
    const conv = db.conversations[conversationId];
    if (!conv || !conv.members.includes(userId)) return ack(cb, { error: 'Chat not found.' });
    ack(cb, {
      messages: db.messages
        .filter((m) => m.conversationId === conversationId && !(m.hiddenFor || []).includes(userId))
        .slice(-200),
    });
  });

  socket.on('dm:send', ({ conversationId, kind, text, url, mime, replyToId } = {}, cb) => {
    const conv = db.conversations[conversationId];
    if (!conv || !conv.members.includes(userId)) return ack(cb, { error: 'Chat not found.' });

    let message;
    if (kind === 'text') {
      const body = String(text || '').trim().slice(0, 2000);
      if (!body) return ack(cb, { error: 'Message is empty.' });
      message = { kind: 'text', text: body };
    } else if (kind === 'image' || kind === 'video') {
      const safeUrl = String(url || '');
      if (!/^\/uploads\/[a-f0-9]{24}\.(png|jpg|webp|gif|mp4|webm|mov|ogv)$/.test(safeUrl)) {
        return ack(cb, { error: 'That file could not be sent.' });
      }
      if (kind === 'image' && !String(mime || '').startsWith('image/')) {
        return ack(cb, { error: 'That file is not an image.' });
      }
      if (kind === 'video' && !String(mime || '').startsWith('video/')) {
        return ack(cb, { error: 'That file is not a video.' });
      }
      message = { kind, url: safeUrl, mime: String(mime || ''), text: '' };
    } else if (kind === 'call') {
      message = { kind: 'call', text: String(text || 'Voice call').slice(0, 80) };
    } else {
      return ack(cb, { error: 'Unsupported message type.' });
    }

    const quoted = replyToId
      ? db.messages.find((m) => m.id === replyToId && m.conversationId === conversationId)
      : null;
    const record = {
      id: id('m_'),
      conversationId,
      from: userId,
      ...message,
      ...(quoted
        ? {
            reply: {
              id: quoted.id,
              from: quoted.from,
              name: db.users[quoted.from]?.nickname || '',
              kind: quoted.deleted ? 'deleted' : quoted.kind,
              text: dmPreview(quoted),
            },
          }
        : {}),
      at: Date.now(),
    };
    db.messages.push(record);
    if (db.messages.length > 8000) db.messages = db.messages.slice(-6000);
    conv.updatedAt = Date.now();
    persist();

    for (const memberId of conv.members) {
      if (memberId === userId) socket.emit('dm:new', { message: record, conversationId });
      else io.to('u:' + memberId).emit('dm:new', { message: record, conversationId });
    }
    ack(cb, { message: record });
  });

  const dmMessage = (conversationId, messageId, userId) => {
    const conv = db.conversations[conversationId];
    if (!conv || !conv.members.includes(userId)) return null;
    const message = db.messages.find((m) => m.id === messageId && m.conversationId === conversationId);
    return message ? { conv, message } : null;
  };

  const emitDmUpdate = (conv, message) => {
    for (const memberId of conv.members) {
      io.to('u:' + memberId).emit('dm:update', { message, conversationId: conv.id });
    }
  };

  const retouchConversation = (conv) => {
    const visible = db.messages.filter((m) => m.conversationId === conv.id);
    conv.updatedAt = visible[visible.length - 1]?.at || conv.updatedAt;
  };

  socket.on('dm:edit', ({ conversationId, messageId, text } = {}, cb) => {
    const found = dmMessage(conversationId, messageId, userId);
    if (!found) return ack(cb, { error: 'That message is no longer available.' });
    const { conv, message } = found;
    if (message.from !== userId) return ack(cb, { error: 'You can only edit your own messages.' });
    if (message.deleted) return ack(cb, { error: 'That message was deleted.' });
    if (message.kind !== 'text') return ack(cb, { error: 'Only text messages can be edited.' });
    const body = String(text || '').trim().slice(0, 2000);
    if (!body) return ack(cb, { error: 'Message is empty.' });
    message.text = body;
    message.editedAt = Date.now();
    persist();
    emitDmUpdate(conv, message);
    ack(cb, { message });
  });

  socket.on('dm:delete', ({ conversationId, messageId, scope } = {}, cb) => {
    const found = dmMessage(conversationId, messageId, userId);
    if (!found) return ack(cb, { error: 'That message is no longer available.' });
    const { conv, message } = found;

    if (scope === 'me') {
      message.hiddenFor = message.hiddenFor || [];
      if (!message.hiddenFor.includes(userId)) message.hiddenFor.push(userId);
      persist();
      socket.emit('dm:removed', { conversationId, messageId });
      return ack(cb, { ok: true });
    }

    if (message.from !== userId) return ack(cb, { error: 'You can only delete your own messages for everyone.' });
    if (!message.deleted) {
      message.deleted = true;
      message.deletedAt = Date.now();
      message.text = '';
      message.url = null;
      message.mime = '';
      delete message.reply;
      persist();
      retouchConversation(conv);
      emitDmUpdate(conv, message);
    }
    ack(cb, { ok: true });
  });

  socket.on('dm:forward', ({ conversationId, messageId } = {}, cb) => {
    const target = db.conversations[conversationId];
    if (!target || !target.members.includes(userId)) return ack(cb, { error: 'Chat not found.' });
    const source = db.messages.find((m) => m.id === messageId);
    if (!source || source.deleted) return ack(cb, { error: 'That message is no longer available.' });
    const sourceConv = db.conversations[source.conversationId];
    if (!sourceConv || !sourceConv.members.includes(userId)) return ack(cb, { error: 'Chat not found.' });
    if (!['text', 'image', 'video'].includes(source.kind)) {
      return ack(cb, { error: 'That message cannot be forwarded.' });
    }

    const record = {
      id: id('m_'),
      conversationId,
      from: userId,
      kind: source.kind,
      text: String(source.text || '').slice(0, 2000),
      url: source.url || null,
      mime: source.mime || '',
      forwarded: true,
      at: Date.now(),
    };
    db.messages.push(record);
    target.updatedAt = record.at;
    persist();

    for (const memberId of target.members) {
      if (memberId === userId) socket.emit('dm:new', { message: record, conversationId });
      else io.to('u:' + memberId).emit('dm:new', { message: record, conversationId });
    }
    ack(cb, { message: record });
  });

  socket.on('dm:typing', ({ conversationId } = {}) => {
    const conv = db.conversations[conversationId];
    if (!conv || !conv.members.includes(userId)) return;
    for (const memberId of conv.members) {
      if (memberId !== userId) {
        io.to('u:' + memberId).emit('dm:typing', { conversationId, userId, name: user.nickname });
      }
    }
  });

  socket.on('group:create', ({ name, memberIds } = {}, cb) => {
    const title = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    if (title.length < 2) return ack(cb, { error: 'Give the group a name (2–40 characters).' });
    const friends = friendIdsFor(userId);
    const picked = [...new Set((Array.isArray(memberIds) ? memberIds : []).filter((memberId) => friends.includes(memberId)))];
    if (!picked.length) return ack(cb, { error: 'Pick at least one friend for the group.' });
    if (picked.length > 20) return ack(cb, { error: 'A group can have up to 20 friends.' });

    const conv = {
      id: id('c_'),
      kind: 'group',
      name: title,
      owner: userId,
      members: [userId, ...picked],
      hue: crypto.randomInt(0, 360),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    db.conversations[conv.id] = conv;
    persist();
    for (const memberId of conv.members) {
      io.to('u:' + memberId).emit('conversation:new', serializeConversation(conv, memberId));
    }
    ack(cb, { conversation: serializeConversation(conv, userId) });
  });

  /* --------------------------------------------------------------- friends */

  socket.on('friend:search', ({ q } = {}, cb) => {
    const term = String(q || '').trim().toLowerCase();
    if (term.length < 2) return ack(cb, { users: [] });
    const friends = new Set(friendIdsFor(userId));
    const incoming = new Set(
      db.friendRequests.filter((r) => r.to === userId && r.status === 'pending').map((r) => r.from)
    );
    const sent = new Set(
      db.friendRequests.filter((r) => r.from === userId && r.status === 'pending').map((r) => r.to)
    );
    const users = Object.values(db.users)
      .filter((u) => u.id !== userId && String(u.nickname || '').toLowerCase().includes(term))
      .slice(0, 20)
      .map((u) => ({
        ...briefUser(u),
        friend: friends.has(u.id),
        incoming: incoming.has(u.id),
        requested: sent.has(u.id),
      }));
    ack(cb, { users });
  });

  socket.on('friend:request', ({ targetId } = {}, cb) => {
    const target = db.users[targetId];
    if (!target || targetId === userId) return ack(cb, { error: 'That account is not available.' });
    if (friendIdsFor(userId).includes(targetId)) {
      return ack(cb, { error: `You are already friends with ${target.nickname}.` });
    }
    const existing = db.friendRequests.find(
      (r) => r.status === 'pending' && (
        (r.from === userId && r.to === targetId) || (r.from === targetId && r.to === userId)
      )
    );
    if (existing) {
      return ack(cb, {
        error: existing.from === userId
          ? 'Request already sent.'
          : `${target.nickname} already sent you a request — open your requests.`,
      });
    }
    const request = { id: id('fr_'), from: userId, to: targetId, status: 'pending', at: Date.now() };
    db.friendRequests.push(request);
    if (db.friendRequests.length > 4000) db.friendRequests = db.friendRequests.slice(-3000);
    persist();
    io.to('u:' + targetId).emit('friend:incoming', {
      request: { id: request.id, at: request.at, from: publicUser(user) },
    });
    ack(cb, { ok: true, requestId: request.id });
  });

  socket.on('friend:respond', ({ requestId, accept } = {}, cb) => {
    const request = db.friendRequests.find((r) => r.id === requestId);
    if (!request || request.to !== userId || request.status !== 'pending') {
      return ack(cb, { error: 'That request is no longer available.' });
    }
    request.status = accept ? 'accepted' : 'declined';
    request.respondedAt = Date.now();
    if (accept && !friendIdsFor(request.from).includes(request.to)) {
      db.friendships.push({ id: id('f_'), members: [request.from, request.to], createdAt: Date.now() });
    }
    persist();
    for (const uid of [request.from, request.to]) {
      io.to('u:' + uid).emit('friend:resolved', {
        requestId: request.id,
        status: request.status,
        from: request.from,
        to: request.to,
        partner: publicUser(db.users[uid === request.from ? request.to : request.from]),
      });
      io.to('u:' + uid).emit('friends:list', {
        friends: friendIdsFor(uid).map((memberId) => briefUser(db.users[memberId])).filter(Boolean),
      });
    }
    ack(cb, { ok: true });
  });

  /* ------------------------------------------------------------------ call */

  socket.on('call:invite', ({ toUserId, video } = {}, cb) => {
    if (toUserId === userId) return ack(cb, { error: 'You cannot call yourself.' });
    const target = db.users[toUserId];
    if (!target) return ack(cb, { error: 'That account is not available.' });
    if (!online.has(toUserId)) return ack(cb, { error: `${target.nickname} is offline right now.` });

    for (const call of calls.values()) {
      if (call.state !== 'ended' && (call.from === userId || call.to === userId)) {
        return ack(cb, { error: 'You are already on a call.' });
      }
    }

    const callId = id('call_');
    calls.set(callId, {
      id: callId,
      from: userId,
      to: toUserId,
      video: Boolean(video),
      state: 'ringing',
      startedAt: Date.now(),
    });
    io.to('u:' + toUserId).emit('call:incoming', {
      callId,
      from: publicUser(user),
      video: Boolean(video),
    });
    ack(cb, { callId });
  });

  socket.on('call:accept', ({ callId } = {}, cb) => {
    const call = calls.get(callId);
    if (!call || call.to !== userId) return ack(cb, { error: 'This call is no longer available.' });
    call.state = 'active';
    call.startedAt = Date.now();
    for (const uid of [call.from, call.to]) {
      io.to('u:' + uid).emit('call:accepted', {
        callId,
        offerer: call.from,
        video: call.video,
        partner: publicUser(db.users[uid === call.from ? call.to : call.from]),
      });
    }
    ack(cb, { ok: true });
  });

  socket.on('call:decline', ({ callId } = {}) => {
    const call = calls.get(callId);
    if (!call || (call.from !== userId && call.to !== userId)) return;
    calls.delete(callId);
    for (const uid of [call.from, call.to]) {
      io.to('u:' + uid).emit('call:ended', {
        callId,
        reason: uid === call.from ? 'declined' : 'cancelled',
      });
    }
  });

  socket.on('call:end', ({ callId } = {}) => {
    const call = calls.get(callId);
    if (!call || (call.from !== userId && call.to !== userId)) return;
    calls.delete(callId);
    for (const uid of [call.from, call.to]) {
      io.to('u:' + uid).emit('call:ended', { callId, reason: 'ended' });
    }
  });

  /* ---------------------------------------------------------------- report */

  socket.on('report:create', ({ targetId, reason, details } = {}, cb) => {
    const target = db.users[targetId];
    if (!target || targetId === userId) return ack(cb, { error: 'That account is not available.' });
    if (!REPORT_REASONS.has(reason)) return ack(cb, { error: 'Choose a reason for the report.' });

    const report = {
      id: id('rep_'),
      reporterId: userId,
      targetId,
      reason,
      details: String(details || '').trim().slice(0, 500),
      at: Date.now(),
    };
    db.reports.push(report);
    persist();
    ack(cb, { ok: true, reportId: report.id });
  });

  /* ------------------------------------------------------------ disconnect */

  socket.on('disconnect', () => {
    if (online.get(userId) === socket.id) online.delete(userId);
    removeFromQueue(userId);
    const roomId = userRoom.get(userId);
    if (roomId) {
      const room = endRoom(roomId);
      if (room) {
        const partnerId = room.members.find((m) => m !== userId);
        if (partnerId) {
          io.to('u:' + partnerId).emit('room:ended', { roomId, reason: 'partner-left' });
          io.to('u:' + partnerId).emit('queue:left');
        }
      }
    }
    closeCallsFor(userId);
    socket.broadcast.emit('presence', { userId, online: online.has(userId) });
  });
});

// Render sends SIGTERM before replacing an instance: save one last time so the
// last few seconds of chat are not lost in the deploy.
let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  clearTimeout(saveTimer);
  try { fs.writeFileSync(DB_FILE, JSON.stringify(db)); } catch { /* disk may be gone */ }
  clearTimeout(cloudTimer);
  // A save may already be in flight. pushStateToSupabase() only queues while
  // one is running, and process.exit() right after would drop the last few
  // seconds of chat, so wait for it before the final flush.
  for (let i = 0; i < 40 && cloudSaving; i++) await new Promise((resolve) => setTimeout(resolve, 100));
  await pushStateToSupabase();
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

await loadStateFromCloud();
await loadAccounts();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Next To Meet listening on http://0.0.0.0:${PORT}`);
});
