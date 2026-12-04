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
  googleAccounts: {},
};
let db = { ...emptyDb };
try {
  if (fs.existsSync(DB_FILE)) db = { ...emptyDb, ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) };
} catch {
  db = { ...emptyDb };
}
for (const key of ['users', 'tokens', 'conversations', 'googleAccounts']) {
  if (!db[key] || typeof db[key] !== 'object') db[key] = {};
}
for (const key of ['messages', 'reports', 'friendships', 'friendRequests']) {
  if (!Array.isArray(db[key])) db[key] = [];
}

let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.writeFile(DB_FILE, JSON.stringify(db), () => {});
  }, 60);
}

const id = (prefix) => prefix + crypto.randomBytes(9).toString('hex');

function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    nickname: u.nickname,
    about: u.about || '',
    age: u.age,
    hue: u.hue,
    joinedAt: u.createdAt,
    google: u.google
      ? { email: u.google.email || '', name: u.google.name || '', picture: u.google.picture || '' }
      : null,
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

const GOOGLE_CLIENT_ID = String(process.env.GOOGLE_CLIENT_ID || '').trim();

async function verifyGoogleCredential(credential) {
  if (!GOOGLE_CLIENT_ID) return { error: 'Google sign-in is not set up on this server yet.' };
  if (!credential || typeof credential !== 'string') return { error: 'Google did not return a sign-in token.' };
  try {
    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    if (!res.ok) return { error: 'Google could not verify that account.' };
    const info = await res.json();
    if (info.aud !== GOOGLE_CLIENT_ID) return { error: 'Google sign-in is misconfigured.' };
    if (info.exp && Number(info.exp) * 1000 < Date.now()) return { error: 'That Google sign-in expired — please try again.' };
    if (!info.sub) return { error: 'Google did not return an account id.' };
    return {
      profile: {
        sub: String(info.sub),
        email: String(info.email || ''),
        name: String(info.name || ''),
        given: String(info.given_name || ''),
        picture: String(info.picture || ''),
      },
    };
  } catch {
    return { error: 'Could not reach Google to verify the sign-in.' };
  }
}

function googleNickname(profile, preferred) {
  const nick = String(preferred || '').trim().replace(/\s+/g, ' ');
  if (nick.length >= 2 && nick.length <= 24) return nick;
  const base = String(profile.given || profile.name || 'Guest').trim().split(/\s+/)[0] || 'Guest';
  return base.slice(0, 24);
}

function newSessionFor(user) {
  const token = crypto.randomBytes(24).toString('hex');
  db.tokens[token] = user.id;
  persist();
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

function userFromRequest(req) {
  const raw = String(req.get('authorization') || '');
  const token = raw.startsWith('Bearer ') ? raw.slice(7) : '';
  const userId = db.tokens[token];
  return userId ? db.users[userId] || null : null;
}

app.post('/api/session', (req, res) => {
  const nickname = String(req.body?.nickname || '').trim().replace(/\s+/g, ' ');
  const age = ageFromBirthdate(req.body?.birthdate);

  if (age === null) {
    return res.status(400).json({ error: 'Enter your birthday to continue.' });
  }
  if (age < 18) {
    return res.status(403).json({
      error: 'Next To Meet is for adults 18 and over.',
      blocked: true,
    });
  }
  if (nickname.length < 2 || nickname.length > 24) {
    return res.status(400).json({ error: 'Nickname must be 2–24 characters.' });
  }

  const user = {
    id: id('u_'),
    nickname,
    about: '',
    age,
    hue: crypto.randomInt(0, 360),
    createdAt: Date.now(),
  };
  db.users[user.id] = user;
  const token = newSessionFor(user);

  res.json({ token, user: publicUser(user) });
});

app.post('/api/session/google', async (req, res) => {
  const check = await verifyGoogleCredential(req.body?.credential);
  if (check.error) return res.status(400).json({ error: check.error });
  const { profile } = check;

  const age = ageFromBirthdate(req.body?.birthdate);
  if (age === null) return res.status(400).json({ error: 'Enter your birthday before continuing with Google.' });
  if (age < 18) {
    return res.status(403).json({
      error: 'Next To Meet is for adults 18 and over.',
      blocked: true,
    });
  }

  let user = db.users[db.googleAccounts[profile.sub]];
  if (!user) {
    user = {
      id: id('u_'),
      nickname: googleNickname(profile, req.body?.nickname),
      about: '',
      age,
      hue: crypto.randomInt(0, 360),
      createdAt: Date.now(),
      google: profile,
    };
    db.users[user.id] = user;
    db.googleAccounts[profile.sub] = user.id;
  } else {
    user.google = profile;
    user.age = age;
  }
  persist();

  res.json({ token: newSessionFor(user), user: publicUser(user) });
});

app.post('/api/account/google', async (req, res) => {
  const user = userFromRequest(req);
  if (!user) return res.status(401).json({ error: 'Not signed in.' });
  const check = await verifyGoogleCredential(req.body?.credential);
  if (check.error) return res.status(400).json({ error: check.error });
  const { profile } = check;
  const linked = db.googleAccounts[profile.sub];
  if (linked && linked !== user.id) {
    return res.status(409).json({ error: 'That Google account is already connected to another profile.' });
  }
  db.googleAccounts[profile.sub] = user.id;
  user.google = profile;
  persist();
  res.json({ user: publicUser(user) });
});

app.delete('/api/account/google', (req, res) => {
  const user = userFromRequest(req);
  if (!user) return res.status(401).json({ error: 'Not signed in.' });
  if (user.google?.sub) delete db.googleAccounts[user.google.sub];
  delete user.google;
  persist();
  res.json({ user: publicUser(user) });
});

app.patch('/api/profile', (req, res) => {
  const user = userFromRequest(req);
  if (!user) return res.status(401).json({ error: 'Not signed in.' });
  const nickname = String(req.body?.nickname ?? user.nickname).trim().replace(/\s+/g, ' ');
  const about = String(req.body?.about ?? user.about).trim().slice(0, 160);
  if (nickname.length < 2 || nickname.length > 24) {
    return res.status(400).json({ error: 'Nickname must be 2–24 characters.' });
  }
  user.nickname = nickname;
  user.about = about;
  persist();
  res.json({ user: publicUser(user) });
});

app.post('/api/upload', express.raw({ type: () => true, limit: '30mb' }), (req, res) => {
  const user = userFromRequest(req);
  if (!user) return res.status(401).json({ error: 'Not signed in.' });

  const mime = String(req.get('x-file-type') || '').toLowerCase().split(';')[0];
  const allowed = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
    'video/ogg': 'ogv',
  };

  if (!allowed[mime]) {
    return res.status(415).json({ error: 'Only images (PNG, JPG, WEBP, GIF) and videos (MP4, WEBM, MOV) can be sent.' });
  }
  const body = req.body;
  if (!Buffer.isBuffer(body) || body.length === 0) {
    return res.status(400).json({ error: 'The file is empty.' });
  }

  const name = `${crypto.randomBytes(12).toString('hex')}.${allowed[mime]}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), body);
  res.json({ url: `/uploads/${name}`, mime, size: body.length });
});

app.get('/api/config', (_req, res) => res.json({ googleClientId: GOOGLE_CLIENT_ID }));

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
    (c) => c.members.includes(a) && c.members.includes(b)
  );
  if (found) return found;
  const conv = { id: id('c_'), members: [a, b], createdAt: Date.now(), updatedAt: Date.now() };
  db.conversations[conv.id] = conv;
  persist();
  return conv;
}

function serializeConversation(conv, meId) {
  const otherId = conv.members.find((m) => m !== meId);
  const messages = db.messages.filter((m) => m.conversationId === conv.id);
  const last = messages[messages.length - 1] || null;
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
  return { friends: friendIdsFor(userId), friendRequests, friendSent };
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
    const conv = conversationFor(userId, targetId);
    ack(cb, { conversation: serializeConversation(conv, userId) });
    io.to('u:' + targetId).emit('conversation:new', serializeConversation(conv, targetId));
    socket.emit('conversation:new', serializeConversation(conv, userId));
  });

  socket.on('dm:history', ({ conversationId } = {}, cb) => {
    const conv = db.conversations[conversationId];
    if (!conv || !conv.members.includes(userId)) return ack(cb, { error: 'Chat not found.' });
    ack(cb, { messages: db.messages.filter((m) => m.conversationId === conversationId).slice(-200) });
  });

  socket.on('dm:send', ({ conversationId, kind, text, url, mime } = {}, cb) => {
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

    const record = {
      id: id('m_'),
      conversationId,
      from: userId,
      ...message,
      at: Date.now(),
    };
    db.messages.push(record);
    if (db.messages.length > 8000) db.messages = db.messages.slice(-6000);
    conv.updatedAt = Date.now();
    persist();

    const otherId = conv.members.find((m) => m !== userId);
    io.to('u:' + otherId).emit('dm:new', { message: record, conversationId });
    socket.emit('dm:new', { message: record, conversationId });
    ack(cb, { message: record });
  });

  socket.on('dm:typing', ({ conversationId } = {}) => {
    const conv = db.conversations[conversationId];
    if (!conv || !conv.members.includes(userId)) return;
    const otherId = conv.members.find((m) => m !== userId);
    io.to('u:' + otherId).emit('dm:typing', { conversationId, userId });
  });

  /* --------------------------------------------------------------- friends */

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

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Next To Meet listening on http://0.0.0.0:${PORT}`);
});
