import { action, api, brand, button, el, errorIn, field, formError, h, icon, working } from './ui.js';

const app = el('#app');
let activePortal;
const page = () => location.pathname.replace(/\/$/, '') || '/';

function landing() {
  document.title = 'Spandan AI | Listen to your pump';
  document.body.className = 'landing';
  const login = '/login';
  app.innerHTML = `<header class="landing-nav"><div class="landing-nav-inner">
    <a href="/" aria-label="Spandan AI home">${brand()}</a>
    <nav aria-label="Product"><a href="#how">How it works</a><a href="#event-stream">Event stream</a><a href="#portal-preview">Portal</a><a href="#service">Service</a></nav>
    <div class="landing-actions">${button('Log in', login, 'quiet')}${button('Book a demo', '/login?role=owner', 'primary', 'right')}</div>
    <button class="landing-menu-toggle" type="button" aria-label="Open menu" aria-controls="landing-mobile-menu" aria-expanded="false">${icon('menu', 22)}</button>
  </div></header>
  <nav class="landing-mobile-menu" id="landing-mobile-menu" aria-label="Mobile navigation" hidden><button class="landing-menu-close" type="button" aria-label="Close menu">${icon('close', 22)}</button><a href="#how">How it works</a><a href="#event-stream">Event stream</a><a href="#portal-preview">Portal</a><a href="#service">Service</a><a href="/login">Log in</a><a href="/login?role=owner">Book a demo</a></nav>
  <main id="main-content">
    <section class="landing-intro">
      <picture class="hero-photo">
        <source media="(max-width: 680px)" srcset="/media/gujarat-field-mobile.webp">
        <img src="/media/gujarat-field.webp" width="1600" height="900" fetchpriority="high" alt="">
      </picture>
      <div class="hero-content">
      <p class="kicker"><span></span> Acoustic monitoring for farm pumps</p>
      <h1>See a failure coming.<br><em>Hear it first.</em></h1>
      <p>Spandan AI detects changes in pump sound and helps you act, from the first alert to a scheduled inspection.</p>
      <div class="intro-actions">${button('Explore the demo', '/login?role=owner', 'primary', 'right')}${button('How it works', '#how', 'light-ghost')}</div>
      </div>
    </section>
    <section id="event-stream" class="landing-section stream-section">
      <div class="section-lead"><p class="overline">Illustrative monitoring data</p><h2>Every change has a timeline.</h2><p>Follow a sound anomaly from the first reading to a service alert.</p></div>
      <div class="stream-shell"><div class="stream-header"><div><span class="mono-label">TRACE</span><strong>SP-1003 / pump_sound</strong></div><div class="stream-chips"><span class="v-chip success"><i></i>LIVE</span><span class="v-chip"><i></i>90 MIN WINDOW</span></div></div>
        <div class="stream-layout"><aside class="stream-events" aria-label="Event list"><span class="mono-label">EVENTS</span><div><i></i><span>Baseline reading<small>evt_001 · 10:00</small></span></div><div><i></i><span>Sound deviation<small>evt_002 · 10:24</small></span></div><div class="selected"><i></i><span>Critical alert<small>evt_003 · 10:57</small></span></div><div><i></i><span>Inspection request<small>evt_004 · 11:20</small></span></div></aside>
          <div class="stream-table-wrap"><table class="stream-table"><thead><tr><th>SPAN</th><th>START</th><th>DURATION</th></tr></thead><tbody>
            <tr><td>Baseline listening</td><td><span class="timeline-track"><i style="left:0%;width:26%"></i></span></td><td>24m</td></tr>
            <tr><td>Sound deviation</td><td><span class="timeline-track"><i style="left:27%;width:36%"></i></span></td><td>33m</td></tr>
            <tr class="focused"><td>Critical alert</td><td><span class="timeline-track"><i style="left:63%;width:26%"></i></span></td><td>23m</td></tr>
            <tr><td>Inspection request</td><td><span class="timeline-track"><i style="left:89%;width:11%"></i></span></td><td>10m</td></tr>
          </tbody></table><div class="stream-axis"><span>10:00</span><span>10:30</span><span>11:00</span><span>11:30</span></div></div></div></div>
    </section>
    <section class="landing-section diagnostic-section"><div class="section-lead"><p class="overline">Illustrative diagnostics</p><h2>See what changed.</h2><p>Compare readings, group failures and trace the model output.</p></div><div class="diagnostic-grid">
      <article class="diagnostic-card"><span class="mono-label">REGRESSION</span><h3>Readings at a glance</h3><div class="diagnostic-row"><span>Baseline sound</span><span class="v-chip success"><i></i>PASS</span><b>0.22</b></div><div class="diagnostic-row"><span>Latest reading</span><span class="v-chip"><i></i>WARN</span><b>0.79</b></div><div class="diagnostic-row"><span>Critical threshold</span><span class="v-chip failure"><i></i>FAIL</span><b>0.75</b></div></article>
      <article class="diagnostic-card"><span class="mono-label">FAILURE CLUSTERING</span><h3>Signals in context</h3><div class="cluster-row"><span>Unusual sound</span><div><i style="width:76%"></i></div><b>76%</b></div><div class="cluster-row"><span>Audio unclear</span><div><i style="width:18%"></i></div><b>18%</b></div><div class="cluster-row"><span>Other readings</span><div><i style="width:6%"></i></div><b>6%</b></div></article>
      <article class="diagnostic-card"><span class="mono-label">VERSION REPLAY</span><h3>Model evidence</h3><div class="code-line added">+ model: audio-v1</div><div class="code-line changed">~ score: 0.79</div><div class="code-line added">+ event: unusual_sound</div><div class="code-line changed">~ action: inspection</div></article>
    </div></section>
    <section class="landing-section metric-section"><p class="overline">Illustrative trace</p><div class="metric-grid"><div><strong>90<span>min</span></strong><small>Monitoring window</small></div><div><strong>4<span>events</span></strong><small>Recorded steps</small></div><div><strong>0.79<span>/1</span></strong><small>Anomaly score</small></div><div><strong>1<span>alert</span></strong><small>Inspection recommended</small></div></div></section>
    <section id="story" class="film-track" aria-label="Animated story about farm pump monitoring">
      <div class="film-sticky">
        <div class="film-frame">
          <img id="story-poster" src="/media/motor-failure-detection-poster.jpg" width="1280" height="720" alt="An irrigation pump in a field at sunset">
          <canvas id="story-frames" width="864" height="486" aria-hidden="true" hidden></canvas>
          <video id="story-video" playsinline controls preload="none" poster="/media/motor-failure-detection-poster.jpg" aria-label="Illustrated farm pump monitoring story" hidden></video>
          <div class="film-caption"><span>${icon('pulse', 16)} The sound of a working farm</span><span class="scroll-text">Scroll to explore</span></div>
        </div>
        <div class="film-progress" aria-hidden="true"><i></i></div>
        <button id="film-play" type="button" class="btn light-ghost">${icon('play', 17)} Play the illustration</button>
        <p class="film-description">An illustrated pump in a field shows how a change in sound becomes an inspection alert.</p>
      </div>
    </section>
    <section id="how" class="landing-section workflow">
      <div class="section-lead"><p class="overline">How it works</p><h2>From pump sound<br>to a clear next step.</h2></div>
      <div class="workflow-grid">
        <article><span class="glyph">${icon('mic', 24)}</span><h3>Listen at the pump</h3><p>The Spandan monitor is designed to listen to the motor and process sound on the device.</p></article>
        <article><span class="glyph">${icon('pulse', 24)}</span><h3>Detect a change</h3><p>Local inference is designed to recognise an unusual acoustic pattern and send a compact event.</p></article>
        <article><span class="glyph">${icon('bell', 24)}</span><h3>Send an alert</h3><p>See which pump needs a look and review the time, audio quality and available readings.</p></article>
      </div>
    </section>
    <section id="portal-preview" class="preview-band"><div class="landing-section preview-grid">
      <div><p class="overline">Owner portal</p><h2>Every pump.<br>One place.</h2><p>Add each device with its activation code, see your installations on the map, and review alerts or service requests from your phone.</p>${button('Open owner portal', '/login?role=owner', 'primary')}</div>
      <div class="portal-preview-card"><img src="/media/motor-guard-hero-day.png" alt="Illustration of a motor with a changing audio signal" width="1920" height="1080" loading="lazy"><div class="preview-status"><span class="glyph">${icon('pulse')}</span><div><strong>North Field Pump</strong><small>Illustrated device preview</small></div><span class="badge green"><i></i>Normal</span></div></div>
    </div></section>
    <section id="service" class="landing-section service-band"><div><p class="overline">Service and repair</p><h2>Know what comes next.</h2><p>Send an inspection request from the alert. The company reviews the evidence, prepares an itemised estimate, and schedules a technician after you approve it.</p></div>${button('Log in to the portal', login, 'lime')}</section>
  </main>
  <footer class="landing-footer"><a href="/" aria-label="Spandan AI home">${brand()}</a><span>Agricultural pump monitoring</span></footer>`;
  const menuButton = el('.landing-menu-toggle');
  const mobileMenu = el('#landing-mobile-menu');
  menuButton.addEventListener('click', () => {
    mobileMenu.hidden = !mobileMenu.hidden;
    menuButton.setAttribute('aria-expanded', String(!mobileMenu.hidden));
    menuButton.setAttribute('aria-label', mobileMenu.hidden ? 'Open menu' : 'Close menu');
  });
  mobileMenu.addEventListener('click', event => {
    if (event.target.closest('a')) { mobileMenu.hidden = true; menuButton.setAttribute('aria-expanded', 'false'); }
  });
  el('.landing-menu-close').addEventListener('click', () => {
    mobileMenu.hidden = true;
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.focus();
  });
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('revealed');
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.12 });
    for (const panel of document.querySelectorAll('.workflow-grid article, .portal-preview-card, .service-band')) {
      observer.observe(panel);
    }
  }

  const video = el('#story-video');
  const poster = el('#story-poster');
  const canvas = el('#story-frames');
  const context = canvas.getContext('2d');
  const track = el('#story');
  const sticky = el('.film-sticky');
  const progress = el('.film-progress i');
  const preference = matchMedia('(prefers-reduced-motion: reduce), (max-width: 680px)');
  const play = el('#film-play');
  const count = 144;
  const frames = new Map();
  const loading = new Set();
  const unavailable = new Set();
  let animationRequest = 0;
  let lastDrawn = -1;
  function renderFrame() {
    animationRequest = 0;
    if (preference.matches || !context) return;
    const bounds = track.getBoundingClientRect();
    if (bounds.bottom < 0 || bounds.top > innerHeight + 120) return;
    const distance = Math.max(track.offsetHeight - sticky.offsetHeight, 1);
    const pinTop = parseFloat(getComputedStyle(sticky).top) || 0;
    const fraction = Math.max(0, Math.min(1, (pinTop - bounds.top) / distance));
    progress.style.transform = 'scaleX(' + fraction + ')';
    const target = Math.round(fraction * (count - 1));
    for (const key of frames.keys()) if (Math.abs(key - target) > 12) frames.delete(key);
    const candidates = [0, 1, -1, 2, -2, 3, -3, 5, -5, 8, -8].map(offset => target + offset);
    const near = candidates.find(key => frames.has(key));
    if (target === 0) {
      canvas.hidden = true;
      lastDrawn = -1;
    } else if (near != null && near !== lastDrawn) {
      context.drawImage(frames.get(near), 0, 0, canvas.width, canvas.height);
      canvas.hidden = false;
      lastDrawn = near;
    }
    for (const key of candidates) {
      if (loading.size >= 4) break;
      if (key < 0 || key >= count || frames.has(key) || loading.has(key) || unavailable.has(key)) continue;
      const image = new Image();
      loading.add(key);
      image.onload = () => {
        loading.delete(key);
        frames.set(key, image);
        schedule();
      };
      image.onerror = () => {
        loading.delete(key);
        unavailable.add(key);
        schedule();
      };
      image.src = '/media/story/frame-' + String(key).padStart(3, '0') + '.jpg';
    }
  }
  function schedule() {
    if (!animationRequest) animationRequest = requestAnimationFrame(renderFrame);
  }
  function setMode() {
    video.pause();
    video.hidden = true;
    play.hidden = false;
    poster.hidden = false;
    track.classList.remove('film-playing');
    if (preference.matches) {
      lastDrawn = -1;
      canvas.hidden = true;
    } else {
      schedule();
    }
  }
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
  preference.addEventListener('change', setMode);
  play.addEventListener('click', async () => {
    if (!video.getAttribute('src')) video.src = '/media/motor-failure-detection-web.mp4';
    video.hidden = false;
    poster.hidden = true;
    track.classList.add('film-playing');
    try {
      await video.play();
      play.hidden = true;
    } catch {
      setMode();
      el('.film-description').textContent = 'Playback is unavailable. The poster shows the irrigation pump from the illustration.';
    }
  });
  schedule();
}

function authStory() {
  return `<aside class="auth-art" aria-label="Spandan monitoring illustration"><img src="/media/motor-guard-hero-night.png" alt="" width="1920" height="1080">
    <div class="auth-art-copy"><span class="glyph">${icon('pulse', 27)}</span><h2>Stay connected<br>to every pump.</h2><p>Monitor your installations, review changes in sound, and manage service in one place.</p></div></aside>`;
}
async function auth() {
  document.body.className = 'auth';
  const route = page();
  const search = new URLSearchParams(location.search);
  const registration = route === '/register';
  const forgot = route === '/forgot-password';
  const resetting = route === '/reset-password';
  const normal = !registration && !forgot && !resetting;
  const context = await api('/session').catch(() => ({ user: null, demo: false }));
  const role = search.get('role') === 'admin' ? 'admin' : 'owner';
  const next = search.get('next') || '';
  const portalEntry = (user) => normal && user.role === 'owner' && /^\/owner\/alerts\/[\da-f-]{36}$/i.test(next) ? next : '/' + user.role;
  const title = registration ? 'Activate your device' : forgot ? 'Reset your password' : resetting ? 'Choose a new password' : 'Welcome back';
  document.title = title + ' | Spandan AI';
  const email = field('Email address', '<input type="email" name="email" required maxlength="254" autocomplete="email" placeholder="you@example.com">');
  const passwordLabel = resetting ? 'New password' : 'Password';
  const password = '<div class="field"><label for="auth-password">' + passwordLabel + '</label>' +
    `<div class="password-wrap"><input id="auth-password" type="password" name="password" required minlength="10" maxlength="120" autocomplete="${normal ? 'current-password' : 'new-password'}" placeholder="${normal ? 'Enter your password' : 'At least 10 characters'}"><button type="button" class="text-btn password-toggle" aria-label="Show password">Show</button></div></div>`;
  const roles = '<div class="auth-roles" aria-label="Portal entry"><a href="/login?role=owner"' + (role === 'owner' ? ' aria-current="page"' : '') + '>' + icon('users', 16) + 'Owner</a><a href="/login?role=admin"' + (role === 'admin' ? ' aria-current="page"' : '') + '>' + icon('shield', 16) + 'Company Admin</a></div>';
  const setup = registration ? field('Activation code', '<input name="code" required maxlength="90" placeholder="Enter device code" autocapitalize="characters" spellcheck="false" autocomplete="off">') + field('Full name', '<input name="name" required maxlength="90" autocomplete="name" placeholder="Your full name">') : '';
  const explainer = registration ? 'Use the code supplied with your monitor to create an owner account.' :
    forgot ? (context.demo ? 'This local demo displays the reset link on this screen.' : 'Contact the service desk for help with reset delivery.') :
      resetting ? 'Your existing sessions will end when the password changes.' : role === 'admin' ? 'Sign in to review requests, quotations and technician visits.' : 'Sign in to monitor your pumps and manage service.';
  app.innerHTML = `<div class="auth-shell"><header class="auth-top"><a href="/" aria-label="Spandan AI home">${brand()}</a><a class="quiet-link" href="/">Back to home</a></header>
    <main class="auth-main" id="main-content"><div class="auth-card">
      <p class="overline">${registration ? 'Device setup' : normal ? role === 'admin' ? 'Company portal' : 'Owner portal' : 'Account access'}</p>
      <h1>${title}</h1><p class="auth-description">${explainer}</p>
      ${normal ? roles : ''}
      ${search.get('session') === 'expired' ? '<p class="form-error" role="status">Your session expired. Sign in again to continue.</p>' : ''}
      ${context.user ? '<div class="auth-session"><span>Signed in as <strong>' + h(context.user.name) + '</strong></span><a href="' + h(portalEntry(context.user)) + '">Open portal</a></div>' : ''}
      <form id="auth-form">
        ${setup}${resetting ? '' : email}${forgot ? '' : password}
        ${normal ? '<div class="auth-links"><a href="/forgot-password">Forgot password?</a></div>' : ''}
        ${formError}<div id="auth-result" aria-live="polite"></div>
        <button class="btn primary full" type="submit">${registration ? 'Create owner account' : forgot ? 'Create reset link' : resetting ? 'Update password' : 'Sign in'}</button>
      </form>
      ${normal && context.demo ? '<div class="demo-auth"><p><span></span> Demo access</p><div>' + action('Enter Owner Demo', 'demo', 'secondary', '', 'data-role="owner"') + action('Enter Admin Demo', 'demo', 'secondary', '', 'data-role="admin"') + '</div></div>' : ''}
      <p class="auth-foot">${normal ? 'New to Spandan? <a href="/register">Activate a device</a>' : 'Already have an account? <a href="/login">Sign in</a>'}</p>
    </div></main></div>${authStory()}`;
  const form = el('#auth-form');
  const toggle = el('.password-toggle');
  if (toggle) toggle.onclick = () => {
    const input = el('input[name=password]');
    input.type = input.type === 'password' ? 'text' : 'password';
    const visible = input.type === 'text';
    toggle.textContent = visible ? 'Hide' : 'Show';
    toggle.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
  };
  form.onsubmit = async event => {
    event.preventDefault();
    working(form, true);
    const fields = Object.fromEntries(new FormData(form));
    if (resetting) fields.token = search.get('token');
    try {
      const result = await api(registration ? '/register' : forgot ? '/forgot' : resetting ? '/reset' : '/login', fields);
      if (result.user) location.assign(portalEntry(result.user));
      else {
        const target = el('#auth-result');
        target.innerHTML = '<p class="form-success">' + h(result.message) + (result.link ? ' <a href="' + h(result.link) + '">Open demo reset link</a>' : resetting ? ' <a href="/login">Sign in</a>' : '') + '</p>';
        if (resetting) form.reset();
      }
    } catch (error) { errorIn(form, error); }
    finally { working(form, false); }
  };
  for (const demoButton of document.querySelectorAll('[data-action=demo]')) {
    demoButton.onclick = async () => {
      demoButton.disabled = true;
      try {
        const result = await api('/login', { demo: demoButton.dataset.role });
        location.assign('/' + result.user.role);
      } catch (error) {
        errorIn(form, error);
        demoButton.disabled = false;
      }
    };
  }
}
async function start() {
  if (page() === '/showcase') {
    landing();
    if (location.hash === '#story') el('#story').scrollIntoView();
    return;
  }
  if (/^\/(owner|admin)(\/|$)/.test(location.pathname)) {
    const { Portal } = await import('./portal.js');
    activePortal = new Portal(app);
    await activePortal.start();
    return;
  }
  await auth();
}
start().catch(error => {
  app.innerHTML = '<main class="splash" id="main-content">' + brand() + '<h1>Unable to open the portal</h1><p>' + h(error.message) + '</p>' + button('Try again', location.pathname) + '</main>';
});
