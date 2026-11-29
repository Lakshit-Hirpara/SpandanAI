const menu = document.querySelector('#site-menu');
const menuToggle = document.querySelector('.menu-toggle');
const compactNav = matchMedia('(max-width: 850px)');

function setMenu(open) {
  menu.classList.toggle('is-open', open);
  menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
}

function syncMenu() {
  menuToggle.hidden = !compactNav.matches;
  setMenu(false);
}

menuToggle.addEventListener('click', () => setMenu(!menu.classList.contains('is-open')));
menu.addEventListener('click', event => {
  if (event.target.closest('a')) {
    setMenu(false);
    const section = document.querySelector(event.target.hash);
    section?.setAttribute('tabindex', '-1');
    section?.focus({ preventScroll: true });
  }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && compactNav.matches && menu.classList.contains('is-open')) {
    setMenu(false);
    menuToggle.focus();
  }
});
compactNav.addEventListener('change', syncMenu);
syncMenu();

const hero = document.querySelector('.hero');
const video = document.querySelector('#hero-video');
const videoToggle = document.querySelector('.media-toggle');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const connection = navigator.connection;
let inView = true;
let playbackChoice = null;

function updateVideoControl() {
  videoToggle.setAttribute('aria-label', video.paused ? 'Play background video' : 'Pause background video');
}

function syncVideo() {
  const wantsPlayback = playbackChoice ?? (!motion.matches && !connection?.saveData);
  if (!wantsPlayback || !inView || document.hidden) {
    video.pause();
    return;
  }
  if (!video.hasAttribute('src')) video.src = video.dataset.src;
  video.play().catch(updateVideoControl);
}

video.addEventListener('playing', () => video.classList.add('has-frame'));
video.addEventListener('play', updateVideoControl);
video.addEventListener('pause', updateVideoControl);
video.addEventListener('error', () => {
  video.classList.remove('has-frame');
  videoToggle.hidden = true;
});
videoToggle.addEventListener('click', () => {
  playbackChoice = video.paused;
  syncVideo();
});
motion.addEventListener('change', () => {
  playbackChoice = null;
  syncVideo();
});
connection?.addEventListener('change', syncVideo);
document.addEventListener('visibilitychange', syncVideo);

videoToggle.hidden = false;
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    syncVideo();
  }, { threshold: 0.1 });
  observer.observe(hero);
} else {
  syncVideo();
}

const readings = {
  normal: {
    label: 'Normal',
    samples: [.16, .27, .19, .26, .23, .31, .18, .26, .19, .22],
    message: 'Recent readings are within the pump’s usual range.'
  },
  warning: {
    label: 'Sound change',
    samples: [.16, .27, .19, .26, .34, .29, .48, .46, .57, .63],
    message: 'The score is rising. Review the recent sound events in the portal.'
  },
  critical: {
    label: 'Critical alert',
    samples: [.16, .27, .19, .37, .44, .58, .69, .76, .83, .88],
    message: 'The last three readings met the demo’s 0.75 alert threshold.'
  }
};

const monitor = document.querySelector('.monitor');
const controls = monitor.querySelector('.scenario-controls');
const chart = monitor.querySelector('#demo-chart');
const context = chart.getContext('2d');
const status = monitor.querySelector('#demo-status span');
const score = monitor.querySelector('#demo-score');
const message = monitor.querySelector('#demo-message');
const announcement = monitor.querySelector('#demo-announcement');

function drawChart() {
  if (!context) return;
  const { width, height } = chart.getBoundingClientRect();
  if (!width || !height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  chart.width = Math.round(width * dpr);
  chart.height = Math.round(height * dpr);
  context.scale(dpr, dpr);

  const samples = readings[monitor.dataset.state].samples;
  const color = getComputedStyle(monitor).getPropertyValue('--signal').trim();
  const points = samples.map((value, index) => [
    5 + index * (width - 10) / (samples.length - 1),
    6 + (1 - value) * (height - 12)
  ]);

  context.beginPath();
  for (const [x, y] of points) context.lineTo(x, y);
  context.lineWidth = 2.25;
  context.lineJoin = 'round';
  context.strokeStyle = color;
  context.stroke();

  const [[firstX]] = points;
  const [lastX, lastY] = points.at(-1);
  const fill = context.createLinearGradient(0, 0, 0, height);
  fill.addColorStop(0, color + '46');
  fill.addColorStop(1, color + '00');
  context.lineTo(lastX, height);
  context.lineTo(firstX, height);
  context.closePath();
  context.fillStyle = fill;
  context.fill();

  context.beginPath();
  context.arc(lastX, lastY, 3.5, 0, 2 * Math.PI);
  context.fillStyle = color;
  context.fill();
}

function showReadings(state) {
  const reading = readings[state];
  monitor.dataset.state = state;
  status.textContent = reading.label;
  score.textContent = reading.samples.at(-1).toFixed(2);
  message.textContent = reading.message;
  chart.setAttribute('aria-label', 'Illustrative anomaly scores: ' + reading.samples.map(value => value.toFixed(2)).join(', '));
  for (const button of controls.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.state === state));
  }
  drawChart();
}

controls.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (button && button.dataset.state !== monitor.dataset.state) {
    showReadings(button.dataset.state);
    announcement.textContent = status.textContent + '. Anomaly score ' + score.textContent + '. ' + message.textContent;
  }
});
controls.hidden = false;
showReadings('normal');
if ('ResizeObserver' in window) new ResizeObserver(drawChart).observe(chart);
else window.addEventListener('resize', drawChart);
