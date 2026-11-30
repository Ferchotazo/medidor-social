const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (n) => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(n);
let titulo = '';

// Una misma página puede haberse compartido con o sin www, con o sin barra final, http o https
function variantes(u) {
  const x = new URL(u); x.hash = '';
  const base = x.host.replace(/^www\./, '') + x.pathname.replace(/\/$/, '') + x.search;
  const set = new Set();
  for (const p of ['https://', 'http://']) for (const w of ['', 'www.']) for (const s of ['', '/']) set.add(p + w + base + (x.search ? '' : s));
  return [...set];
}

async function reddit(u) {
  const vistos = new Map();
  await Promise.all(variantes(u).slice(0, 8).map(async v => {
    try {
      const r = await fetch(`https://www.reddit.com/api/info.json?limit=100&url=${encodeURIComponent(v)}`);
      if (!r.ok) throw r.status;
      (await r.json()).data.children.forEach(c => vistos.set(c.data.id, c.data));
    } catch {}
  }));
  return [...vistos.values()].sort((a, b) => b.score - a.score);
}

async function hn(u) {
  const x = new URL(u); const q = x.host.replace(/^www\./, '') + x.pathname.replace(/\/$/, '');
  const r = await fetch(`https://hn.algolia.com/api/v1/search?restrictSearchableAttributes=url&hitsPerPage=50&query=${encodeURIComponent(q)}`);
  const j = await r.json();
  return j.hits.filter(h => h.url && h.url.includes(q)).sort((a, b) => b.points - a.points);
}

async function medir() {
  const u = $('url').value.trim();
  try { new URL(u); } catch { $('rEstado').textContent = $('hEstado').textContent = 'Esa dirección no es válida'; return; }
  ['rPosts', 'rVotos', 'rCom', 'hPosts', 'hVotos', 'hCom'].forEach(k => $(k).textContent = '…');
  $('rEstado').textContent = $('hEstado').textContent = 'Buscando…'; $('rLista').innerHTML = $('hLista').innerHTML = '';
  enlaces(u);

  reddit(u).then(posts => {
    $('rPosts').textContent = posts.length;
    $('rVotos').textContent = num(posts.reduce((s, p) => s + p.score, 0));
    $('rCom').textContent = num(posts.reduce((s, p) => s + p.num_comments, 0));
    $('rEstado').textContent = posts.length ? (n => n === 1 ? 'En 1 subreddit' : `En ${n} subreddits`)(new Set(posts.map(p => p.subreddit)).size) : 'Nadie la compartió todavía';
    $('rLista').innerHTML = posts.slice(0, 5).map(p => `<div class="post"><a href="https://www.reddit.com${esc(p.permalink)}" target="_blank">${esc(p.title)}</a><div class="muted">r/${esc(p.subreddit)} · ⬆ ${num(p.score)} · 💬 ${num(p.num_comments)}</div></div>`).join('');
  }).catch(() => { $('rEstado').textContent = 'No se pudo consultar Reddit'; });

  hn(u).then(hits => {
    $('hPosts').textContent = hits.length;
    $('hVotos').textContent = num(hits.reduce((s, h) => s + (h.points || 0), 0));
    $('hCom').textContent = num(hits.reduce((s, h) => s + (h.num_comments || 0), 0));
    $('hEstado').textContent = hits.length ? 'Se habló de esto 👀' : 'Nadie la compartió todavía';
    $('hLista').innerHTML = hits.slice(0, 5).map(h => `<div class="post"><a href="https://news.ycombinator.com/item?id=${h.objectID}" target="_blank">${esc(h.title)}</a><div class="muted">▲ ${h.points} · 💬 ${h.num_comments || 0} · ${new Date(h.created_at).toLocaleDateString('es-AR')}</div></div>`).join('');
  }).catch(() => { $('hEstado').textContent = 'No se pudo consultar Hacker News'; });
}

function enlaces(u) {
  const e = encodeURIComponent(u), t = encodeURIComponent(titulo), host = new URL(u).host.replace(/^www\./, '');
  $('buscar').innerHTML = [
    ['X / Twitter', `https://x.com/search?q=${e}&f=live`], ['Bluesky', `https://bsky.app/search?q=${e}`],
    ['Facebook', `https://www.facebook.com/search/posts/?q=${e}`], ['LinkedIn', `https://www.linkedin.com/search/results/content/?keywords=${e}`],
    ['Google', `https://www.google.com/search?q=%22${encodeURIComponent(host)}%22+-site:${encodeURIComponent(host)}`]
  ].map(([n, l]) => `<a href="${l}" target="_blank">${n} ↗</a>`).join(' · ');
  $('compartir').innerHTML = [
    ['💬 WhatsApp', `https://wa.me/?text=${t}%20${e}`], ['✈️ Telegram', `https://t.me/share/url?url=${e}&text=${t}`],
    ['📘 Facebook', `https://www.facebook.com/sharer/sharer.php?u=${e}`], ['𝕏 X', `https://x.com/intent/post?url=${e}&text=${t}`],
    ['🦋 Bluesky', `https://bsky.app/intent/compose?text=${t}%20${e}`], ['💼 LinkedIn', `https://www.linkedin.com/sharing/share-offsite/?url=${e}`],
    ['👽 Reddit', `https://www.reddit.com/submit?url=${e}&title=${t}`], ['✉️ Mail', `mailto:?subject=${t}&body=${e}`]
  ].map(([n, l]) => `<a class="btn" href="${l}" target="_blank">${n}</a>`).join('') + '<button id="copiar">🔗 Copiar link</button>';
  $('copiar').onclick = () => { navigator.clipboard.writeText(u); $('copiar').textContent = '¡Copiado!'; };
}

$('medir').onclick = medir;
$('url').onkeydown = (e) => { if (e.key === 'Enter') medir(); };

(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  titulo = tab.title || ''; $('url').value = /^https?:/.test(tab.url || '') ? tab.url : '';
  if ($('url').value) medir(); else $('rEstado').textContent = $('hEstado').textContent = 'Pegá un link y tocá Medir';
})();
