(function () {
  'use strict';

  const STORAGE_KEY = 'profile-theme-mode';
  const README_URL = './README.md';
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const profileRoot = document.getElementById('profile');
  const themeButtons = document.querySelectorAll('.theme-toggle button');

  let currentMode = loadSavedTheme();

  function loadSavedTheme() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        return saved;
      }
    } catch (_err) {
      // Storage may be unavailable in restricted contexts
    }
    return 'system';
  }

  function saveTheme(mode) {
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch (_err) {
      // Ignore storage errors
    }
  }

  function resolveTheme(mode) {
    if (mode === 'light' || mode === 'dark') return mode;
    return media.matches ? 'dark' : 'light';
  }

  function applyTheme(mode) {
    const effective = resolveTheme(mode);

    if (mode === 'system') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', mode);
    }

    document.querySelectorAll('img[data-light][data-dark]').forEach((img) => {
      const nextSrc = effective === 'dark' ? img.dataset.dark : img.dataset.light;
      if (img.getAttribute('src') !== nextSrc) {
        img.setAttribute('src', nextSrc);
      }
    });

    themeButtons.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.mode === mode));
    });
  }

  function sanitizeUrl(raw, allowRelative) {
    if (!raw) return null;
    const value = raw.trim();
    if (!value) return null;

    if (allowRelative && !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) {
      if (value.startsWith('//')) return null;
      if (value.split('/').includes('..')) return null;
      return value.startsWith('./') || value.startsWith('/') ? value : './' + value;
    }

    try {
      const parsed = new URL(value, window.location.href);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:') {
        return value;
      }
    } catch (_err) {
      return null;
    }
    return null;
  }

  function extractPictureEntry(node, anchorHref) {
    const isPicture = node.tagName === 'PICTURE';
    const imgEl = isPicture ? node.querySelector('img') : node.tagName === 'IMG' ? node : null;
    if (!imgEl) return null;

    const lightRaw = imgEl.getAttribute('src') || '';
    const darkSource = isPicture
      ? node.querySelector('source[media*="prefers-color-scheme: dark"]') ||
        node.querySelector('source[media*="dark"]')
      : null;
    const darkRaw = (darkSource && darkSource.getAttribute('srcset')) || lightRaw;

    const lightSrc = sanitizeUrl(lightRaw, true);
    const darkSrc = sanitizeUrl(darkRaw, true);
    if (!lightSrc && !darkSrc) return null;

    const widthAttr = (imgEl.getAttribute('width') || '').trim();
    const numericPct = widthAttr.endsWith('%') ? parseFloat(widthAttr) : NaN;

    return {
      href: sanitizeUrl(anchorHref, false),
      lightSrc: lightSrc || darkSrc,
      darkSrc: darkSrc || lightSrc,
      alt: imgEl.getAttribute('alt') || '',
      widthAttr,
      widthPct: Number.isFinite(numericPct) ? numericPct : null,
    };
  }

  function parseRowItems(lineHtml) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(lineHtml, 'text/html');
    const items = [];

    doc.body.childNodes.forEach((child) => {
      if (child.nodeType !== Node.ELEMENT_NODE) return;

      if (child.tagName === 'A') {
        const href = child.getAttribute('href') || '';
        const mediaNode = child.querySelector('picture') || child.querySelector('img');
        if (mediaNode) {
          const entry = extractPictureEntry(mediaNode, href);
          if (entry) items.push(entry);
        }
        return;
      }

      if (child.tagName === 'PICTURE' || child.tagName === 'IMG') {
        const entry = extractPictureEntry(child, '');
        if (entry) items.push(entry);
      }
    });

    return items;
  }

  function parseReadmeRows(markdown) {
    const lines = markdown.split(/\r?\n/);
    const rows = [];

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (/^<\/?div\b/i.test(line)) continue;

      const items = parseRowItems(line);
      if (items.length > 0) {
        rows.push(items);
      }
    }

    return rows;
  }

  function createCardElement(entry, extraClass) {
    const img = document.createElement('img');
    img.dataset.light = entry.lightSrc;
    img.dataset.dark = entry.darkSrc;
    img.src = resolveTheme(currentMode) === 'dark' ? entry.darkSrc : entry.lightSrc;
    img.alt = entry.alt;

    if (entry.href) {
      const link = document.createElement('a');
      link.href = entry.href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      if (extraClass) link.className = extraClass;
      link.appendChild(img);
      return link;
    }

    if (extraClass) {
      const span = document.createElement('span');
      span.className = extraClass;
      span.appendChild(img);
      return span;
    }

    return img;
  }

  function classifyRow(items) {
    if (items.length === 1 && items[0].widthAttr === '100%') {
      return 'full';
    }

    if (
      items.length === 1 &&
      items[0].widthAttr === 'auto' &&
      /credit/i.test(items[0].lightSrc)
    ) {
      return 'credit';
    }

    if (items.every((item) => item.widthAttr === 'auto' || !item.widthAttr)) {
      return 'buttons';
    }

    if (items.length >= 2 && items.every((item) => item.widthPct !== null && item.widthPct >= 45 && item.widthPct <= 50)) {
      return 'projects';
    }

    const totalPct = items.reduce((sum, item) => sum + (item.widthPct || 0), 0);
    if (items.length >= 2 && items.every((item) => item.widthPct !== null) && totalPct >= 95 && totalPct <= 105) {
      return 'socials';
    }

    if (items.length === 1) {
      return 'full';
    }

    return 'buttons';
  }

  function renderProfile(rows) {
    const fragment = document.createDocumentFragment();
    let activeProjectGrid = null;

    rows.forEach((items) => {
      const kind = classifyRow(items);

      if (kind === 'projects') {
        if (!activeProjectGrid) {
          activeProjectGrid = document.createElement('section');
          activeProjectGrid.className = 'projects-grid';
          activeProjectGrid.setAttribute('aria-label', 'Projects');
          fragment.appendChild(activeProjectGrid);
        }

        items.forEach((entry) => {
          const el = createCardElement(entry, entry.href ? '' : 'card-item');
          activeProjectGrid.appendChild(el);
        });
        return;
      }

      activeProjectGrid = null;

      if (kind === 'full') {
        const wrapper = document.createElement('div');
        wrapper.className = 'row-full';
        wrapper.appendChild(createCardElement(items[0], ''));
        fragment.appendChild(wrapper);
        return;
      }

      if (kind === 'buttons') {
        const wrapper = document.createElement('div');
        wrapper.className = 'row-buttons';
        items.forEach((entry) => {
          wrapper.appendChild(createCardElement(entry, ''));
        });
        fragment.appendChild(wrapper);
        return;
      }

      if (kind === 'socials') {
        const wrapper = document.createElement('div');
        wrapper.className = 'row-socials';
        const totalPct = items.reduce((sum, item) => sum + item.widthPct, 0);

        items.forEach((entry) => {
          const slot = createCardElement(entry, 'social-slot');
          const normalized = totalPct > 0 ? (entry.widthPct / totalPct) * 100 : 100 / items.length;
          slot.style.width = normalized.toFixed(4) + '%';
          wrapper.appendChild(slot);
        });
        fragment.appendChild(wrapper);
        return;
      }

      if (kind === 'credit') {
        const wrapper = document.createElement('div');
        wrapper.className = 'row-credit';
        wrapper.appendChild(createCardElement(items[0], ''));
        fragment.appendChild(wrapper);
      }
    });

    profileRoot.replaceChildren(fragment);
  }

  function renderError(message) {
    const container = document.createElement('div');
    container.className = 'status-message';

    const text = document.createElement('p');
    text.textContent = message;
    container.appendChild(text);

    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'retry-btn';
    retry.textContent = 'Retry';
    retry.addEventListener('click', loadReadme);
    container.appendChild(retry);

    profileRoot.replaceChildren(container);
  }

  async function loadReadme() {
    try {
      const response = await fetch(README_URL, { cache: 'no-cache' });
      if (!response.ok) {
        throw new Error('HTTP ' + response.status);
      }
      const markdown = await response.text();
      const rows = parseReadmeRows(markdown);

      if (rows.length === 0) {
        renderError('No profile cards were found in README.md.');
        return;
      }

      renderProfile(rows);
      applyTheme(currentMode);
    } catch (_err) {
      renderError('Unable to load README.md right now.');
    }
  }

  themeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      currentMode = btn.dataset.mode;
      saveTheme(currentMode);
      applyTheme(currentMode);
    });
  });

  media.addEventListener('change', () => {
    if (currentMode === 'system') {
      applyTheme('system');
    }
  });

  applyTheme(currentMode);
  loadReadme();
})();
