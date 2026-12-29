const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = id => document.getElementById(id);
let me, mail, people = [], all = [], chat = null, replyTo = null, tab = 'chats', ticket = 0, lastSeen = 0;
const urls = {};
const el = (tag, text, cls) => Object.assign(document.createElement(tag), {textContent: text ?? '', className: cls || ''});
const nameOf = id => people.find(p => p.id === id)?.name || '?';
const inChat = (m, c) => c === null ? !m.recipient : (m.sender === me && m.recipient === c) || (m.sender === c && m.recipient === me);
const preview = m => m ? (m.body || '📷 Фото') : 'Пока пусто';
const check = ({error}) => { if (error) alert('Не получилось: ' + error.message); return !error; };
const when = m => new Date(m.created_at).toLocaleString('ru', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
const setTheme = () => document.documentElement.dataset.theme = localStorage.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
setTheme();

async function load() {
  const t = ++ticket;
  const [p, m] = await Promise.all([db.from('profiles').select(), db.from('messages').select().order('id', {ascending: false}).limit(500)]);
  if (t !== ticket || !check(p) || !check(m)) return;
  people = p.data; all = m.data.reverse(); renderList(); renderChat();
}

function row(id, name, sub, action) {
  const b = el('button', '', 'row'), d = el('div'), a = el('i', id === null ? '🏠' : [...name][0].toUpperCase());
  a.style.background = `hsl(${[...String(id)].reduce((s, c) => s + c.charCodeAt(0), 0) * 47 % 360} 55% 45%)`;
  d.append(el('b', name), el('small', sub));
  b.append(a, d); b.onclick = action;
  return b;
}
function openChat(id) { chat = id; setReply(); lastSeen = 0; renderChat(); $('app').classList.add('open'); }

function renderList() {
  const others = people.filter(p => p.id !== me), q = $('search').value.toLowerCase();
  const match = name => name.toLowerCase().includes(q);
  $('heading').textContent = {contacts: 'Контакты', calls: 'Звонки', chats: 'Чаты', settings: 'Настройки'}[tab];
  $('search').hidden = tab === 'settings';
  let rows = [];
  if (tab === 'chats') {
    const last = id => all.filter(m => inChat(m, id)).pop();
    rows = [{id: null, name: 'Семья'}, ...others].filter(c => match(c.name))
      .sort((a, b) => (last(b.id)?.id || 0) - (last(a.id)?.id || 0))
      .map(c => row(c.id, c.name, preview(last(c.id)), () => openChat(c.id)));
  } else if (tab === 'contacts') {
    rows = others.filter(p => match(p.name)).map(p => row(p.id, p.name, 'Написать или позвонить', () => openChat(p.id)));
  } else if (tab === 'calls') {
    rows = all.filter(m => m.recipient && /^(📞|🎥)/u.test(m.body || '')).reverse().map(m => {
      const peer = m.sender === me ? m.recipient : m.sender;
      return row(peer, nameOf(peer), `${m.sender === me ? '↗' : '↙'} ${m.body}, ${when(m)}`, () => startCall(peer, m.body.startsWith('🎥')));
    }).filter(b => match(b.textContent));
    if (!rows.length) rows = [row('x', 'Звонков пока нет', 'Откройте контакт и нажмите 📞', () => {})];
  } else {
    const sound = localStorage.sound !== 'off';
    rows = [
      row(me, nameOf(me), mail + ' · изменить имя', async () => {
        const name = prompt('Как тебя зовут?', nameOf(me))?.trim();
        if (name && check(await db.from('profiles').update({name}).eq('id', me))) load();
      }),
      row('t', 'Тема', document.documentElement.dataset.theme === 'dark' ? 'Тёмная' : 'Светлая', () => {
        localStorage.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; setTheme(); renderList();
      }),
      row('s', 'Звук звонка', sound ? 'Включён' : 'Выключен', () => { localStorage.sound = sound ? 'off' : 'on'; renderList(); }),
      row('p', 'Пароль', 'Сменить', async () => {
        const password = prompt('Новый пароль (от 6 символов)');
        if (password && check(await db.auth.updateUser({password}))) alert('Пароль изменён');
      }),
      row('o', 'Выйти', '', async () => { await db.auth.signOut(); location.reload(); })
    ];
  }
  $('list').replaceChildren(...rows);
}

async function photo(path) {
  urls[path] ||= db.storage.from('photos').createSignedUrl(path, 86400).then(r => r.data?.signedUrl);
  return urls[path];
}
function setReply(m) {
  replyTo = m?.id || null; $('reply').hidden = !m;
  if (m) $('reply').firstElementChild.textContent = '↩ ' + preview(m).slice(0, 60);
}
function renderChat() {
  $('title').textContent = chat === null ? 'Семья' : nameOf(chat);
  $('audio').hidden = $('video').hidden = chat === null;
  const box = $('msgs');
  box.replaceChildren(...all.filter(m => inChat(m, chat)).map(m => {
    const mine = m.sender === me, d = el('div', '', 'm' + (mine ? ' me' : '') + (lastSeen && m.id > lastSeen ? ' new' : ''));
    if (chat === null && !mine) d.append(el('b', nameOf(m.sender) + '\n'));
    const q = m.reply_to && all.find(x => x.id === m.reply_to);
    if (q) d.append(el('em', preview(q).slice(0, 80)));
    if (m.image) {
      const img = el('img');
      img.onload = () => box.scrollTop = box.scrollHeight;
      photo(m.image).then(u => img.src = u);
      d.append(img);
    }
    d.append(el('span', m.body), el('small', when(m)));
    d.onclick = () => setReply(m);
    d.oncontextmenu = async e => {
      e.preventDefault();
      if (mine && confirm('Удалить сообщение?') && check(await db.from('messages').delete().eq('id', m.id))) load();
    };
    return d;
  }));
  lastSeen = all.at(-1)?.id || 0;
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
$('search').oninput = renderList;
document.querySelectorAll('nav button').forEach(b => b.onclick = () => {
  tab = b.dataset.t;
  document.querySelector('nav .on').classList.remove('on'); b.classList.add('on');
  $('search').value = ''; renderList();
  $('list').style.animation = 'none'; $('list').offsetWidth; $('list').style.animation = '';
});

async function start(session) {
  me = session.user.id; mail = session.user.email;
  $('login').hidden = true; $('app').hidden = false;
  db.channel('all').on('postgres_changes', {event: '*', schema: 'public'}, load).subscribe();
  document.addEventListener('visibilitychange', () => document.hidden || load());
  await load();
  await db.realtime.setAuth(session.access_token);
  listenCalls();
}
$('login').onsubmit = async e => {
  e.preventDefault();
  const {data, error} = await db.auth.signInWithPassword({email: $('email').value, password: $('pass').value});
  if (error) $('err').textContent = 'Не удалось войти. Проверьте почту и пароль.';
  else start(data.session);
};
addEventListener('load', async () => {
  const {data} = await db.auth.getSession();
  if (data.session) start(data.session); else $('login').hidden = false;
});
