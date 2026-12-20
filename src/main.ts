import { account } from './game/account';
import { GameAudio } from './game/audio';
import { CLASSES, CLOTHS, Custom, METALS, SKINS } from './game/data';
import { Game } from './game/game';
import { NATIVE, ONLINE } from './game/host';
import { lang, setLang, tr, translatePage } from './game/i18n';
import { preloadModels, preloadProps } from './game/models';
import { REGIONS } from './game/data';
import { Net, listParties } from './game/net';

const $ = (id: string) => document.getElementById(id)!;
translatePage();
const audio = new GameAudio();
const game = new Game($('c') as HTMLCanvasElement, audio);
(window as any).game = game; // handy in the browser console

/* ---------- title ---------- */
const info = game.regionInfo;
$('menuTag').textContent = tr('Chapter {0} · {1}, {2} · {3}', 'I II III IV V VI'.split(' ')[info.index], tr(info.name), tr(info.title), tr(info.era));
$('menuLore').textContent = `${tr('An ancient seal beneath the island is breaking.')} ${tr(info.intro)}`;
$('help').innerHTML = `<div class="desk"><b>${tr('Move')}</b> WASD · <b>${tr('Attack')}</b> ${tr('hold left mouse')} · <b>${tr('Talk / examine')}</b> T · <b>${tr('Skills')}</b> Q E R F ·
  <b>${tr('Dodge')}</b> Space · <b>${tr('Potion')}</b> H · <b>${tr('Bag')}</b> I · <b>${tr('Skill tree')}</b> K · <b>${tr('Mount')}</b> Z · <b>${tr('Map')}</b> Tab · <b>${tr('Zoom')}</b> ${tr('wheel')}</div>
  <div class="mob"><b>${tr('Move')}</b> ${tr('left stick')} · <b>${tr('Attack and skills')}</b> ${tr('right buttons (auto-aim)')}</div>`;
$('langEn').classList.toggle('on', lang === 'en'); $('langSi').classList.toggle('on', lang === 'si');
$('langEn').addEventListener('click', () => setLang('en')); $('langSi').addEventListener('click', () => setLang('si'));

const show = (id: 'menuMain' | 'menuHero' | 'menuCoop') => {
  for (const k of ['menuMain', 'menuHero', 'menuCoop']) $(k).classList.toggle('hidden', k !== id);
  game.preview = id === 'menuHero'; $('menu').classList.toggle('clear', id === 'menuHero');
};
let begun = false;
const begin = (net: Net | null = null) => { begun = true; audio.start(); $('menu').classList.add('hidden'); game.start(net); };

if (Game.hasSave()) { $('btnStart').textContent = tr('Continue'); $('btnNew').classList.remove('hidden'); }
$('btnStart').addEventListener('click', () => begin());
$('btnNew').addEventListener('click', () => { Game.clearSave(); void account.erase().finally(() => location.reload()); });
$('btnHero').addEventListener('click', () => { audio.start(); show('menuHero'); });
$('btnRevive').addEventListener('click', () => { $('death').classList.add('hidden'); game.revive(); });
$('btnContinue').addEventListener('click', () => $('victory').classList.add('hidden'));
$('btnMute').addEventListener('click', () => { $('btnMute').style.opacity = audio.toggleMute() ? '0.4' : '1'; });

/* ---------- account: log in so the hero and progress are kept on the server, on any device ---------- */
const acctNote = (text: string, err = false) => { $('acctNote').textContent = text; $('acctNote').classList.toggle('err', err); };
function renderAccount() {
  const u = account.user; $('acctOut').classList.toggle('hidden', !!u); $('acctIn').classList.toggle('hidden', !u);
  if (u) $('acctWho').textContent = tr('Signed in as {0} · progress is saved to your account', u);
}
($('acctUser') as HTMLInputElement).placeholder = tr('Username'); ($('acctPass') as HTMLInputElement).placeholder = tr('Password');
let acctBusy = false;
async function sign(mode: 'login' | 'register') {
  if (acctBusy) return; const user = ($('acctUser') as HTMLInputElement).value.trim(), pass = ($('acctPass') as HTMLInputElement).value;
  if (!user || !pass) return acctNote(tr('Enter a username and a password'), true);
  acctBusy = true; acctNote(tr('Connecting…'));
  try {
    const loaded = await account.signIn(mode, user, pass); ($('acctPass') as HTMLInputElement).value = '';
    if (loaded) return location.reload(); // the account's own hero and progress are now in place
    renderAccount(); acctNote(mode === 'register' ? tr('Account created. Your progress is now saved to it.') : '');
  } catch (e) { acctNote(tr((e as Error).message), true); }
  acctBusy = false;
}
$('acctOut').addEventListener('submit', (e) => { e.preventDefault(); void sign('login'); });
$('acctReg').addEventListener('click', () => void sign('register'));
$('acctLogout').addEventListener('click', () => {
  acctNote(tr('Connecting…'));
  account.signOut().then(() => location.reload(), () => acctNote(tr('Could not save your progress, so you are still signed in. Try again.'), true));
});
renderAccount();
void account.refresh().then((newer) => { if (newer && !begun) location.reload(); else renderAccount(); });

/* ---------- Esc menu: resume, settings, controls, exit ---------- */
const pauseShow = (id: 'pauseMain' | 'pauseSettings' | 'pauseControls') => { for (const k of ['pauseMain', 'pauseSettings', 'pauseControls']) $(k).classList.toggle('hidden', k !== id); };
game.onMenu = (open) => {
  $('pause').classList.toggle('hidden', !open); if (!open) return;
  pauseShow('pauseMain'); audio.click();
  $('pauseNote').textContent = game.inParty ? tr('The party plays on while this menu is open.') : tr('The game is paused.');
  $('pQuit').textContent = game.inParty ? tr('Leave party and exit') : tr('Exit to main menu');
};
$('btnMenu').addEventListener('click', () => game.setPaused(true));
$('pResume').addEventListener('click', () => game.setPaused(false));
$('pSettings').addEventListener('click', () => pauseShow('pauseSettings'));
$('pControls').addEventListener('click', () => { $('pHelp').innerHTML = $('help').innerHTML.replace(/ · /g, '<br>'); pauseShow('pauseControls'); });
$('pSettingsBack').addEventListener('click', () => pauseShow('pauseMain'));
$('pControlsBack').addEventListener('click', () => pauseShow('pauseMain'));
$('pQuit').addEventListener('click', () => game.quit());
for (const [id, kind] of [['volMaster', 'master'], ['volMusic', 'music'], ['volSfx', 'sfx']] as [string, 'master' | 'music' | 'sfx'][]) {
  const el = $(id) as HTMLInputElement; el.value = String(Math.round(audio.vol[kind] * 100));
  el.addEventListener('input', () => { audio.setVolume(kind, Number(el.value) / 100); if (kind === 'sfx') audio.click(); });
}
$('pLangEn').classList.toggle('on', lang === 'en'); $('pLangSi').classList.toggle('on', lang === 'si');
$('pLangEn').addEventListener('click', () => { game.setPaused(false); setLang('en'); }); $('pLangSi').addEventListener('click', () => { game.setPaused(false); setLang('si'); });

/* ---------- character models: the game is playable only once they are in (or have failed and the built-in figures stand in) ---------- */
const gated = ['btnStart', 'btnHero', 'btnCoop'].map((id) => $(id) as HTMLButtonElement);
const startLabel = $('btnStart').textContent!;
for (const b of gated) b.disabled = true;
void Promise.all([preloadModels(game.scene, (done, total) => { $('btnStart').textContent = tr('Loading heroes {0}/{1}…', done, total); }), preloadProps(game.scene)])
  .then(([n, props]) => {
    if (props) game.propsReady();
    if (!n) return;
    game.modelsReady();
    // the models carry their own painted skin and armour, so only an overall colour tint applies
    $('fSkin').classList.add('hidden'); $('fMetal').classList.add('hidden'); $('lblCloth').textContent = tr('Colour');
  })
  .finally(() => {
    for (const b of gated) b.disabled = false; $('btnStart').textContent = startLabel;
    // the scene behind the menu stays covered until the scenery is in and its shaders are compiled, so the half-built world is never seen
    const reveal = () => document.body.classList.remove('loading');
    game.scene.executeWhenReady(() => setTimeout(reveal, 250)); setTimeout(reveal, 4000);
  });

/* ---------- hero creator ---------- */
let cu: Custom = game.getCustom();
const apply = () => { game.setCustom(cu); renderHero(); };
function swatches(id: string, colors: string[], key: 'skin' | 'cloth' | 'metal') {
  const el = $(id); el.innerHTML = '';
  colors.forEach((c, i) => {
    const b = document.createElement('button'); b.style.background = c; b.className = cu[key] === i ? 'on' : '';
    b.addEventListener('click', () => { cu[key] = i; apply(); }); el.appendChild(b);
  });
}
function renderHero() {
  const wrap = $('classes'); wrap.innerHTML = '';
  CLASSES.forEach((k, i) => {
    const b = document.createElement('button'); b.className = cu.cls === i ? 'on' : '';
    b.innerHTML = `${k.skills[0].icon} ${tr(k.name)}<small>${tr(k.blurb)}</small>`;
    b.addEventListener('click', () => { cu.cls = i; apply(); }); wrap.appendChild(b);
  });
  swatches('swSkin', SKINS, 'skin'); swatches('swCloth', CLOTHS, 'cloth'); swatches('swMetal', METALS, 'metal');
  ($('tgHelm') as HTMLInputElement).checked = cu.helm; ($('tgCape') as HTMLInputElement).checked = cu.cape; ($('tgShield') as HTMLInputElement).checked = cu.shield;
  ($('tgShield') as HTMLInputElement).disabled = !CLASSES[cu.cls].shield;
  $('heroNote').textContent = tr('Skills: {0}', CLASSES[cu.cls].skills.map((s) => tr(s.name)).join(' · '));
}
($('heroName') as HTMLInputElement).value = cu.name;
$('heroName').addEventListener('input', () => { cu.name = ($('heroName') as HTMLInputElement).value.trim() || tr('Hero'); });
$('heroName').addEventListener('change', apply);
for (const [id, key] of [['tgHelm', 'helm'], ['tgCape', 'cape'], ['tgShield', 'shield']] as [string, 'helm' | 'cape' | 'shield'][]) {
  $(id).addEventListener('change', () => { cu[key] = ($(id) as HTMLInputElement).checked; apply(); });
}
$('heroDone').addEventListener('click', () => { apply(); show('menuMain'); });
renderHero();

/* ---------- co-op lobby: anyone can create a party, anyone can join one ---------- */
const urlBox = $('coopUrl') as HTMLInputElement;
// served by the party server itself (the online setup): use the same address. In development the server is a separate process.
const sameOrigin = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
const devServer = `ws://${location.hostname || 'localhost'}:2567`;
urlBox.value = localStorage.getItem('the-last-kingdom-server') || (NATIVE ? `wss://${ONLINE}` : location.port === '5173' || location.port === '4173' || !location.host ? devServer : sameOrigin);
const note = (text: string, err = false) => { $('coopNote').textContent = text; $('coopNote').classList.toggle('err', err); };
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
let lobbyTimer = 0, joining = false;

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
let rooms: Awaited<ReturnType<typeof listParties>> = [], drawn = '';
const busy = (on: boolean) => { for (const b of document.querySelectorAll<HTMLButtonElement>('#menuCoop .act, #coopList button')) b.disabled = on || b.dataset.full === '1'; };
const status = (k: 'on' | 'off' | 'wait') => { $('coopStatus').className = `status ${k}`; $('coopStatus').querySelector('b')!.textContent = tr(k === 'on' ? 'Online' : k === 'off' ? 'Offline' : 'Connecting…'); };

async function party(code: string | null) {
  if (joining) return; joining = true; busy(true);
  const net = new Net(); note(tr('Connecting…'));
  try {
    const name = ($('coopName') as HTMLInputElement).value.trim() || tr("{0}'s party", cu.name);
    await net.connect(urlBox.value.trim(), code, code ? null : { name, hero: cu.name, ch: game.regionInfo.index, open: ($('coopOpen') as HTMLInputElement).checked });
    localStorage.setItem('the-last-kingdom-server', urlBox.value.trim());
    clearInterval(lobbyTimer); game.setCustom(cu); begin(net);
  } catch (e) { note(tr((e as Error).message), true); }
  joining = false; busy(false);
}

/** Draws the party list; it is left alone when nothing changed, so it does not flicker or lose the pointer between refreshes. */
function drawParties() {
  const q = ($('coopSearch') as HTMLInputElement).value.trim().toLowerCase();
  const shown = rooms.filter((r) => !q || r.name.toLowerCase().includes(q) || r.host.toLowerCase().includes(q));
  const key = JSON.stringify([shown, q]); if (key === drawn) return; drawn = key;
  const list = $('coopList');
  $('coopCount').textContent = rooms.length ? tr('{0} parties · {1} players online', rooms.length, rooms.reduce((n, r) => n + r.players, 0)) : '';
  list.innerHTML = shown.length ? '' : `<div class="none"><b>⚔</b>${rooms.length ? tr('No party matches your search.') : tr('No open parties right now. Create one and others will see it here.')}</div>`;
  for (const r of shown) {
    const full = r.players >= r.max, seats = Array.from({ length: r.max }, (_, i) => `<i class="${i < r.players ? 'on' : ''}"></i>`).join('');
    const d = document.createElement('div'); d.className = `party${full ? ' full' : ''}`;
    d.innerHTML = `<span class="ch" title="${esc(tr(REGIONS[r.ch]?.name ?? ''))}">${ROMAN[r.ch] ?? '?'}</span><span class="who"><b>${esc(r.name)}</b><small>${tr('Host: {0}', esc(r.host))} · ${tr(REGIONS[r.ch]?.name ?? '')}</small></span><span class="seats" title="${tr('Players in this party')}">${seats}<em>${r.players}/${r.max}</em></span>`;
    const b = document.createElement('button'); b.textContent = full ? tr('Full') : tr('Join'); b.disabled = full || joining; if (full) b.dataset.full = '1';
    b.addEventListener('click', () => void party(r.code)); d.appendChild(b);
    list.appendChild(d);
  }
}

async function refreshParties() {
  try {
    const got = await listParties(urlBox.value.trim());
    if ($('menuCoop').classList.contains('hidden')) return;
    rooms = got; status('on'); drawParties();
    if ($('coopNote').classList.contains('err') && !joining) note('');
  } catch (e) {
    rooms = []; drawn = ''; status('off'); $('coopCount').textContent = '';
    $('coopList').innerHTML = `<div class="none"><b>⚠</b>${tr('Party server not reachable.')}</div>`;
    note(tr((e as Error).message), true); ($('coopAdv') as HTMLDetailsElement).open = true;
  }
}
const openLobby = () => {
  audio.start(); show('menuCoop'); ($('coopName') as HTMLInputElement).placeholder = tr("{0}'s party", cu.name);
  $('coopHero').textContent = `${cu.name} · ${tr(CLASSES[cu.cls].name)}`; drawn = ''; status('wait');
  void refreshParties(); clearInterval(lobbyTimer); lobbyTimer = window.setInterval(() => void refreshParties(), 4000);
};
$('coopSearch').addEventListener('input', drawParties);
$('coopQuick').addEventListener('click', () => {
  const r = rooms.find((x) => x.players < x.max);
  if (r) void party(r.code); else note(tr('No open party to join right now. Create one!'), true);
});
$('coopHeroBtn').addEventListener('click', () => { clearInterval(lobbyTimer); $('btnHero').click(); });
$('coopCode').addEventListener('input', () => { const c = $('coopCode') as HTMLInputElement; c.value = c.value.toUpperCase().replace(/[^A-Z]/g, ''); });
$('coopCode').addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter') $('coopJoin').click(); });
$('coopName').addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter') $('coopHost').click(); });
$('btnCoop').addEventListener('click', openLobby);
$('coopRefresh').addEventListener('click', () => void refreshParties());
urlBox.addEventListener('change', () => void refreshParties());
$('coopHost').addEventListener('click', () => void party(null));
$('coopJoin').addEventListener('click', () => {
  const code = ($('coopCode') as HTMLInputElement).value.trim().toUpperCase();
  if (code.length !== 4) return note(tr('Enter the four-letter party code from the host'), true);
  void party(code);
});
$('coopBack').addEventListener('click', () => { clearInterval(lobbyTimer); show('menuMain'); });

// phones: go full screen and ask the browser to hold landscape (Android honours this; iPhones show the rotate screen instead)
const touchDevice = window.matchMedia('(pointer: coarse)').matches;
const landscape = () => {
  if (!touchDevice || document.fullscreenElement) return;
  const lock = () => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape');
  void document.documentElement.requestFullscreen?.().then(lock).catch(() => {});
};
for (const id of ['btnStart', 'btnHero', 'btnCoop']) $(id).addEventListener('click', landscape);
// a solo game waits while the phone is upright
const upright = window.matchMedia('(orientation: portrait)');
upright.addEventListener('change', () => { if (touchDevice && upright.matches) game.setPaused(true); });

// keep the page from scrolling or zooming under the game on touch devices
document.addEventListener('gesturestart', (e) => e.preventDefault());
// keyboard focus in text boxes must not drive the hero
for (const el of document.querySelectorAll('input')) el.addEventListener('keydown', (e) => e.stopPropagation());

/* ---------- installable web app: keep the game's files on the device so it opens fast and works offline ---------- */
if ('serviceWorker' in navigator && !NATIVE && location.port !== '5173' && location.port !== '4173') window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js').catch(() => {}));
