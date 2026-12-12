/* Next To Meet — client */

const TOKEN_KEY = 'ntm.token';
const REMEMBER_KEY = 'ntm.remember';

function readRememberedToken() {
  try { return localStorage.getItem(REMEMBER_KEY); } catch { return null; }
}
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const ICE = {
  iceServers: [
    { urls: ['stun:stun.l.google.com:19302', 'stun:global.stun.twilio.com:3478'] },
  ],
};

const icons = {
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6"/></svg>',
  micOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 10 5.6M12 17.5V21M9 21h6"/><path d="M3 3l18 18"/></svg>',
  cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="13" height="12" rx="2.5"/><path d="M15.5 10.5 21.5 7v10l-6-3.5z"/></svg>',
  camOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="13" height="12" rx="2.5"/><path d="M15.5 10.5 21.5 7v10l-6-3.5z"/><path d="M3 3l18 18"/></svg>',
  userPlus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.6"/><path d="M2.8 20.5a6.2 6.2 0 0 1 12.4 0M19 7.5v6M22 10.5h-6"/></svg>',
  userCheck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.6"/><path d="M2.8 20.5a6.2 6.2 0 0 1 12.4 0M16.5 11.5l2 2 4-4.5"/></svg>',
  flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4M5 4.5h11.5l-1.8 4 1.8 4H5"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 16.9v2a2 2 0 0 1-2.2 2 19 19 0 0 1-8.3-3 18.6 18.6 0 0 1-5.7-5.7 19 19 0 0 1-3-8.4A2 2 0 0 1 4.5 2h2a2 2 0 0 1 2 1.7c.1.9.3 1.8.6 2.6a2 2 0 0 1-.5 2.1L7.7 9.6a15 15 0 0 0 6.7 6.7l1.2-1.2a2 2 0 0 1 2.1-.4c.8.3 1.7.5 2.6.6a2 2 0 0 1 1.7 2Z"/></svg>',
  phoneOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 16.9v2a2 2 0 0 1-2.2 2 19 19 0 0 1-8.3-3 18.6 18.6 0 0 1-5.7-5.7 19 19 0 0 1-3-8.4A2 2 0 0 1 4.5 2h2a2 2 0 0 1 2 1.7c.1.9.3 1.8.6 2.6a2 2 0 0 1-.5 2.1L7.7 9.6a15 15 0 0 0 6.7 6.7l1.2-1.2a2 2 0 0 1 2.1-.4c.8.3 1.7.5 2.6.6a2 2 0 0 1 1.7 2Z"/><path d="M2.5 2.5l19 19"/></svg>',
  image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3.5" width="18" height="17" rx="3"/><circle cx="8.8" cy="9" r="1.8"/><path d="M21 15.5 16 10 5 20.5"/></svg>',
  video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M8 5v14M16 5v14M2.5 10.5h19M2.5 14.5h19"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-8 8H8l-4.5 2.2V12a8 8 0 0 1 8-8H13a8 8 0 0 1 8 8Z"/><path d="M8.5 11h7M8.5 14.5h4"/></svg>',
  expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3H3v6M15 3h6v6M21 15v6h-6M3 15v6h6"/></svg>',
  collapse: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h6V3M21 9h-6V3M21 15h-6v6M3 15h6v6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
  meet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="13" height="12" rx="3"/><path d="M15.5 10.5 21.5 7v10l-6-3.5z"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.4"/><path d="M2.8 20.3a6.4 6.4 0 0 1 12.4 0"/><path d="M16.4 5.2a3.4 3.4 0 0 1 0 6.4M17.7 14.4a6.4 6.4 0 0 1 3.5 5.9"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.8l2.1 5.9 5.9 2.1-5.9 2.1L12 18.8l-2.1-5.9L4 10.8l5.9-2.1z"/><path d="M18.4 16.6l.9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9z"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.6"/><path d="M4.6 20.4a7.4 7.4 0 0 1 14.8 0"/></svg>',
};

const state = {
  token: sessionStorage.getItem(TOKEN_KEY) || readRememberedToken(),
  user: null,
  socket: null,
  view: 'meet',
  queueing: false,
  searchStartedAt: 0,
  room: null,
  link: null,
  localStream: null,
  micOn: true,
  camOn: true,
  mediaBlocked: false,
  pendingRoomSignals: [],
  roomMessages: [],
  conversations: [],
  activeConv: null,
  messages: {},
  unread: {},
  call: null,
  callLink: null,
  callStream: null,
  callMuted: false,
  callCamOn: true,
  callVideoLive: false,
  friends: new Set(),
  friendRequests: [],
  friendSent: new Set(),
  config: { emailReady: false, emailProvider: '', emailFrom: '', storage: null },
  pendingEmail: '',
  pendingCallSignals: [],
  ringTimer: null,
  callTicker: null,
  typingTimer: null,
  addedIds: new Set(),
  reportTarget: null,
  replyTo: null,
  editing: null,
  sheetMessage: null,
  forwardMessage: null,
  friendsDetail: [],
  friendResults: [],
  friendProfile: null,
  groupPicked: new Set(),
  posts: [],
  postDraft: null,
  postDraftUrl: null,
  cinema: false,
};

/* ------------------------------------------------------------------ theme */

const THEME_KEY = 'ntm.theme';

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#fff5f3' : '#160b12');
  const label = theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode';
  for (const btn of $$('[data-theme-toggle]')) {
    btn.setAttribute('aria-label', label);
    btn.title = label;
    const current = btn.querySelector('[data-theme-label]');
    if (current) current.textContent = theme === 'light' ? 'Light' : 'Dark';
  }
}

applyTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

for (const btn of $$('[data-theme-toggle]')) {
  btn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    try { localStorage.setItem(THEME_KEY, next); } catch { /* storage blocked */ }
    applyTheme(next);
  });
}

/* ------------------------------------------------------------------ utils */

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]).join('').toUpperCase() || '?';
}

function avatarPhoto(user) {
  const url = String(user?.avatar || '').trim();
  return url ? `<img src="${esc(url)}" alt="" loading="lazy">` : '';
}

function avatarHTML(user, size = '') {
  const photo = avatarPhoto(user);
  return `<span class="av ${size}" style="--h:${Number(user.hue) || 260}">${photo || esc(initials(user.nickname))}</span>`;
}

function paintAvatar(el, user) {
  if (!el || !user) return;
  el.style.setProperty('--h', Number(user.hue) || 260);
  el.innerHTML = avatarPhoto(user) || esc(initials(user.nickname));
}

let toastTimer = null;
function toast(message, kind = '') {
  const el = $('#toast');
  el.textContent = message;
  el.className = 'toast on' + (kind === 'bad' ? ' bad' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast' + (kind === 'bad' ? ' bad' : ''); }, 3400);
}

function calcAge(dob) {
  if (!dob) return null;
  const d = new Date(dob + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age;
}

function shortTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

function clockTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function previewText(last) {
  if (!last) return 'Say hi 👋';
  if (last.kind === 'image') return '📷 Photo';
  if (last.kind === 'video') return '🎬 Video';
  return last.text || '';
}

/* --------------------------------------------------------------- welcome */

/* ----------------------------------------------------------------- webrtc */

class PeerLink {
  constructor({ initiator, onSignal, onStream, onState }) {
    this.initiator = initiator;
    this.onSignal = onSignal;
    this.onStream = onStream;
    this.onState = onState;
    this.pending = [];
    this.closed = false;
    this.pc = new RTCPeerConnection(ICE);

    this.pc.ontrack = (event) => {
      const [stream] = event.streams;
      if (stream) this.onStream(stream, event.track);
    };
    this.pc.onicecandidate = (event) => {
      if (event.candidate) this.onSignal({ candidate: event.candidate });
    };
    this.pc.onconnectionstatechange = () => {
      if (this.onState) this.onState(this.pc.connectionState);
    };
  }

  addStream(stream) {
    if (!stream) return;
    for (const track of stream.getTracks()) this.pc.addTrack(track, stream);
  }

  async start() {
    if (!this.initiator || this.closed) return;
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    this.onSignal({ sdp: this.pc.localDescription });
  }

  async handle(data) {
    if (this.closed || !data) return;
    try {
      if (data.sdp) {
        await this.pc.setRemoteDescription(data.sdp);
        await this.flushCandidates();
        if (data.sdp.type === 'offer') {
          const answer = await this.pc.createAnswer();
          await this.pc.setLocalDescription(answer);
          this.onSignal({ sdp: this.pc.localDescription });
        }
      } else if (data.candidate) {
        if (this.pc.remoteDescription) await this.pc.addIceCandidate(data.candidate);
        else this.pending.push(data.candidate);
      }
    } catch (err) {
      console.warn('WebRTC signal failed', err);
    }
  }

  async flushCandidates() {
    for (const candidate of this.pending.splice(0)) {
      try { await this.pc.addIceCandidate(candidate); } catch { /* ignore */ }
    }
  }

  close() {
    this.closed = true;
    try { this.pc.close(); } catch { /* ignore */ }
  }
}

async function getMedia({ video, audio }) {
  if (!navigator.mediaDevices?.getUserMedia) return null;
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: video ? { width: { ideal: 960 }, height: { ideal: 720 }, facingMode: 'user' } : false,
      audio,
    });
  } catch {
    if (video) {
      try { return await navigator.mediaDevices.getUserMedia({ video: false, audio }); } catch { /* ignore */ }
    }
    return null;
  }
}

async function ensureLocalMedia() {
  if (state.localStream) return state.localStream;
  state.localStream = await getMedia({ video: true, audio: true });
  state.mediaBlocked = !state.localStream;
  if (state.localStream) {
    state.micOn = state.localStream.getAudioTracks().length > 0;
    state.camOn = state.localStream.getVideoTracks().length > 0;
  }
  return state.localStream;
}

function stopLocalMedia() {
  if (state.localStream) {
    for (const track of state.localStream.getTracks()) track.stop();
  }
  state.localStream = null;
  state.micOn = true;
  state.camOn = true;
}

function paintLocalVideo() {
  const video = $('#localVideo');
  const hasVideo = Boolean(state.localStream?.getVideoTracks().length) && state.camOn;
  if (hasVideo) {
    video.srcObject = state.localStream;
    video.hidden = false;
    $('#localOff').hidden = true;
    video.play().catch(() => {});
  } else {
    video.srcObject = null;
    video.hidden = true;
    $('#localOff').hidden = false;
    $('#localOff').textContent = state.mediaBlocked ? 'No camera' : 'Camera off';
  }
  syncMediaButtons();
}

function syncMediaButtons() {
  const mic = $('#micBtn');
  const cam = $('#camBtn');
  mic.innerHTML = state.micOn ? icons.mic : icons.micOff;
  mic.classList.toggle('off', !state.micOn);
  mic.title = state.micOn ? 'Mute microphone' : 'Unmute microphone';
  cam.innerHTML = state.camOn ? icons.cam : icons.camOff;
  cam.classList.toggle('off', !state.camOn);
  cam.title = state.camOn ? 'Turn camera off' : 'Turn camera on';
}

function paintMediaNote() {
  const note = $('#mediaNote');
  if (state.mediaBlocked) {
    note.hidden = false;
    note.textContent = 'Camera and microphone are unavailable — you can still see and hear your partner.';
    return;
  }
  note.hidden = true;
  note.textContent = '';
}

/* ---------------------------------------------------- fullscreen video */

let cinemaHideTimer = null;

function showCinemaControls() {
  const controls = document.querySelector('#paneRoom .controls');
  if (!controls) return;
  controls.classList.remove('is-hidden');
  clearTimeout(cinemaHideTimer);
  // In full screen the dock fades away so the video is edge to edge; a tap on
  // the video brings it back.
  if (state.cinema) cinemaHideTimer = setTimeout(() => controls.classList.add('is-hidden'), 4500);
}

function hideCinemaControls() {
  const controls = document.querySelector('#paneRoom .controls');
  clearTimeout(cinemaHideTimer);
  if (controls) controls.classList.add('is-hidden');
}

function setCinema(on) {
  const next = Boolean(on);
  if (state.cinema === next && !next) return;
  state.cinema = next;
  $('#view-meet').classList.toggle('cinema', next);
  document.body.classList.toggle('cinema-lock', next);
  if (next) showCinemaControls();
  else {
    clearTimeout(cinemaHideTimer);
    const controls = document.querySelector('#paneRoom .controls');
    if (controls) controls.classList.remove('is-hidden');
  }
  const btn = $('#fsBtn');
  if (btn) {
    btn.innerHTML = next ? icons.collapse : icons.expand;
    btn.title = next ? 'Exit full screen' : 'Full screen';
    btn.setAttribute('aria-label', btn.title);
  }
  try {
    if (next && !document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else if (!next && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  } catch { /* fullscreen not available */ }
}

/* ------------------------------------------------------------ meet screen */

function renderMeet() {
  const inRoom = Boolean(state.room);
  $('#paneIdle').hidden = inRoom || state.queueing;
  $('#paneSearching').hidden = !state.queueing || inRoom;
  $('#paneRoom').hidden = !inRoom;

  if (state.queueing && !inRoom) {
    paintAvatar($('#searchAvatar'), state.user);
    const waited = Math.floor((Date.now() - state.searchStartedAt) / 1000);
    $('#searchHint').textContent = waited > 8
      ? 'Still looking… you will be paired with the next person who hits Start.'
      : 'Finding the next available person.';
  }

  if (inRoom) {
    const partner = state.room.partner;
    paintAvatar($('#remoteAvatar'), partner);
    if (!$('#remoteVideo').classList.contains('is-live')) {
      $('#remoteFallbackText').textContent = `Connecting to ${partner.nickname}…`;
    }
    $('#partnerBadge').innerHTML = `${avatarHTML(partner)}<span>${esc(partner.nickname)} <small>· ${partner.age}</small></span>`;
    const addBtn = $('#addBtn');
    const isFriend = state.friends.has(partner.id);
    const sent = state.friendSent.has(partner.id);
    const incoming = state.friendRequests.some((r) => r.from?.id === partner.id);
    addBtn.innerHTML = isFriend || sent ? icons.userCheck : icons.userPlus;
    addBtn.classList.toggle('added', isFriend || sent);
    addBtn.disabled = isFriend || sent;
    addBtn.title = isFriend
      ? 'Friends'
      : sent
        ? 'Friend request sent'
        : incoming
          ? 'They sent you a friend request — open requests to accept'
          : 'Add as a friend';
    addBtn.setAttribute('aria-label', addBtn.title);
    syncMediaButtons();
  }
}

async function startSearch() {
  if (!state.socket?.connected) return toast('Still connecting — one moment.', 'bad');
  state.queueing = true;
  state.searchStartedAt = Date.now();
  renderMeet();
  state.socket.emit('queue:join');
  clearInterval(state.searchTicker);
  state.searchTicker = setInterval(() => {
    if (!state.queueing || state.room) return clearInterval(state.searchTicker);
    renderMeet();
  }, 3000);
}

function cancelSearch() {
  state.socket.emit('queue:leave');
  state.queueing = false;
  clearInterval(state.searchTicker);
  renderMeet();
}

function closeRoomLink() {
  if (state.link) {
    state.link.close();
    state.link = null;
  }
}

/* In-call chat: same room only, nothing stored on the server. */
const ROOM_EMOJI = ['😀', '😂', '😍', '🔥', '👍', '👋', '❤️', '😮', '🎉', '🙏'];

function renderRoomChat() {
  const log = $('#roomChatLog');
  if (!log) return;
  const list = state.roomMessages || [];
  if (!list.length) {
    log.innerHTML = '<p class="room-chat-empty">Say hi — this chat lives only in this call.</p>';
    return;
  }
  log.innerHTML = list
    .map((m) => `<div class="room-msg ${m.mine ? 'mine' : ''}"><b>${esc(m.name)}</b><span>${esc(m.text)}</span></div>`)
    .join('');
  log.scrollTop = log.scrollHeight;
}

function setRoomChat(open) {
  const panel = $('#roomChat');
  if (!panel) return;
  panel.hidden = !open;
  $('#chatToggle')?.classList.toggle('is-on', open);
  if (open) {
    renderRoomChat();
    $('#roomChatInput')?.focus();
  }
}

function sendRoomMessage(raw) {
  const text = String(raw || '').trim().slice(0, 500);
  if (!text) return;
  const room = state.room;
  if (!room) return toast('You are not in a call right now.', 'bad');
  if (!state.socket?.connected) return toast('Still connecting — one moment.', 'bad');
  state.socket.emit('room:message', { roomId: room.roomId, text }, (res) => {
    if (res?.error) return toast(res.error, 'bad');
    state.roomMessages.push({ text, mine: true, name: 'You', at: Date.now() });
    renderRoomChat();
  });
}

function teardownRoom({ keepMedia = false } = {}) {
  closeRoomLink();
  if (state.cinema) setCinema(false);
  state.room = null;
  state.pendingRoomSignals = [];
  state.roomMessages = [];
  setRoomChat(false);
  renderRoomChat();
  const video = $('#remoteVideo');
  video.srcObject = null;
  video.classList.remove('is-live');
  $('#remoteFallback').hidden = false;
  $('#remoteFallbackText').textContent = 'Connecting…';
  if (!keepMedia) stopLocalMedia();
  paintLocalVideo();
  renderMeet();
}

async function handleMatch(payload) {
  closeRoomLink();
  state.queueing = false;
  clearInterval(state.searchTicker);
  state.room = { roomId: payload.roomId, partner: payload.partner, initiator: payload.initiator };
  state.pendingRoomSignals = [];
  state.roomMessages = [];
  renderMeet();
  setRoomChat(false);
  renderRoomChat();

  await ensureLocalMedia();
  if (!state.room || state.room.roomId !== payload.roomId) return;
  paintLocalVideo();
  paintMediaNote();

  const { roomId, initiator } = payload;
  const link = new PeerLink({
    initiator,
    onSignal: (data) => state.socket.emit('rtc:signal', { roomId, data }),
    onStream: (stream) => {
      if (!state.room || state.room.roomId !== roomId) return;
      const video = $('#remoteVideo');
      video.srcObject = stream;
      const hasVideo = stream.getVideoTracks().length > 0;
      if (hasVideo) {
        video.classList.add('is-live');
        $('#remoteFallback').hidden = true;
      } else {
        $('#remoteFallbackText').textContent = `${state.room.partner.nickname} is voice only`;
      }
      video.play().catch(() => toast('Tap the video to enable sound.'));
    },
    onState: (connectionState) => {
      if (!state.room || state.room.roomId !== roomId) return;
      if (connectionState === 'connected') {
        if ($('#remoteVideo').classList.contains('is-live')) $('#remoteFallback').hidden = true;
      }
      if (connectionState === 'failed') {
        toast('Connection lost. Hit Next to meet someone else.', 'bad');
      }
    },
  });
  state.link = link;
  if (state.localStream) link.addStream(state.localStream);
  for (const data of state.pendingRoomSignals.splice(0)) link.handle(data);
  await link.start();
}

/* ------------------------------------------------------------------- chat */

function sortConversations() {
  state.conversations.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

function renderConversations() {
  const list = $('#conversationList');
  if (!state.conversations.length) {
    list.innerHTML = '<p class="empty">No chats yet. While you are meeting someone, tap the add button to keep them here.</p>';
    return;
  }
  list.innerHTML = state.conversations
    .map((conv) => {
      const unread = state.unread[conv.id] || 0;
      const label = conv.group ? `👥 ${conv.partner.nickname}` : conv.partner.nickname;
      return `<button class="conv ${state.activeConv?.id === conv.id ? 'is-active' : ''}" data-conv="${conv.id}">
        ${avatarHTML(conv.partner)}
        <span class="conv-main">
          <span class="conv-top"><strong>${esc(label)}</strong><time>${shortTime(conv.updatedAt)}</time></span>
          <span class="conv-last">${esc(previewText(conv.last))}</span>
        </span>
        ${conv.online && !conv.group ? '<span class="online-dot"></span>' : ''}
        ${unread ? `<span class="badge">${unread > 9 ? '9+' : unread}</span>` : ''}
      </button>`;
    })
    .join('');
  updateChatCount();
}

function updateChatCount() {
  const total = Object.values(state.unread).reduce((sum, n) => sum + n, 0);
  for (const el of [$('#chatCount'), $('#chatCountMobile')]) {
    if (!el) continue;
    el.hidden = total === 0;
    el.textContent = total > 9 ? '9+' : String(total);
  }
}

function paintThreadHeader() {
  const conv = state.activeConv;
  if (!conv) return;
  paintAvatar($('#threadAvatar'), conv.partner);
  $('#threadName').textContent = conv.partner.nickname;
  const status = $('#threadStatus');
  if (conv.group) {
    status.textContent = `${(conv.members || []).length} members`;
    status.classList.remove('online');
  } else {
    status.textContent = conv.online ? 'Online' : 'Offline';
    status.classList.toggle('online', Boolean(conv.online));
  }
  for (const sel of ['#videoCallBtn', '#callBtn', '#friendBtn', '#threadReport']) {
    const el = $(sel);
    if (el) el.hidden = Boolean(conv.group);
  }
  paintFriendButton();
}

function openConversation(convId) {
  const conv = state.conversations.find((c) => c.id === convId);
  if (!conv) return;
  state.activeConv = conv;
  state.unread[convId] = 0;
  clearCompose();
  $('#chatsLayout').classList.add('thread-open');
  $('#threadEmpty').hidden = true;
  $('#threadBody').hidden = false;
  $('#typingRow').hidden = true;
  paintThreadHeader();
  renderConversations();

  const cached = state.messages[convId];
  if (cached) renderThread();
  else $('#messages').innerHTML = '<p class="hint" style="text-align:center;padding:1rem">Loading messages…</p>';

  state.socket.emit('dm:history', { conversationId: convId }, (res) => {
    if (res?.error) return toast(res.error, 'bad');
    state.messages[convId] = res.messages || [];
    renderThread();
  });
  $('#messageInput').focus();
}

function messagePreview(m) {
  if (!m) return '';
  if (m.deleted) return 'Message deleted';
  if (m.kind === 'image') return '📷 Photo';
  if (m.kind === 'video') return '🎬 Video';
  if (m.kind === 'call') return m.text || 'Call';
  return String(m.text || '');
}

function renderThread() {
  const conv = state.activeConv;
  if (!conv) return;
  const messages = state.messages[conv.id] || [];
  const box = $('#messages');
  if (!messages.length) {
    box.innerHTML = '<p class="hint" style="text-align:center;padding:1rem">No messages yet. Say hi 👋</p>';
    return;
  }
  box.innerHTML = messages
    .map((m) => {
      const mine = m.from === state.user.id;
      const side = mine ? 'mine' : 'theirs';
      if (m.kind === 'call' && !m.deleted) {
        return `<div class="msg system"><div class="bubble">📞 ${esc(m.text || 'Voice call')}</div></div>`;
      }
      const sender = conv.group && !mine
        ? (conv.members || []).find((member) => member.id === m.from)?.nickname || 'Member'
        : '';
      const quote = m.reply && !m.deleted
        ? `<div class="reply-quote"><b>${esc(m.reply.from === state.user.id ? 'You' : (m.reply.name || conv.partner.nickname))}</b><span>${esc(m.reply.text || '')}</span></div>`
        : '';
      let bubble;
      if (m.deleted) {
        bubble = '<div class="bubble deleted">This message was deleted</div>';
      } else if (m.kind === 'image') {
        bubble = `<div class="bubble media"><img src="${esc(m.url)}" alt="Photo from ${esc(conv.partner.nickname)}" loading="lazy"></div>`;
      } else if (m.kind === 'video') {
        bubble = `<div class="bubble media"><video src="${esc(m.url)}" controls playsinline preload="metadata"></video></div>`;
      } else {
        bubble = `<div class="bubble">${esc(m.text)}</div>`;
      }
      const flags = `${m.forwarded && !m.deleted ? '<span class="msg-flag">Forwarded</span>' : ''}${m.editedAt && !m.deleted ? '<span class="msg-flag">Edited</span>' : ''}`;
      return `<div class="msg ${side}" data-mid="${esc(m.id)}">
        <button class="msg-menu" type="button" data-msg-menu="${esc(m.id)}" aria-label="Message options">⋯</button>
        ${sender ? `<span class="msg-sender">${esc(sender)}</span>` : ''}
        ${quote}${bubble}<span class="msg-time">${clockTime(m.at)}${flags}</span>
      </div>`;
    })
    .join('');
  box.scrollTop = box.scrollHeight;
}

function clearCompose() {
  state.replyTo = null;
  state.editing = null;
  const banner = $('#composeBanner');
  if (banner) banner.hidden = true;
  const send = $('#composer .send');
  if (send) send.textContent = 'Send';
}

function showComposeBanner(title, preview) {
  const banner = $('#composeBanner');
  if (!banner) return;
  $('#composeTitle').textContent = title;
  $('#composePreview').textContent = preview;
  banner.hidden = false;
}

function startReply(message) {
  state.editing = null;
  state.replyTo = message;
  const conv = state.activeConv;
  const sender = conv.group ? (conv.members || []).find((member) => member.id === message.from)?.nickname : '';
  const who = message.from === state.user.id ? 'yourself' : sender || conv.partner.nickname;
  showComposeBanner(`Replying to ${who}`, messagePreview(message));
  $('#messageInput').focus();
}

function startEdit(message) {
  state.replyTo = null;
  state.editing = message;
  showComposeBanner('Editing message', messagePreview(message));
  const input = $('#messageInput');
  input.value = message.text || '';
  input.focus();
  const send = $('#composer .send');
  if (send) send.textContent = 'Save';
}

function openMessageSheet(messageId) {
  const conv = state.activeConv;
  const list = state.messages[conv?.id] || [];
  const message = list.find((m) => m.id === messageId);
  if (!conv || !message) return;
  state.sheetMessage = message;
  const mine = message.from === state.user.id;
  const actions = [];
  if (!message.deleted) actions.push(['reply', '↩️ Reply']);
  if (!message.deleted && message.kind !== 'call') actions.push(['forward', '➡️ Forward']);
  if (mine && !message.deleted && message.kind === 'text') actions.push(['edit', '✏️ Edit']);
  actions.push(['del-me', '🗑️ Delete for me']);
  if (mine && !message.deleted) actions.push(['del-all', '🚫 Delete for everyone']);
  const senderName = conv.group ? (conv.members || []).find((member) => member.id === message.from)?.nickname : '';
  $('#msgSheetPreview').innerHTML = `<b>${esc(mine ? 'You' : senderName || conv.partner.nickname)}</b><span>${esc(messagePreview(message))}</span>`;
  $('#msgSheetActions').innerHTML = actions
    .map(([action, label]) => `<button class="sheet-action" type="button" data-sheet-action="${action}">${label}</button>`)
    .join('');
  $('#msgSheet').hidden = false;
}

function openForward(message) {
  state.forwardMessage = message;
  const list = $('#forwardList');
  list.innerHTML = state.conversations.length
    ? state.conversations
        .map((conv) => `<button class="conv" type="button" data-forward="${conv.id}">
          ${avatarHTML(conv.partner)}
          <span class="conv-main">
            <span class="conv-top"><strong>${esc(conv.partner.nickname)}</strong></span>
            <span class="conv-last">${esc(previewText(conv.last))}</span>
          </span>
        </button>`)
        .join('')
    : '<p class="empty">Add someone to your chats first.</p>';
  $('#forwardModal').hidden = false;
}

function deleteForMe(message) {
  const conv = state.activeConv;
  if (!conv) return;
  state.socket.emit('dm:delete', { conversationId: conv.id, messageId: message.id, scope: 'me' }, (res) => {
    if (res?.error) return toast(res.error, 'bad');
    const list = state.messages[conv.id] || [];
    const index = list.findIndex((m) => m.id === message.id);
    if (index >= 0) list.splice(index, 1);
    conv.last = list[list.length - 1] || null;
    renderThread();
    renderConversations();
  });
}

function openChatsMobile() {
  $('#chatsLayout').classList.add('thread-open');
}

function upsertConversation(conv) {
  const existing = state.conversations.find((c) => c.id === conv.id);
  if (existing) Object.assign(existing, conv);
  else state.conversations.push(conv);
  sortConversations();
  renderConversations();
}

function sendChat(extra) {
  const conv = state.activeConv;
  if (!conv) return;
  state.socket.emit('dm:send', { conversationId: conv.id, ...extra }, (res) => {
    if (res?.error) toast(res.error, 'bad');
  });
}

async function uploadFile(file) {
  const limit = 25 * 1024 * 1024;
  if (file.size > limit) throw new Error('Files must be 25 MB or smaller.');
  const type = file.type || 'application/octet-stream';
  const res = await fetch('/api/upload', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${state.token}`,
      'X-File-Type': type,
      'X-File-Name': encodeURIComponent(file.name || 'file'),
    },
    body: file,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Upload failed.');
  return data;
}

/* ------------------------------------------------------------------- call */

function clearCallTimers() {
  clearInterval(state.callTicker);
  state.callTicker = null;
  clearTimeout(state.ringTimer);
  state.ringTimer = null;
}

function renderCall() {
  const call = state.call;
  const layer = $('#callLayer');
  if (!call) {
    layer.hidden = true;
    layer.classList.remove('is-video');
    $('#callAudio').srcObject = null;
    $('#callVideo').srcObject = null;
    $('#callLocalVideo').srcObject = null;
    $('#callMedia').hidden = true;
    $('#callCard').classList.remove('is-video');
    $('#callAvatar').hidden = false;
    clearCallTimers();
    return;
  }
  layer.hidden = false;
  const showVideo = Boolean(call.video && call.state === 'active' && state.callVideoLive);
  $('#callMedia').hidden = !showVideo;
  $('#callAvatar').hidden = showVideo;
  $('#callCard').classList.toggle('is-video', showVideo);
  layer.classList.toggle('is-video', showVideo);
  if (showVideo && state.callStream && $('#callLocalVideo').srcObject !== state.callStream) {
    $('#callLocalVideo').srcObject = state.callStream;
    $('#callLocalVideo').play().catch(() => {});
  }
  if (!showVideo) $('#callLocalVideo').srcObject = null;
  paintAvatar($('#callAvatar'), call.partner);
  $('#callName').textContent = call.partner.nickname;
  $('#callAvatar').classList.toggle('connected', call.state === 'active');

  let status = 'Connecting…';
  if (call.state === 'incoming') status = call.video ? 'Incoming video call…' : 'Incoming voice call…';
  else if (call.state === 'ringing') status = `Calling ${call.partner.nickname}…`;
  else if (call.state === 'connecting') status = 'Connecting…';
  else if (call.state === 'active') {
    status = call.connectedAt ? formatDuration(Date.now() - call.connectedAt) : 'Connected';
  }
  $('#callStatus').textContent = status;

  const actions = [];
  if (call.state === 'incoming') {
    actions.push(`<button class="btn danger" data-action="decline">${icons.phoneOff} Decline</button>`);
    actions.push(`<button class="btn primary" data-action="accept">${call.video ? icons.cam : icons.phone} Accept</button>`);
  } else if (call.state === 'ringing') {
    actions.push(`<button class="btn danger" data-action="cancel">${icons.phoneOff} Cancel</button>`);
  } else {
    actions.push(`<button class="btn dark" data-action="mute">${state.callMuted ? icons.micOff : icons.mic} ${state.callMuted ? 'Unmute' : 'Mute'}</button>`);
    if (call.video) {
      actions.push(`<button class="btn dark" data-action="cam">${state.callCamOn ? icons.cam : icons.camOff} ${state.callCamOn ? 'Camera off' : 'Camera on'}</button>`);
    }
    actions.push(`<button class="btn danger" data-action="end">${icons.phoneOff} End</button>`);
  }
  $('#callActions').innerHTML = actions.join('');
}

function createCallLink(offerer) {
  const call = state.call;
  if (!call) return null;
  const callId = call.id;
  const link = new PeerLink({
    initiator: offerer,
    onSignal: (data) => state.socket.emit('rtc:signal', { callId, data }),
    onStream: (stream) => {
      if (state.call?.video && stream.getVideoTracks().length) {
        state.callVideoLive = true;
        const video = $('#callVideo');
        video.srcObject = stream;
        video.play().catch(() => {});
        renderCall();
        return;
      }
      const audio = $('#callAudio');
      audio.srcObject = stream;
      audio.play().catch(() => {});
    },
    onState: (connectionState) => {
      if (connectionState === 'connected' && state.call && state.call.id === callId) {
        state.call.connectedAt = state.call.connectedAt || Date.now();
        renderCall();
      }
    },
  });
  if (state.callStream) link.addStream(state.callStream);
  state.callLink = link;
  for (const data of state.pendingCallSignals.splice(0)) link.handle(data);
  return link;
}

async function startCall(partner, video = false) {
  if (!partner) return;
  state.socket.emit('call:invite', { toUserId: partner.id, video: Boolean(video) }, (res) => {
    if (res?.error) return toast(res.error, 'bad');
    state.call = {
      id: res.callId,
      partner,
      state: 'ringing',
      video: Boolean(video),
      conversationId: state.activeConv?.id || null,
    };
    state.callVideoLive = false;
    renderCall();
    clearTimeout(state.ringTimer);
    state.ringTimer = setTimeout(() => {
      if (state.call && state.call.state === 'ringing') {
        toast('No answer.', 'bad');
        endCall();
      }
    }, 35000);
  });
}

async function acceptCall() {
  const call = state.call;
  if (!call) return;
  call.state = 'connecting';
  renderCall();
  state.callStream = await getMedia({ video: Boolean(call.video), audio: true });
  state.callMuted = false;
  state.callCamOn = Boolean(state.callStream?.getVideoTracks().length);
  createCallLink(false);
  state.socket.emit('call:accept', { callId: call.id }, (res) => {
    if (res?.error) {
      toast(res.error, 'bad');
      endCall({ remote: true });
    }
  });
}

function logCall(call) {
  if (!call.conversationId) return;
  const seconds = call.connectedAt ? (Date.now() - call.connectedAt) / 1000 : 0;
  if (seconds < 1) return;
  const label = call.video ? 'Video call' : 'Voice call';
  state.socket.emit('dm:send', {
    conversationId: call.conversationId,
    kind: 'call',
    text: `${label} · ${formatDuration(Date.now() - call.connectedAt)}`,
  });
}

function endCall({ remote = false } = {}) {
  const call = state.call;
  if (!call) return;
  if (!remote) {
    if (call.state === 'incoming') state.socket.emit('call:decline', { callId: call.id });
    else state.socket.emit('call:end', { callId: call.id });
  }
  if (call.connectedAt) logCall(call);
  cleanupCall();
}

function cleanupCall() {
  clearCallTimers();
  if (state.callLink) {
    state.callLink.close();
    state.callLink = null;
  }
  if (state.callStream) {
    for (const track of state.callStream.getTracks()) track.stop();
    state.callStream = null;
  }
  state.pendingCallSignals = [];
  state.callMuted = false;
  state.callCamOn = true;
  state.callVideoLive = false;
  state.call = null;
  renderCall();
}

/* ---------------------------------------------------------------- friends */

function renderFriendBadge() {
  const count = state.friendRequests.length;
  const el = $('#friendReqCount');
  if (el) {
    el.hidden = count === 0;
    el.textContent = count > 9 ? '9+' : String(count);
  }
  paintFriendButton();
  renderFriendRequestList();
  renderFriendsList();
}

function requestRows(list) {
  return list
    .map((r) => `<div class="friend-row">
      ${avatarHTML(r.from)}
      <button class="friend-meta friend-open" type="button" data-profile="${esc(r.from.id)}"><strong>${esc(r.from.nickname)}</strong><span>${r.from.age} · ${shortTime(r.at)}</span></button>
      <div class="friend-actions">
        <button class="btn primary sm" type="button" data-accept="${r.id}">Accept</button>
        <button class="btn ghost sm" type="button" data-decline="${r.id}">Decline</button>
      </div>
    </div>`)
    .join('');
}

function renderFriendRequestList() {
  const html = state.friendRequests.length
    ? requestRows(state.friendRequests)
    : '<p class="empty">No friend requests right now.</p>';
  const modalBox = $('#friendRequestList');
  if (modalBox) modalBox.innerHTML = html;
  const inlineBox = $('#friendRequestsInline');
  if (inlineBox) inlineBox.innerHTML = html;
}

function renderFriendsList() {
  const box = $('#friendsList');
  if (!box) return;
  if (!state.friendsDetail.length) {
    box.innerHTML = '<p class="empty">No friends yet — search for someone above.</p>';
    return;
  }
  box.innerHTML = state.friendsDetail
    .map((friend) => `<div class="friend-row">
      ${avatarHTML(friend)}
      <button class="friend-meta friend-open" type="button" data-profile="${esc(friend.id)}">
        <strong>${esc(friend.nickname)}</strong>
        <span>${friend.age ? `${friend.age} · ` : ''}${esc(friend.about || 'View profile')}</span>
      </button>
      <div class="friend-actions">
        <button class="btn ghost sm" type="button" data-profile="${esc(friend.id)}">Profile</button>
      </div>
    </div>`)
    .join('');
}

function setFriends(list) {
  state.friendsDetail = Array.isArray(list) ? list : [];
  state.friends = new Set(state.friendsDetail.map((f) => f.id));
  renderBadgeOnly();
  renderFriendsList();
  renderGroupFriendList();
  renderFriendSearchResults();
}

function renderBadgeOnly() {
  const count = state.friendRequests.length;
  const el = $('#friendReqCount');
  if (el) {
    el.hidden = count === 0;
    el.textContent = count > 9 ? '9+' : String(count);
  }
  paintFriendButton();
}

function friendRowStatus(user) {
  if (user.friend || state.friends.has(user.id)) return '<span class="pill">Friends</span>';
  if (user.incoming || state.friendRequests.some((r) => r.from?.id === user.id)) {
    return `<button class="btn primary sm" type="button" data-accept-from="${esc(user.id)}">Accept</button>`;
  }
  if (user.requested || state.friendSent.has(user.id)) return '<span class="pill">Requested</span>';
  return `<button class="btn primary sm" type="button" data-add-friend="${esc(user.id)}">Add</button>`;
}

function renderFriendSearchResults() {
  const box = $('#friendSearchResults');
  if (!box) return;
  if (!state.friendResults.length) return;
  box.innerHTML = state.friendResults
    .map((user) => `<div class="friend-row">
      ${avatarHTML(user)}
      <button class="friend-meta friend-open" type="button" data-profile="${esc(user.id)}">
        <strong>${esc(user.nickname)}</strong><span>${user.age ? `${user.age} · ` : ''}${esc(user.about || 'No bio yet')}</span>
      </button>
      <div class="friend-actions">${friendRowStatus(user)}</div>
    </div>`)
    .join('');
}

function searchFriends(q) {
  const box = $('#friendSearchResults');
  if (!state.socket?.connected) return toast('Still connecting — one moment.', 'bad');
  state.socket.emit('friend:search', { q }, (res) => {
    if (res?.error) return toast(res.error, 'bad');
    state.friendResults = res.users || [];
    if (!state.friendResults.length) {
      if (box) box.innerHTML = `<p class="empty">Nobody matches “${esc(q)}”. Try another nickname.</p>`;
      return;
    }
    renderFriendSearchResults();
  });
}

function sendFriendRequest(userId) {
  state.socket.emit('friend:request', { targetId: userId }, (res) => {
    if (res?.error) return toast(res.error, 'bad');
    state.friendSent.add(userId);
    state.friendResults = state.friendResults.map((u) => (u.id === userId ? { ...u, requested: true } : u));
    if (state.friendProfile?.id === userId) {
      state.friendProfile = { ...state.friendProfile, requested: true };
    }
    renderFriendSearchResults();
    renderFriendProfile();
    renderMeet();
    toast('Friend request sent.');
  });
}

function openFriendProfile(user) {
  if (!user?.id) return;
  state.friendProfile = { ...user };
  renderFriendProfile();
  $('#profileModal').hidden = false;
  fetch(`/api/users/${encodeURIComponent(user.id)}`, {
    headers: { Authorization: `Bearer ${state.token}` },
  })
    .then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not load that profile.');
      state.friendProfile = { ...state.friendProfile, ...data.profile };
      renderFriendProfile();
    })
    .catch((err) => { $('#friendProfileErr').textContent = err.message; });
}

function renderFriendProfile() {
  const p = state.friendProfile;
  if (!p) return;
  paintAvatar($('#friendProfileAvatar'), p);
  $('#friendProfileName').textContent = p.nickname || 'Member';
  $('#friendProfileAge').textContent = p.age ? `${p.age} years old` : 'Member';
  $('#friendProfileAbout').textContent = p.about || 'No bio yet.';
  $('#friendProfileFriends').textContent = Number.isFinite(p.friendCount) ? String(p.friendCount) : '—';
  $('#friendProfilePosts').textContent = Number.isFinite(p.postCount) ? String(p.postCount) : '—';
  $('#friendProfileJoined').textContent = p.joinedAt
    ? new Date(p.joinedAt).toLocaleDateString([], { month: 'short', year: 'numeric' })
    : '—';
  $('#friendProfileErr').textContent = '';

  const msg = $('#friendProfileMessage');
  if (!msg) return;
  const isFriend = Boolean(p.friend) || state.friends.has(p.id);
  const incoming = Boolean(p.incomingRequestId) || state.friendRequests.some((r) => r.from?.id === p.id);
  const requested = Boolean(p.requested) || state.friendSent.has(p.id);
  msg.classList.toggle('ghost', !isFriend);
  if (isFriend) {
    msg.textContent = 'Message';
    msg.disabled = false;
    msg.dataset.profileAction = 'message';
    msg.title = 'Open a chat with them';
  } else if (incoming) {
    msg.textContent = 'Accept request';
    msg.disabled = false;
    msg.dataset.profileAction = 'accept';
    msg.title = 'Accept their friend request to start chatting';
  } else if (requested) {
    msg.textContent = 'Request sent';
    msg.disabled = true;
    msg.dataset.profileAction = 'requested';
    msg.title = 'You can message them once they accept';
  } else {
    msg.textContent = 'Add friend';
    msg.disabled = false;
    msg.dataset.profileAction = 'add';
    msg.title = 'Send a friend request — chats unlock when they accept';
  }
}

function handleProfileAction() {
  const p = state.friendProfile;
  const msg = $('#friendProfileMessage');
  if (!p?.id || !msg) return;
  const action = msg.dataset.profileAction;
  if (action === 'message') return messageFriend();
  if (action === 'add') return sendFriendRequest(p.id);
  if (action === 'requested') return toast('Friend request already sent — you can message them once they accept.');
  if (action === 'accept') {
    const request = state.friendRequests.find((r) => r.from?.id === p.id);
    if (!request) return toast('That request is no longer available.', 'bad');
    state.socket.emit('friend:respond', { requestId: request.id, accept: true }, (res) => {
      if (res?.error) return toast(res.error, 'bad');
      state.friendProfile = { ...state.friendProfile, friend: true, incomingRequestId: null };
      renderFriendProfile();
    });
  }
}

function messageFriend() {
  const p = state.friendProfile;
  if (!p?.id) return;
  if (!p.friend && !state.friends.has(p.id)) {
    toast('Add them as a friend first — you can message once they accept.', 'bad');
    return;
  }
  const existing = state.conversations.find((c) => !c.group && c.partner?.id === p.id)?.id || p.conversationId;
  $('#profileModal').hidden = true;
  if (existing) {
    setView('chats');
    openConversation(existing);
    return;
  }
  state.socket.emit('chat:add', { targetId: p.id }, (res) => {
    if (res?.error) return toast(res.error, 'bad');
    upsertConversation(res.conversation);
    setView('chats');
    openConversation(res.conversation.id);
  });
}

/* ------------------------------------------------------------------ groups */

function renderGroupFriendList() {
  const box = $('#groupFriendList');
  if (!box) return;
  if (!state.friendsDetail.length) {
    box.innerHTML = '<p class="empty">Add friends first — search for people in the Friends menu.</p>';
    return;
  }
  box.innerHTML = state.friendsDetail
    .map((friend) => `<label class="pick-row">
      <input type="checkbox" data-group-pick="${esc(friend.id)}" ${state.groupPicked.has(friend.id) ? 'checked' : ''}>
      ${avatarHTML(friend)}
      <span class="friend-meta"><strong>${esc(friend.nickname)}</strong><span>${friend.age ? `${friend.age} · ` : ''}${esc(friend.about || '')}</span></span>
    </label>`)
    .join('');
}

function openGroupModal() {
  state.groupPicked = new Set();
  const name = $('#groupName');
  if (name) name.value = '';
  $('#groupErr').textContent = '';
  renderGroupFriendList();
  $('#groupModal').hidden = false;
  name?.focus();
}

function closeGroupModal() {
  $('#groupModal').hidden = true;
}

function createGroup() {
  const name = $('#groupName').value.trim();
  const memberIds = [...state.groupPicked];
  const err = $('#groupErr');
  err.textContent = '';
  if (name.length < 2) { err.textContent = 'Give the group a name (2–40 characters).'; return; }
  if (!memberIds.length) { err.textContent = 'Pick at least one friend for the group.'; return; }
  const btn = $('#groupCreate');
  btn.disabled = true;
  state.socket.emit('group:create', { name, memberIds }, (res) => {
    btn.disabled = false;
    if (res?.error) { err.textContent = res.error; return; }
    closeGroupModal();
    upsertConversation(res.conversation);
    setView('chats');
    openConversation(res.conversation.id);
    toast(`Group “${res.conversation.partner.nickname}” created.`);
  });
}

/* -------------------------------------------------------------------- feed */

async function loadFeed() {
  const list = $('#postList');
  if (!list) return;
  if (!state.posts.length) list.innerHTML = '<p class="hint" style="text-align:center;padding:1rem">Loading posts…</p>';
  try {
    const res = await fetch('/api/posts', { headers: { Authorization: `Bearer ${state.token}` } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not load the feed.');
    state.posts = data.posts || [];
    renderFeed();
  } catch (err) {
    if (list) list.innerHTML = `<p class="empty">${esc(err.message)}</p>`;
  }
}

function renderFeed() {
  const list = $('#postList');
  if (!list) return;
  if (!state.posts.length) {
    list.innerHTML = '<p class="empty">No posts yet. Be the first to share something.</p>';
    return;
  }
  list.innerHTML = state.posts
    .map((post) => {
      const comments = (post.comments || []).length
        ? post.comments.map((c) => `<div class="comment">
            <button class="comment-who" type="button" data-profile="${esc(c.author.id)}">${esc(c.author.nickname)}</button>
            <span>${esc(c.text)}</span>
            <time>${shortTime(c.at)}</time>
          </div>`).join('')
        : '';
      const vis = post.visibility && post.visibility !== 'public'
        ? `<span class="post-vis">${POST_VIS_LABELS[post.visibility] || ''}</span>`
        : '';
      return `<article class="post" data-post="${esc(post.id)}">
        <header class="post-head">
          <button class="post-author" type="button" data-profile="${esc(post.author.id)}">
            ${avatarHTML(post.author)}
            <span><strong>${esc(post.author.nickname)}</strong><small>${post.author.age ? `${post.author.age} · ` : ''}${shortTime(post.at)}</small></span>
          </button>
          ${vis}
        </header>
        ${post.text ? `<p class="post-text">${esc(post.text)}</p>` : ''}
        ${postMediaHTML(post.media)}
        <div class="post-actions">
          <button class="post-btn ${post.likedByMe ? 'liked' : ''}" type="button" data-like="${esc(post.id)}">♥ ${post.likeCount}</button>
          <span class="post-btn">💬 ${(post.comments || []).length}</span>
        </div>
        <div class="post-comments">${comments}</div>
        <form class="comment-form" data-comment-form="${esc(post.id)}">
          <input maxlength="500" placeholder="Write a comment…" autocomplete="off">
          <button class="btn primary sm" type="submit">Send</button>
        </form>
      </article>`;
    })
    .join('');
}

function formatBytes(size) {
  const n = Number(size) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(n >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return n ? `${n} B` : '';
}

const POST_VIS_LABELS = { friends: '👥 Friends only', private: '🔒 Only me' };

function postMediaHTML(media) {
  if (!media?.url) return '';
  const mime = String(media.mime || '');
  if (mime.startsWith('image/')) {
    return `<a class="post-media" href="${esc(media.url)}" target="_blank" rel="noopener"><img src="${esc(media.url)}" alt="${esc(media.name || 'Photo')}" loading="lazy"></a>`;
  }
  if (mime.startsWith('video/')) {
    return `<video class="post-media" src="${esc(media.url)}" controls playsinline preload="metadata"></video>`;
  }
  if (mime.startsWith('audio/')) {
    return `<audio class="post-audio" src="${esc(media.url)}" controls preload="metadata"></audio>`;
  }
  return `<a class="post-file" href="${esc(media.url)}" download="${esc(media.name || 'file')}" target="_blank" rel="noopener">
    <span class="post-file-icon" aria-hidden="true">📎</span>
    <span class="post-file-meta"><strong>${esc(media.name || 'Attached file')}</strong><small>${esc(media.mime || 'File')}${media.size ? ` · ${formatBytes(media.size)}` : ''}</small></span>
  </a>`;
}

// The post box stays a single line until someone taps it. Then the file
// buttons, the privacy choice and the Post button appear.
function setPostOpen(open) {
  const form = $('#postForm');
  if (!form) return;
  const next = Boolean(open);
  if (next === !form.classList.contains('is-collapsed')) return;
  form.classList.toggle('is-collapsed', !next);
  const more = $('#postMore');
  if (more) more.hidden = !next;
  if (next) $('#postInput')?.focus();
}

function renderPostDraft() {
  const box = $('#postAttachPreview');
  if (!box) return;
  if (state.postDraftUrl) {
    URL.revokeObjectURL(state.postDraftUrl);
    state.postDraftUrl = null;
  }
  const file = state.postDraft;
  box.hidden = !file;
  box.innerHTML = '';
  if (!file) return;
  const type = String(file.type || '');
  let preview = '<span class="post-file-icon" aria-hidden="true">📎</span>';
  if (type.startsWith('image/') || type.startsWith('video/')) {
    state.postDraftUrl = URL.createObjectURL(file);
    preview = type.startsWith('image/')
      ? `<img src="${state.postDraftUrl}" alt="Attachment preview">`
      : `<video src="${state.postDraftUrl}" muted playsinline preload="metadata"></video>`;
  }
  box.innerHTML = `${preview}
    <div class="post-attach-meta"><strong>${esc(file.name || 'Attachment')}</strong><small>${esc(type || 'File')}${file.size ? ` · ${formatBytes(file.size)}` : ''}</small></div>
    <button class="policy-close" type="button" data-post-detach aria-label="Remove attachment">&times;</button>`;
}

function setPostDraft(file) {
  if (!file) return;
  if (file.size > 25 * 1024 * 1024) return toast('Files must be 25 MB or smaller.', 'bad');
  state.postDraft = file;
  renderPostDraft();
}

function clearPostDraft() {
  state.postDraft = null;
  renderPostDraft();
}

function replacePost(post) {
  if (!post?.id) return;
  state.posts = state.posts.map((p) => (p.id === post.id ? post : p));
  renderFeed();
}

async function toggleLike(postId) {
  const { ok, data } = await postJson(`/api/posts/${encodeURIComponent(postId)}/like`, {}, state.token);
  if (!ok) return toast(data.error || 'Could not like that post.', 'bad');
  replacePost(data.post);
}

async function addComment(postId, text) {
  const { ok, data } = await postJson(`/api/posts/${encodeURIComponent(postId)}/comments`, { text }, state.token);
  if (!ok) return toast(data.error || 'Could not add the comment.', 'bad');
  replacePost(data.post);
}

function openFriends() {
  renderFriendRequestList();
  $('#friendsModal').hidden = false;
}

function closeFriends() {
  $('#friendsModal').hidden = true;
}

function paintFriendButton() {
  const btn = $('#friendBtn');
  const partner = state.activeConv?.partner;
  if (!btn || !partner) return;
  const isFriend = state.friends.has(partner.id);
  const incoming = state.friendRequests.some((r) => r.from?.id === partner.id);
  const sent = state.friendSent.has(partner.id);
  btn.innerHTML = isFriend ? icons.userCheck : icons.userPlus;
  btn.classList.toggle('added', isFriend);
  btn.disabled = isFriend;
  btn.title = isFriend ? 'Friends' : incoming ? 'They sent you a friend request' : sent ? 'Friend request sent' : 'Send friend request';
  btn.setAttribute('aria-label', btn.title);
}

/* ------------------------------------------------------------------- auth */

// "Remember me" decides where the token lives: localStorage survives closing
// the browser, sessionStorage ends with the tab session.
function saveSession(token, user, remember = true) {
  state.token = token;
  state.user = user;
  try {
    if (remember) {
      localStorage.setItem(REMEMBER_KEY, token);
      sessionStorage.removeItem(TOKEN_KEY);
    } else {
      sessionStorage.setItem(TOKEN_KEY, token);
      localStorage.removeItem(REMEMBER_KEY);
    }
  } catch {
    sessionStorage.setItem(TOKEN_KEY, token);
  }
  rememberAccount(user);
}

function clearSession() {
  state.token = null;
  sessionStorage.removeItem(TOKEN_KEY);
  try { localStorage.removeItem(REMEMBER_KEY); } catch { /* storage blocked */ }
}

// Accounts used on this device, newest first, so "Change account" can offer a
// one-tap switch back without keeping any credentials.
const ACCOUNTS_KEY = 'ntm.accounts';

function savedAccounts() {
  try {
    const list = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || '[]');
    return Array.isArray(list) ? list.filter((a) => a && a.email) : [];
  } catch { return []; }
}

function rememberAccount(user) {
  if (!user?.email) return;
  try {
    const rest = savedAccounts().filter((a) => a.email !== user.email);
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify([{
      email: user.email,
      nickname: user.nickname || '',
    }, ...rest].slice(0, 3)));
  } catch { /* storage blocked */ }
}

// Sign out here and land on the log-in screen with the chosen Gmail filled in.
function changeAccount(email) {
  try { localStorage.setItem('ntm.prefill', email || ''); } catch { /* storage blocked */ }
  signOut();
}

function setAuthTab(tab) {
  for (const btn of $$('[data-auth-tab]')) btn.classList.toggle('is-active', btn.dataset.authTab === tab);
  const login = $('#loginForm');
  const signup = $('#signupForm');
  const verify = $('#verifyForm');
  if (!login || !signup) return;
  login.hidden = tab !== 'login';
  signup.hidden = tab !== 'signup';
  if (verify) verify.hidden = true;
  const reset = $('#resetForm');
  if (reset) reset.hidden = true;
  authError('#loginErr', '');
  authError('#gateErr', '');
}

function showResetForm() {
  $('#loginForm').hidden = true;
  $('#signupForm').hidden = true;
  $('#verifyForm').hidden = true;
  const form = $('#resetForm');
  form.hidden = false;
  const typed = $('#loginEmail').value.trim();
  if (typed && !$('#resetEmail').value) $('#resetEmail').value = typed;
  $('#resetHint').textContent = 'Enter your Gmail and we will email you a 6-digit code to set a new password.';
  $('#resetFine').textContent = spamHint('Your other devices are signed out once the password changes.');
  authError('#resetErr', '');
  $('#resetEmail').focus();
}

function showGate() {
  $('#gate').hidden = false;
  $('#shell').hidden = true;
  setAuthTab('login');
}

function authError(sel, message) {
  const node = $(sel);
  if (node) node.textContent = message || '';
}

// Keep the mail provider's own explanation next to the friendly message so a
// rejected send says why instead of just "could not be sent".
function mailProblem(data) {
  const base = data?.error || 'The code email could not be sent.';
  return data?.detail ? `${base} (${data.detail})` : base;
}

// The code is sent from a personal Gmail that the recipient has never written
// to, which Gmail often files as spam. Saying exactly what to do about it is
// the only thing the app can do from this side.
function spamHint(tail = '') {
  const from = state.config.emailFrom;
  const who = from ? `add ${from} to your Contacts` : 'add the sender to your Contacts';
  return `Nothing in your inbox? Check Spam and Promotions. If the code is there, open it and tap Report not spam, then ${who} — Gmail puts later codes in your inbox. ${tail}`.trim();
}

// Keeps a resend button honest about the server's 45-second cooldown.
const cooldownTimers = new Map();

function startCooldown(btn, label, seconds = 45) {
  if (!btn) return;
  clearInterval(cooldownTimers.get(btn));
  let left = seconds;
  btn.disabled = true;
  btn.textContent = `${label} in ${left}s`;
  const timer = setInterval(() => {
    left -= 1;
    if (left <= 0) {
      clearInterval(timer);
      cooldownTimers.delete(btn);
      btn.disabled = false;
      btn.textContent = label;
      return;
    }
    btn.textContent = `${label} in ${left}s`;
  }, 1000);
  cooldownTimers.set(btn, timer);
}

async function postJson(url, body, token) {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body || {}),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

async function submitLogin(event) {
  event.preventDefault();
  authError('#loginErr', '');
  if (!$('#loginAgree').checked) return authError('#loginErr', 'Accept the Terms of Service and the Privacy Policy to log in.');
  const btn = $('#loginBtn');
  btn.disabled = true;
  btn.textContent = 'Logging in…';
  try {
    const { ok, data } = await postJson('/api/auth/login', {
      email: $('#loginEmail').value.trim(),
      password: $('#loginPassword').value,
    });
    if (!ok) return authError('#loginErr', data.error || 'Could not log in.');
    saveSession(data.token, data.user, $('#loginRemember')?.checked !== false);
    connect();
  } catch {
    authError('#loginErr', 'Network error — try again.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Log in';
  }
}

async function submitSignup(event) {
  event.preventDefault();
  authError('#gateErr', '');
  const password = $('#signupPassword').value;
  const confirm = $('#signupConfirm').value;
  if (password.length < 8) return authError('#gateErr', 'Use a password with at least 8 characters.');
  if (password !== confirm) return authError('#gateErr', 'The two passwords do not match.');
  if (!$('#agree').checked) return authError('#gateErr', 'Agree to the community rules to create an account.');

  const btn = $('#signupBtn');
  btn.disabled = true;
  btn.textContent = 'Sending code…';
  try {
    const payload = {
      name: $('#nickname').value.trim(),
      birthdate: $('#dob').value,
      email: $('#signupEmail').value.trim(),
      password,
      confirmPassword: confirm,
      agree: true,
    };
    const { ok, data } = await postJson('/api/auth/signup', payload);
    if (!ok) return authError('#gateErr', mailProblem(data));
    state.pendingEmail = data.email || payload.email;
    openCodeStep(state.pendingEmail);
  } catch {
    authError('#gateErr', 'Network error — try again.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Create account';
  }
}

function openCodeStep(email) {
  $('#loginForm').hidden = true;
  $('#signupForm').hidden = true;
  $('#verifyForm').hidden = false;
  $('#verifyHint').textContent = `We emailed a 6-digit code to ${email}. Enter it below to finish.`;
  const fine = $('#verifyFine');
  if (fine) fine.textContent = spamHint('It can take a minute to arrive.');
  authError('#verifyErr', '');
  setTimeout(() => startCooldown($('#verifyResend'), "Didn't get it? Send a new code"), 1);
  const code = $('#verifyCode');
  code.value = '';
  code.focus();
}

async function submitCode(event) {
  event.preventDefault();
  authError('#verifyErr', '');
  const code = $('#verifyCode').value.replace(/\D/g, '');
  if (code.length !== 6) return authError('#verifyErr', 'Enter the 6-digit code from the email.');
  const btn = $('#verifyBtn');
  btn.disabled = true;
  btn.textContent = 'Checking…';
  try {
    const { ok, data } = await postJson('/api/auth/verify', { email: state.pendingEmail, code });
    if (!ok) return authError('#verifyErr', data.error || 'That code did not work.');
    saveSession(data.token, data.user, true);
    toast(`Welcome, ${data.user.nickname}.`);
    connect();
  } catch {
    authError('#verifyErr', 'Network error — try again.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Confirm and continue';
  }
}

async function resendCode() {
  if (!state.pendingEmail) return setAuthTab('signup');
  authError('#verifyErr', '');
  const btn = $('#verifyResend');
  const label = "Didn't get it? Send a new code";
  btn.disabled = true;
  btn.textContent = 'Sending…';
  try {
    const { ok, data } = await postJson('/api/auth/resend', { email: state.pendingEmail });
    if (!ok) {
      btn.disabled = false;
      btn.textContent = label;
      return authError('#verifyErr', mailProblem(data));
    }
    $('#verifyHint').textContent = `A new 6-digit code is on its way to ${state.pendingEmail}. Check Spam and Promotions too.`;
    toast('New code sent — give it a minute.');
    startCooldown(btn, label);
  } catch {
    btn.disabled = false;
    btn.textContent = label;
    authError('#verifyErr', 'Network error — try again.');
  }
}

/* --------------------------------------------------- forgot password */

async function sendResetCode() {
  authError('#resetErr', '');
  const email = ($('#resetEmail').value || '').trim();
  if (!email) return authError('#resetErr', 'Enter the Gmail on your account.');
  const btn = $('#resetSend');
  const label = 'Send me a code';
  btn.disabled = true;
  btn.textContent = 'Sending…';
  try {
    const { ok, data } = await postJson('/api/auth/forgot', { email });
    if (!ok) {
      btn.disabled = false;
      btn.textContent = label;
      return authError('#resetErr', mailProblem(data));
    }
    $('#resetHint').textContent = `If ${email} has an account here, a 6-digit code is on its way. Enter it below with a new password.`;
    toast('Code sent — check your inbox and Spam.');
    startCooldown(btn, label);
    $('#resetCode').focus();
  } catch {
    btn.disabled = false;
    btn.textContent = label;
    authError('#resetErr', 'Network error — try again.');
  }
}

async function submitReset(event) {
  event.preventDefault();
  authError('#resetErr', '');
  const email = $('#resetEmail').value.trim();
  const code = $('#resetCode').value.replace(/\D/g, '');
  const password = $('#resetPassword').value;
  const confirm = $('#resetConfirm').value;
  if (!email) return authError('#resetErr', 'Enter the Gmail on your account.');
  if (code.length !== 6) return authError('#resetErr', 'Enter the 6-digit code from the email.');
  if (password.length < 8) return authError('#resetErr', 'Use a password with at least 8 characters.');
  if (password !== confirm) return authError('#resetErr', 'The two passwords do not match.');
  const btn = $('#resetBtn');
  btn.disabled = true;
  btn.textContent = 'Saving…';
  try {
    const { ok, data } = await postJson('/api/auth/reset', { email, code, password, confirmPassword: confirm });
    if (!ok) return authError('#resetErr', data.error || 'Could not set the new password.');
    saveSession(data.token, data.user, $('#loginRemember')?.checked !== false);
    toast(`Password changed. Welcome back, ${data.user.nickname}.`);
    connect();
  } catch {
    authError('#resetErr', 'Network error — try again.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Set new password';
  }
}

function renderAccounts() {
  const body = $('#accountsBody');
  if (!body) return;
  const email = state.user?.email || '';
  const others = savedAccounts().filter((a) => a.email !== email);
  body.innerHTML = `
    <div class="account-row">
      <span class="account-badge">@</span>
      <div class="account-meta"><strong>Signed in as</strong><span>${esc(state.user?.nickname || '')} · ${esc(email)}</span></div>
      <span class="pill">Confirmed</span>
    </div>
    <div class="account-actions">
      <button class="btn ghost" type="button" id="changeAccountBtn">Change account</button>
    </div>
    ${others.length ? `<p class="fine">Used on this device before</p>
    <div class="account-list">${others.map((a) => `
      <button class="account-switch" type="button" data-switch="${esc(a.email)}">
        <span class="account-badge">@</span>
        <span class="account-meta"><strong>${esc(a.nickname || a.email)}</strong><small>${esc(a.email)}</small></span>
      </button>`).join('')}</div>` : ''}
    <p class="fine">Change account signs you out of this device and opens the log-in screen with that Gmail already filled in.</p>`;
  $('#changeAccountBtn')?.addEventListener('click', () => changeAccount(email));
  for (const btn of $$('[data-switch]', body)) {
    btn.addEventListener('click', () => changeAccount(btn.dataset.switch));
  }
}

/* ----------------------------------------------------------------- report */

function openReport(user) {
  if (!user) return;
  state.reportTarget = user;
  $('#reportName').textContent = user.nickname;
  $('#reportReason').value = '';
  $('#reportDetails').value = '';
  $('#reportErr').textContent = '';
  $('#reportModal').hidden = false;
  $('#reportReason').focus();
}

function closeReport() {
  $('#reportModal').hidden = true;
  state.reportTarget = null;
}

$('#reportCancel').addEventListener('click', closeReport);
$('#reportModal').addEventListener('click', (e) => {
  if (e.target === $('#reportModal')) closeReport();
});

$('#reportForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const target = state.reportTarget;
  if (!target) return;
  const reason = $('#reportReason').value;
  if (!reason) return ($('#reportErr').textContent = 'Choose a reason for the report.');
  const btn = $('#reportSubmit');
  btn.disabled = true;
  state.socket.emit('report:create', {
    targetId: target.id,
    reason,
    details: $('#reportDetails').value.trim(),
  }, (res) => {
    btn.disabled = false;
    if (res?.error) return ($('#reportErr').textContent = res.error);
    closeReport();
    toast(`Report sent. Thanks — ${target.nickname} will not be told.`);
  });
});

/* ------------------------------------------------------------------ views */

function setView(view) {
  if (view !== 'meet' && state.cinema) setCinema(false);
  state.view = view;
  for (const section of $$('.view')) section.hidden = section.id !== `view-${view}`;
  for (const tab of $$('.tab')) tab.classList.toggle('is-active', tab.dataset.view === view);
  if (view === 'chats') {
    renderConversations();
    if (!state.activeConv) $('#threadEmpty').hidden = false;
  }
  if (view === 'friends') {
    renderFriendRequestList();
    renderFriendsList();
  }
  if (view === 'feed') loadFeed();
  if (view === 'profile') renderProfile();
  if (view === 'meet') renderMeet();
}

function renderProfile() {
  const user = state.user;
  if (!user) return;
  paintAvatar($('#profileAvatar'), user);
  $('#profileName').textContent = user.nickname;
  $('#profileAge').textContent = `${user.age} years old`;
  $('#profileAbout').textContent = user.about || 'No bio yet — add one below.';
  $('#statChats').textContent = String(state.conversations.length);
  $('#statJoined').textContent = new Date(user.joinedAt).toLocaleDateString([], { month: 'short', year: 'numeric' });
  $('#editNickname').value = user.nickname;
  $('#editAbout').value = user.about || '';
  $('#profileErr').textContent = '';
  renderAccounts();
}

function renderMeChip() {
  const user = state.user;
  if (!user) return;
  $('#meChip').innerHTML = `${avatarHTML(user)}<div class="meta">
    <div class="name">${esc(user.nickname)}</div>
    <div class="age">18+ verified</div>
  </div>`;
}

function enterApp() {
  $('#gate').hidden = true;
  $('#shell').hidden = false;
  renderMeChip();
  renderMeet();
  renderConversations();
  setView(state.view || 'meet');
}

/* ---------------------------------------------------------------- socket */

function connect() {
  if (state.socket) {
    state.socket.removeAllListeners();
    state.socket.disconnect();
  }
  const socket = io({ auth: { token: state.token } });
  state.socket = socket;

  socket.on('connect_error', (err) => {
    if (/unauthorized/i.test(err.message || '')) return signOut();
    toast('Connecting…', 'bad');
  });

  socket.on('disconnect', () => {
    clearInterval(state.searchTicker);
    if (state.room) teardownRoom();
    state.queueing = false;
    renderMeet();
  });

  socket.on('session:ready', (payload) => {
    state.user = payload.user;
    state.conversations = payload.conversations || [];
    state.friendsDetail = payload.friendsDetail || [];
    state.friends = new Set(payload.friends || []);
    state.friendRequests = payload.friendRequests || [];
    state.friendSent = new Set(payload.friendSent || []);
    sortConversations();
    enterApp();
    renderFriendBadge();
  });

  socket.on('session:invalid', () => signOut());

  socket.on('queue:searching', () => {
    if (!state.room) {
      state.queueing = true;
      state.searchStartedAt = state.searchStartedAt || Date.now();
      renderMeet();
    }
  });

  socket.on('queue:left', () => {
    state.queueing = false;
    if (!state.room) renderMeet();
  });

  socket.on('match:found', (payload) => {
    handleMatch(payload).catch((err) => {
      console.warn(err);
      toast('Could not start the video — you can still chat.', 'bad');
    });
  });

  socket.on('room:ended', ({ reason }) => {
    const requeue = reason === 'next' || reason === 'partner-next';
    const hadRoom = Boolean(state.room);
    state.queueing = requeue;
    if (hadRoom) teardownRoom({ keepMedia: requeue });
    if (reason === 'partner-left') toast('They left the call.', 'bad');
    else if (reason === 'partner-next') toast('They moved on — finding someone new…');
    renderMeet();
  });

  socket.on('room:message', ({ from, text }) => {
    if (!state.room) return;
    state.roomMessages.push({
      text: String(text || '').slice(0, 500),
      mine: false,
      name: from?.nickname || 'Them',
      at: Date.now(),
    });
    setRoomChat(true);
    renderRoomChat();
  });

  socket.on('rtc:signal', ({ roomId, callId, data }) => {
    if (roomId) {
      if (state.link) state.link.handle(data);
      else state.pendingRoomSignals.push(data);
      return;
    }
    if (callId) {
      if (state.callLink) state.callLink.handle(data);
      else state.pendingCallSignals.push(data);
    }
  });

  socket.on('conversation:new', (conv) => {
    if (!conv?.partner || conv.partner.id === state.user.id) return;
    upsertConversation({ ...conv, last: conv.last || state.messages[conv.id]?.slice(-1)[0] || null });
  });

  socket.on('dm:new', ({ message, conversationId }) => {
    const conv = state.conversations.find((c) => c.id === conversationId);
    if (conv) {
      conv.last = message;
      conv.updatedAt = message.at;
    }
    const list = state.messages[conversationId] || (state.messages[conversationId] = []);
    if (!list.some((m) => m.id === message.id)) list.push(message);

    sortConversations();
    const isActive = state.activeConv?.id === conversationId;
    if (isActive) {
      renderThread();
      $('#typingRow').hidden = true;
    } else if (message.from !== state.user.id) {
      state.unread[conversationId] = (state.unread[conversationId] || 0) + 1;
    }
    renderConversations();
    updateChatCount();
  });

  socket.on('dm:typing', ({ conversationId, name }) => {
    if (state.activeConv?.id !== conversationId) return;
    const row = $('#typingRow');
    row.hidden = false;
    const who = state.activeConv.group ? (name || 'Someone') : state.activeConv.partner.nickname;
    row.textContent = `${who} is typing…`;
    clearTimeout(state.typingTimer);
    state.typingTimer = setTimeout(() => { row.hidden = true; }, 2600);
  });

  socket.on('dm:update', ({ message, conversationId }) => {
    if (!message || !conversationId) return;
    const conv = state.conversations.find((c) => c.id === conversationId);
    const list = state.messages[conversationId] || (state.messages[conversationId] = []);
    const index = list.findIndex((m) => m.id === message.id);
    if (index >= 0) list[index] = message;
    else list.push(message);
    if (conv) {
      conv.last = list[list.length - 1] || null;
      conv.updatedAt = message.at || conv.updatedAt;
      sortConversations();
      renderConversations();
    }
    if (state.editing?.id === message.id && message.deleted) clearCompose();
    if (state.activeConv?.id === conversationId) renderThread();
  });

  socket.on('dm:removed', ({ conversationId, messageId }) => {
    const list = state.messages[conversationId] || [];
    const index = list.findIndex((m) => m.id === messageId);
    if (index >= 0) list.splice(index, 1);
    const conv = state.conversations.find((c) => c.id === conversationId);
    if (conv) {
      conv.last = list[list.length - 1] || null;
      renderConversations();
    }
    if (state.activeConv?.id === conversationId) renderThread();
  });

  socket.on('presence', ({ userId, online }) => {
    const conv = state.conversations.find((c) => c.partner?.id === userId);
    if (!conv) return;
    conv.online = online;
    if (state.activeConv?.id === conv.id) paintThreadHeader();
    renderConversations();
  });

  socket.on('call:incoming', ({ callId, from, video }) => {
    if (state.call) {
      socket.emit('call:decline', { callId });
      return;
    }
    state.callVideoLive = false;
    state.call = { id: callId, partner: from, state: 'incoming', video: Boolean(video), conversationId: state.activeConv?.id || null };
    renderCall();
  });

  socket.on('friends:list', ({ friends }) => {
    setFriends(friends || []);
  });

  socket.on('friend:incoming', ({ request }) => {
    if (!request?.from) return;
    if (!state.friendRequests.some((r) => r.id === request.id)) state.friendRequests.push(request);
    renderFriendBadge();
    renderMeet();
    if (state.friendProfile?.id === request.from.id) renderFriendProfile();
    toast(`${request.from.nickname} sent you a friend request.`);
  });

  socket.on('friend:resolved', ({ requestId, status, from, partner }) => {
    state.friendRequests = state.friendRequests.filter((r) => r.id !== requestId);
    if (partner?.id) state.friendSent.delete(partner.id);
    if (status === 'accepted' && partner?.id) {
      state.friends.add(partner.id);
      if (!state.friendsDetail.some((f) => f.id === partner.id)) {
        state.friendsDetail.push({
          id: partner.id,
          nickname: partner.nickname,
          age: partner.age,
          about: partner.about || '',
          hue: partner.hue,
          joinedAt: partner.joinedAt,
        });
      }
    }
    if (partner?.id && state.friendProfile?.id === partner.id) {
      state.friendProfile = {
        ...state.friendProfile,
        friend: status === 'accepted',
        requested: false,
        incomingRequestId: null,
      };
      renderFriendProfile();
    }
    renderFriendBadge();
    renderFriendSearchResults();
    renderMeet();
    if (partner && from === state.user.id) {
      toast(
        status === 'accepted' ? `${partner.nickname} accepted your friend request.` : `${partner.nickname} declined your friend request.`,
        status === 'accepted' ? '' : 'bad'
      );
    } else if (status === 'accepted' && partner) {
      toast(`You are now friends with ${partner.nickname}.`);
    }
  });

  socket.on('call:accepted', async ({ callId, offerer, partner }) => {
    if (!state.call || state.call.id !== callId) return;
    state.call.state = 'active';
    state.call.connectedAt = Date.now();
    if (partner) state.call.partner = partner;
    renderCall();
    clearTimeout(state.ringTimer);
    clearInterval(state.callTicker);
    state.callTicker = setInterval(() => {
      if (state.call?.state === 'active') renderCall();
    }, 1000);

    if (offerer === state.user.id) {
      if (!state.callStream) state.callStream = await getMedia({ video: Boolean(state.call.video), audio: true });
      createCallLink(true);
      await state.callLink?.start();
    } else if (!state.callLink) {
      createCallLink(false);
    }
  });

  socket.on('call:ended', ({ reason }) => {
    if (!state.call) return;
    if (reason === 'declined') toast('Call declined.', 'bad');
    else if (reason === 'cancelled') toast('Call cancelled.');
    else if (reason === 'partner-left') toast('They left the call.', 'bad');
    endCall({ remote: true });
  });
}

/* ------------------------------------------------------------------- init */

function signOut() {
  const token = state.token;
  if (token) {
    fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
  }
  clearSession();
  if (state.socket) {
    state.socket.removeAllListeners();
    state.socket.disconnect();
    state.socket = null;
  }
  cleanupCall();
  stopLocalMedia();
  window.location.reload();
}

function wirePasswordToggles() {
  for (const btn of $$('[data-pw]')) {
    btn.addEventListener('click', () => {
      const input = $(`#${btn.dataset.pw}`);
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? 'Hide' : 'Show';
      btn.setAttribute('aria-pressed', String(show));
      btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    });
  }
}

const POLICY_TITLES = { terms: 'Terms of Service', privacy: 'Privacy Policy' };

function wirePolicies() {
  const dialog = $('#policyDialog');
  if (!dialog) return;
  const title = $('#policyTitle');
  const body = $('#policyBody');
  for (const btn of $$('[data-policy]')) {
    btn.addEventListener('click', () => {
      const tpl = $(`#${btn.dataset.policy}Tpl`);
      if (!tpl) return;
      if (title) title.textContent = POLICY_TITLES[btn.dataset.policy] || 'Policies';
      if (body) {
        body.innerHTML = '';
        body.append(tpl.content.cloneNode(true));
      }
      dialog.scrollTop = 0;
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    });
  }
  $('#policyClose')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
}

function wireUI() {
  wirePasswordToggles();
  wirePolicies();
  $('#micBtn').innerHTML = icons.mic;
  $('#camBtn').innerHTML = icons.cam;
  $('#addBtn').innerHTML = icons.userPlus;
  $('#reportBtn').innerHTML = icons.flag;
  $('#callBtn').innerHTML = icons.phone;
  $('#videoCallBtn').innerHTML = icons.cam;
  $('#friendBtn').innerHTML = icons.userPlus;
  $('#threadReport').innerHTML = icons.flag;
  $('#attachImage').innerHTML = icons.image;
  $('#attachVideo').innerHTML = icons.video;
  $('#chatToggle').innerHTML = icons.chat;
  $('#fsBtn').innerHTML = icons.expand;
  const tabIcons = { meet: icons.meet, chats: icons.chat, friends: icons.users, feed: icons.spark, profile: icons.user };
  for (const tab of $$('.tabbar [data-view]')) {
    const slot = $('.ico', tab);
    if (slot && tabIcons[tab.dataset.view]) slot.innerHTML = tabIcons[tab.dataset.view];
  }
  $('#roomEmoji').innerHTML = ROOM_EMOJI.map((e) => `<button type="button" data-emoji="${e}" aria-label="Send ${e}">${e}</button>`).join('');
  $('#roomEmoji').addEventListener('click', (event) => {
    const btn = event.target.closest('[data-emoji]');
    if (btn) sendRoomMessage(btn.dataset.emoji);
  });
  $('#chatToggle').addEventListener('click', () => setRoomChat($('#roomChat').hidden));
  $('#roomChatClose').addEventListener('click', () => setRoomChat(false));
  $('#roomChatForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const input = $('#roomChatInput');
    sendRoomMessage(input.value);
    input.value = '';
  });
  $('#verifyResend').addEventListener('click', resendCode);
  $('#forgotLink').addEventListener('click', showResetForm);
  $('#resetSend').addEventListener('click', sendResetCode);
  $('#resetForm').addEventListener('submit', submitReset);
  $('#resetBack').addEventListener('click', () => setAuthTab('login'));

  $('#startBtn').addEventListener('click', startSearch);
  $('#cancelSearch').addEventListener('click', cancelSearch);
  for (const btn of $$('[data-auth-tab]')) btn.addEventListener('click', () => setAuthTab(btn.dataset.authTab));
  $('#loginForm').addEventListener('submit', submitLogin);
  $('#signupForm').addEventListener('submit', submitSignup);
  $('#verifyForm').addEventListener('submit', submitCode);
  $('#verifyBack').addEventListener('click', () => setAuthTab('signup'));

  $('#nextBtn').addEventListener('click', () => {
    if (state.socket?.connected) state.socket.emit('room:next');
  });

  $('#stopBtn').addEventListener('click', () => {
    state.socket?.emit('room:leave');
    state.queueing = false;
    teardownRoom();
  });

  $('#micBtn').addEventListener('click', () => {
    state.micOn = !state.micOn;
    if (state.localStream) {
      for (const track of state.localStream.getAudioTracks()) track.enabled = state.micOn;
    }
    syncMediaButtons();
  });

  $('#camBtn').addEventListener('click', () => {
    state.camOn = !state.camOn;
    if (state.localStream) {
      for (const track of state.localStream.getVideoTracks()) track.enabled = state.camOn;
    }
    paintLocalVideo();
  });

  $('#addBtn').addEventListener('click', () => {
    const partner = state.room?.partner;
    if (!partner) return;
    if (state.friends.has(partner.id)) return toast(`You are already friends with ${partner.nickname}.`);
    if (state.friendSent.has(partner.id)) return toast('Friend request already sent — you can message once they accept.');
    if (state.friendRequests.some((r) => r.from?.id === partner.id)) return openFriends();
    sendFriendRequest(partner.id);
  });

  $('#reportBtn').addEventListener('click', () => openReport(state.room?.partner));
  $('#threadReport').addEventListener('click', () => openReport(state.activeConv?.partner));

  $('#remoteVideo').addEventListener('click', () => {
    $('#remoteVideo').play().catch(() => {});
  });

  $('#callBtn').addEventListener('click', () => {
    if (!state.activeConv) return;
    if (state.call) return toast('You are already on a call.', 'bad');
    startCall(state.activeConv.partner, false);
  });

  $('#videoCallBtn').addEventListener('click', () => {
    if (!state.activeConv) return;
    if (state.call) return toast('You are already on a call.', 'bad');
    startCall(state.activeConv.partner, true);
  });

  $('#friendBtn').addEventListener('click', () => {
    const partner = state.activeConv?.partner;
    if (!partner) return;
    const incoming = state.friendRequests.find((r) => r.from?.id === partner.id);
    if (incoming) return openFriends();
    if (state.friends.has(partner.id)) return toast(`You are already friends with ${partner.nickname}.`);
    if (state.friendSent.has(partner.id)) return toast('Friend request already sent.');
    state.socket.emit('friend:request', { targetId: partner.id }, (res) => {
      if (res?.error) return toast(res.error, 'bad');
      state.friendSent.add(partner.id);
      paintFriendButton();
      toast(`Friend request sent to ${partner.nickname}.`);
    });
  });

  $('#friendReqBtn').addEventListener('click', openFriends);
  $('#friendsClose').addEventListener('click', closeFriends);
  $('#friendsModal').addEventListener('click', (e) => {
    if (e.target === $('#friendsModal')) closeFriends();
  });
  const handleFriendClick = (e) => {
    const accept = e.target.closest('[data-accept]');
    const decline = e.target.closest('[data-decline]');
    const requestId = accept?.dataset.accept || decline?.dataset.decline;
    if (requestId) {
      state.socket.emit('friend:respond', { requestId, accept: Boolean(accept) }, (res) => {
        if (res?.error) toast(res.error, 'bad');
      });
      return;
    }
    const add = e.target.closest('[data-add-friend]');
    if (add) {
      sendFriendRequest(add.dataset.addFriend);
      return;
    }
    const acceptFrom = e.target.closest('[data-accept-from]');
    if (acceptFrom) {
      const request = state.friendRequests.find((r) => r.from?.id === acceptFrom.dataset.acceptFrom);
      if (request) {
        state.socket.emit('friend:respond', { requestId: request.id, accept: true }, (res) => {
          if (res?.error) toast(res.error, 'bad');
        });
      }
      return;
    }
    const profile = e.target.closest('[data-profile]');
    if (profile) {
      const known = [...state.friendsDetail, ...state.friendResults, ...state.friendRequests.map((r) => r.from)]
        .find((u) => u?.id === profile.dataset.profile) || state.posts
        .flatMap((p) => [p.author, ...(p.comments || []).map((c) => c.author)])
        .find((u) => u?.id === profile.dataset.profile);
      if (known) openFriendProfile(known);
    }
  };
  for (const sel of ['#friendRequestList', '#friendRequestsInline', '#friendsList', '#friendSearchResults']) {
    $(sel)?.addEventListener('click', handleFriendClick);
  }

  $('#friendSearchForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = $('#friendSearchInput').value.trim();
    if (q.length < 2) return toast('Type at least two letters of a nickname.', 'bad');
    $('#friendSearchResults').innerHTML = '<p class="hint">Searching…</p>';
    searchFriends(q);
  });

  $('#newGroupBtn').addEventListener('click', openGroupModal);
  $('#groupCancel').addEventListener('click', closeGroupModal);
  $('#groupModal').addEventListener('click', (e) => {
    if (e.target === $('#groupModal')) closeGroupModal();
  });
  $('#groupCreate').addEventListener('click', createGroup);
  $('#groupFriendList').addEventListener('change', (e) => {
    const box = e.target.closest('[data-group-pick]');
    if (!box) return;
    if (box.checked) state.groupPicked.add(box.dataset.groupPick);
    else state.groupPicked.delete(box.dataset.groupPick);
  });

  $('#friendProfileClose').addEventListener('click', () => { $('#profileModal').hidden = true; });
  $('#profileModal').addEventListener('click', (e) => {
    if (e.target === $('#profileModal')) $('#profileModal').hidden = true;
  });
  $('#friendProfileMessage').addEventListener('click', handleProfileAction);

  $('#postInput').addEventListener('input', () => {
    $('#postCount').textContent = `${$('#postInput').value.length} / 1000`;
  });
  $('#postForm').addEventListener('click', () => setPostOpen(true));
  $('#postInput').addEventListener('focus', () => setPostOpen(true));
  $('#postImageBtn').addEventListener('click', () => $('#postFileImage').click());
  $('#postVideoBtn').addEventListener('click', () => $('#postFileVideo').click());
  $('#postFileBtn').addEventListener('click', () => $('#postFileAny').click());
  for (const sel of ['#postFileImage', '#postFileVideo', '#postFileAny']) {
    $(sel).addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) {
        setPostDraft(file);
        setPostOpen(true);
      }
    });
  }
  $('#postAttachPreview').addEventListener('click', (e) => {
    if (e.target.closest('[data-post-detach]')) clearPostDraft();
  });

  $('#postForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('#postInput');
    const text = input.value.trim();
    const visibility = $('#postVisibility').value;
    const draft = state.postDraft;
    if (!text && !draft) return toast('Write something or attach a photo, video or file.', 'bad');
    const btn = $('#postBtn');
    btn.disabled = true;
    try {
      let media = null;
      if (draft) {
        toast('Uploading attachment…');
        const up = await uploadFile(draft);
        media = { url: up.url, mime: up.mime, name: up.name || draft.name, size: up.size };
      }
      const { ok, data } = await postJson('/api/posts', { text, visibility, media }, state.token);
      if (!ok) return toast(data.error || 'Could not post that.', 'bad');
      input.value = '';
      $('#postCount').textContent = '0 / 1000';
      clearPostDraft();
      setPostOpen(false);
      state.posts.unshift(data.post);
      renderFeed();
      toast(data.post.visibility === 'public'
        ? 'Posted to the public feed.'
        : data.post.visibility === 'friends'
          ? 'Posted for your friends.'
          : 'Posted privately — only you can see it.');
    } catch (err) {
      toast(err.message, 'bad');
    } finally {
      btn.disabled = false;
    }
  });
  $('#postList').addEventListener('click', (e) => {
    const like = e.target.closest('[data-like]');
    if (like) return toggleLike(like.dataset.like);
    const profile = e.target.closest('[data-profile]');
    if (!profile) return;
    const author = state.posts
      .flatMap((p) => [p.author, ...(p.comments || []).map((c) => c.author)])
      .find((u) => u?.id === profile.dataset.profile);
    if (author) openFriendProfile(author);
  });
  $('#postList').addEventListener('submit', (e) => {
    const form = e.target.closest('[data-comment-form]');
    if (!form) return;
    e.preventDefault();
    const input = form.querySelector('input');
    const text = input.value.trim();
    if (!text) return;
    form.reset();
    addComment(form.dataset.commentForm, text);
  });

  $('#fsBtn').addEventListener('click', () => setCinema(!state.cinema));
  $('#paneRoom').addEventListener('click', (e) => {
    if (!state.cinema) return;
    if (e.target.closest('button, a, input, form, .controls, .room-chat')) return;
    const controls = document.querySelector('#paneRoom .controls');
    if (!controls) return;
    if (controls.classList.contains('is-hidden')) showCinemaControls();
    else hideCinemaControls();
  });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && state.cinema) setCinema(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.cinema) setCinema(false);
  });

  $('#callActions').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'accept') acceptCall();
    else if (action === 'decline' || action === 'cancel' || action === 'end') endCall();
    else if (action === 'mute') {
      state.callMuted = !state.callMuted;
      if (state.callStream) {
        for (const track of state.callStream.getAudioTracks()) track.enabled = !state.callMuted;
      }
      renderCall();
    } else if (action === 'cam') {
      state.callCamOn = !state.callCamOn;
      if (state.callStream) {
        for (const track of state.callStream.getVideoTracks()) track.enabled = state.callCamOn;
      }
      renderCall();
    }
  });

  for (const tab of $$('.tab')) {
    tab.addEventListener('click', () => setView(tab.dataset.view));
  }

  $('#conversationList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-conv]');
    if (!btn) return;
    openConversation(btn.dataset.conv);
    if (window.innerWidth <= 900) openChatsMobile();
  });

  $('#threadBack').addEventListener('click', () => {
    $('#chatsLayout').classList.remove('thread-open');
    state.activeConv = null;
    $('#threadBody').hidden = true;
    $('#threadEmpty').hidden = false;
    renderConversations();
  });

  $('#composer').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#messageInput');
    const text = input.value.trim();
    if (!text) return;

    if (state.editing) {
      const messageId = state.editing.id;
      const conversationId = state.activeConv?.id;
      input.value = '';
      clearCompose();
      if (conversationId) {
        state.socket.emit('dm:edit', { conversationId, messageId, text }, (res) => {
          if (res?.error) toast(res.error, 'bad');
        });
      }
      return;
    }

    const replyToId = state.replyTo?.id || null;
    input.value = '';
    clearCompose();
    sendChat({ kind: 'text', text, replyToId });
    $('#typingRow').hidden = true;
  });

  $('#composeCancel').addEventListener('click', () => {
    if (state.editing) $('#messageInput').value = '';
    clearCompose();
  });

  $('#msgSheetCancel').addEventListener('click', () => { $('#msgSheet').hidden = true; });
  $('#msgSheet').addEventListener('click', (e) => {
    if (e.target === $('#msgSheet')) $('#msgSheet').hidden = true;
  });
  $('#msgSheetActions').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-sheet-action]');
    if (!btn) return;
    const message = state.sheetMessage;
    const action = btn.dataset.sheetAction;
    $('#msgSheet').hidden = true;
    if (!message) return;
    if (action === 'reply') startReply(message);
    else if (action === 'edit') startEdit(message);
    else if (action === 'forward') openForward(message);
    else if (action === 'del-me') deleteForMe(message);
    else if (action === 'del-all') {
      const conv = state.activeConv;
      if (!conv) return;
      state.socket.emit('dm:delete', { conversationId: conv.id, messageId: message.id, scope: 'all' }, (res) => {
        if (res?.error) toast(res.error, 'bad');
      });
    }
  });

  $('#forwardCancel').addEventListener('click', () => { $('#forwardModal').hidden = true; });
  $('#forwardModal').addEventListener('click', (e) => {
    if (e.target === $('#forwardModal')) $('#forwardModal').hidden = true;
  });
  $('#forwardList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-forward]');
    if (!btn) return;
    const conv = state.conversations.find((c) => c.id === btn.dataset.forward);
    const message = state.forwardMessage;
    if (!conv || !message) return;
    $('#forwardModal').hidden = true;
    state.socket.emit('dm:forward', { conversationId: conv.id, messageId: message.id }, (res) => {
      if (res?.error) return toast(res.error, 'bad');
      toast(`Forwarded to ${conv.partner.nickname}.`);
    });
  });

  $('#messages').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-msg-menu]');
    if (!btn) return;
    e.preventDefault();
    openMessageSheet(btn.dataset.msgMenu);
  });

  let pressTimer = null;
  const stopPress = () => { clearTimeout(pressTimer); pressTimer = null; };
  $('#messages').addEventListener('pointerdown', (e) => {
    if (e.target.closest('[data-msg-menu]')) return;
    const row = e.target.closest('.msg[data-mid]');
    if (!row) return;
    stopPress();
    pressTimer = setTimeout(() => {
      pressTimer = null;
      openMessageSheet(row.dataset.mid);
    }, 480);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel', 'pointermove']) {
    $('#messages').addEventListener(ev, stopPress);
  }
  $('#messages').addEventListener('contextmenu', (e) => {
    const row = e.target.closest('.msg[data-mid]');
    if (!row) return;
    e.preventDefault();
    openMessageSheet(row.dataset.mid);
  });

  $('#messageInput').addEventListener('input', () => {
    if (!state.activeConv) return;
    const now = Date.now();
    if (now - (state.lastTypingAt || 0) < 1500) return;
    state.lastTypingAt = now;
    state.socket.emit('dm:typing', { conversationId: state.activeConv.id });
  });

  $('#attachImage').addEventListener('click', () => $('#fileImage').click());
  $('#attachVideo').addEventListener('click', () => $('#fileVideo').click());

  $('#fileImage').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      toast('Uploading image…');
      const data = await uploadFile(file);
      sendChat({ kind: 'image', url: data.url, mime: data.mime });
    } catch (err) {
      toast(err.message, 'bad');
    }
  });

  $('#fileVideo').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      toast('Uploading video…');
      const data = await uploadFile(file);
      sendChat({ kind: 'video', url: data.url, mime: data.mime });
    } catch (err) {
      toast(err.message, 'bad');
    }
  });

  $('#avatarBtn').addEventListener('click', () => $('#avatarFile').click());
  $('#avatarFile').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\//.test(file.type || '')) return toast('Pick a photo: PNG, JPG, WebP or GIF.', 'bad');
    try {
      toast('Uploading your photo…');
      const up = await uploadFile(file);
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${state.token}` },
        body: JSON.stringify({ avatar: up.url }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not save your photo.');
      state.user = { ...state.user, ...data.user };
      renderProfile();
      renderMeChip();
      renderMeet();
      renderConversations();
      renderFeed();
      toast('Profile photo updated.');
    } catch (err) {
      toast(err.message, 'bad');
    }
  });

  $('#profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nickname = $('#editNickname').value.trim();
    const about = $('#editAbout').value.trim();
    if (nickname.length < 2) return ($('#profileErr').textContent = 'Nickname must be at least 2 characters.');
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${state.token}` },
        body: JSON.stringify({ nickname, about }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return ($('#profileErr').textContent = data.error || 'Could not save.');
      state.user = { ...state.user, ...data.user };
      renderProfile();
      renderMeChip();
      renderMeet();
      toast('Profile updated.');
    } catch {
      $('#profileErr').textContent = 'Network error — try again.';
    }
  });

  $('#signOutBtn').addEventListener('click', signOut);

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' || state.view !== 'meet' || !state.room) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    $('#nextBtn').click();
  });

  window.addEventListener('beforeunload', () => {
    if (state.room) state.socket?.emit('room:leave');
  });
}

// What keeps posts, friendships and chats from being wiped by the next deploy.
// The server reports which backend it actually saved to, so this is not a guess.
function renderStorageStatus() {
  const text = $('#cloudStatus');
  const pill = $('#cloudStatusPill');
  if (!text) return;
  const s = state.config.storage;
  if (!s) {
    text.textContent = 'Checking…';
    if (pill) pill.textContent = '…';
    return;
  }
  const saved = s.lastSavedAt ? ` Last save ${new Date(s.lastSavedAt).toLocaleTimeString()}.` : '';
  text.classList.toggle('is-live', Boolean(s.ready && s.lastSavedAt));
  if (s.ready) {
    const where = s.mode === 'storage' ? 'Supabase Storage' : 'Supabase';
    text.textContent = `Connected to ${where}. Posts, friends and chats survive an update.${saved}`;
    if (pill) pill.textContent = 'Connected';
    return;
  }
  const reason = s.loadError || s.lastError || 'Not connected.';
  const hint = s.hint ? ` ${s.hint}` : '';
  text.textContent = `${reason} New posts, friends and chats will be erased on the next update.${hint}`;
  if (pill) pill.textContent = 'At risk';
}

// Re-read the save status every few seconds, so the Settings row moves while
// you use the site instead of only after a reload.
async function refreshStorageStatus() {
  try {
    const res = await fetch('/api/state-status', { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (data.state) state.config.storage = data.state;
  } catch { return; }
  renderStorageStatus();
}

function startStorageWatch() {
  setInterval(refreshStorageStatus, 5000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshStorageStatus();
  });
}

wireUI();

(async function boot() {
  try {
    const res = await fetch('/api/config');
    const data = await res.json().catch(() => ({}));
    state.config.emailReady = Boolean(data.emailReady);
    state.config.emailProvider = String(data.emailProvider || '');
    state.config.emailFrom = String(data.emailFrom || '');
    state.config.storage = data.state || null;
  } catch { /* offline */ }
  renderStorageStatus();
  startStorageWatch();
  if (state.config.storage && !state.config.storage.ready && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    toast('Cloud storage is not connected — new posts, friends and chats will be lost on the next update. Open Profile → Settings for the fix.', 'bad');
  }
  const verifyFine = $('#verifyFine');
  if (verifyFine) verifyFine.textContent = spamHint('It can take a minute to arrive.');

  if (state.token) {
    let valid = false;
    try {
      const res = await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${state.token}` } });
      valid = res.ok;
    } catch { valid = false; }
    if (valid) {
      connect();
      return;
    }
    clearSession();
  }
  showGate();

  // "Change account" leaves the Gmail here so switching back is one click.
  try {
    const prefill = localStorage.getItem('ntm.prefill');
    if (prefill) {
      localStorage.removeItem('ntm.prefill');
      const input = $('#loginEmail');
      if (input) {
        input.value = prefill;
        $('#loginPassword')?.focus();
      }
      toast(`Signed out. Log in to ${prefill} or change the Gmail.`);
    }
  } catch { /* storage blocked */ }
})();
