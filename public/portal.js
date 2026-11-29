import {
  action, api, brand, button, closeDialog, drawChart, el, els, errorIn, field, formError, h, icon, initials,
  openDialog, options, pathTo, rupees, stamp, toast, tone, deviceStatus, working
} from './ui.js';
import { adminNav, filteredDevices, mapDetail, ownerNav, renderPage, whatsappSettings } from './views.js';

let leaflet;
function loadLeaflet() {
  if (!leaflet) leaflet = new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/vendor/leaflet.css';
    document.head.append(css);
    const script = document.createElement('script');
    script.src = '/vendor/leaflet.js';
    script.onload = () => resolve(window.L);
    script.onerror = reject;
    document.head.append(script);
  });
  return leaflet;
}

export class Portal {
  constructor(app) {
    this.app = app;
    this.route = [];
    this.filters = {};
    this.detail = null;
    this.detailError = '';
    this.map = null;
    this.markers = new Map();
    this.latest = 0;
    this.running = false;
    this.epoch = 0;
    this.drawer = false;
    this.chartDevice = '';
    this.simDevice = '';
    this.mapSelection = '';
  }

  async start() {
    let snapshot;
    try {
      snapshot = await api(this.dashboardPath());
    } catch (error) {
      if (error.status === 401) {
        location.replace(this.loginPath());
        return;
      }
      throw error;
    }
    this.data = snapshot;
    this.role = snapshot.user.role;
    if (!location.pathname.startsWith(pathTo(this.role) + '/') && location.pathname !== pathTo(this.role)) history.replaceState(null, '', pathTo(this.role));
    this.latest = snapshot.notifications[0]?.id || 0;
    this.lastSnapshot = JSON.stringify(snapshot);
    document.body.className = 'portal ' + this.role + '-portal';
    this.makeShell();
    this.readRoute();
    this.render();
    this.scrollToWhatsApp();
    this.readDetail(true);
    addEventListener('popstate', () => this.move());
    document.addEventListener('click', event => this.click(event));
    document.addEventListener('input', event => this.input(event));
    document.addEventListener('change', event => this.change(event));
    document.addEventListener('submit', event => this.submit(event));
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        if (!el('#dialog').open) this.setDrawer(false);
        this.closeFlyouts();
      }
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        el('#global-search').focus();
      }
    });
    const resize = new ResizeObserver(() => this.redrawCharts());
    resize.observe(this.main);
    setInterval(() => this.refresh(), 1150);
    addEventListener('online', () => this.refresh(true));
    addEventListener('offline', () => this.connection(false));
  }

  makeShell() {
    this.app.innerHTML = `<div class="app-shell">
      <aside id="sidebar" class="sidebar"><div class="sidebar-top"><a href="/" aria-label="Spandan AI home">${brand()}</a><button aria-label="Close navigation" class="icon-btn close-nav" data-action="drawer">${icon('close')}</button></div>
        <div class="workspace-card"><span class="workspace-mark">${icon(this.role === 'admin' ? 'shield' : 'pulse', 20)}</span><div><strong>${this.role === 'admin' ? 'Company portal' : 'Owner portal'}</strong><small>${this.role === 'admin' ? 'Service operations' : 'Pump monitoring'}</small></div></div>
        <p class="sidebar-label">Workspace</p><nav aria-label="Portal navigation" id="portal-nav"></nav>
        <div class="sidebar-foot"><span class="system-dot"></span><div><strong id="sidebar-mode"></strong><small id="sidebar-connection">Connected to portal</small></div></div>
      </aside>
      <button type="button" id="nav-shade" class="nav-shade" data-action="drawer" aria-label="Close navigation" hidden></button>
      <div class="work-area"><header class="topbar">
        <div class="bar-context"><button type="button" class="icon-btn open-nav" aria-label="Open navigation" aria-controls="sidebar" aria-expanded="false" data-action="drawer">${icon('menu')}</button><span id="breadcrumb"></span></div>
        <form id="global-form" class="top-search"><label class="search-input">${icon('search', 18)}<input id="global-search" type="search" name="q" aria-label="Search devices and requests" placeholder="Search devices or requests"><kbd>⌘ K</kbd></label></form>
        <div class="top-actions"><div class="popover-anchor"><button type="button" class="icon-btn bell-btn" aria-label="Notifications" aria-controls="notifications" aria-expanded="false" data-action="notifications">${icon('bell', 21)}<span id="bell-dot" hidden></span></button><section class="popover" id="notifications" aria-label="Notifications" hidden></section></div><div class="top-divider"></div>
          <div class="popover-anchor"><button type="button" class="profile-button" data-action="account" aria-label="Account options" aria-controls="account-menu" aria-expanded="false"><span id="avatar" class="avatar"></span><span id="profile-name"></span>${icon('chevron', 15)}</button><section class="popover account-menu" id="account-menu" aria-label="Account options" hidden></section></div>
        </div>
      </header><div class="connection-banner" id="connection-banner" role="status" hidden>Connection unavailable. Showing the last saved view. <button type="button" class="text-btn" data-action="retry">Retry</button></div><main id="main-content" class="portal-main" tabindex="-1"></main></div>
    </div>`;
    this.main = el('#main-content');
  }

  readRoute() {
    this.route = location.pathname.split('/').filter(Boolean).slice(1).map(piece => {
      try { return decodeURIComponent(piece); } catch { return piece; }
    });
    this.filters = Object.fromEntries(new URLSearchParams(location.search));
  }

  dashboardPath() {
    return location.pathname.replace(/\/$/, '') === '/admin/settings' ? '/dashboard?whatsapp=1' : '/dashboard';
  }

  loginPath(expired = false) {
    const role = location.pathname.startsWith('/admin') ? 'admin' : 'owner';
    const query = new URLSearchParams({ role });
    if (expired) query.set('session', 'expired');
    if (/^\/owner\/alerts\/[\da-f-]{36}$/i.test(location.pathname)) query.set('next', location.pathname);
    return '/login?' + query;
  }

  scrollToWhatsApp() {
    if (this.route[0] === 'settings' && this.filters.section === 'whatsapp') el('#whatsapp-settings', this.main)?.scrollIntoView();
  }

  setDrawer(open) {
    this.drawer = open;
    const sidebar = el('#sidebar');
    const shade = el('#nav-shade');
    const trigger = el('.open-nav');
    sidebar.classList.toggle('opened', open);
    shade.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
    if (open) el('.close-nav').focus();
    else if (sidebar.contains(document.activeElement)) trigger.focus();
  }

  renderNav() {
    const nav = this.role === 'admin' ? adminNav : ownerNav;
    const active = this.route[0] === 'map' && this.role === 'admin' ? 'devices' : this.route[0] || '';
    const current = nav.find(([key]) => key === active)?.[1] || 'Workspace';
    el('#breadcrumb').textContent = current;
    document.title = current + ' | Spandan AI';
    const unread = this.data.alerts.filter(alert => !alert.acknowledged).length;
    const navMarkup = nav.map(([key, name, glyph]) => '<a href="' + pathTo(this.role, key) + '"' + (key === active ? ' aria-current="page"' : '') + '>' + icon(glyph, 19) + '<span>' + name + '</span>'
      + (key === 'alerts' && unread && this.role === 'owner' ? '<small>' + unread + '</small>' : '') + '</a>').join('');
    const navRoot = el('#portal-nav');
    if (navRoot.dataset.markup !== navMarkup) {
      navRoot.innerHTML = navMarkup;
      navRoot.dataset.markup = navMarkup;
    }
    el('#sidebar-mode').textContent = this.data.demo ? 'Demo workspace' : 'Spandan workspace';
    el('#avatar').textContent = initials(this.data.user.name);
    el('#profile-name').textContent = this.data.user.name;
    const dot = el('#bell-dot');
    dot.hidden = this.data.notificationCount === 0;
    el('.bell-btn').setAttribute('aria-label', 'Notifications, ' + this.data.notificationCount + ' unread');
    this.renderNotifications();
  }

  renderNotifications() {
    const target = el('#notifications');
    const text = '<div class="popover-title"><strong>Notifications</strong><button type="button" class="text-btn" data-action="read-notices"' + (!this.data.notificationCount ? ' disabled' : '') + '>Mark all read</button></div>'
      + (this.data.notifications.length ? '<div class="notice-list">' + this.data.notifications.map(item => '<a href="' + h(item.link) + '" class="notice ' + (item.seen ? '' : 'new') + '"><span class="glyph">' + icon('bell', 16) + '</span><div><strong>' + h(item.title) + '</strong><small>' + h(item.detail) + '</small><small>' + h(stamp(item.created)) + '</small></div></a>').join('') + '</div>' : '<p class="notice-empty">You’re all caught up.</p>');
    if (target.dataset.markup !== text) {
      target.innerHTML = text;
      target.dataset.markup = text;
    }
    const account = el('#account-menu');
    const choices = '<div class="popover-title"><div><strong>' + h(this.data.user.name) + '</strong><small>' + h(this.data.user.email) + '</small></div></div><a href="' + pathTo(this.role, 'settings') + '">' + icon('settings', 17) + ' Settings</a>'
      + (this.role === 'admin' ? '<a href="/admin/settings?section=whatsapp">' + icon('bell', 17) + ' WhatsApp repair alerts</a>' : '')
      + '<a href="/login?role=' + (this.role === 'admin' ? 'owner' : 'admin') + '">' + icon('users', 17) + ' Switch portal</a><button type="button" data-action="logout">' + icon('logout', 17) + ' Sign out</button>';
    if (account.dataset.markup !== choices) {
      account.innerHTML = choices;
      account.dataset.markup = choices;
    }
  }

  closeFlyouts(keep = '') {
    for (const id of ['notifications', 'account-menu']) if (keep !== id) {
      el('#' + id).hidden = true;
      el('[aria-controls=' + id + ']').setAttribute('aria-expanded', 'false');
    }
  }

  render() {
    this.renderNav();
    const focused = document.activeElement;
    const focusKey = this.main.contains(focused) && focused.dataset.filter ? focused.dataset.filter : null;
    const selection = focusKey && focused instanceof HTMLInputElement ? [focused.selectionStart, focused.selectionEnd] : null;
    const mapActive = this.route[0] === 'map';
    const markup = renderPage(this);
    if (mapActive && el('#device-map', this.main)) {
      const template = document.createElement('template');
      template.innerHTML = markup;
      for (const selector of ['.page-head', '.list-tools', '.map-aside']) el(selector, this.main).replaceWith(el(selector, template.content));
    } else if (this.route[0] !== 'settings' || !el('#settings-form', this.main)?.contains(focused)) {
      this.main.innerHTML = markup;
    } else {
      const panel = el('#whatsapp-settings', this.main);
      const next = panel && whatsappSettings(this.data.whatsapp);
      if (panel && panel.dataset.markup !== next) {
        panel.innerHTML = next;
        panel.dataset.markup = next;
      }
    }
    if (focusKey) {
      const control = el('[data-filter="' + focusKey + '"]', this.main);
      control?.focus({ preventScroll: true });
      if (selection && control instanceof HTMLInputElement) control.setSelectionRange(...selection);
    }
    this.redrawCharts();
    if (mapActive) this.mountMap();
    else if (this.map) {
      this.map.remove();
      this.map = null;
      this.markers.clear();
    }
  }

  redrawCharts() {
    for (const chart of els('canvas[data-chart]', this.main)) {
      const history = this.data.histories[chart.dataset.chart] || [];
      drawChart(chart, history);
    }
  }

  move(target) {
    if (target && location.pathname + location.search !== target) history.pushState(null, '', target);
    this.epoch++;
    this.detail = null;
    this.detailError = '';
    this.detailKey = '';
    this.readRoute();
    this.closeFlyouts();
    this.setDrawer(false);
    this.render();
    this.readDetail(true);
    window.scrollTo({ top: 0, behavior: 'instant' });
    this.scrollToWhatsApp();
    this.main.focus({ preventScroll: true });
  }

  async readDetail(force = false) {
    const [name, id] = this.route;
    if (name !== 'requests' || !id) return;
    const summary = this.data.requests.find(item => item.id === id);
    const key = id + ':' + (summary?.revision || '');
    if (!force && this.detailKey === key) return;
    this.detailKey = key;
    const turn = this.epoch;
    try {
      const detail = await api('/requests/' + encodeURIComponent(id));
      if (turn !== this.epoch || this.detailKey !== key) return;
      this.detail = detail;
      this.detailError = '';
    } catch (error) {
      if (turn !== this.epoch || this.detailKey !== key) return;
      this.detailError = error.message;
      if (error.status !== 404) this.detailKey = '';
    }
    this.render();
  }

  async refresh(force = false) {
    if (this.running) {
      if (force) this.refreshPending = true;
      return;
    }
    if (document.hidden && !force) return;
    this.running = true;
    try {
      const snapshot = await api(this.dashboardPath());
      if (snapshot.user.role !== this.role || snapshot.user.id !== this.data.user.id) {
        location.replace(pathTo(snapshot.user.role));
        return;
      }
      this.connection(true);
      for (const item of [...snapshot.notifications].reverse()) if (item.id > this.latest && !item.seen) toast(item.title, item.detail, item.link);
      this.latest = Math.max(this.latest, snapshot.notifications[0]?.id || 0);
      const serialized = JSON.stringify(snapshot);
      if (force || this.lastSnapshot !== serialized) {
        this.data = snapshot;
        this.lastSnapshot = serialized;
        this.render();
      }
      await this.readDetail(force);
    } catch (error) {
      if (error.status === 401) {
        location.replace(this.loginPath(true));
        return;
      }
      this.connection(false);
    } finally {
      this.running = false;
      if (this.refreshPending) {
        this.refreshPending = false;
        this.refresh(true);
      }
    }
  }

  connection(online) {
    el('#connection-banner').hidden = online;
    el('#sidebar-connection').textContent = online ? 'Connected to portal' : 'Connection unavailable';
    el('.system-dot').classList.toggle('disconnected', !online);
  }

  filter(control) {
    const params = new URLSearchParams(location.search);
    if (control.value) params.set(control.dataset.filter, control.value);
    else params.delete(control.dataset.filter);
    history.replaceState(null, '', location.pathname + (params.size ? '?' + params : ''));
    this.readRoute();
    this.render();
  }

  input(event) {
    const control = event.target;
    if (control.matches('input[data-filter]')) this.filter(control);
    if (control.closest('#quote-form')) this.updateTotal();
  }

  change(event) {
    const control = event.target;
    if (control.matches('select[data-filter]')) this.filter(control);
    if (control.id === 'chart-device') {
      this.chartDevice = control.value;
      this.render();
      el('#chart-device').focus({ preventScroll: true });
    }
    if (control.id === 'sim-device') {
      this.simDevice = control.value;
      this.chartDevice = control.value;
      this.render();
      el('#sim-device').focus({ preventScroll: true });
    }
  }

  async click(event) {
    if (!event.target.closest) return;
    const link = event.target.closest('a[href]');
    if (link && link.getAttribute('href').startsWith(pathTo(this.role)) && !link.target && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      this.move(link.pathname + link.search);
      return;
    }
    const control = event.target.closest('[data-action]');
    if (!control) {
      if (!event.target.closest('.popover-anchor')) this.closeFlyouts();
      return;
    }
    const { action: name, id, device, alert, mode, view } = control.dataset;
    try {
      switch (name) {
        case 'drawer': this.setDrawer(!this.drawer); break;
        case 'notifications':
        case 'account': {
          const panelId = name === 'notifications' ? name : 'account-menu';
          const panel = el('#' + panelId);
          this.closeFlyouts(panelId);
          panel.hidden = !panel.hidden;
          control.setAttribute('aria-expanded', String(!panel.hidden));
          break;
        }
        case 'retry': await this.refresh(true); break;
        case 'read-notices': await api('/notifications/read', {}); await this.refresh(true); break;
        case 'logout': await api('/logout', {}); location.assign('/login?role=' + this.role); break;
        case 'whatsapp':
          control.disabled = true;
          await api('/whatsapp', { action: mode });
          await this.refresh(true);
          break;
        case 'whatsapp-service': this.whatsappService(); break;
        case 'email-service': this.emailService(); break;
        case 'email-test': {
          control.disabled = true;
          const result = await api('/email/test', {});
          toast('Test email submitted to SMTP', 'Check ' + result.recipient + ' and the Brevo delivery log.');
          if (control.isConnected) control.disabled = false;
          break;
        }
        case 'add-device': this.installation(); break;
        case 'edit-device': this.installation(id); break;
        case 'new-request': this.newRequest(device, alert); break;
        case 'request-change': this.workflow(control); break;
        case 'ack':
          control.disabled = true;
          await api('/alerts/' + id + '/ack', {});
          await this.refresh(true);
          toast('Alert acknowledged');
          break;
        case 'simulate': {
          const selected = el('#sim-device').value;
          if (mode === 'reset') this.confirmReset(selected);
          else {
            control.disabled = true;
            this.chartDevice = selected;
            await api('/simulate', { device: selected, action: mode });
            await this.refresh(true);
          }
          break;
        }
        case 'replay': {
          control.disabled = true;
          const result = await api('/device-events', { deviceId: el('#sim-device').value, source: 'replay' });
          await this.refresh(true);
          if (result.alertId) toast('Replay event recorded', 'Open the associated sound alert.', pathTo(this.role, 'alerts/' + result.alertId));
          if (control.isConnected) control.disabled = false;
          break;
        }
        case 'view': this.filter({ dataset: { filter: 'view' }, value: view }); break;
        case 'fit-map': this.fitMap(); break;
        case 'map-select': this.selectMap(id, true); break;
        case 'print': window.print(); break;
        case 'quote-add': this.addQuoteItem(); break;
        case 'quote-remove': {
          const form = el('#quote-form');
          const rows = els('.quote-item', form);
          if (rows.length > 1) control.closest('.quote-item').remove();
          else rows[0].querySelector('[name=description]').value = '';
          this.updateTotal();
          break;
        }
      }
    } catch (error) {
      control.disabled = false;
      toast(error.message);
    }
  }

  async submit(event) {
    const form = event.target;
    if (form.method === 'dialog') return;
    event.preventDefault();
    if (form.id === 'global-form') {
      const query = el('#global-search').value.trim();
      const isRequest = /^SR-?\d+/i.test(query) || this.role === 'admin' && !this.data.devices.some(device => [device.name, device.id, device.site].some(value => value.toLowerCase().includes(query.toLowerCase())));
      this.move(pathTo(this.role, isRequest ? 'requests' : 'devices') + (query ? '?q=' + encodeURIComponent(query.replace(/^SR(?=\d)/i, 'SR-')) : ''));
      return;
    }
    const fields = Object.fromEntries(new FormData(form));
    working(form, true);
    try {
      if (form.id === 'settings-form') {
        await api('/profile', { ...fields, inApp: fields.inApp === 'on', whatsapp: fields.whatsapp === 'on' });
        this.data = await api(this.dashboardPath());
        this.lastSnapshot = JSON.stringify(this.data);
        this.main.innerHTML = '';
        this.render();
        toast('Settings saved');
      } else if (form.id === 'installation-form') {
        const deviceId = form.dataset.id;
        const result = await api(deviceId ? '/devices/' + deviceId : '/activate', fields);
        closeDialog();
        await this.refresh(true);
        this.move(pathTo(this.role, 'devices/' + (result.id || deviceId)));
        toast(deviceId ? 'Installation updated' : 'Device activated');
      } else if (form.id === 'new-request-form') {
        const photos = await this.photos(el('input[type=file]', form).files);
        const result = await api('/requests', { ...fields, photos, alert: form.dataset.alert || undefined, key: form.dataset.key });
        closeDialog();
        await this.refresh(true);
        this.move(pathTo(this.role, 'requests/' + result.id));
        toast(result.existing ? 'Opening your existing request' : 'Inspection request sent');
      } else if (form.id === 'workflow-form' || form.id === 'quote-form') {
        const body = { ...fields, action: form.dataset.mode, revision: Number(form.dataset.revision) };
        if (form.dataset.version) body.version = Number(form.dataset.version);
        if (form.id === 'quote-form') body.items = this.quoteItems(form);
        if (body.action === 'schedule') {
          body.starts = fields.starts + ':00+05:30';
          body.ends = fields.ends + ':00+05:30';
        }
        this.detail = await api('/requests/' + form.dataset.id, body);
        closeDialog();
        this.render();
        await this.refresh(true);
        toast('Service request updated');
      } else if (form.id === 'whatsapp-service-form') {
        await api('/requests/' + form.dataset.id + '/whatsapp', { message: fields.message });
        closeDialog();
        toast('WhatsApp service update queued');
      } else if (form.id === 'email-service-form') {
        const result = await api('/requests/' + form.dataset.id + '/email', { message: fields.message });
        closeDialog();
        await this.refresh(true);
        toast('Email update queued', 'Recipient: ' + result.recipient);
      } else if (form.id === 'reset-simulator-form') {
        await api('/simulate', { device: form.dataset.id, action: 'reset' });
        closeDialog();
        await this.refresh(true);
        toast('Simulation reset');
      }
    } catch (error) {
      errorIn(form, error);
      if (error.status === 409 && ['workflow-form', 'quote-form'].includes(form.id)) this.refresh(true);
    } finally { working(form, false); }
  }

  installation(id) {
    const installed = this.data.devices.find(device => device.id === id);
    const footer = '<div class="dialog-actions"><button class="btn primary" type="submit">' + (id ? 'Save installation' : 'Activate device') + '</button></div>';
    openDialog(id ? 'Edit installation' : 'Add a device',
      '<form id="installation-form" class="stack-form" data-id="' + h(id) + '">' +
      (id ? '' : field('Activation code', '<input name="code" required maxlength="90" autocapitalize="characters" autocomplete="off" placeholder="Enter your one-time code">')) +
      field('Device nickname', '<input name="' + (id ? 'name' : 'deviceName') + '" maxlength="70" ' + (id ? 'required' : '') + ' value="' + h(installed?.name) + '" placeholder="North Field Pump">') +
      field('Installation location', '<input name="site" maxlength="120" value="' + h(installed?.site) + '" placeholder="Village or installation name">') +
      '<div class="form-cols">' + field('Latitude', '<input name="lat" type="number" min="-90" max="90" step="any" value="' + h(installed?.lat) + '" placeholder="22.5576">') +
      field('Longitude', '<input name="lng" type="number" min="-180" max="180" step="any" value="' + h(installed?.lng) + '" placeholder="73.2192">') + '</div>' +
      formError + footer + '</form>', id ? 'Update the nickname and map location of this monitor.' : 'Enter the one-time code supplied with your Spandan monitor.');
  }

  newRequest(device, alertId) {
    if (!this.data.devices.length) {
      this.installation();
      return;
    }
    const evidence = this.data.alerts.find(item => item.id === alertId);
    const selected = this.data.devices.find(item => item.id === device);
    const key = globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2);
    openDialog('Request an inspection', '<form id="new-request-form" class="stack-form" data-alert="' + h(alertId) + '" data-key="' + h(key) + '">' +
      field('Device', evidence ? '<input readonly value="' + h(selected?.name) + '"><input type="hidden" name="device" value="' + h(device) + '">' :
        '<select name="device" required>' + options([['', 'Choose a device'], ...this.data.devices.map(item => [item.id, item.name + ' · ' + item.id])], device) + '</select>') +
      field('Equipment to inspect', '<select name="target"><option value="pump">Pump / motor</option><option value="monitor">Spandan monitoring box</option></select>') +
      field('Describe the issue', '<textarea name="issue" required minlength="8" maxlength="2400" rows="4" placeholder="Describe the sound or issue you observed.">' + (evidence ? h(evidence.reason + '. Please inspect the pump and advise on the next step.') : '') + '</textarea>') +
      (evidence ? '<div class="evidence"><span class="glyph red">' + icon('alert', 18) + '</span><span><strong>Sound alert attached</strong><small>' + h(stamp(evidence.observed)) + '</small></span></div>' : '') +
      field('Photos (optional)', '<input name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple>', 'Up to two JPG, PNG or WebP photos, 1 MB each.') +
      formError + '<div class="dialog-actions"><button type="submit" class="btn primary">Send inspection request</button></div></form>',
      'The company will review your report and send an estimate if work is needed.');
  }

  whatsappService() {
    const request = this.detail?.request;
    if (!request) return;
    openDialog('Send WhatsApp service update', '<form id="whatsapp-service-form" class="stack-form" data-id="' + h(request.id) + '">' +
      field('Message for the customer', '<textarea name="message" required minlength="3" maxlength="1600" rows="5" placeholder="Write the service suggestion or next step."></textarea>') +
      formError + '<div class="dialog-actions"><button type="submit" class="btn primary">Queue WhatsApp message</button></div></form>',
      'This service update will be sent to the customer’s opted-in WhatsApp number.');
  }

  emailService() {
    const request = this.detail?.request;
    if (!request) return;
    const recipient = this.data.email?.recipient || request.email;
    openDialog('Send email service update', '<form id="email-service-form" class="stack-form" data-id="' + h(request.id) + '">' +
      field('Message', '<textarea name="message" required minlength="3" maxlength="1600" rows="5" placeholder="Write the service suggestion or next step."></textarea>') +
      formError + '<div class="dialog-actions"><button type="submit" class="btn primary">Queue email</button></div></form>',
      'The update will be emailed to ' + recipient + '.');
  }

  async photos(files) {
    if (files.length > 2) throw new Error('Attach up to two photos.');
    return Promise.all([...files].map(file => new Promise((resolve, reject) => {
      if (file.size > 1048576 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        reject(new Error('Photos must be JPG, PNG or WebP and under 1 MB each.'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('This photo could not be read. Choose it again.'));
      reader.onload = () => resolve({ name: file.name, mime: file.type, data: reader.result.split(',')[1] });
      reader.readAsDataURL(file);
    })));
  }

  confirmReset(device) {
    openDialog('Reset this simulation?', '<form id="reset-simulator-form" data-id="' + h(device) + '">' + formError + '<div class="dialog-actions"><button type="submit" class="btn primary">Reset simulation</button></div></form>',
      'This restores the selected device’s baseline readings and clears alerts generated by this run. Service requests are retained.');
  }

  workflow(control) {
    const mode = control.dataset.mode;
    const detail = this.detail;
    if (!detail) return;
    const attrs = ' data-id="' + h(detail.request.id) + '" data-mode="' + h(mode) + '" data-revision="' + h(control.dataset.revision) + '" data-version="' + h(control.dataset.version) + '"';
    if (['quote', 'extra'].includes(mode)) {
      this.editQuote(detail, mode, attrs);
      return;
    }
    const activeQuote = detail.quotes.find(quote => quote.version === Number(control.dataset.version));
    let controls = '';
    let instructions = '';
    if (mode === 'schedule') {
      const visit = detail.visit;
      const ist = value => value ? new Date(Date.parse(value) + 330 * 60000).toISOString().slice(0, 16) : '';
      controls = field('Technician name', '<input name="technician" required maxlength="100" value="' + h(visit?.technician) + '">') +
        field('Technician contact', '<input name="contact" required maxlength="100" value="' + h(visit?.contact) + '">') +
        '<div class="form-cols">' + field('Window start (IST)', '<input type="datetime-local" name="starts" required value="' + h(ist(visit?.starts)) + '">') +
        field('Window end (IST)', '<input type="datetime-local" name="ends" required value="' + h(ist(visit?.ends)) + '">') + '</div>';
      instructions = 'Visit details and the proposed window will be shared with the owner.';
    } else if (mode === 'complete') {
      controls = field('Confirmed diagnosis and work performed', '<textarea name="notes" rows="4" required maxlength="2400"></textarea>') +
        field('Actual charges (₹)', '<input name="actual" type="number" min="0" step=".01" required>');
      instructions = 'If the cost exceeds the approved amount, request additional cost approval first.';
    } else if (['accept', 'accept_extra'].includes(mode)) {
      instructions = 'Confirm your approval of version ' + activeQuote?.version + ' for ' + rupees(activeQuote?.total) + '.';
    } else if (['ask', 'reply', 'revise', 'clarify', 'cancel', 'decline_extra'].includes(mode)) {
      const names = { ask: 'Information needed', reply: 'Your reply', revise: 'Reason for declining', clarify: 'What would you like clarified?', cancel: 'Reason for closing this request', decline_extra: 'Reason for declining' };
      controls = field(names[mode], '<textarea name="notes" required minlength="3" maxlength="1600" rows="4"></textarea>');
    } else {
      instructions = mode === 'review' ? 'The owner can follow updates from the service request.' : 'This update will be recorded in the service timeline.';
    }
    const title = control.textContent;
    openDialog(title, '<form id="workflow-form" class="stack-form"' + attrs + '>' + controls + formError +
      '<div class="dialog-actions"><button type="submit" class="btn primary">' + h(title) + '</button></div></form>', instructions);
  }

  editQuote(detail, mode, attrs) {
    const kind = mode === 'extra' ? 'additional' : 'standard';
    const prior = detail.quotes.find(quote => quote.kind === kind && (kind === 'standard' || quote.state === 'issued'));
    const currency = value => value == null ? '' : (value / 100).toFixed(2);
    const validity = new Date(Date.now() + 7 * 86400000 + 330 * 60000).toISOString().slice(0, 10);
    const row = (item) => this.quoteItem(item);
    const markup = '<form id="quote-form" class="stack-form"' + attrs + '><div id="quote-items">'
      + (prior?.items || [{ description: mode === 'extra' ? '' : 'Pump inspection', quantity: 1, unit: null }]).map(row).join('') + '</div>'
      + '<div>' + action('Add item', 'quote-add', 'secondary small', 'plus') + '</div>'
      + '<div class="quote-fields">' + field('Labor (₹)', '<input name="labor" type="number" min="0" step=".01" value="' + h(currency(prior?.labor)) + '">') +
      field('Travel (₹)', '<input name="travel" type="number" min="0" step=".01" value="' + h(currency(prior?.travel)) + '">') +
      field('Discount (₹)', '<input name="discount" type="number" min="0" step=".01" value="' + h(currency(prior?.discount)) + '">') +
      field('Tax (%)', '<input name="tax" type="number" min="0" max="100" step=".01" value="' + h(currency(prior?.tax_basis)) + '">') + '</div><div class="form-cols">' +
      field('Valid until (IST)', '<input type="date" name="valid" required value="' + h(prior?.valid_until && prior.valid_until > validity ? prior.valid_until : validity) + '">') +
      field('Estimated duration', '<input name="duration" required maxlength="100" value="' + h(prior?.duration) + '" placeholder="60–90 minutes">') + '</div>' +
      field('Notes for the owner', '<textarea name="notes" maxlength="1600" rows="3">' + h(prior?.notes) + '</textarea>') +
      '<div class="quote-total"><p>Subtotal <span data-total="subtotal"></span></p><p>Tax <span data-total="tax"></span></p><p><strong>Estimated total</strong><strong data-total="total"></strong></p></div>' +
      formError + '<div class="dialog-actions"><button type="submit" class="btn primary">Send estimate</button></div></form>';
    openDialog(mode === 'extra' ? 'Additional cost estimate' : 'Prepare a quotation', markup, 'The owner will see the itemized estimate and can approve the quoted version.');
    this.updateTotal();
  }

  quoteItem(item = { description: '', quantity: 1, unit: null }) {
    return '<div class="quote-item">' + field('Description', '<input name="description" required maxlength="140" value="' + h(item.description) + '">') +
      field('Qty', '<input name="quantity" type="number" required min="1" max="100" step="1" value="' + item.quantity + '">') +
      field('Unit price (₹)', '<input name="unit" type="number" required min="0" step=".01" value="' + h(item.unit == null ? '' : (item.unit / 100).toFixed(2)) + '">') +
      '<button type="button" class="icon-btn" aria-label="Remove item" data-action="quote-remove">' + icon('close', 18) + '</button></div>';
  }

  addQuoteItem() {
    const root = el('#quote-items');
    if (root.children.length >= 20) return;
    root.insertAdjacentHTML('beforeend', this.quoteItem());
    el('input', root.lastElementChild).focus();
  }

  quoteItems(form) {
    return els('.quote-item', form).map(row => Object.fromEntries(els('input', row).map(input => [input.name, input.value])));
  }

  updateTotal() {
    const form = el('#quote-form');
    if (!form) return;
    const data = new FormData(form);
    const minor = value => {
      const [whole, decimals = ''] = String(value || 0).split('.');
      return Number(whole) * 100 + Number(decimals.padEnd(2, '0'));
    };
    const subtotal = this.quoteItems(form).reduce((sum, item) => sum + Number(item.quantity) * minor(item.unit), minor(data.get('labor')) + minor(data.get('travel')));
    const taxable = subtotal - minor(data.get('discount'));
    const tax = taxable >= 0 ? Math.floor((taxable * minor(data.get('tax')) + 5000) / 10000) : null;
    for (const [name, value] of Object.entries({ subtotal, tax, total: tax == null ? null : taxable + tax })) {
      el('[data-total=' + name + ']', form).textContent = rupees(value);
    }
  }

  async mountMap() {
    const element = el('#device-map');
    if (!element) return;
    if (this.map) {
      this.updateMarkers();
      return;
    }
    try {
      const L = await loadLeaflet();
      if (!element.isConnected || this.map) return;
      this.L = L;
      this.map = L.map(element, { scrollWheelZoom: false }).setView([22.45, 73.1], 10);
      const { url, link, attribution } = this.data.tiles;
      const credit = /^https:\/\//i.test(link) ? '<a href="' + h(link) + '" target="_blank" rel="noopener">' + h(attribution) + '</a>' : h(attribution);
      const tile = L.tileLayer(url, { maxZoom: 19, attribution: '&copy; ' + credit });
      tile.on('tileerror', () => {
        const warning = el('.map-warning');
        if (warning) warning.hidden = false;
      });
      tile.on('tileload', () => {
        const warning = el('.map-warning');
        if (warning) warning.hidden = true;
      });
      tile.addTo(this.map);
      this.updateMarkers();
      this.fitMap();
    } catch {
      if (element.isConnected) {
        element.classList.add('map-fallback');
        element.textContent = 'Interactive map unavailable. Use the installation list to open a device.';
      }
    }
  }

  updateMarkers() {
    const { L, map } = this;
    const devices = filteredDevices(this).filter(device => device.lat != null && device.lng != null);
    for (const [id, entry] of this.markers) if (!devices.some(device => device.id === id)) {
      entry.marker.remove();
      this.markers.delete(id);
    }
    for (const device of devices) {
      const markerTone = tone(deviceStatus(device));
      const active = device.id === this.mapSelection;
      const markerIcon = () => L.divIcon({ className: 'map-marker ' + markerTone + (active ? ' map-marker-active' : ''), html: icon('pin', 21), iconSize: [34, 34], iconAnchor: [17, 17] });
      const entry = this.markers.get(device.id);
      const tip = h(device.name) + '<br>' + h(device.site || device.id);
      if (!entry) {
        const marker = L.marker([device.lat, device.lng], { icon: markerIcon(), alt: device.name, title: device.name, keyboard: true })
          .addTo(map).bindTooltip(tip, { direction: 'top', offset: [0, -14] });
        marker.on('click', () => this.selectMap(device.id, false));
        marker.getElement().addEventListener('focus', () => marker.openTooltip());
        marker.getElement().addEventListener('blur', () => marker.closeTooltip());
        this.markers.set(device.id, { marker, tone: markerTone, active });
      } else {
        entry.marker.setLatLng([device.lat, device.lng]);
        entry.marker.setTooltipContent(tip);
        const element = entry.marker.getElement();
        element.title = device.name;
        element.setAttribute('aria-label', device.name);
        element.classList.toggle('map-marker-active', active);
        if (entry.tone !== markerTone) {
          element.classList.remove(entry.tone);
          element.classList.add(markerTone);
          entry.tone = markerTone;
        }
        entry.active = active;
      }
    }
  }

  selectMap(id, pan) {
    this.mapSelection = id;
    const device = filteredDevices(this).find(item => item.id === id);
    el('#map-selection').innerHTML = mapDetail(device, this.role);
    for (const row of els('.map-row')) {
      const selected = row.dataset.id === id;
      row.classList.toggle('selected', selected);
      row.setAttribute('aria-pressed', String(selected));
    }
    if (this.map) {
      this.updateMarkers();
      if (pan && device?.lat != null) this.map.panTo([device.lat, device.lng], { animate: !matchMedia('(prefers-reduced-motion: reduce)').matches });
    }
  }

  fitMap() {
    if (!this.map) return;
    const bounds = filteredDevices(this).filter(device => device.lat != null && device.lng != null).map(device => [device.lat, device.lng]);
    if (bounds.length) this.map.fitBounds(bounds, { padding: [35, 35], maxZoom: 14, animate: false });
    else this.map.setView([22.45, 73.1], 9);
  }
}
