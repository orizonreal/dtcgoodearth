(function () {
  'use strict';
  const c = window.SITE_CONFIG;
  const $ = (s, root = document) => root.querySelector(s);
  const all = (s, root = document) => Array.from(root.querySelectorAll(s));
  const session = {
    get(key) { try { return sessionStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { sessionStorage.setItem(key, value); } catch {/* Storage disabled. */ } }
  };
  const track = (event, fields = {}) => {
    (window.dataLayer ||= []).push({ event, ...fields });
    if (/^G-[A-Z0-9]+$/.test(c.GA4_ID) && !/^GTM-[A-Z0-9]+$/.test(c.GTM_ID) && typeof window.gtag === 'function') {
      window.gtag('event', event, fields);
    }
  };
  const keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid'];
  const params = new URLSearchParams(location.search);
  let attribution = {};
  try { attribution = JSON.parse(session.get('ge-attribution') || '{}') || {}; } catch {/* Ignore stale data. */ }
  if (keys.some((key) => params.get(key))) {
    attribution = Object.fromEntries(keys.flatMap((key) => params.get(key) ? [[key, params.get(key).slice(0, 200)]] : []));
    session.set('ge-attribution', JSON.stringify(attribution));
  }
  const normaliseIndianMobile = (value) => {
    let digits = String(value || '').replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
    if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
    return /^[6-9]\d{9}$/.test(digits) ? digits : '';
  };
  const waURL = (message) => `https://wa.me/${c.WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
  const leadKeys = ['name', 'phone', 'email', 'unit', 'timeframe', 'visit_day', 'visit_time', 'requested_item', 'form_id', 'page_url', ...keys, 'website'];
  async function submitLead(details) {
    const source = { ...attribution, ...details, page_url: location.href.split('#')[0] };
    const lead = Object.fromEntries(leadKeys.map((key) => [key, source[key] || '']));
    const message = [
      `Hi, I'm interested in ${c.projectName}, Madhyamgram.`,
      `Name: ${lead.name}`, `Phone: ${lead.phone}`, `Unit type: ${lead.unit}`, `Request: ${lead.requested_item}`,
      ...(lead.visit_day ? [`Preferred day: ${lead.visit_day}`] : []),
      ...(lead.visit_time ? [`Preferred time: ${lead.visit_time}`] : [])
    ].join('\n');
    session.set('ge-lead-sent', '1');
    submitted = true;
    track('generate_lead', { request_item: lead.requested_item, unit_type: lead.unit, form_id: lead.form_id });
    if (c.LEAD_ENDPOINT) {
      let deadline;
      try {
        await Promise.race([
          fetch(c.LEAD_ENDPOINT, { method: 'POST', body: JSON.stringify(lead), keepalive: true }),
          new Promise((resolve) => { deadline = setTimeout(resolve, 2500); })
        ]);
      } catch {/* The same WhatsApp handoff follows a network error. */ }
      finally { clearTimeout(deadline); }
    }
    return waURL(message);
  }
  let submitted = Boolean(session.get('ge-lead-sent'));
  const errorFor = (input, message) => {
    const node = document.getElementById(input.getAttribute('aria-describedby'));
    if (node) node.textContent = message;
    if (message) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  };
  function resetForm(form) {
    form.reset();
    form.hidden = false;
    const wrap = form.closest('.ge-form-wrap');
    $('.ge-thanks', wrap).hidden = true;
    all('[aria-invalid]', form).forEach((x) => errorFor(x, ''));
  }
  all('[data-lead-form]').forEach((form) => {
    const send = $('[type=submit]', form), wrap = form.closest('.ge-form-wrap'), thanks = $('.ge-thanks', wrap);
    all('[aria-describedby]', form).forEach((x) => ['input', 'change'].forEach((type) => x.addEventListener(type, () => errorFor(x, ''))));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (send.disabled || form.hidden) return;
      const values = Object.fromEntries(new FormData(form));
      values.name = (values.name || '').trim().replace(/\s+/g, ' ');
      values.phone = normaliseIndianMobile(values.phone);
      if (values.website) return;
      const blurbs = {
        name: values.name.length < 2 ? 'Enter your name.' : '',
        phone: values.phone ? '' : 'Enter a valid 10-digit Indian mobile number.',
        email: form.elements.email?.validity.typeMismatch ? 'Enter a valid email address.' : '',
        unit: values.unit ? '' : 'Select a unit type.',
        visit_day: values.visit_day ? '' : 'Select a preferred day.',
        visit_time: values.visit_time ? '' : 'Select a preferred time.'
      };
      Object.entries(blurbs).forEach(([name, message]) => { const input = form.elements.namedItem(name); if (input) errorFor(input, message); });
      const invalid = $('[aria-invalid="true"]', form);
      if (invalid) { invalid.focus(); return; }
      const label = send.textContent;
      send.disabled = true;
      send.textContent = 'Sending…';
      try {
        const href = await submitLead({ ...values, phone: '+91' + values.phone, form_id: form.id });
        $('.ge-thanks__wa', thanks).href = href;
        form.hidden = true;
        thanks.hidden = false;
        thanks.focus({ preventScroll: true });
        track('click_whatsapp', { link_location: form.id });
        setTimeout(() => { window.location.href = href; }, 50);
      } finally { send.disabled = false; send.textContent = label; }
    });
    $('.ge-thanks__again', thanks).addEventListener('click', () => { resetForm(form); form.elements.namedItem('name').focus(); });
  });
  const header = $('.ge-header'), menu = $('.ge-nav-toggle'), nav = $('.ge-nav');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const focusables = (root) => all('a[href],button:not([disabled]),select:not([disabled]),input:not([disabled]):not([type=hidden]),[tabindex="0"]', root).filter((x) => x.getClientRects().length);
  function trap(event, items) {
    if (event.key !== 'Tab' || !items.length) return;
    const first = items[0], last = items.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
  function setMenu(open, restore = false) {
    header.classList.toggle('is-menu-open', open);
    document.body.classList.toggle('ge-menu-open', open);
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    if (open) $('a', nav)?.focus();
    else if (restore) menu.focus();
  }
  menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true', true));
  nav.addEventListener('click', (event) => {
    const link = event.target.closest('a'); if (!link) return;
    if (header.classList.contains('is-menu-open')) { setMenu(false); const target = document.getElementById(link.hash.slice(1)); target?.setAttribute('tabindex', '-1'); target?.focus({ preventScroll: true }); }
  });
  matchMedia('(min-width: 992px)').addListener((event) => { if (event.matches) setMenu(false); });
  function shrink() {
    if (window.scrollY > 55) header.classList.add('is-scrolled');
    else if (window.scrollY < 10) header.classList.remove('is-scrolled');
  }
  addEventListener('scroll', shrink, { passive: true }); shrink();
  const viewport = window.visualViewport;
  function keyboard() {
    const typing = document.activeElement?.matches('input:not([type=checkbox]),textarea,select');
    document.body.classList.toggle('ge-keyboard-open', Boolean(typing && viewport && innerHeight - viewport.height > 120 && viewport.scale < 1.1));
  }
  viewport?.addEventListener('resize', keyboard);
  document.addEventListener('focusin', keyboard);
  document.addEventListener('focusout', () => setTimeout(keyboard, 0));
  const stack = [];
  let backdrop;
  const active = () => stack.at(-1)?.element;
  function showModal(element, opener) {
    if (!element || element === active()) return;
    const previous = active();
    if (previous) { previous.style.display = 'none'; previous.setAttribute('aria-hidden', 'true'); previous.removeAttribute('aria-modal'); }
    stack.push({ element, opener });
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop fade show';
      document.body.append(backdrop);
      document.body.classList.add('modal-open');
    }
    element.style.display = 'block';
    element.classList.add('show');
    element.setAttribute('role', 'dialog');
    element.setAttribute('aria-modal', 'true');
    element.removeAttribute('aria-hidden');
    const focus = element.id === 'enquiryModal' && opener ? $('#enquiry-form-name', element) : $('[data-bs-dismiss]', element);
    focus?.focus({ preventScroll: true });
  }
  function hideModal() {
    const current = stack.pop();
    if (!current) return;
    const { element, opener } = current;
    element.style.display = 'none';
    element.classList.remove('show');
    element.setAttribute('aria-hidden', 'true');
    element.removeAttribute('aria-modal');
    const previous = active();
    if (previous) {
      previous.style.display = 'block';
      previous.removeAttribute('aria-hidden');
      previous.setAttribute('aria-modal', 'true');
    } else {
      backdrop?.remove();
      backdrop = null;
      document.body.classList.remove('modal-open');
    }
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }
  const enquiry = $('#enquiryModal');
  const enquiryForm = $('#enquiry-form');
  function openEnquiry(opener) {
    resetForm(enquiryForm);
    const item = opener?.dataset.enquire || 'Project details';
    enquiryForm.elements.requested_item.value = item;
    enquiryForm.elements.unit.value = opener?.dataset.enquireUnit || '';
    $('.ge-modal__title', enquiry).textContent = opener?.dataset.enquireTitle || 'Enquire Now';
    $('.ge-modal__intro', enquiry).textContent = item === 'Project details' ? 'Share your details and our team will get in touch.' : `Share your details with our team to request ${item.toLowerCase()}.`;
    $('[type=submit]', enquiryForm).textContent = 'Submit Enquiry';
    showModal(enquiry, opener);
    track('open_enquiry_modal', { request_item: item });
  }
  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-enquire]');
    if (trigger) { openEnquiry(trigger); return; }
    const modalTrigger = event.target.closest('[data-bs-toggle="modal"]');
    if (modalTrigger) { showModal($(modalTrigger.dataset.bsTarget), modalTrigger); return; }
    if (event.target.closest('[data-bs-dismiss="modal"]') || event.target === active()) { hideModal(); return; }
    const link = event.target.closest('a[href]');
    if (!link) return;
    const area = link.closest('[data-track-area]')?.dataset.trackArea || link.closest('form')?.id || 'page';
    if (link.href.startsWith('tel:')) track('click_call', { link_location: area });
    else if (link.hostname === 'wa.me') track('click_whatsapp', { link_location: area });
  });
  let autoDue = false, autoShown = Boolean(session.get('ge-auto-enquiry'));
  const auto = () => {
    if (!autoDue || autoShown || submitted || active() || header.classList.contains('is-menu-open') || document.activeElement?.closest('form')) return;
    autoShown = true;
    session.set('ge-auto-enquiry', '1');
    openEnquiry();
  };
  setTimeout(() => { autoDue = true; auto(); }, 7000);
  addEventListener('scroll', () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    if (max > 0 && scrollY / max >= .6 && performance.now() > 750) { autoDue = true; auto(); }
  }, { passive: true });
  document.addEventListener('focusout', () => setTimeout(auto, 0));
  all('[data-filter]').forEach((button) => button.addEventListener('click', () => {
    const filter = button.dataset.filter;
    all('[data-filter]').forEach((x) => x.setAttribute('aria-pressed', String(x === button)));
    const cards = all('[data-plan-type]');
    cards.forEach((card) => card.hidden = filter !== 'All' && card.dataset.planType !== filter);
  }));
  const light = $('#lightboxModal'), stage = $('.ge-lightbox__stage', light);
  const image = new Image();
  image.decoding = 'async';
  image.draggable = false;
  stage.append(image);
  let slide = 0, slides = [], plan = false, zoom = 1, x = 0, y = 0;
  function transform() { image.style.transform = `translate(${x}px,${y}px) scale(${zoom})`; }
  function zoomTo(scale) { zoom = Math.max(1, Math.min(4, scale)); if (zoom === 1) x = y = 0; transform(); }
  function draw() {
    const button = slides[slide];
    image.width = Number(button.dataset.width);
    image.height = Number(button.dataset.height);
    image.src = button.dataset.full;
    image.alt = $('img', button).alt;
    $('.ge-lightbox figcaption', light).textContent = button.dataset.caption;
    $('[data-light-count]', light).textContent = `${slide + 1} / ${slides.length}`;
    $('[data-light-announce]', light).textContent = `Image ${slide + 1} of ${slides.length}`;
    $('[data-light-prev]', light).hidden = slides.length < 2;
    $('[data-light-next]', light).hidden = slides.length < 2;
    $('[data-light-zoom]', light).hidden = !plan;
    stage.classList.toggle('is-plan', plan);
    zoomTo(1);
  }
  function step(direction) { if (slides.length < 2) return; slide = (slide + direction + slides.length) % slides.length; draw(); }
  all('[data-lightbox]').forEach((button) => button.addEventListener('click', () => {
    const group = button.dataset.lightbox;
    plan = group === 'plans';
    slides = all(`[data-lightbox="${group}"]`).filter((node) => node.getClientRects().length);
    slide = slides.indexOf(button);
    $('.ge-modal__title', light).textContent = plan ? 'Floor Plans' : group === 'map' ? 'Location Map' : 'Project Gallery';
    draw();
    showModal(light, button);
  }));
  $('[data-light-prev]', light).addEventListener('click', () => step(-1));
  $('[data-light-next]', light).addEventListener('click', () => step(1));
  const toggleZoom = () => { if (plan) zoomTo(zoom === 1 ? 2.5 : 1); };
  $('[data-light-zoom]', light).addEventListener('click', toggleZoom);
  stage.addEventListener('dblclick', toggleZoom);
  let start, lastTap = 0, pinch = null;
  const distance = (touches) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
  stage.addEventListener('touchstart', (event) => {
    if (plan && event.touches.length === 2) { pinch = { distance: distance(event.touches), zoom }; start = null; return; }
    if (event.touches.length === 1) { const t = event.touches[0]; start = { x: t.clientX, y: t.clientY, offsetX: x, offsetY: y }; }
  }, { passive: true });
  stage.addEventListener('touchmove', (event) => {
    if (pinch && event.touches.length === 2) { zoomTo(pinch.zoom * distance(event.touches) / pinch.distance); return; }
    if (plan && zoom > 1 && start && event.touches.length === 1) {
      const t = event.touches[0]; x = start.offsetX + t.clientX - start.x; y = start.offsetY + t.clientY - start.y; transform();
    }
  }, { passive: true });
  stage.addEventListener('touchend', (event) => {
    if (pinch) { if (!event.touches.length) pinch = null; return; }
    if (!start) return;
    const dx = event.changedTouches[0].clientX - start.x, dy = event.changedTouches[0].clientY - start.y;
    if (zoom === 1 && Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy)) step(dx > 0 ? -1 : 1);
    else if (plan && Math.abs(dx) < 12 && Math.abs(dy) < 12) {
      const now = Date.now();
      if (now - lastTap < 310) { toggleZoom(); lastTap = 0; } else lastTap = now;
    }
    start = null;
  }, { passive: true });
  stage.addEventListener('touchcancel', () => { start = null; pinch = null; });
  document.addEventListener('keydown', (event) => {
    const open = active();
    if (open) {
      if (event.key === 'Escape') { event.preventDefault(); hideModal(); return; }
      if (open === light && event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
      if (open === light && event.key === 'ArrowRight') { event.preventDefault(); step(1); }
      trap(event, focusables(open));
    } else if (header.classList.contains('is-menu-open')) {
      if (event.key === 'Escape') setMenu(false, true);
      else trap(event, [menu, ...focusables(nav)]);
    }
  });
  const distanceMedia = matchMedia('(min-width: 768px)');
  const showDistances = () => all('.ge-distance').forEach((item, i) => item.open = distanceMedia.matches || i === 0);
  distanceMedia.addListener(showDistances); showDistances();
  const video = $('.ge-video video');
  if (video) {
    const sound = $('[data-video-sound]');
    sound.addEventListener('click', () => { video.muted = !video.muted; sound.textContent = video.muted ? 'Unmute video' : 'Mute video'; });
    if (!reduce.matches && window.IntersectionObserver) {
      const observer = new IntersectionObserver(([entry]) => entry.isIntersecting ? video.play().catch(() => { }) : video.pause(), { threshold: .55 });
      observer.observe(video);
    }
  }
  const facade = $('[data-youtube]');
  const poster = facade?.querySelector('img');
  if (poster) {
    const alternatives = [poster.dataset.fallback, poster.dataset.render].filter(Boolean);
    const tryNext = () => {
      if (alternatives.length) { poster.src = alternatives.shift(); return; }
      facade.closest('section').remove();
      all('a[href="#walkthrough"]').forEach((link) => link.closest('li').remove());
    };
    poster.addEventListener('error', tryNext);
    const syncPosterSize = () => {
      if (poster.naturalWidth < 480 && alternatives.length) { tryNext(); return; }
      if (poster.naturalWidth && poster.naturalHeight) {
        poster.width = poster.naturalWidth;
        poster.height = poster.naturalHeight;
      }
    };
    poster.addEventListener('load', syncPosterSize);
    if (poster.complete && poster.naturalWidth) syncPosterSize();
    if (poster.complete && !poster.naturalWidth) tryNext();
  }
  facade?.addEventListener('click', () => {
    const frame = document.createElement('iframe');
    frame.title = 'DTC Good Earth walkthrough';
    frame.src = `https://www.youtube-nocookie.com/embed/${facade.dataset.youtube}?autoplay=1&playsinline=1`;
    frame.allow = 'autoplay; fullscreen; picture-in-picture';
    frame.allowFullscreen = true;
    facade.replaceWith(frame);
    frame.focus();
  });
})();
