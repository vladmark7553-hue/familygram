// Звонки: WebRTC, сигналы через приватный канал Supabase
let line, call = null, ringer;
const signal = (type, data = {}) => call && line.send({type: 'broadcast', event: 's', payload: {type, from: me, to: call.peer, id: call.id, ...data}});

function listenCalls() {
  line = db.channel('family-calls', {config: {private: true}})
    .on('broadcast', {event: 's'}, ({payload}) => payload.to === me && onSignal(payload))
    .subscribe();
}
function beep() {
  if (localStorage.sound === 'off') return;
  try {
    const a = new AudioContext(), o = a.createOscillator();
    o.connect(a.destination); o.start(); o.stop(a.currentTime + .4); o.onended = () => a.close();
  } catch {}
}
function screen(status, incoming) {
  $('call').hidden = false; $('who').textContent = nameOf(call.peer);
  $('status').textContent = status; $('accept').hidden = !incoming;
  $('cam').hidden = $('local').hidden = !call.video;
}
async function media() {
  const mine = call;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({audio: true, video: mine.video});
    if (call !== mine) { stream.getTracks().forEach(t => t.stop()); return false; }
    mine.stream = $('local').srcObject = stream;
    return true;
  } catch {
    alert('Нет доступа к микрофону или камере. Разрешите его в настройках.');
    if (call === mine) finish(true);
    return false;
  }
}
function peerConnection() {
  const pc = call.pc = new RTCPeerConnection({iceServers: [{urls: 'stun:stun.l.google.com:19302'}]});
  call.stream.getTracks().forEach(t => pc.addTrack(t, call.stream));
  pc.ontrack = e => $('remote').srcObject = e.streams[0];
  pc.onicecandidate = e => e.candidate && signal('ice', {ice: e.candidate});
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'connected') { call.since ||= Date.now(); $('status').textContent = 'Идёт разговор'; }
    if (pc.connectionState === 'failed') { $('status').textContent = 'Нет соединения в этой сети'; setTimeout(() => call?.pc === pc && finish(true), 3000); }
  };
  return pc;
}
async function startCall(peer, video) {
  if (call) return;
  call = {peer, video, id: crypto.randomUUID(), queue: [], out: true};
  screen('Вызов…');
  if (!await media()) return;
  signal('ring', {video});
  const mine = call;
  setTimeout(() => call === mine && !mine.pc && finish(true), 40000);
}
async function onSignal(s) {
  if (s.type === 'ring') {
    if (call) return line.send({type: 'broadcast', event: 's', payload: {type: 'end', from: me, to: s.from, id: s.id}});
    call = {peer: s.from, video: s.video, id: s.id, queue: []};
    screen(s.video ? 'Входящий видеозвонок' : 'Входящий звонок', true);
    const mine = call;
    beep(); ringer = setInterval(beep, 1500);
    setTimeout(() => call === mine && !mine.accepted && finish(), 40000);
    return;
  }
  if (!call || s.id !== call.id || s.from !== call.peer) return;
  if (s.type === 'end') return finish();
  if (s.type === 'ice') {
    if (call.pc?.remoteDescription) await call.pc.addIceCandidate(s.ice); else call.queue.push(s.ice);
    return;
  }
  if (s.type === 'accept' && call.out) {
    const pc = peerConnection();
    await pc.setLocalDescription(await pc.createOffer());
    signal('sdp', {sdp: pc.localDescription});
  }
  if (s.type === 'sdp') {
    const pc = call.pc;
    await pc.setRemoteDescription(s.sdp);
    for (const ice of call.queue.splice(0)) await pc.addIceCandidate(ice);
    if (s.sdp.type === 'offer') {
      await pc.setLocalDescription(await pc.createAnswer());
      signal('sdp', {sdp: pc.localDescription});
    }
  }
}
function finish(tell) {
  const c = call;
  if (!c) return;
  if (tell) signal('end');
  call = null; clearInterval(ringer);
  c.pc?.close(); c.stream?.getTracks().forEach(t => t.stop());
  $('local').srcObject = $('remote').srcObject = null;
  $('call').hidden = true;
  $('mute').className = $('cam').className = '';
  if (c.out && c.stream) {
    const sec = c.since ? Math.round((Date.now() - c.since) / 1000) : 0;
    const body = `${c.video ? '🎥 Видеозвонок' : '📞 Звонок'} ${sec ? Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0') : '(без ответа)'}`;
    db.from('messages').insert({recipient: c.peer, body}).then(r => check(r) && load());
  }
}
$('accept').onclick = async () => {
  call.accepted = true; clearInterval(ringer); $('accept').hidden = true; $('status').textContent = 'Соединение…';
  if (!await media()) return;
  peerConnection(); signal('accept');
};
$('hang').onclick = () => finish(true);
const toggle = (btn, kind) => $(btn).onclick = () => {
  const t = call?.stream?.getTracks().find(t => t.kind === kind);
  if (t) { t.enabled = !t.enabled; $(btn).className = t.enabled ? '' : 'off'; }
};
toggle('mute', 'audio'); toggle('cam', 'video');
$('audio').onclick = () => startCall(chat, false);
$('video').onclick = () => startCall(chat, true);
