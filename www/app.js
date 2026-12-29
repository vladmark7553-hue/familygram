const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = id => document.getElementById(id);
let me, people = [], all = [], chat = null, replyTo = null, ticket = 0; // chat=null — общий
const urls = {};
const el = (tag, text, cls) => Object.assign(document.createElement(tag), {textContent: text || '', className: cls || ''});
const nameOf = id => people.find(p => p.id === id)?.name || '?';
const inChat = (m, c) => c === null ? !m.recipient
  : (m.sender === me && m.recipient === c) || (m.sender === c && m.recipient === me);
const preview = m => m ? (m.body || '📷 Фото') : 'Пока пусто';
const check = ({error}) => { if (error) alert('Не получилось: ' + error.message); return !error; };

async function load() {
  const t = ++ticket;
  const [p, m] = await Promise.all([
    db.from('profiles').select(),
    db.from('messages').select().order('id', {ascending: false}).limit(500)]);
  if (t !== ticket || !check(p) || !check(m)) return;
  people = p.data; all = m.data.reverse(); render();
}

async function photo(path) {
  urls[path] ||= db.storage.from('photos').createSignedUrl(path, 86400).then(r => r.data?.signedUrl);
  return urls[path];
}

function setReply(m) {
  replyTo = m?.id || null;
  $('reply').hidden = !m;
  if (m) $('reply').firstElementChild.textContent = '↩ ' + preview(m).slice(0, 60);
}

function render() {
  const list = [{id: null, name: 'Семья 🏠'}, ...people.filter(p => p.id !== me)];
  $('chats').replaceChildren(...list.map(c => {
    const b = el('button', c.name, c.id === chat ? 'on' : '');
    b.append(el('small', preview(all.filter(m => inChat(m, c.id)).pop())));
    b.onclick = () => { chat = c.id; setReply(); $('app').classList.add('open'); render(); };
    return b;
  }));
  $('title').textContent = list.find(c => c.id === chat)?.name || '';
  const box = $('msgs');
  box.replaceChildren(...all.filter(m => inChat(m, chat)).map(m => {
    const mine = m.sender === me, d = el('div', '', mine ? 'm me' : 'm');
    if (chat === null && !mine) d.append(el('b', nameOf(m.sender) + '\n'));
    const q = m.reply_to && all.find(x => x.id === m.reply_to);
    if (q) d.append(el('em', preview(q).slice(0, 80)));
    if (m.image) {
      const img = el('img');
      img.onload = () => box.scrollTop = box.scrollHeight;
      photo(m.image).then(u => img.src = u);
      d.append(img);
    }
    d.append(el('span', m.body), el('small', new Date(m.created_at).toLocaleString('ru', {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'})));
    d.onclick = () => setReply(m);
    d.oncontextmenu = async e => {
      e.preventDefault();
      if (mine && confirm('Удалить сообщение?') && check(await db.from('messages').delete().eq('id', m.id))) load();
    };
    return d;
  }));
  box.scrollTop = box.scrollHeight;
}

async function post(data) {
  const ok = check(await db.from('messages').insert({recipient: chat, reply_to: replyTo, ...data}));
  if (ok) { setReply(); load(); }
  return ok;
}
$('send').onsubmit = async e => {
  e.preventDefault();
  const body = $('text').value.trim();
  if (!body) return;
  $('text').value = '';
  if (!await post({body})) $('text').value = body;
};
$('file').onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  const path = me + '/' + crypto.randomUUID();
  if (check(await db.storage.from('photos').upload(path, f))) await post({image: path});
  e.target.value = '';
};
$('reply').lastElementChild.onclick = () => setReply();
$('back').onclick = () => $('app').classList.remove('open');
$('rename').onclick = async () => {
  const name = prompt('Как тебя зовут?', nameOf(me))?.trim();
  if (name && check(await db.from('profiles').update({name}).eq('id', me))) load();
};
$('out').onclick = async () => { await db.auth.signOut(); location.reload(); };

async function start(session) {
  me = session.user.id;
  $('login').hidden = true; $('app').hidden = false;
  db.channel('all').on('postgres_changes', {event: '*', schema: 'public'}, load).subscribe();
  document.addEventListener('visibilitychange', () => document.hidden || load());
  load();
}
$('login').onsubmit = async e => {
  e.preventDefault();
  const {data, error} = await db.auth.signInWithPassword({email: $('email').value, password: $('pass').value});
  if (error) $('err').textContent = 'Не удалось войти. Проверьте почту и пароль.';
  else start(data.session);
};
db.auth.getSession().then(({data}) => data.session && start(data.session));
