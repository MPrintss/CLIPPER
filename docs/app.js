const $ = (id) => document.getElementById(id);
const samples = [
  {title:'The habit that changed everything', reason:'A strong hook with a clear payoff', start:74, duration:32, score:96, sample:0},
  {title:'Everyone gets this part wrong', reason:'A contrarian take that stands on its own', start:222, duration:27, score:92, sample:1},
  {title:'The story behind the breakthrough', reason:'A personal story with an unexpected turn', start:363, duration:41, score:87, sample:2}
];
let clips = samples;
let ranked = true;
let live = false;
let busy = false;
let serverId;
let connected = false;
let google = false;
const clock = (seconds) => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
function element(tag, text, className) {
  const node = document.createElement(tag);
  node.className = className || '';
  node.textContent = text;
  return node;
}
function setStatus(message, error = false) {
  $('status').textContent = message;
  $('status').classList.toggle('error', error);
}
function preview(clip) {
  $('preview-title').textContent = clip.title;
  $('preview-body').replaceChildren();
  if (clip.url) {
    const video = document.createElement('video');
    video.controls = true;
    video.playsInline = true;
    video.src = clip.url;
    $('preview-body').append(video);
  } else {
    $('preview-body').append(element('p', 'This demo card shows an example cut and estimated hook score.'));
  }
  $('preview-body').append(element('p', clock(clip.start) + '–' + clock(clip.start + clip.duration) + ' · ' + clip.reason));
  $('preview').showModal();
}
function render() {
  $('cards').replaceChildren();
  const sorted = [...clips].sort((a,b) => ranked ? b.score - a.score : a.start - b.start);
  for (const clip of sorted) {
    const card = element('article', '', 'card');
    const cover = element('button', '', 'cover');
    cover.type = 'button';
    cover.setAttribute('aria-label', 'Preview ' + clip.title);
    if (clip.sample !== undefined) {
      cover.dataset.sample = clip.sample;
      cover.style.setProperty('--position', clip.sample * 50 + '%');
    }
    cover.append(element('span','✦ ' + clip.score + ' hook score','score'),
      element('span','▶','play'), element('span',clock(clip.duration),'duration'));
    cover.addEventListener('click', () => preview(clip));
    const info = element('div','','card-info');
    info.append(element('h3',clip.title), element('p',clock(clip.start) + '–' + clock(clip.start + clip.duration)));
    if (clip.url) {
      const download = element('a','↓ Download MP4','quiet download');
      download.href = clip.url;
      download.download = 'clippeer-' + clip.start + '.mp4';
      info.append(download);
      if (connected) {
        const upload = element('button','Upload to YouTube','quiet download upload');
        upload.type = 'button';
        upload.addEventListener('click', () => uploadClip(clip, upload));
        info.append(upload);
      }
    }
    card.append(cover,info);
    $('cards').append(card);
  }
}
document.querySelector('[data-demo]').addEventListener('click', () => {
  clips = samples;
  $('collection').textContent = 'Sample project · The Creator Cut';
  render();
  location.hash = 'clips';
});
$('preview').addEventListener('close', () => $('preview-body').replaceChildren());
$('sort').addEventListener('click', () => {
  ranked = !ranked;
  $('sort').textContent = ranked ? '↓  Top ranked' : '↓  Video order';
  $('sort').setAttribute('aria-pressed', ranked);
  render();
});
function nav() {
  const selected = location.hash || '#studio';
  document.querySelectorAll('nav a').forEach((link) => {
    if (link.hash === selected) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}
window.addEventListener('hashchange',nav);
nav();
render();
try {
  const response = await fetch('./api/status');
  if (response.ok && response.headers.get('content-type')?.includes('application/json')) {
    const status = await response.json();
    ({ready:live, google, connected, serverId} = status);
    const saved = JSON.parse(sessionStorage.getItem('clippeer-project') || 'null');
    if (saved?.serverId === serverId && Array.isArray(saved.clips)) {
      clips = saved.clips;
      $('collection').textContent = saved.label;
      render();
    }
  }
} catch {}
if (google) {
  $('account').hidden = false;
  $('connect').textContent = connected ? 'Disconnect YouTube' : 'Connect YouTube';
  const outcome = new URL(location.href).searchParams.get('youtube');
  $('publish-status').textContent = outcome === 'failed' ? 'YouTube sign-in did not complete.'
    : connected ? 'YouTube connected for private uploads.' : 'Sign in to upload clips privately to YouTube.';
  if (outcome) history.replaceState(null, '', './#publish');
}
async function post(path) {
  const response = await fetch(path, {method:'POST'});
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'Request failed.');
  return data;
}
$('connect').addEventListener('click', async () => {
  $('connect').disabled = true;
  try {
    if (connected) {
      await post('./api/youtube/disconnect');
      connected = false;
      $('connect').textContent = 'Connect YouTube';
      $('publish-status').textContent = 'YouTube disconnected from this session.';
      render();
    } else {
      const {url} = await post('./api/youtube/connect');
      location.assign(url);
    }
  } catch (error) {
    $('publish-status').textContent = error.message;
  } finally {
    $('connect').disabled = false;
  }
});
async function uploadClip(clip, button) {
  if (!confirm('Upload “' + clip.title + '” as a private video to your connected YouTube channel?')) return;
  button.disabled = true;
  button.textContent = 'Uploading…';
  try {
    const {id} = await post('./api/youtube/upload/' + clip.id);
    const link = element('a','Open in Studio ↗','quiet download upload');
    link.href = 'https://studio.youtube.com/video/' + encodeURIComponent(id) + '/edit';
    link.target = '_blank';
    link.rel = 'noopener';
    button.replaceWith(link);
  } catch (error) {
    button.disabled = false;
    button.textContent = 'Upload to YouTube';
    setStatus(error.message, true);
    $('publish-status').textContent = error.message;
    location.hash = 'publish';
  }
}
if (live) {
  $('mode').textContent = 'Local AI workspace';
  $('file-row').hidden = false;
  setStatus('Add your YouTube link and original video file.');
}
function youtubeId(value) {
  const url = new URL(value);
  if (!['https:', 'http:'].includes(url.protocol)) return null;
  const host = url.hostname.toLowerCase();
  if (host === 'youtu.be') return url.pathname.split('/')[1];
  if (['www.youtube.com','youtube.com','m.youtube.com'].includes(host)) {
    if (url.pathname === '/watch') return url.searchParams.get('v');
    const match = url.pathname.match(/^\/(shorts|live|embed)\/([^/]+)\/?$/);
    return match?.[2];
  }
  return null;
}
$('clip-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy) return;
  try {
    if (!/^[\w-]{11}$/.test(youtubeId($('source').value.trim()) || '')) throw Error();
  } catch {
    setStatus('Paste a valid YouTube video link.', true);
    return;
  }
  if (!live) {
    setStatus('AI processing needs a configured local server. Try demo to see the clip review screen.', true);
    return;
  }
  const file = $('video-file').files[0];
  if (!file || file.size > 250 * 1024 * 1024) {
    setStatus('Choose an original video file up to 250 MB.', true);
    return;
  }
  busy = true;
  $('generate').disabled = true;
  setStatus('Uploading, analyzing, and exporting clips. Keep this tab open.');
  try {
    const response = await fetch('./api/clips', {method:'POST', headers:{'Content-Type':'application/octet-stream'},body:file});
    const result = await response.json();
    if (!response.ok) throw Error(result.error || 'Processing failed.');
    clips = result.clips;
    const label = file.name + ' · ' + clips.length + ' clips';
    $('collection').textContent = label;
    try {
      sessionStorage.setItem('clippeer-project',JSON.stringify({serverId,clips,label}));
    } catch {}
    render();
    setStatus(clips.length + ' clips ready.');
    location.hash = 'clips';
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    busy = false;
    $('generate').disabled = false;
  }
});
