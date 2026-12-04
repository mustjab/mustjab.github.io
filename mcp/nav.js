/* Shared navigation and theme toggle for WebMCP Demos (/mcp/*), synced with /ai/theme.css */
(function () {
  'use strict';

  const THEME_STORAGE_KEY = 'ai-demo-theme';

  function getMcpBasePrefix() {
    const scripts = document.querySelectorAll('script[src]');
    for (const s of scripts) {
      const src = s.getAttribute('src') || '';
      const match = src.match(/^(.*\/)?nav\.js(?:\?.*)?$/);
      if (match) return match[1] || './';
    }
    const path = (window.location.pathname || '').replace(/\\/g, '/');
    const idx = path.indexOf('/mcp/');
    if (idx !== -1) {
      const after = path.slice(idx + 5).replace(/\/[^/]*$/, '');
      const depth = after ? after.split('/').filter(Boolean).length : 0;
      return depth ? '../'.repeat(depth) : './';
    }
    return './';
  }

  function detectActivePage() {
    const path = (window.location.pathname || '').replace(/\\/g, '/').toLowerCase();
    if (path.includes('/mcp/commerce')) return 'commerce';
    if (path.includes('/mcp/security')) return 'security';
    return 'playground';
  }

  function routeHref(base, subpath) {
    if (window.location.protocol === 'file:') {
      return `${base}${subpath}index.html`;
    }
    return `${base}${subpath}`;
  }

  function getStoredTheme() {
    try {
      const val = localStorage.getItem(THEME_STORAGE_KEY);
      if (val === 'light' || val === 'dark') return val;
    } catch {}
    return null;
  }

  function getSystemTheme() {
    try {
      if (typeof window.matchMedia === 'function') {
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      }
    } catch {}
    return 'light';
  }

  function getEffectiveTheme() {
    return getStoredTheme() || getSystemTheme();
  }

  function applyStoredTheme() {
    const stored = getStoredTheme();
    if (stored && stored !== getSystemTheme()) {
      document.documentElement.setAttribute('data-theme', stored);
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  }

  applyStoredTheme();

  function buildNav() {
    const navEl = document.querySelector('.demo-nav');
    if (!navEl) return;

    const base = getMcpBasePrefix();
    const activeId = detectActivePage();
    const aiHref = window.location.protocol === 'file:' ? `${base}../ai/index.htm` : `${base}../ai/`;

    const pages = [
      { id: 'playground', label: 'Playground', href: routeHref(base, '') },
      { id: 'commerce', label: 'Commerce Storefront', href: routeHref(base, 'commerce/') },
      { id: 'security', label: 'Binding & Security', href: routeHref(base, 'security/') },
    ];

    const brandIcon = `<span class="demo-nav-brand"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 5.5L8 2.5l5 3v5L8 13.5l-5-3v-5Z"/><path d="M8 8v5.5M3 5.5L8 8l5-2.5"/></svg>WebMCP</span>`;
    const primaryLinks = pages
      .map((item) => {
        const active = item.id === activeId;
        return `<a href="${item.href}" class="nav-api-pill${active ? ' is-active' : ''}"${active ? ' aria-current="page"' : ''}>${item.label}</a>`;
      })
      .join('');

    const sunIcon = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="8" cy="8" r="3"/><path d="M8 1.75v1.5M8 12.75v1.5M1.75 8h1.5M12.75 8h1.5M3.58 3.58l1.06 1.06M11.36 11.36l1.06 1.06M12.42 3.58l-1.06 1.06M4.64 11.36l-1.06 1.06"/></svg>`;
    const moonIcon = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M13.2 9.8A5.5 5.5 0 0 1 6.2 2.8a5.5 5.5 0 1 0 7 7Z"/></svg>`;
    const activeTheme = getEffectiveTheme();

    navEl.innerHTML =
      `<div class="demo-nav-primary">${brandIcon}${primaryLinks}</div>` +
      `<div class="demo-nav-right">` +
      `<a href="${aiHref}" class="nav-api-pill" title="Built-in AI Demos">Built-in AI →</a>` +
      `<button type="button" class="nav-theme-toggle" title="Switch to ${activeTheme === 'dark' ? 'light' : 'dark'} theme" aria-label="Toggle color theme">${activeTheme === 'dark' ? sunIcon : moonIcon}</button>` +
      `</div>`;

    const themeBtn = navEl.querySelector('.nav-theme-toggle');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const next = getEffectiveTheme() === 'dark' ? 'light' : 'dark';
        const sys = getSystemTheme();
        if (next === sys) {
          document.documentElement.removeAttribute('data-theme');
          try {
            localStorage.removeItem(THEME_STORAGE_KEY);
          } catch {}
        } else {
          document.documentElement.setAttribute('data-theme', next);
          try {
            localStorage.setItem(THEME_STORAGE_KEY, next);
          } catch {}
        }
        const cur = getEffectiveTheme();
        themeBtn.innerHTML = cur === 'dark' ? sunIcon : moonIcon;
        themeBtn.title = `Switch to ${cur === 'dark' ? 'light' : 'dark'} theme`;
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', buildNav);
  } else {
    buildNav();
  }
})();
