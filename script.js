(() => {
  'use strict';

  const TARGET_DATE = new Date('2027-09-18T18:00:00-04:00').getTime(); // 2027-01-20T18:00
  const RSVP_STORAGE_KEY = 'mop_rsvp_reply_heba_sami';
  const AUTO_SCROLL_SPEED = 36; // px per second

  const html = document.documentElement;
  const body = document.body;
  const cover = document.getElementById('cover');
  const coverVideo = document.getElementById('coverVideo');
  const hero = document.getElementById('hero');

  let isOpened = false;
  let isOpening = false;

  // =========================================================
  // Auto-Scroll (starts gently after Hero reveals, pauses on interaction)
  // =========================================================
  let autoScrollActive = false;
  let autoScrollRaf = null;
  let autoScrollDelayTimer = null;
  let lastFrameTime = 0;
  let scrollFloatY = 0;

  function stopAutoScroll() {
    autoScrollActive = false;
    if (autoScrollDelayTimer) {
      clearTimeout(autoScrollDelayTimer);
      autoScrollDelayTimer = null;
    }
    if (autoScrollRaf) {
      cancelAnimationFrame(autoScrollRaf);
      autoScrollRaf = null;
    }
  }

  function stepAutoScroll(timestamp) {
    if (!autoScrollActive) return;

    if (!lastFrameTime) {
      lastFrameTime = timestamp;
      scrollFloatY = window.scrollY;
    }

    const dt = Math.min(100, timestamp - lastFrameTime);
    lastFrameTime = timestamp;

    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    if (scrollFloatY >= maxScroll - 1) {
      stopAutoScroll();
      return;
    }

    scrollFloatY = Math.min(maxScroll, scrollFloatY + (AUTO_SCROLL_SPEED * dt) / 1000);
    window.scrollTo(0, scrollFloatY);

    autoScrollRaf = requestAnimationFrame(stepAutoScroll);
  }

  function startAutoScroll() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    autoScrollDelayTimer = setTimeout(() => {
      if (!isOpened) return;
      autoScrollActive = true;
      lastFrameTime = 0;
      scrollFloatY = window.scrollY;
      autoScrollRaf = requestAnimationFrame(stepAutoScroll);
    }, 2000);
  }

  // Pause auto-scroll whenever the guest interacts manually
  window.addEventListener('wheel', stopAutoScroll, { passive: true });
  window.addEventListener('touchstart', stopAutoScroll, { passive: true });
  window.addEventListener('keydown', (e) => {
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(e.key)) {
      stopAutoScroll();
    }
  });
  document.addEventListener('focusin', (e) => {
    if (e.target && e.target.closest && e.target.closest('form, a, button')) {
      stopAutoScroll();
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!isOpened) return;
    if (e.target && e.target.closest && e.target.closest('form, a, button, input, textarea')) {
      stopAutoScroll();
    }
  });

  // =========================================================
  // 1. Cover Opening Flow (iOS Safari safe)
  // =========================================================
  function finishOpening() {
    if (isOpened) return;
    isOpened = true;

    cover.classList.add('is-fading');
    html.classList.remove('locked');
    body.classList.remove('locked');
    hero.classList.add('is-revealed');

    setTimeout(() => {
      cover.classList.add('is-gone');
    }, 850);

    startAutoScroll();
  }

  function handleOpenCover() {
    if (isOpening || isOpened) return;
    isOpening = true;

    cover.classList.add('is-playing');
    coverVideo.currentTime = 0;

    let fallbackTimer = null;

    const onEnded = () => {
      if (fallbackTimer) clearTimeout(fallbackTimer);
      finishOpening();
    };

    coverVideo.addEventListener('ended', onEnded, { once: true });

    const playPromise = coverVideo.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          const durationMs = Number.isFinite(coverVideo.duration) && coverVideo.duration > 0
            ? Math.ceil(coverVideo.duration * 1000) + 600
            : 5500;
          fallbackTimer = setTimeout(finishOpening, durationMs);
        })
        .catch(() => {
          setTimeout(finishOpening, 350);
        });
    } else {
      fallbackTimer = setTimeout(finishOpening, 5000);
    }
  }

  cover.addEventListener('click', handleOpenCover);
  cover.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleOpenCover();
    }
  });

  // =========================================================
  // 3. Live Countdown
  // =========================================================
  const cdDays = document.getElementById('cdDays');
  const cdHours = document.getElementById('cdHours');
  const cdMinutes = document.getElementById('cdMinutes');
  const cdSeconds = document.getElementById('cdSeconds');

  const prevValues = { days: '', hours: '', minutes: '', seconds: '' };

  function setCountdownValue(el, key, value) {
    if (prevValues[key] === value) return;
    const hadPrevious = prevValues[key] !== '';
    prevValues[key] = value;
    el.textContent = value;

    if (hadPrevious) {
      el.classList.remove('is-tick');
      void el.offsetWidth;
      el.classList.add('is-tick');
    }
  }

  function updateCountdown() {
    const now = Date.now();
    const diff = Math.max(0, TARGET_DATE - now);

    const totalSeconds = Math.floor(diff / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    setCountdownValue(cdDays, 'days', String(days));
    setCountdownValue(cdHours, 'hours', String(hours).padStart(2, '0'));
    setCountdownValue(cdMinutes, 'minutes', String(minutes).padStart(2, '0'));
    setCountdownValue(cdSeconds, 'seconds', String(seconds).padStart(2, '0'));
  }

  updateCountdown();
  setInterval(updateCountdown, 1000);

  // =========================================================
  // 5. RSVP Form + localStorage
  // =========================================================
  const rsvpForm = document.getElementById('rsvpForm');
  const rsvpThanks = document.getElementById('rsvpThanks');
  const thanksTitle = document.getElementById('thanksTitle');
  const thanksBody = document.getElementById('thanksBody');
  const resetRsvpBtn = document.getElementById('resetRsvp');
  const guestNameInput = document.getElementById('guestName');
  const guestMessageInput = document.getElementById('guestMessage');
  const charCounter = document.getElementById('charCounter');
  const choiceButtons = Array.from(document.querySelectorAll('.choice-box'));
  const nameError = document.getElementById('nameError');
  const choiceError = document.getElementById('choiceError');

  let selectedChoice = '';

  function selectChoice(choice) {
    selectedChoice = choice;
    choiceError.textContent = '';
    choiceButtons.forEach((btn) => {
      const match = btn.dataset.choice === choice;
      btn.classList.toggle('is-selected', match);
      btn.setAttribute('aria-pressed', String(match));
    });
  }

  choiceButtons.forEach((btn) => {
    btn.addEventListener('click', () => selectChoice(btn.dataset.choice));
  });

  guestNameInput.addEventListener('input', () => {
    if (guestNameInput.value.trim()) nameError.textContent = '';
  });

  guestMessageInput.addEventListener('input', () => {
    charCounter.textContent = `${guestMessageInput.value.length} / 200`;
  });

  function showThanks(entry) {
    rsvpForm.hidden = true;
    rsvpThanks.hidden = false;

    const firstName = entry.name.split(/\s+/)[0] || entry.name;
    if (entry.attendance === 'yes') {
      thanksTitle.textContent = 'Thank you!';
      thanksBody.textContent = `We’re so glad you’ll join us, ${firstName}. See you on September 18, 2027!`;
    } else {
      thanksTitle.textContent = 'Thank you';
      thanksBody.textContent = `We’ll miss you, ${firstName}, and thank you for your warm wishes.`;
    }
  }

  rsvpForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = guestNameInput.value.trim();
    let valid = true;

    if (!name) {
      nameError.textContent = 'Please enter your full name.';
      valid = false;
    }

    if (!selectedChoice) {
      choiceError.textContent = 'Please select a reply.';
      valid = false;
    }

    if (!valid) return;

    const entry = {
      name,
      attendance: selectedChoice,
      message: guestMessageInput.value.trim(),
      submittedAt: new Date().toISOString()
    };

    try {
      localStorage.setItem(RSVP_STORAGE_KEY, JSON.stringify(entry));
    } catch (_) {}

    showThanks(entry);
  });

  resetRsvpBtn.addEventListener('click', () => {
    try {
      localStorage.removeItem(RSVP_STORAGE_KEY);
    } catch (_) {}
    rsvpForm.reset();
    selectedChoice = '';
    choiceButtons.forEach((btn) => {
      btn.classList.remove('is-selected');
      btn.setAttribute('aria-pressed', 'false');
    });
    charCounter.textContent = '0 / 200';
    nameError.textContent = '';
    choiceError.textContent = '';
    rsvpThanks.hidden = true;
    rsvpForm.hidden = false;
  });

  // Restore saved RSVP if present
  try {
    const saved = localStorage.getItem(RSVP_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && parsed.name && parsed.attendance) {
        showThanks(parsed);
      }
    }
  } catch (_) {}

  // =========================================================
  // Scroll Reveal (IntersectionObserver)
  // =========================================================
  const revealTargets = document.querySelectorAll('.rv, .rv-script, .rv-art, .rv-seal');

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
            obs.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.12,
        rootMargin: '0px 0px -24px 0px'
      }
    );

    revealTargets.forEach((el) => observer.observe(el));
  } else {
    revealTargets.forEach((el) => el.classList.add('in'));
  }
})();
