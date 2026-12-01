(function () {
  'use strict';

  // SVGs for UI
  const MAIL_ICON = '<svg class="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>';
  const SPARKLES_ICON = '<svg class="size-4 shrink-0 text-amber-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>';
  const SEND_ICON = '<svg class="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>';
  const CHECK_ICON = '<svg class="size-4 shrink-0 text-emerald-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';

  // Module state
  let themeObserverAttached = false;

  // Intercept client-side route changes immediately
  if (typeof window !== 'undefined' && window.history) {
    const patchHistory = (method) => {
      const orig = window.history[method];
      if (typeof orig === 'function') {
        window.history[method] = function () {
          const res = orig.apply(this, arguments);
          try {
            routeCheck();
          } catch (e) {
            console.warn('routeCheck error on ' + method, e);
          }
          return res;
        };
      }
    };
    patchHistory('pushState');
    patchHistory('replaceState');
  }

  // Page Routing & Observers
  function routeCheck() {
    const path = window.location.pathname;
    const isBroadcasts = path === '/broadcasts' || path.startsWith('/broadcasts/');
    const isInbox = path === '/inbox' || path.startsWith('/inbox/');

    // Route Cleanup: Remove elements that only belong to specific views
    if (!isBroadcasts) {
      const emailHub = document.getElementById('vio-email-broadcasts-hub');
      if (emailHub) {
        emailHub.remove();
      }
      const broadcastSwitcher = document.getElementById('broadcast-channel-switcher');
      if (broadcastSwitcher) {
        broadcastSwitcher.remove();
      }
      // Restore any main containers that were hidden while viewing Email Hub
      document.querySelectorAll('main > div').forEach(el => {
        if (el.id !== 'vio-email-broadcasts-hub' && el.id !== 'broadcast-channel-switcher') {
          if (el.style.display === 'none') {
            el.style.display = '';
          }
        }
      });
    }

    if (!isInbox) {
      const inboxSwitcher = document.getElementById('inbox-channel-switcher');
      if (inboxSwitcher) {
        inboxSwitcher.remove();
      }
    }

    // Global: Sync theme and high-contrast logo for dark & light modes
    initThemeAndLogo();

    // Global: inject Email Hub into Sidebar
    initSidebarEmailNav();

    // 1. /signup: Enforce 5-User Limit
    if (path === '/signup' || path.startsWith('/signup/')) {
      initSignupLimitGuard();
    }

    // 2. /settings: Profile Delete & Mail Connection Tab & WhatsApp App Secret
    if (path === '/settings' || path.startsWith('/settings/')) {
      initAccountDeletionOption();
      initSettingsEmailTab();
      initSettingsWhatsAppAppSecret();
    }

    // 3. /broadcasts: Email Broadcasts & AI Summaries
    if (isBroadcasts) {
      initBroadcastsEmailHub();
    }

    // 4. /inbox: Unified WhatsApp & Email Channel switcher
    if (isInbox) {
      initInboxChannelSwitcher();
    }
  }

  // Initial and route transitions
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', routeCheck);
  } else {
    routeCheck();
  }

  window.addEventListener('popstate', routeCheck);
  window.addEventListener('pushstate', routeCheck);

  const globalObserver = new MutationObserver(() => {
    routeCheck();
  });
  globalObserver.observe(document.body, { childList: true, subtree: true });

  // -------------------------------------------------------------
  // Theme & High-Contrast Logo Management
  // -------------------------------------------------------------
  function initThemeAndLogo() {
    // 1. Inject runtime CSS rule to guarantee logo replacement in dark mode
    if (!document.getElementById('vio-theme-css-runtime')) {
      const style = document.createElement('style');
      style.id = 'vio-theme-css-runtime';
      style.textContent = `
        html.dark img[src*="logo.png"],
        html[data-mode="dark"] img[src*="logo.png"],
        html[data-theme="dark"] img[src*="logo.png"],
        .dark img[src*="logo.png"] {
          content: url("/logo-dark.png") !important;
        }
      `;
      (document.head || document.documentElement).appendChild(style);
    }

    // 2. Synchronize image src attributes directly for cross-browser reliability
    function syncLogos() {
      const isDark = document.documentElement.classList.contains('dark') ||
        document.documentElement.dataset.mode === 'dark' ||
        document.documentElement.dataset.theme === 'dark' ||
        document.documentElement.getAttribute('data-mode') === 'dark' ||
        (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches && !document.documentElement.dataset.mode);

      const logos = document.querySelectorAll('img[src*="logo"]');
      logos.forEach(img => {
        const src = img.getAttribute('src') || '';
        if (isDark) {
          if (src.includes('logo.png') && !src.includes('logo-dark.png')) {
            img.src = '/logo-dark.png';
          }
        } else {
          if (src.includes('logo-dark.png')) {
            img.src = '/logo.png';
          }
        }
      });
    }

    syncLogos();

    // 3. Attach MutationObserver on <html> attributes if not yet attached
    if (!themeObserverAttached && typeof MutationObserver !== 'undefined') {
      themeObserverAttached = true;
      const htmlObserver = new MutationObserver(() => {
        syncLogos();
      });
      htmlObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class', 'data-mode', 'data-theme']
      });

      // Listen for system color-scheme changes
      if (window.matchMedia) {
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncLogos);
      }

      // Attach click listeners to theme toggles to trigger immediate swap
      document.addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (btn) {
          const aria = (btn.getAttribute('aria-label') || '').toLowerCase();
          const title = (btn.getAttribute('title') || '').toLowerCase();
          if (aria.includes('mode') || aria.includes('theme') || title.includes('mode') || title.includes('theme')) {
            setTimeout(syncLogos, 10);
            setTimeout(syncLogos, 50);
            setTimeout(syncLogos, 200);
          }
        }
      }, true);
    }
  }


  // -------------------------------------------------------------
  // Feature 0: Unified /inbox Channel Switcher
  // -------------------------------------------------------------
  function initInboxChannelSwitcher() {
    if (document.getElementById('inbox-channel-switcher')) return;

    const mainContainer = document.querySelector('main');
    if (!mainContainer) return;

    const switcher = document.createElement('div');
    switcher.id = 'inbox-channel-switcher';
    switcher.className = 'mb-4 flex items-center gap-2 rounded-2xl border border-border bg-card p-1.5 shadow-xs max-w-sm';
    switcher.innerHTML = `
      <button id="inbox-btn-wa" type="button" class="flex-1 flex items-center justify-center gap-2 rounded-xl py-1.5 px-3 text-xs font-semibold bg-primary text-primary-foreground shadow-sm transition-all">
        <svg class="size-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.3 20.62C8.75 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 9.27 20.92 6.78 19.05 4.91C17.18 3.04 14.69 2 12.04 2Z"/></svg>
        WhatsApp Chat
      </button>
      <button id="inbox-btn-email" type="button" class="flex-1 flex items-center justify-center gap-2 rounded-xl py-1.5 px-3 text-xs font-medium text-muted-foreground hover:bg-muted transition-all">
        ${MAIL_ICON}
        Email Chat
      </button>
    `;

    switcher.querySelector('#inbox-btn-email')?.addEventListener('click', () => {
      window.history.pushState(null, '', '/broadcasts?channel=email');
      routeCheck();
    });

    mainContainer.insertBefore(switcher, mainContainer.firstChild);
  }

  // -------------------------------------------------------------
  // Feature 1: Sidebar "Email Hub" Navigation
  // -------------------------------------------------------------
  function initSidebarEmailNav() {
    const sidebarNav = document.querySelector('aside nav ul');
    if (!sidebarNav) return;

    const isEmailActive = window.location.pathname === '/broadcasts' && new URLSearchParams(window.location.search).get('channel') === 'email';
    const isWhatsAppBroadcastsActive = window.location.pathname === '/broadcasts' && !isEmailActive;

    // 1. Explicitly update the main WhatsApp "Broadcasts" link styling
    const broadcastLink = sidebarNav.querySelector('a[href="/broadcasts"]');
    if (broadcastLink) {
      const bIcon = broadcastLink.querySelector('svg');
      if (isEmailActive) {
        // Un-highlight WhatsApp Broadcasts when inside Email Hub
        broadcastLink.classList.remove('bg-primary', 'text-primary-foreground', 'shadow-sm', 'font-semibold');
        broadcastLink.classList.add('text-muted-foreground', 'hover:bg-sidebar-accent', 'hover:text-sidebar-accent-foreground');
        if (bIcon) {
          bIcon.classList.remove('text-primary-foreground');
          bIcon.classList.add('text-muted-foreground', 'group-hover:text-primary');
        }
      } else if (isWhatsAppBroadcastsActive) {
        // Highlight WhatsApp Broadcasts only when on /broadcasts without channel=email
        broadcastLink.classList.add('bg-primary', 'text-primary-foreground', 'shadow-sm', 'font-semibold');
        broadcastLink.classList.remove('text-muted-foreground');
        if (bIcon) {
          bIcon.classList.add('text-primary-foreground');
          bIcon.classList.remove('text-muted-foreground');
        }
      }
    }

    // 2. Manage or create the "Email Hub" link in the sidebar with guaranteed SVG icon
    let emailLi = document.getElementById('nav-email-hub');
    if (emailLi) {
      const link = emailLi.querySelector('a');
      const icon = link?.querySelector('svg');
      if (!link || !icon) {
        // Icon or link missing, remove so it recreates cleanly with icon
        emailLi.remove();
        emailLi = null;
      } else {
        if (isEmailActive) {
          link.className = 'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all duration-200 bg-primary text-primary-foreground shadow-sm';
          icon.setAttribute('class', 'h-[18px] w-[18px] min-h-[18px] min-w-[18px] shrink-0 transition-colors text-primary-foreground');
        } else {
          link.className = 'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground';
          icon.setAttribute('class', 'h-[18px] w-[18px] min-h-[18px] min-w-[18px] shrink-0 transition-colors text-muted-foreground group-hover:text-primary');
        }
        return;
      }
    }

    const li = document.createElement('li');
    li.id = 'nav-email-hub';
    li.innerHTML = `
      <a href="/broadcasts?channel=email" class="group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 ${isEmailActive ? 'bg-primary text-primary-foreground shadow-sm font-semibold' : 'text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'}">
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-[18px] w-[18px] min-h-[18px] min-w-[18px] shrink-0 transition-colors ${isEmailActive ? 'text-primary-foreground' : 'text-muted-foreground group-hover:text-primary'}" style="width: 18px; height: 18px; min-width: 18px; min-height: 18px; display: inline-block;">
          <rect width="20" height="16" x="2" y="4" rx="2"></rect>
          <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"></path>
        </svg>
        <span class="flex-1 truncate">Email Hub</span>
        <span class="rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide bg-primary/20 text-primary">New</span>
      </a>
    `;

    li.querySelector('a')?.addEventListener('click', (e) => {
      e.preventDefault();
      window.history.pushState(null, '', '/broadcasts?channel=email');
      routeCheck();
    });

    if (broadcastLink && broadcastLink.parentElement) {
      broadcastLink.parentElement.parentNode.insertBefore(li, broadcastLink.parentElement.nextSibling);
    } else {
      sidebarNav.appendChild(li);
    }
  }

  // -------------------------------------------------------------
  // Feature 2: Settings "Mail Connection" Configuration Tab
  // -------------------------------------------------------------
  function initSettingsEmailTab() {
    const nav = document.querySelector('nav[aria-label="Settings sections"]');
    if (!nav) return;

    // Check if Email tab already exists in Settings navigation
    let emailTabBtn = document.getElementById('settings-tab-email');
    if (!emailTabBtn) {
      emailTabBtn = document.createElement('button');
      emailTabBtn.id = 'settings-tab-email';
      emailTabBtn.type = 'button';
      emailTabBtn.className = 'flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium whitespace-nowrap transition-colors lg:w-full text-muted-foreground hover:bg-muted hover:text-foreground';
      emailTabBtn.innerHTML = `
        <svg class="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>
        </svg>
        <span class="flex-1">Mail Connection</span>
        <span class="inline-flex items-center rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">Active</span>
      `;

      emailTabBtn.addEventListener('click', (e) => {
        e.preventDefault();
        const url = new URL(window.location.href);
        url.searchParams.set('tab', 'email');
        window.history.pushState({}, '', url.toString());
        routeCheck();
      });

      // Insert under Workspace group or at the end
      nav.appendChild(emailTabBtn);
    }

    const currentTab = new URLSearchParams(window.location.search).get('tab');
    const isEmailTab = currentTab === 'email';

    // Highlight button
    if (isEmailTab) {
      emailTabBtn.className = 'flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium whitespace-nowrap transition-colors lg:w-full bg-primary-soft text-primary font-semibold';
    } else {
      emailTabBtn.className = 'flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium whitespace-nowrap transition-colors lg:w-full text-muted-foreground hover:bg-muted hover:text-foreground';
    }

    // Toggle Panels
    const contentContainer = document.querySelector('.lg\\:grid-cols-\\[236px_minmax\\(0\\,1fr\\)\\] > div.min-w-0');
    if (!contentContainer) return;

    let emailPanel = document.getElementById('vio-email-settings-panel');

    if (isEmailTab) {
      // Hide children of contentContainer except emailPanel
      Array.from(contentContainer.children).forEach(child => {
        if (child.id !== 'vio-email-settings-panel') {
          child.style.display = 'none';
        }
      });

      if (!emailPanel) {
        emailPanel = document.createElement('div');
        emailPanel.id = 'vio-email-settings-panel';
        emailPanel.className = 'space-y-6 animate-in fade-in-50';
        contentContainer.appendChild(emailPanel);
        renderMailConnectionPanel(emailPanel);
      } else {
        emailPanel.style.display = 'block';
      }
    } else {
      if (emailPanel) emailPanel.style.display = 'none';
      Array.from(contentContainer.children).forEach(child => {
        if (child.id !== 'vio-email-settings-panel') {
          child.style.display = '';
        }
      });
    }
  }

  async function renderMailConnectionPanel(container) {
    container.innerHTML = `
      <div class="rounded-2xl border border-border bg-card p-6 shadow-sm">
        <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-border/80 pb-5">
          <div>
            <h2 class="text-xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
              ${MAIL_ICON} Mail Connection & AI Auto-Reply
            </h2>
            <p class="text-sm text-muted-foreground mt-1">
              Configure your outbound email service (Hostinger, Gmail, Resend, SendGrid) and AI auto-reply engine.
            </p>
          </div>
          <div id="email-status-pill" class="flex items-center gap-2 self-start rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <span class="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
            Online & Ready
          </div>
        </div>

        <!-- Provider Selection Tabs -->
        <div class="mt-6">
          <label class="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">Select Email Service Provider</label>
          <div class="grid grid-cols-2 gap-2 sm:grid-cols-5" id="provider-selector">
            <button type="button" data-provider="smtp" class="provider-btn flex flex-col items-center gap-1.5 rounded-xl border border-primary bg-primary/5 p-3 text-center transition-all">
              <span class="text-xs font-bold text-foreground">Hostinger / SMTP</span>
              <span class="text-[10px] text-muted-foreground">Custom / cPanel</span>
            </button>
            <button type="button" data-provider="resend" class="provider-btn flex flex-col items-center gap-1.5 rounded-xl border border-border bg-muted/40 p-3 text-center transition-all hover:bg-muted">
              <span class="text-xs font-bold text-foreground">Resend</span>
              <span class="text-[10px] text-muted-foreground">High Deliverability</span>
            </button>
            <button type="button" data-provider="sendgrid" class="provider-btn flex flex-col items-center gap-1.5 rounded-xl border border-border bg-muted/40 p-3 text-center transition-all hover:bg-muted">
              <span class="text-xs font-bold text-foreground">SendGrid</span>
              <span class="text-[10px] text-muted-foreground">Twilio Cloud</span>
            </button>
            <button type="button" data-provider="postmark" class="provider-btn flex flex-col items-center gap-1.5 rounded-xl border border-border bg-muted/40 p-3 text-center transition-all hover:bg-muted">
              <span class="text-xs font-bold text-foreground">Postmark</span>
              <span class="text-[10px] text-muted-foreground">Fastest Transit</span>
            </button>
            <button type="button" data-provider="gmail" class="provider-btn flex flex-col items-center gap-1.5 rounded-xl border border-border bg-muted/40 p-3 text-center transition-all hover:bg-muted">
              <span class="text-xs font-bold text-foreground">Gmail API</span>
              <span class="text-[10px] text-muted-foreground">Google OAuth</span>
            </button>
          </div>
        </div>

        <form id="email-config-form" class="mt-6 space-y-5">
          <!-- SMTP Fields -->
          <div id="fields-smtp" class="provider-fields space-y-4">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div class="space-y-1.5">
                <label class="text-xs font-semibold text-foreground">SMTP Host</label>
                <input id="cfg-smtpHost" type="text" placeholder="smtp.hostinger.com" class="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"/>
              </div>
              <div class="space-y-1.5">
                <label class="text-xs font-semibold text-foreground">SMTP Port</label>
                <input id="cfg-smtpPort" type="number" placeholder="465" class="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"/>
              </div>
              <div class="flex items-center gap-2 pt-6">
                <input id="cfg-smtpSecure" type="checkbox" checked class="h-4 w-4 rounded text-primary focus:ring-primary"/>
                <label for="cfg-smtpSecure" class="text-xs font-semibold text-foreground">Use SSL / TLS</label>
              </div>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div class="space-y-1.5">
                <label class="text-xs font-semibold text-foreground">SMTP Username / Email</label>
                <input id="cfg-smtpUser" type="text" placeholder="info@vio.aivry.in" class="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"/>
              </div>
              <div class="space-y-1.5">
                <label class="text-xs font-semibold text-foreground">SMTP Password</label>
                <input id="cfg-smtpPass" type="password" placeholder="••••••••" class="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"/>
              </div>
            </div>

            <div class="space-y-1.5">
              <label class="text-xs font-semibold text-foreground">Default Sender (From Address)</label>
              <input id="cfg-smtpFrom" type="text" placeholder="Vio CRM &lt;noreply@vio.aivry.in&gt;" class="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"/>
            </div>
          </div>

          <!-- Resend Fields -->
          <div id="fields-resend" class="provider-fields space-y-4 hidden">
            <div class="space-y-1.5">
              <label class="text-xs font-semibold text-foreground">Resend API Key</label>
              <input id="cfg-resendApiKey" type="password" placeholder="re_123456789..." class="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"/>
            </div>
            <div class="space-y-1.5">
              <label class="text-xs font-semibold text-foreground">From Address (Verified Domain)</label>
              <input id="cfg-resendFrom" type="text" placeholder="Vio CRM &lt;updates@yourdomain.com&gt;" class="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"/>
            </div>
          </div>

          <!-- SendGrid Fields -->
          <div id="fields-sendgrid" class="provider-fields space-y-4 hidden">
            <div class="space-y-1.5">
              <label class="text-xs font-semibold text-foreground">SendGrid API Key</label>
              <input id="cfg-sendgridApiKey" type="password" placeholder="SG.xxxxxxxx..." class="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"/>
            </div>
            <div class="space-y-1.5">
              <label class="text-xs font-semibold text-foreground">From Address (Single Sender)</label>
              <input id="cfg-sendgridFrom" type="text" placeholder="support@yourdomain.com" class="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"/>
            </div>
          </div>

          <!-- Postmark Fields -->
          <div id="fields-postmark" class="provider-fields space-y-4 hidden">
            <div class="space-y-1.5">
              <label class="text-xs font-semibold text-foreground">Postmark Server Token</label>
              <input id="cfg-postmarkToken" type="password" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" class="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"/>
            </div>
            <div class="space-y-1.5">
              <label class="text-xs font-semibold text-foreground">From Address</label>
              <input id="cfg-postmarkFrom" type="text" placeholder="support@yourdomain.com" class="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"/>
            </div>
          </div>

          <!-- Gmail API Fields -->
          <div id="fields-gmail" class="provider-fields space-y-4 hidden">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div class="space-y-1.5">
                <label class="text-xs font-semibold text-foreground">OAuth Client ID</label>
                <input id="cfg-gmailClientId" type="text" placeholder="xxx.apps.googleusercontent.com" class="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"/>
              </div>
              <div class="space-y-1.5">
                <label class="text-xs font-semibold text-foreground">OAuth Client Secret</label>
                <input id="cfg-gmailClientSecret" type="password" placeholder="••••••••" class="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"/>
              </div>
            </div>
            <div class="space-y-1.5">
              <label class="text-xs font-semibold text-foreground">Refresh Token</label>
              <input id="cfg-gmailRefreshToken" type="password" placeholder="1//0xxxx..." class="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"/>
            </div>
          </div>

          <!-- AI Auto-Reply & Summaries Section -->
          <div class="rounded-xl border border-border/80 bg-muted/30 p-4 space-y-4 mt-6">
            <div class="flex items-center justify-between">
              <div>
                <h3 class="text-sm font-bold text-foreground flex items-center gap-2">
                  ${SPARKLES_ICON} AI Auto-Reply &amp; Communication Summaries
                </h3>
                <p class="text-xs text-muted-foreground mt-0.5">Automatically reply to incoming customer emails and synthesize thread summaries.</p>
              </div>
              <div class="flex items-center gap-2">
                <input id="cfg-aiEnabled" type="checkbox" checked class="h-4 w-4 rounded text-primary focus:ring-primary"/>
                <label for="cfg-aiEnabled" class="text-xs font-semibold text-foreground">Enable AI</label>
              </div>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-2">
              <div class="space-y-1.5">
                <label class="text-xs font-semibold text-foreground">AI Provider</label>
                <select id="cfg-aiProvider" class="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none">
                  <option value="gemini">Google Gemini (Recommended &amp; Fast)</option>
                  <option value="openrouter">OpenRouter (All Models &amp; Open Source)</option>
                  <option value="openai">OpenAI (GPT-4o mini)</option>
                  <option value="anthropic">Anthropic Claude</option>
                  <option value="builtin">Built-in Smart Engine</option>
                </select>
              </div>
              <div class="space-y-1.5">
                <label class="text-xs font-semibold text-foreground">AI API Key (Optional if env set)</label>
                <input id="cfg-aiKey" type="password" placeholder="AIzaSy..., sk-..., or sk-or-v1-..." class="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"/>
              </div>
            </div>

            <div id="cfg-openrouter-model-row" class="hidden space-y-1.5 pt-1">
              <div class="flex items-center justify-between">
                <label class="text-xs font-semibold text-foreground">OpenRouter Model</label>
                <span class="text-[10px] text-muted-foreground">Select popular model or enter custom model identifier</span>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select id="cfg-openrouter-preset" class="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs focus:border-primary focus:outline-none">
                  <option value="meta-llama/llama-3.3-70b-instruct">Meta Llama 3.3 70B (Fast &amp; Smart)</option>
                  <option value="deepseek/deepseek-chat">DeepSeek V3 (deepseek-chat)</option>
                  <option value="deepseek/deepseek-r1">DeepSeek R1 (Reasoning)</option>
                  <option value="google/gemini-2.0-flash-exp:free">Google Gemini 2.0 Flash (Free)</option>
                  <option value="anthropic/claude-3.5-sonnet">Anthropic Claude 3.5 Sonnet</option>
                  <option value="openai/gpt-4o-mini">OpenAI GPT-4o mini</option>
                  <option value="mistralai/mistral-large-2407">Mistral Large 2407</option>
                  <option value="custom">Custom Model ID...</option>
                </select>
                <input id="cfg-aiModel" type="text" placeholder="e.g. meta-llama/llama-3.3-70b-instruct" value="meta-llama/llama-3.3-70b-instruct" class="h-10 w-full rounded-xl border border-input bg-background px-3 text-xs focus:border-primary focus:outline-none"/>
              </div>
            </div>

            <div class="space-y-1.5">
              <label class="text-xs font-semibold text-foreground">AI Agent Persona / System Prompt</label>
              <textarea id="cfg-aiPrompt" rows="2" class="w-full rounded-xl border border-input bg-background p-3 text-xs leading-relaxed focus:border-primary focus:outline-none"></textarea>
            </div>
          </div>

          <!-- Inbound Webhook Info -->
          <div class="rounded-xl border border-border/70 bg-card p-4 text-xs space-y-2">
            <span class="font-bold text-foreground">Inbound Email Webhook URL:</span>
            <div class="flex items-center gap-2">
              <code id="webhook-url" class="flex-1 rounded-lg bg-muted px-3 py-2 text-primary font-mono text-[11px] overflow-x-auto">https://vio.aivry.in/api/email/webhook/generic</code>
              <button id="btn-copy-webhook" type="button" class="shrink-0 rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-muted">Copy</button>
            </div>
          </div>

          <div id="config-status-msg" class="hidden rounded-xl p-3 text-xs font-semibold"></div>

          <!-- Action Buttons -->
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-4 border-t border-border">
            <div class="flex items-center gap-2">
              <input id="test-recipient" type="email" placeholder="test@yourdomain.com" class="h-10 w-52 rounded-xl border border-input bg-background px-3 text-xs focus:border-primary focus:outline-none"/>
              <button id="btn-test-connection" type="button" class="h-10 rounded-xl border border-border px-4 text-xs font-semibold text-foreground hover:bg-muted active:scale-95 transition-all">
                Send Test Email
              </button>
            </div>
            <button id="btn-save-config" type="submit" class="h-10 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/95 active:scale-95 transition-all">
              Save Settings
            </button>
          </div>
        </form>
      </div>
    `;

    // Load initial config
    let selectedProvider = 'smtp';
    try {
      const res = await fetch('/api/email/config');
      const { config } = await res.json();
      if (config) {
        selectedProvider = config.provider || 'smtp';
        document.getElementById('cfg-smtpHost').value = config.smtpHost || '';
        document.getElementById('cfg-smtpPort').value = config.smtpPort || 465;
        document.getElementById('cfg-smtpSecure').checked = config.smtpSecure !== false;
        document.getElementById('cfg-smtpUser').value = config.smtpUser || '';
        document.getElementById('cfg-smtpFrom').value = config.smtpFrom || '';
        document.getElementById('cfg-resendFrom').value = config.resendFrom || '';
        document.getElementById('cfg-sendgridFrom').value = config.sendgridFrom || '';
        document.getElementById('cfg-postmarkFrom').value = config.postmarkFrom || '';
        document.getElementById('cfg-gmailClientId').value = config.gmailClientId || '';
        document.getElementById('cfg-aiEnabled').checked = config.aiEnabled !== false;
        document.getElementById('cfg-aiProvider').value = config.aiProvider || 'gemini';
        document.getElementById('cfg-aiPrompt').value = config.aiSystemPrompt || 'You are a professional, helpful customer support representative for Vio CRM. Answer the customer email warmly, concisely, and accurately.';
        if (config.aiModel) {
          const aiModelInput = document.getElementById('cfg-aiModel');
          if (aiModelInput) aiModelInput.value = config.aiModel;
          const presetSelect = document.getElementById('cfg-openrouter-preset');
          if (presetSelect) {
            const matches = Array.from(presetSelect.options).some(o => o.value === config.aiModel);
            presetSelect.value = matches ? config.aiModel : 'custom';
          }
        }
        if (config.hasOpenrouterKey && config.aiProvider === 'openrouter') {
          const aiKeyInput = document.getElementById('cfg-aiKey');
          if (aiKeyInput) aiKeyInput.placeholder = '•••••••• (OpenRouter key saved)';
        }
      }
    } catch (e) {
      console.warn('Could not load email config:', e);
    }

    // AI Provider & Model switcher
    const aiProviderEl = document.getElementById('cfg-aiProvider');
    const openrouterModelRow = document.getElementById('cfg-openrouter-model-row');
    const openrouterPresetEl = document.getElementById('cfg-openrouter-preset');
    const aiModelEl = document.getElementById('cfg-aiModel');
    const aiKeyEl = document.getElementById('cfg-aiKey');

    function updateAIProviderUI() {
      const p = aiProviderEl?.value || 'gemini';
      if (p === 'openrouter') {
        openrouterModelRow?.classList.remove('hidden');
        if (aiKeyEl && !aiKeyEl.value) aiKeyEl.placeholder = 'sk-or-v1-... (OpenRouter API key)';
      } else {
        openrouterModelRow?.classList.add('hidden');
        if (aiKeyEl && !aiKeyEl.value) {
          if (p === 'gemini') aiKeyEl.placeholder = 'AIzaSy... (Gemini API key)';
          else if (p === 'openai') aiKeyEl.placeholder = 'sk-... (OpenAI API key)';
          else if (p === 'anthropic') aiKeyEl.placeholder = 'sk-ant-... (Anthropic API key)';
          else aiKeyEl.placeholder = '(No key required for Built-in)';
        }
      }
    }

    aiProviderEl?.addEventListener('change', updateAIProviderUI);
    updateAIProviderUI();

    openrouterPresetEl?.addEventListener('change', () => {
      if (openrouterPresetEl.value !== 'custom' && aiModelEl) {
        aiModelEl.value = openrouterPresetEl.value;
      }
    });

    aiModelEl?.addEventListener('input', () => {
      if (openrouterPresetEl) {
        const matches = Array.from(openrouterPresetEl.options).some(o => o.value === aiModelEl.value);
        openrouterPresetEl.value = matches ? aiModelEl.value : 'custom';
      }
    });

    switchProviderTab(selectedProvider);

    // Provider Tabs Event
    const providerBtns = container.querySelectorAll('.provider-btn');
    providerBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const p = btn.dataset.provider;
        selectedProvider = p;
        switchProviderTab(p);
      });
    });

    function switchProviderTab(provider) {
      providerBtns.forEach(b => {
        if (b.dataset.provider === provider) {
          b.className = 'provider-btn flex flex-col items-center gap-1.5 rounded-xl border border-primary bg-primary/5 p-3 text-center transition-all';
        } else {
          b.className = 'provider-btn flex flex-col items-center gap-1.5 rounded-xl border border-border bg-muted/40 p-3 text-center transition-all hover:bg-muted';
        }
      });

      container.querySelectorAll('.provider-fields').forEach(f => f.classList.add('hidden'));
      const activeFields = document.getElementById(`fields-${provider}`);
      if (activeFields) activeFields.classList.remove('hidden');

      const webhookUrl = document.getElementById('webhook-url');
      if (webhookUrl) {
        webhookUrl.textContent = `${window.location.origin}/api/email/webhook/${provider === 'smtp' ? 'generic' : provider}`;
      }
    }

    // Copy Webhook Button
    document.getElementById('btn-copy-webhook')?.addEventListener('click', () => {
      const url = document.getElementById('webhook-url')?.textContent;
      if (url) {
        navigator.clipboard.writeText(url);
        alert('Inbound Webhook URL copied to clipboard!');
      }
    });

    // Form Save
    document.getElementById('email-config-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const saveBtn = document.getElementById('btn-save-config');
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';

      const payload = {
        provider: selectedProvider,
        smtpHost: document.getElementById('cfg-smtpHost').value.trim(),
        smtpPort: parseInt(document.getElementById('cfg-smtpPort').value, 10) || 465,
        smtpSecure: document.getElementById('cfg-smtpSecure').checked,
        smtpUser: document.getElementById('cfg-smtpUser').value.trim(),
        smtpFrom: document.getElementById('cfg-smtpFrom').value.trim(),
        resendFrom: document.getElementById('cfg-resendFrom').value.trim(),
        sendgridFrom: document.getElementById('cfg-sendgridFrom').value.trim(),
        postmarkFrom: document.getElementById('cfg-postmarkFrom').value.trim(),
        gmailClientId: document.getElementById('cfg-gmailClientId').value.trim(),
        aiEnabled: document.getElementById('cfg-aiEnabled').checked,
        aiProvider: document.getElementById('cfg-aiProvider').value,
        aiModel: document.getElementById('cfg-aiModel')?.value.trim() || 'meta-llama/llama-3.3-70b-instruct',
        aiSystemPrompt: document.getElementById('cfg-aiPrompt').value.trim()
      };

      const smtpPass = document.getElementById('cfg-smtpPass').value;
      if (smtpPass && smtpPass !== '••••••••') payload.smtpPass = smtpPass;

      const resendApiKey = document.getElementById('cfg-resendApiKey')?.value;
      if (resendApiKey && !resendApiKey.includes('••••')) payload.resendApiKey = resendApiKey;

      const sendgridApiKey = document.getElementById('cfg-sendgridApiKey')?.value;
      if (sendgridApiKey && !sendgridApiKey.includes('••••')) payload.sendgridApiKey = sendgridApiKey;

      const postmarkToken = document.getElementById('cfg-postmarkToken')?.value;
      if (postmarkToken && !postmarkToken.includes('••••')) payload.postmarkToken = postmarkToken;

      const aiKey = document.getElementById('cfg-aiKey')?.value;
      if (aiKey && !aiKey.includes('••••')) {
        if (payload.aiProvider === 'gemini') payload.geminiKey = aiKey;
        if (payload.aiProvider === 'openai') payload.openaiKey = aiKey;
        if (payload.aiProvider === 'anthropic') payload.anthropicKey = aiKey;
        if (payload.aiProvider === 'openrouter') payload.openrouterKey = aiKey;
      }

      try {
        const res = await fetch('/api/email/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        showStatus('✓ Email connection settings saved and active!', false);
      } catch (err) {
        showStatus(`Error saving: ${err.message}`, true);
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save Settings';
      }
    });

    // Test Connection Button
    document.getElementById('btn-test-connection')?.addEventListener('click', async () => {
      const testBtn = document.getElementById('btn-test-connection');
      const targetEmail = document.getElementById('test-recipient').value.trim();
      testBtn.disabled = true;
      testBtn.textContent = 'Testing...';

      try {
        const res = await fetch('/api/email/test-connection', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetEmail })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          showStatus(`✓ ${data.message}`, false);
        } else {
          showStatus(`✗ Connection failed: ${data.error || 'Check credentials'}`, true);
        }
      } catch (err) {
        showStatus(`Error: ${err.message}`, true);
      } finally {
        testBtn.disabled = false;
        testBtn.textContent = 'Send Test Email';
      }
    });

    function showStatus(msg, isError) {
      const el = document.getElementById('config-status-msg');
      if (!el) return;
      el.classList.remove('hidden', 'bg-red-500/10', 'text-red-600', 'bg-emerald-500/10', 'text-emerald-600');
      el.classList.add(isError ? 'bg-red-500/10' : 'bg-emerald-500/10', isError ? 'text-red-600' : 'text-emerald-600');
      el.textContent = msg;
    }
  }

  // -------------------------------------------------------------
  // Feature 3: Broadcasts "Email Broadcasts" & AI Summaries Hub
  // -------------------------------------------------------------
  function initBroadcastsEmailHub() {
    const urlParams = new URLSearchParams(window.location.search);
    const isEmailChannel = urlParams.get('channel') === 'email';

    // Remove legacy switcher if present
    const existingSwitcher = document.getElementById('broadcast-channel-switcher');
    if (existingSwitcher) existingSwitcher.remove();

    // If channel is Email, mount Email Broadcasts & AI Summaries view
    let emailHub = document.getElementById('vio-email-broadcasts-hub');

    // Manage top header title to match view
    const headerTitle = document.querySelector('header h1') || document.querySelector('main header h1') || document.querySelector('h1');

    if (isEmailChannel) {
      if (headerTitle && (headerTitle.textContent.trim() === 'Broadcasts' || headerTitle.textContent.trim() === 'WhatsApp Broadcasts')) {
        headerTitle.textContent = 'Email Hub';
      }

      document.querySelectorAll('main > div:not(#vio-email-broadcasts-hub)').forEach(d => {
        d.style.display = 'none';
      });

      if (!emailHub) {
        emailHub = document.createElement('div');
        emailHub.id = 'vio-email-broadcasts-hub';
        emailHub.className = 'space-y-6 animate-in fade-in-50';
        const mainContent = document.querySelector('main') || document.querySelector('.flex-1');
        if (mainContent) mainContent.appendChild(emailHub);
        renderEmailBroadcastsHub(emailHub);
      } else {
        emailHub.style.display = 'block';
      }
    } else {
      if (emailHub) emailHub.remove();
      if (headerTitle && headerTitle.textContent.trim() === 'Email Hub') {
        headerTitle.textContent = 'Broadcasts';
      }
      document.querySelectorAll('main > div:not(#vio-email-broadcasts-hub)').forEach(d => {
        d.style.display = '';
      });
    }
  }

  async function renderEmailBroadcastsHub(container) {
    container.innerHTML = `
      <!-- Top Bar -->
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            ${MAIL_ICON} Bulk Personalized Email Campaigns
          </h1>
          <p class="text-sm text-muted-foreground mt-0.5">
            Send bulk personalized emails with variable replacement ({{first_name}}, {{company}}), AI auto-replies, and communication summaries.
          </p>
        </div>
        <div class="flex items-center gap-2">
          <a href="/settings?tab=email" class="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-muted shadow-xs transition-all">
            Settings
          </a>
          <button id="btn-open-email-modal" type="button" class="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/95 active:scale-95 transition-all">
            ${SEND_ICON} New Email Broadcast
          </button>
        </div>
      </div>

      <!-- Overview Stats -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div class="rounded-2xl border border-border bg-card p-5 shadow-xs">
          <span class="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Total Campaigns</span>
          <div id="stat-total-campaigns" class="text-2xl font-bold text-foreground mt-1">0</div>
        </div>
        <div class="rounded-2xl border border-border bg-card p-5 shadow-xs">
          <span class="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Personalized Emails Sent</span>
          <div id="stat-total-sent" class="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">0</div>
        </div>
        <div class="rounded-2xl border border-border bg-card p-5 shadow-xs">
          <span class="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
            ${SPARKLES_ICON} AI Communications Handled
          </span>
          <div id="stat-ai-count" class="text-2xl font-bold text-primary mt-1">0</div>
        </div>
      </div>

      <!-- Navigation Tabs: Email Chat & Live Inbox vs Past Campaigns vs Communication Summaries -->
      <div class="flex border-b border-border gap-6">
        <button id="tab-btn-chat" type="button" class="border-b-2 border-primary pb-3 text-sm font-semibold text-foreground flex items-center gap-2">
          <span>💬</span> Email Chat &amp; Live Inbox
        </button>
        <button id="tab-btn-campaigns" type="button" class="border-b-2 border-transparent pb-3 text-sm font-medium text-muted-foreground hover:text-foreground flex items-center gap-2">
          <span>📢</span> Bulk Broadcasts
        </button>
        <button id="tab-btn-summaries" type="button" class="border-b-2 border-transparent pb-3 text-sm font-medium text-muted-foreground hover:text-foreground flex items-center gap-2">
          <span>🧠</span> AI Intelligence &amp; Summaries
        </button>
      </div>

      <!-- View 1: Email Chat & Live Inbox -->
      ${getEmailChatHtml()}

      <!-- View 2: Campaigns List View -->
      <div id="view-campaigns" class="space-y-4 hidden">
        <div id="campaigns-list" class="space-y-3">
          <div class="p-8 text-center text-sm text-muted-foreground rounded-2xl border border-dashed border-border bg-card/50">
            Loading email broadcast campaigns...
          </div>
        </div>
      </div>

      <!-- View 3: AI Communication Summaries View -->
      <div id="view-summaries" class="space-y-4 hidden">
        <div id="summaries-list" class="space-y-3">
          <div class="p-8 text-center text-sm text-muted-foreground rounded-2xl border border-dashed border-border bg-card/50">
            Loading communication summaries...
          </div>
        </div>
      </div>
    `;

    // Tab switcher
    const tabChat = document.getElementById('tab-btn-chat');
    const tabCampaigns = document.getElementById('tab-btn-campaigns');
    const tabSummaries = document.getElementById('tab-btn-summaries');
    const viewChat = document.getElementById('view-email-chat');
    const viewCampaigns = document.getElementById('view-campaigns');
    const viewSummaries = document.getElementById('view-summaries');

    tabChat?.addEventListener('click', () => {
      tabChat.className = 'border-b-2 border-primary pb-3 text-sm font-semibold text-foreground flex items-center gap-2';
      tabCampaigns.className = 'border-b-2 border-transparent pb-3 text-sm font-medium text-muted-foreground hover:text-foreground flex items-center gap-2';
      tabSummaries.className = 'border-b-2 border-transparent pb-3 text-sm font-medium text-muted-foreground hover:text-foreground flex items-center gap-2';
      viewChat?.classList.remove('hidden');
      viewCampaigns?.classList.add('hidden');
      viewSummaries?.classList.add('hidden');
      loadEmailConversations();
    });

    tabCampaigns?.addEventListener('click', () => {
      tabCampaigns.className = 'border-b-2 border-primary pb-3 text-sm font-semibold text-foreground flex items-center gap-2';
      tabChat.className = 'border-b-2 border-transparent pb-3 text-sm font-medium text-muted-foreground hover:text-foreground flex items-center gap-2';
      tabSummaries.className = 'border-b-2 border-transparent pb-3 text-sm font-medium text-muted-foreground hover:text-foreground flex items-center gap-2';
      viewCampaigns?.classList.remove('hidden');
      viewChat?.classList.add('hidden');
      viewSummaries?.classList.add('hidden');
      loadCampaigns();
    });

    tabSummaries?.addEventListener('click', () => {
      tabSummaries.className = 'border-b-2 border-primary pb-3 text-sm font-semibold text-foreground flex items-center gap-2';
      tabChat.className = 'border-b-2 border-transparent pb-3 text-sm font-medium text-muted-foreground hover:text-foreground flex items-center gap-2';
      tabCampaigns.className = 'border-b-2 border-transparent pb-3 text-sm font-medium text-muted-foreground hover:text-foreground flex items-center gap-2';
      viewSummaries?.classList.remove('hidden');
      viewChat?.classList.add('hidden');
      viewCampaigns?.classList.add('hidden');
      loadCommunicationSummaries();
    });

    document.getElementById('btn-open-email-modal')?.addEventListener('click', openEmailBroadcastModal);

    // Initial load: Load Email Chat by default!
    initEmailChatEvents();
    loadEmailConversations();
    loadCampaigns();

    async function loadCampaigns() {
      try {
        const res = await fetch('/api/email/broadcasts');
        const data = await res.json();
        const campaigns = data.broadcasts || [];

        document.getElementById('stat-total-campaigns').textContent = campaigns.length;
        const totalSent = campaigns.reduce((acc, c) => acc + (c.sentCount || 0), 0);
        document.getElementById('stat-total-sent').textContent = totalSent;

        const container = document.getElementById('campaigns-list');
        if (!container) return;

        if (campaigns.length === 0) {
          container.innerHTML = `
            <div class="p-12 text-center rounded-2xl border border-dashed border-border bg-card/50">
              <div class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                ${MAIL_ICON}
              </div>
              <h3 class="text-base font-semibold text-foreground">No Email Broadcasts Yet</h3>
              <p class="mt-1 text-sm text-muted-foreground">Launch your first bulk personalized email campaign to leads and contacts.</p>
              <button id="btn-first-broadcast" type="button" class="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary/95">
                ${SEND_ICON} Create Campaign
              </button>
            </div>
          `;
          document.getElementById('btn-first-broadcast')?.addEventListener('click', openEmailBroadcastModal);
          return;
        }

        container.innerHTML = campaigns.map(c => `
          <div class="rounded-2xl border border-border bg-card p-5 shadow-xs transition-all hover:border-primary/40">
            <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h4 class="text-base font-bold text-foreground">${escapeHtml(c.name || 'Untitled Campaign')}</h4>
                <p class="text-xs text-muted-foreground mt-0.5"><span class="font-semibold text-foreground">Subject:</span> ${escapeHtml(c.subject || '')}</p>
              </div>
              <div class="flex items-center gap-2 self-start">
                <span class="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${c.status === 'completed' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-amber-500/10 text-amber-600'}">
                  ${c.status === 'completed' ? '✓ Completed' : c.status}
                </span>
                <span class="text-xs text-muted-foreground">${new Date(c.createdAt).toLocaleDateString()}</span>
              </div>
            </div>

            <div class="mt-4 flex flex-wrap items-center gap-4 text-xs text-muted-foreground border-t border-border/60 pt-3">
              <div><strong>${c.sentCount || 0}</strong> of <strong>${c.totalCount || 0}</strong> delivered</div>
              ${c.failedCount > 0 ? `<div class="text-red-500 font-semibold">${c.failedCount} failed</div>` : ''}
              <div class="ml-auto text-primary text-[11px] font-mono truncate max-w-xs">ID: ${c.id}</div>
            </div>
          </div>
        `).join('');
      } catch (e) {
        console.error('Failed to load campaigns:', e);
      }
    }

    async function loadCommunicationSummaries() {
      try {
        const res = await fetch('/api/email/threads');
        const data = await res.json();
        const threads = data.threads || [];

        document.getElementById('stat-ai-count').textContent = threads.length;
        const container = document.getElementById('summaries-list');
        if (!container) return;

        if (threads.length === 0) {
          container.innerHTML = `
            <div class="p-12 text-center rounded-2xl border border-dashed border-border bg-card/50">
              <div class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                ${SPARKLES_ICON}
              </div>
              <h3 class="text-base font-semibold text-foreground">No Inbound Email Communications Yet</h3>
              <p class="mt-1 text-sm text-muted-foreground">When customers email your connected webhook address, the AI will auto-reply and generate communication summaries here.</p>
            </div>
          `;
          return;
        }

        container.innerHTML = threads.map(t => `
          <div class="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-3">
            <div class="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <span class="text-xs font-semibold text-primary">${escapeHtml(t.from)}</span>
                <h4 class="text-sm font-bold text-foreground mt-0.5">${escapeHtml(t.subject)}</h4>
              </div>
              <span class="text-[11px] text-muted-foreground">${new Date(t.receivedAt).toLocaleString()}</span>
            </div>

            <!-- AI Summary Card -->
            ${t.summary ? `
              <div class="rounded-xl border border-primary/20 bg-primary/5 p-4 text-xs space-y-2">
                <div class="flex items-center justify-between">
                  <span class="font-bold text-primary flex items-center gap-1.5">
                    ${SPARKLES_ICON} AI Communication Summary
                  </span>
                  <span class="rounded-md bg-card px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                    Intent: ${escapeHtml(t.summary.intent || 'General')} • Sentiment: ${escapeHtml(t.summary.sentiment || 'Neutral')}
                  </span>
                </div>
                <p class="text-foreground leading-relaxed">${escapeHtml(t.summary.summary || '')}</p>
                ${t.summary.actionItems && t.summary.actionItems.length > 0 ? `
                  <div class="pt-1">
                    <strong class="text-muted-foreground uppercase text-[10px] tracking-wider">Action Items:</strong>
                    <ul class="list-disc list-inside mt-1 space-y-0.5 text-foreground">
                      ${t.summary.actionItems.map(item => `<li>${escapeHtml(item)}</li>`).join('')}
                    </ul>
                  </div>
                ` : ''}
              </div>
            ` : ''}

            <!-- AI Auto Reply Badge -->
            ${t.aiReplySent ? `
              <div class="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                ${CHECK_ICON}
                <span>AI Auto-Reply dispatched to customer</span>
              </div>
            ` : ''}
          </div>
        `).join('');
      } catch (e) {
        console.error('Failed to load summaries:', e);
      }
    }
  }

  // -------------------------------------------------------------
  // Feature 4: Modal Composer for Bulk Personalized Email
  // -------------------------------------------------------------
  function openEmailBroadcastModal() {
    if (document.getElementById('vio-email-broadcast-modal')) return;

    const modal = document.createElement('div');
    modal.id = 'vio-email-broadcast-modal';
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in-50';
    modal.innerHTML = `
      <div class="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-border bg-card p-6 shadow-2xl transition-all sm:p-8">
        <div class="flex items-center justify-between border-b border-border pb-4">
          <div>
            <h3 class="text-lg font-bold text-foreground flex items-center gap-2">
              ${SEND_ICON} Create Bulk Personalized Email Campaign
            </h3>
            <p class="text-xs text-muted-foreground mt-0.5">Reach your contacts with personalized content and dynamic variables.</p>
          </div>
          <button id="modal-close-btn" type="button" class="rounded-xl p-1.5 text-muted-foreground hover:bg-muted">
            <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>

        <form id="email-broadcast-form" class="mt-5 space-y-4 text-xs">
          <div class="space-y-1.5">
            <label class="font-bold text-foreground uppercase tracking-wider text-[11px]">Campaign Name</label>
            <input id="bc-name" type="text" placeholder="e.g. VIP Offer Announcement" required class="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"/>
          </div>

          <div class="space-y-1.5">
            <label class="font-bold text-foreground uppercase tracking-wider text-[11px]">Email Subject Line</label>
            <input id="bc-subject" type="text" placeholder="Exclusive update for {{first_name}}" required class="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"/>
          </div>

          <!-- Variable Chips for easy insertion -->
          <div>
            <span class="text-muted-foreground text-[10px] font-semibold uppercase tracking-wider block mb-1">Insert Dynamic Variables:</span>
            <div class="flex flex-wrap gap-1.5">
              <button type="button" data-var="{{first_name}}" class="var-chip rounded-lg border border-border bg-muted/60 px-2 py-1 text-[11px] font-mono hover:bg-primary/10 hover:border-primary hover:text-primary transition-all">+ {{first_name}}</button>
              <button type="button" data-var="{{name}}" class="var-chip rounded-lg border border-border bg-muted/60 px-2 py-1 text-[11px] font-mono hover:bg-primary/10 hover:border-primary hover:text-primary transition-all">+ {{name}}</button>
              <button type="button" data-var="{{company}}" class="var-chip rounded-lg border border-border bg-muted/60 px-2 py-1 text-[11px] font-mono hover:bg-primary/10 hover:border-primary hover:text-primary transition-all">+ {{company}}</button>
              <button type="button" data-var="{{email}}" class="var-chip rounded-lg border border-border bg-muted/60 px-2 py-1 text-[11px] font-mono hover:bg-primary/10 hover:border-primary hover:text-primary transition-all">+ {{email}}</button>
            </div>
          </div>

          <!-- Audience / Recipients -->
          <div class="space-y-1.5">
            <label class="font-bold text-foreground uppercase tracking-wider text-[11px]">Recipients (Email, Name, Company)</label>
            <textarea id="bc-recipients" rows="3" placeholder="alex@acme.com, Alex Smith, Acme Corp&#10;sarah@startup.io, Sarah Connor, TechCorp" required class="w-full rounded-xl border border-input bg-background p-3 font-mono text-xs focus:border-primary focus:outline-none"></textarea>
            <span class="text-[10px] text-muted-foreground">Format: email, name, company (one contact per line)</span>
          </div>

          <!-- Body Content -->
          <div class="space-y-1.5">
            <label class="font-bold text-foreground uppercase tracking-wider text-[11px]">Personalized Email Body</label>
            <textarea id="bc-body" rows="6" placeholder="Hi {{first_name}},&#10;&#10;We are thrilled to share an exclusive update with the team at {{company}}...&#10;&#10;Best regards,&#10;Vio CRM" required class="w-full rounded-xl border border-input bg-background p-3 text-sm focus:border-primary focus:outline-none"></textarea>
          </div>

          <!-- Live Preview Box -->
          <div class="rounded-xl border border-border bg-muted/30 p-3 text-xs space-y-1">
            <span class="font-bold text-primary block">Live Personalization Preview:</span>
            <div id="bc-preview" class="p-3 bg-card rounded-lg border border-border/80 text-foreground whitespace-pre-wrap leading-relaxed">
              Fill in subject and recipients to see live preview...
            </div>
          </div>

          <div id="bc-progress-container" class="hidden space-y-2">
            <div class="flex justify-between text-xs font-semibold">
              <span id="bc-progress-text">Sending emails...</span>
              <span id="bc-progress-pct">0%</span>
            </div>
            <div class="h-2 w-full rounded-full bg-muted overflow-hidden">
              <div id="bc-progress-bar" class="h-full bg-primary transition-all duration-300" style="width: 0%"></div>
            </div>
          </div>

          <div class="flex items-center justify-end gap-3 pt-4 border-t border-border">
            <button id="modal-cancel-btn" type="button" class="rounded-xl border border-border px-4 py-2.5 text-xs font-semibold text-muted-foreground hover:bg-muted">Cancel</button>
            <button id="modal-submit-btn" type="submit" class="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary/95 active:scale-95 transition-all">
              ${SEND_ICON} Launch Email Broadcast
            </button>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(modal);

    const closeBtn = document.getElementById('modal-close-btn');
    const cancelBtn = document.getElementById('modal-cancel-btn');
    closeBtn?.addEventListener('click', () => modal.remove());
    cancelBtn?.addEventListener('click', () => modal.remove());

    // Variable insertion chips
    const bodyArea = document.getElementById('bc-body');
    modal.querySelectorAll('.var-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const v = chip.dataset.var;
        const start = bodyArea.selectionStart;
        const end = bodyArea.selectionEnd;
        bodyArea.value = bodyArea.value.substring(0, start) + v + bodyArea.value.substring(end);
        updateLivePreview();
      });
    });

    // Update live preview
    const subjectInput = document.getElementById('bc-subject');
    const recipientsInput = document.getElementById('bc-recipients');
    const previewEl = document.getElementById('bc-preview');

    function updateLivePreview() {
      const recLine = recipientsInput.value.split('\n')[0] || '';
      const parts = recLine.split(',').map(s => s.trim());
      const testEmail = parts[0] || 'customer@example.com';
      const testName = parts[1] || 'Alex Smith';
      const testFirstName = testName.split(' ')[0] || testName;
      const testCompany = parts[2] || 'Acme Corp';

      const renderedSubject = (subjectInput.value || '')
        .replace(/\{\{first_name\}\}/gi, testFirstName)
        .replace(/\{\{name\}\}/gi, testName)
        .replace(/\{\{company\}\}/gi, testCompany);

      const renderedBody = (bodyArea.value || '')
        .replace(/\{\{first_name\}\}/gi, testFirstName)
        .replace(/\{\{name\}\}/gi, testName)
        .replace(/\{\{company\}\}/gi, testCompany)
        .replace(/\{\{email\}\}/gi, testEmail);

      previewEl.innerHTML = `<strong>Subject:</strong> ${escapeHtml(renderedSubject)}\n\n${escapeHtml(renderedBody)}`;
    }

    subjectInput.addEventListener('input', updateLivePreview);
    recipientsInput.addEventListener('input', updateLivePreview);
    bodyArea.addEventListener('input', updateLivePreview);

    // Form Submit (Bulk Dispatch)
    document.getElementById('email-broadcast-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = document.getElementById('modal-submit-btn');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Launching campaign...';

      const lines = recipientsInput.value.split('\n').filter(l => l.trim().length > 0);
      const parsedRecipients = lines.map(line => {
        const p = line.split(',').map(s => s.trim());
        return {
          email: p[0],
          name: p[1] || p[0],
          company: p[2] || ''
        };
      });

      const payload = {
        campaignName: document.getElementById('bc-name').value.trim(),
        subject: subjectInput.value.trim(),
        bodyTemplate: bodyArea.value.trim(),
        recipients: parsedRecipients
      };

      const progressContainer = document.getElementById('bc-progress-container');
      const progressBar = document.getElementById('bc-progress-bar');
      const progressPct = document.getElementById('bc-progress-pct');
      progressContainer.classList.remove('hidden');
      progressBar.style.width = '50%';
      progressPct.textContent = '50%';

      try {
        const res = await fetch('/api/email/broadcasts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        const data = await res.json();
        progressBar.style.width = '100%';
        progressPct.textContent = '100%';

        if (res.ok && data.success) {
          alert(`✓ Campaign Launched! ${data.broadcast.sentCount} of ${data.broadcast.totalCount} emails delivered successfully.`);
          modal.remove();
          window.location.reload();
        } else {
          alert(`Error launching campaign: ${data.error || 'Check mail connection settings.'}`);
        }
      } catch (err) {
        alert(`Failed: ${err.message}`);
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Launch Email Broadcast';
      }
    });
  }

  // -------------------------------------------------------------
  // Feature 5: 5-User Signup Limit Guard
  // -------------------------------------------------------------
  async function initSignupLimitGuard() {
    try {
      const res = await fetch('/api/auth/limit-status');
      if (!res.ok) return;
      const data = await res.json();

      const origFetch = window.fetch;
      window.fetch = function (input, init) {
        const url = typeof input === 'string' ? input : (input && input.url ? input.url : '');
        if (url && (url.includes('/auth/v1/signup') || url.includes('/auth/signup'))) {
          if (!data.allowed) {
            console.warn('[Vio Guard] Signup blocked: 5 user limit reached.');
            return Promise.resolve(new Response(JSON.stringify({
              error: { message: 'Registration limit reached: maximum 5 users allowed.' },
              msg: 'Registration limit reached: maximum 5 users allowed.'
            }), {
              status: 403,
              statusText: 'Forbidden',
              headers: { 'Content-Type': 'application/json' }
            }));
          }
        }
        return origFetch.apply(this, arguments);
      };

      if (!data.allowed) {
        applySignupLimitBanner(data);
      }
    } catch (e) {
      console.warn('[Vio Guard] Could not check signup limit:', e);
    }
  }

  function applySignupLimitBanner(data) {
    const form = document.querySelector('form');
    if (!form || document.getElementById('vio-limit-banner')) return;

    const banner = document.createElement('div');
    banner.id = 'vio-limit-banner';
    banner.className = 'flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm font-medium text-amber-700 dark:text-amber-300 animate-in fade-in-50 mb-4';
    banner.innerHTML = `
      <svg class="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
      <div>
        <strong class="font-semibold">Registration Limit Reached:</strong>
        <span> Maximum ${data.max || 5} users allowed (${data.count || 5}/${data.max || 5} active). New registrations are disabled.</span>
      </div>
    `;
    form.parentNode.insertBefore(banner, form);

    const inputs = form.querySelectorAll('input');
    inputs.forEach(input => { input.disabled = true; });

    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Registration Closed (Limit Reached)';
      submitBtn.classList.add('opacity-50', 'cursor-not-allowed');
    }
  }

  // -------------------------------------------------------------
  // Feature 6: Account Deletion Option on Profile Page
  // -------------------------------------------------------------
  function initAccountDeletionOption() {
    const searchParams = new URLSearchParams(window.location.search);
    const tab = searchParams.get('tab') || 'overview';
    if (tab !== 'profile') return;

    const profileSection = document.querySelector('section form');
    if (!profileSection || document.getElementById('vio-danger-zone')) return;

    const dangerZone = document.createElement('div');
    dangerZone.id = 'vio-danger-zone';
    dangerZone.className = 'mt-10 rounded-2xl border border-red-500/25 bg-red-500/5 p-6 backdrop-blur-sm';
    dangerZone.innerHTML = `
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="space-y-1">
          <h3 class="text-base font-semibold text-red-600 dark:text-red-400 flex items-center gap-2">
            <svg class="h-5 w-5 text-red-600 dark:text-red-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
            </svg>
            Danger Zone: Delete Account
          </h3>
          <p class="text-sm text-muted-foreground">
            Permanently delete your profile and account. This action cannot be undone and will revoke all current sessions.
          </p>
        </div>
        <button id="btn-trigger-delete" type="button" class="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-red-700 active:scale-95 transition-all">
          Delete Account
        </button>
      </div>
    `;

    profileSection.appendChild(dangerZone);

    const triggerBtn = document.getElementById('btn-trigger-delete');
    if (triggerBtn) {
      triggerBtn.addEventListener('click', showDeleteConfirmModal);
    }
  }

  function showDeleteConfirmModal() {
    if (document.getElementById('vio-delete-modal')) return;

    const modal = document.createElement('div');
    modal.id = 'vio-delete-modal';
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in-50';
    modal.innerHTML = `
      <div class="relative w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl transition-all">
        <div class="flex items-center gap-3 text-red-600 dark:text-red-400">
          <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-500/10">
            <svg class="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
            </svg>
          </div>
          <h3 class="text-lg font-bold text-foreground">Delete Account Permanently?</h3>
        </div>

        <p class="mt-3 text-sm text-muted-foreground leading-relaxed">
          Are you sure you want to permanently delete your account? All your personal settings, team memberships, and profile data will be permanently wiped.
        </p>

        <div class="mt-4 rounded-xl border border-border bg-muted/50 p-3">
          <label class="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
            Type <strong class="text-red-600 dark:text-red-400">DELETE</strong> to confirm:
          </label>
          <input id="delete-confirm-input" type="text" placeholder="DELETE" autocomplete="off"
            class="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20"/>
        </div>

        <div id="modal-error" class="hidden mt-3 text-xs font-semibold text-red-600 dark:text-red-400"></div>

        <div class="mt-6 flex items-center justify-end gap-3">
          <button id="btn-cancel-delete" type="button"
            class="rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted transition-colors">
            Cancel
          </button>
          <button id="btn-confirm-delete" type="button" disabled
            class="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all">
            Permanently Delete
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    const input = document.getElementById('delete-confirm-input');
    const confirmBtn = document.getElementById('btn-confirm-delete');
    const cancelBtn = document.getElementById('btn-cancel-delete');
    const errorEl = document.getElementById('modal-error');

    input.addEventListener('input', () => {
      confirmBtn.disabled = input.value.trim() !== 'DELETE';
    });

    cancelBtn.addEventListener('click', () => modal.remove());

    confirmBtn.addEventListener('click', async () => {
      confirmBtn.disabled = true;
      confirmBtn.textContent = 'Deleting account...';
      errorEl.classList.add('hidden');

      try {
        let token = null;
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && (key.startsWith('sb-') || key.includes('supabase.auth.token'))) {
            try {
              const item = JSON.parse(localStorage.getItem(key));
              if (item && item.access_token) {
                token = item.access_token;
                break;
              }
            } catch (e) { }
          }
        }

        const res = await fetch('/api/user/delete-account', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          }
        });

        const result = await res.json();
        if (!res.ok) throw new Error(result.error || 'Failed to delete account');

        localStorage.clear();
        sessionStorage.clear();
        alert('Your account has been deleted successfully.');
        window.location.href = '/login';
      } catch (err) {
        errorEl.textContent = err.message || 'Error deleting account. Please try again.';
        errorEl.classList.remove('hidden');
        confirmBtn.disabled = false;
        confirmBtn.textContent = 'Permanently Delete';
      }
    });
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }


  // Email Chat & Conversations UI Module for Vio CRM
  // Provides WhatsApp-like two-column chat for Email, AI tracking, Takeover controls, and Manual Replying.

  function getEmailChatHtml() {
    return `
    <div id="view-email-chat" class="space-y-4">
      <!-- Search & Filters Header -->
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-border bg-card p-3 shadow-xs">
        <div class="flex items-center gap-2 flex-1 max-w-md">
          <div class="relative flex-1">
            <svg class="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <input id="email-search-input" type="text" placeholder="Search conversations by name, email, or subject..." class="w-full rounded-xl border border-border bg-muted/40 pl-9 pr-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary" />
          </div>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <div class="flex items-center rounded-xl bg-muted/50 p-1 border border-border/60" id="email-chat-filters">
            <button type="button" data-filter="all" class="filter-pill active rounded-lg px-2.5 py-1 text-xs font-semibold bg-card text-foreground shadow-xs">All</button>
            <button type="button" data-filter="ai" class="filter-pill rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground">AI Active</button>
            <button type="button" data-filter="taken" class="filter-pill rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground">Taken Over</button>
            <button type="button" data-filter="unread" class="filter-pill rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground">Unread</button>
          </div>
          <button id="btn-simulate-inbound" type="button" class="inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary/20 transition-all">
            <svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 5v14M5 12h14"/></svg>
            Simulate Inbound Email
          </button>
          <button id="btn-refresh-email-chat" type="button" class="inline-flex items-center justify-center size-8 rounded-xl border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted" title="Refresh">
            <svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 21h5v-5"/></svg>
          </button>
        </div>
      </div>

      <!-- Main Two-Column Layout (WhatsApp-Style Side-by-Side) -->
      <div class="rounded-2xl border border-border bg-card overflow-hidden shadow-xs" style="display: flex !important; flex-direction: row !important; align-items: stretch !important; width: 100% !important; min-height: 650px !important;">
        <!-- Left: Conversation List -->
        <div class="border-r border-border bg-card/60" style="display: flex !important; flex-direction: column !important; width: 340px !important; min-width: 320px !important; max-width: 360px !important; flex-shrink: 0 !important;">
          <div class="p-3 border-b border-border/80 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <span>Conversations</span>
            <span id="email-conv-counter" class="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">0</span>
          </div>
          <div id="email-conversations-list" class="flex-1 overflow-y-auto divide-y divide-border/60 max-h-[580px]">
            <div class="p-8 text-center text-xs text-muted-foreground">Loading email conversations...</div>
          </div>
        </div>

        <!-- Right: Active Thread Chat View -->
        <div id="email-active-thread-container" class="bg-card" style="display: flex !important; flex-direction: column !important; flex: 1 1 0% !important; min-width: 0 !important; min-height: 650px !important;">
          <div class="flex-1 flex flex-col items-center justify-center p-12 text-center text-muted-foreground">
            <div class="size-14 rounded-2xl bg-muted/60 flex items-center justify-center mb-3 text-muted-foreground/80">
              <svg class="size-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
            </div>
            <h4 class="text-base font-semibold text-foreground">Select an Email Conversation</h4>
            <p class="text-xs text-muted-foreground mt-1 max-w-sm">
              Click any customer on the left to view the complete thread, review AI auto-replies, view communication summaries, or take over to reply manually.
            </p>
          </div>
        </div>
      </div>
    </div>
  `;
  }


  // Email Chat and Conversation Management Logic

  let emailConversations = [];
  let activeEmailConvId = null;
  let emailChatFilter = 'all';
  let emailSearchQuery = '';

  async function loadEmailConversations(autoSelectFirst = true) {
    try {
      const res = await fetch('/api/email/conversations');
      const data = await res.json();
      emailConversations = data.conversations || [];
      renderEmailConversationsList();

      if (autoSelectFirst && emailConversations.length > 0 && !activeEmailConvId) {
        selectEmailConversation(emailConversations[0].id);
      } else if (activeEmailConvId) {
        const active = emailConversations.find(c => c.id === activeEmailConvId);
        if (active) renderEmailThread(active);
      }
    } catch (err) {
      console.error('[EmailChat] Failed to load email conversations:', err);
    }
  }

  function renderEmailConversationsList() {
    const container = document.getElementById('email-conversations-list');
    const counter = document.getElementById('email-conv-counter');
    if (!container) return;

    let filtered = emailConversations.filter(c => {
      // Filter by tab
      if (emailChatFilter === 'ai' && c.aiAutoReplyDisabled) return false;
      if (emailChatFilter === 'taken' && !c.aiAutoReplyDisabled) return false;
      if (emailChatFilter === 'unread' && !c.unread) return false;

      // Filter by search
      if (emailSearchQuery) {
        const q = emailSearchQuery.toLowerCase();
        const name = (c.contact?.name || '').toLowerCase();
        const email = (c.contact?.email || '').toLowerCase();
        const subj = (c.subject || '').toLowerCase();
        return name.includes(q) || email.includes(q) || subj.includes(q);
      }
      return true;
    });

    if (counter) counter.textContent = filtered.length;

    if (filtered.length === 0) {
      container.innerHTML = `
      <div class="p-8 text-center text-xs text-muted-foreground">
        <div class="mx-auto size-10 rounded-xl bg-muted/60 flex items-center justify-center mb-2 text-muted-foreground/70">
          <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
        </div>
        <p class="font-medium text-foreground">No email conversations yet</p>
        <p class="mt-1 text-[11px] text-muted-foreground">Inbound emails received via webhook or test simulations will appear here in real time.</p>
      </div>
    `;
      return;
    }

    container.innerHTML = filtered.map(c => {
      const isSelected = c.id === activeEmailConvId;
      const lastMsg = c.messages?.[c.messages.length - 1];
      const lastSnippet = (lastMsg?.body || 'No messages yet').slice(0, 65) + '...';
      const timeStr = formatRelativeTime(c.lastMessageAt || c.createdAt);
      const initials = c.contact?.avatar || (c.contact?.name || 'C').slice(0, 2).toUpperCase();
      const isTakenOver = !!c.aiAutoReplyDisabled;

      return `
      <div class="conv-card cursor-pointer p-3.5 transition-colors ${isSelected ? 'bg-primary/10 border-l-2 border-l-primary' : 'hover:bg-muted/50'}" data-id="${c.id}">
        <div class="flex items-start gap-3">
          <div class="size-9 rounded-full bg-primary/15 text-primary flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
            ${initials}
          </div>
          <div class="flex-1 min-w-0">
            <div class="flex items-center justify-between gap-1 mb-0.5">
              <span class="text-xs font-semibold text-foreground truncate">${escapeHtml(c.contact?.name || 'Customer')}</span>
              <span class="text-[10px] text-muted-foreground shrink-0">${timeStr}</span>
            </div>
            <div class="text-[11px] font-medium text-foreground/90 truncate mb-1">${escapeHtml(c.subject || '(No subject)')}</div>
            <p class="text-[11px] text-muted-foreground line-clamp-1 mb-2">${escapeHtml(lastSnippet)}</p>
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5">
                ${isTakenOver
          ? `<span class="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-amber-600 dark:text-amber-400 border border-amber-500/20">
                      <span class="size-1.5 rounded-full bg-amber-500"></span> Taken Over
                     </span>`
          : `<span class="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                      <span class="size-1.5 rounded-full bg-emerald-500 animate-pulse"></span> AI Active
                     </span>`
        }
                <span class="text-[10px] text-muted-foreground">${c.messages?.length || 0} msgs</span>
              </div>
              ${c.unread ? '<span class="size-2 rounded-full bg-primary shrink-0" title="Unread message"></span>' : ''}
            </div>
          </div>
        </div>
      </div>
    `;
    }).join('');

    container.querySelectorAll('.conv-card').forEach(el => {
      el.addEventListener('click', () => {
        selectEmailConversation(el.dataset.id);
      });
    });
  }

  function selectEmailConversation(id) {
    activeEmailConvId = id;
    const conv = emailConversations.find(c => c.id === id);
    if (!conv) return;

    conv.unread = false;
    renderEmailConversationsList();
    renderEmailThread(conv);
  }

  function renderEmailThread(conv) {
    const container = document.getElementById('email-active-thread-container');
    if (!container) return;

    const isTakenOver = !!conv.aiAutoReplyDisabled;
    const summary = conv.summary || {};

    container.innerHTML = `
    <!-- Thread Header & Takeover Controls -->
    <div class="p-4 border-b border-border bg-card flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-2xs">
      <div class="flex items-center gap-3">
        <div class="size-10 rounded-full bg-primary/15 text-primary flex items-center justify-center font-bold text-sm">
          ${conv.contact?.avatar || 'C'}
        </div>
        <div>
          <div class="flex items-center gap-2">
            <h3 class="text-sm font-bold text-foreground">${escapeHtml(conv.contact?.name || 'Customer')}</h3>
            <span class="text-xs text-muted-foreground font-mono">&lt;${escapeHtml(conv.contact?.email)}&gt;</span>
          </div>
          <div class="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
            <span class="font-medium text-foreground/80">${escapeHtml(conv.subject)}</span>
            ${conv.contact?.company ? `<span>•</span><span>${escapeHtml(conv.contact.company)}</span>` : ''}
          </div>
        </div>
      </div>

      <!-- Live Takeover Control Center -->
      <div class="flex items-center gap-2 self-start sm:self-auto">
        ${isTakenOver ? `
          <div class="flex items-center gap-2 rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-1.5">
            <span class="size-2 rounded-full bg-amber-500"></span>
            <div class="text-left">
              <div class="text-[11px] font-bold text-amber-600 dark:text-amber-400 leading-tight">AI Paused (Human In Control)</div>
              <div class="text-[9px] text-muted-foreground">Assigned: ${escapeHtml(conv.assignedAgent || 'Human Agent')}</div>
            </div>
            <button id="btn-handback-ai" type="button" class="ml-2 inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs transition-all active:scale-95">
              <svg class="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m5 12 5 5L20 7"/></svg>
              Hand back to AI
            </button>
          </div>
        ` : `
          <div class="flex items-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5">
            <span class="size-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <div class="text-left">
              <div class="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 leading-tight">AI Auto-Reply: Active</div>
              <div class="text-[9px] text-muted-foreground">Bot handles incoming replies</div>
            </div>
            <button id="btn-takeover-ai" type="button" class="ml-2 inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs transition-all active:scale-95">
              <svg class="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/></svg>
              Take Over
            </button>
          </div>
        `}
      </div>
    </div>

    <!-- AI Intelligence & Summary Bar -->
    <div class="border-b border-border/80 bg-muted/20 px-4 py-2.5 text-xs flex flex-col gap-2">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <span class="inline-flex items-center gap-1 rounded-md bg-purple-500/10 border border-purple-500/20 px-2 py-0.5 font-bold text-purple-600 dark:text-purple-400 text-[10px]">
            <svg class="size-3 text-purple-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z"/></svg>
            AI Summary
          </span>
          <span class="text-muted-foreground truncate max-w-xl font-medium">${escapeHtml(summary.summary || 'Customer email thread active.')}</span>
        </div>
        <div class="flex items-center gap-2">
          ${summary.intent ? `<span class="rounded-md bg-card px-2 py-0.5 text-[10px] font-semibold text-foreground border border-border">${escapeHtml(summary.intent)}</span>` : ''}
          ${summary.sentiment ? `<span class="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">${escapeHtml(summary.sentiment)}</span>` : ''}
        </div>
      </div>
      ${summary.actionItems && summary.actionItems.length > 0 ? `
        <div class="flex items-center gap-3 text-[11px] text-muted-foreground flex-wrap pt-1 border-t border-border/40">
          <span class="font-bold text-foreground">Next Actions:</span>
          ${summary.actionItems.map(a => `<span class="inline-flex items-center gap-1">✓ ${escapeHtml(a)}</span>`).join(' • ')}
        </div>
      ` : ''}
    </div>

    <!-- Message Bubble Stream -->
    <div id="email-messages-scroll" class="flex-1 overflow-y-auto p-4 space-y-4 max-h-[380px] bg-muted/10">
      ${(conv.messages || []).map(m => {
      const isCustomer = m.sender_type === 'customer';
      const isAi = m.sender_type === 'ai';
      const isAgent = m.sender_type === 'agent';
      const time = formatFullTime(m.sentAt);

      if (isCustomer) {
        return `
            <div class="flex flex-col items-start max-w-2xl">
              <div class="flex items-center gap-2 mb-1 pl-1">
                <span class="text-xs font-bold text-foreground">${escapeHtml(m.from || conv.contact?.name)}</span>
                <span class="text-[10px] text-muted-foreground">${time}</span>
              </div>
              <div class="rounded-2xl rounded-tl-sm border border-border bg-card p-3.5 text-xs text-foreground leading-relaxed shadow-xs whitespace-pre-line">
                ${escapeHtml(m.body)}
              </div>
            </div>
          `;
      }

      if (isAi) {
        return `
            <div class="flex flex-col items-end max-w-2xl ml-auto">
              <div class="flex items-center gap-2 mb-1 pr-1">
                <span class="inline-flex items-center gap-1 text-[10px] font-bold rounded-md bg-purple-500/15 text-purple-600 dark:text-purple-400 px-1.5 py-0.5">
                  🤖 Vio AI Auto-Reply
                </span>
                <span class="text-[10px] text-muted-foreground">${time}</span>
              </div>
              <div class="rounded-2xl rounded-tr-sm border border-purple-500/30 bg-purple-500/5 p-3.5 text-xs text-foreground leading-relaxed shadow-xs whitespace-pre-line">
                ${escapeHtml(m.body)}
              </div>
            </div>
          `;
      }

      // Agent Reply
      return `
          <div class="flex flex-col items-end max-w-2xl ml-auto">
            <div class="flex items-center gap-2 mb-1 pr-1">
              <span class="inline-flex items-center gap-1 text-[10px] font-bold rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 px-1.5 py-0.5">
                👤 Human Agent Reply (${escapeHtml(m.from?.split('<')[0] || 'Support')})
              </span>
              <span class="text-[10px] text-muted-foreground">${time}</span>
            </div>
            <div class="rounded-2xl rounded-tr-sm border border-emerald-500/30 bg-emerald-500/5 p-3.5 text-xs text-foreground leading-relaxed shadow-xs whitespace-pre-line">
              ${escapeHtml(m.body)}
            </div>
          </div>
        `;
    }).join('')}
    </div>

    <!-- Agent Reply Composer -->
    <div class="p-3.5 border-t border-border bg-card">
      <div class="flex items-center justify-between mb-2">
        <span class="text-xs font-semibold text-foreground flex items-center gap-1.5">
          <svg class="size-3.5 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>
          Direct Reply to ${escapeHtml(conv.contact?.email)}
        </span>
        <button id="btn-generate-ai-draft" type="button" class="inline-flex items-center gap-1.5 rounded-lg border border-purple-500/30 bg-purple-500/10 hover:bg-purple-500/20 px-2.5 py-1 text-xs font-bold text-purple-600 dark:text-purple-400 transition-all">
          <svg class="size-3.5 text-purple-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z"/></svg>
          Generate AI Draft
        </button>
      </div>
      <div class="relative">
        <textarea id="agent-reply-input" rows="3" placeholder="Write your email reply to the customer... (or click Generate AI Draft)" class="w-full rounded-xl border border-border bg-muted/30 p-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"></textarea>
      </div>
      <div class="mt-2.5 flex items-center justify-between">
        <span class="text-[11px] text-muted-foreground">Sending will automatically take over this conversation so AI pauses.</span>
        <div class="flex items-center gap-2">
          <button id="btn-clear-draft" type="button" class="rounded-xl px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted">Clear</button>
          <button id="btn-send-agent-reply" type="button" class="inline-flex items-center gap-1.5 rounded-xl bg-primary hover:bg-primary/90 px-4 py-2 text-xs font-bold text-primary-foreground shadow-sm transition-all active:scale-95">
            <svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>
            Send Email Reply
          </button>
        </div>
      </div>
    </div>
  `;

    // Scroll to bottom
    const scrollEl = document.getElementById('email-messages-scroll');
    if (scrollEl) scrollEl.scrollTop = scrollEl.scrollHeight;

    // Takeover handler
    document.getElementById('btn-takeover-ai')?.addEventListener('click', async () => {
      try {
        const res = await fetch(`/api/email/conversations/${conv.id}/takeover`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ paused: true, agentName: 'Support Agent' })
        });
        const data = await res.json();
        if (data.success && data.conversation) {
          const idx = emailConversations.findIndex(c => c.id === conv.id);
          if (idx !== -1) emailConversations[idx] = data.conversation;
          renderEmailConversationsList();
          renderEmailThread(data.conversation);
          showToast('You took over this conversation. AI auto-reply is now paused for this customer.', 'success');
        }
      } catch (e) {
        alert('Failed to take over: ' + e.message);
      }
    });

    // Handback handler
    document.getElementById('btn-handback-ai')?.addEventListener('click', async () => {
      try {
        const res = await fetch(`/api/email/conversations/${conv.id}/takeover`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ paused: false })
        });
        const data = await res.json();
        if (data.success && data.conversation) {
          const idx = emailConversations.findIndex(c => c.id === conv.id);
          if (idx !== -1) emailConversations[idx] = data.conversation;
          renderEmailConversationsList();
          renderEmailThread(data.conversation);
          showToast('Handed back to AI. Automated replies resumed.', 'info');
        }
      } catch (e) {
        alert('Failed to hand back to AI: ' + e.message);
      }
    });

    // AI Draft generator
    document.getElementById('btn-generate-ai-draft')?.addEventListener('click', async () => {
      const btn = document.getElementById('btn-generate-ai-draft');
      btn.disabled = true;
      btn.textContent = 'Generating AI draft...';
      try {
        const res = await fetch(`/api/email/conversations/${conv.id}/draft`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({})
        });
        const data = await res.json();
        if (data.draft) {
          document.getElementById('agent-reply-input').value = data.draft;
          showToast('AI draft generated based on conversation history!', 'success');
        }
      } catch (e) {
        alert('Error drafting: ' + e.message);
      } finally {
        btn.disabled = false;
        btn.innerHTML = `<svg class="size-3.5 text-purple-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z"/></svg> Generate AI Draft`;
      }
    });

    document.getElementById('btn-clear-draft')?.addEventListener('click', () => {
      document.getElementById('agent-reply-input').value = '';
    });

    // Send manual agent reply
    document.getElementById('btn-send-agent-reply')?.addEventListener('click', async () => {
      const text = document.getElementById('agent-reply-input').value.trim();
      if (!text) {
        alert('Please type a reply message before sending.');
        return;
      }

      const btn = document.getElementById('btn-send-agent-reply');
      btn.disabled = true;
      btn.textContent = 'Sending...';

      try {
        const res = await fetch(`/api/email/conversations/${conv.id}/reply`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, agentName: 'Support Agent' })
        });
        const data = await res.json();
        if (data.success && data.conversation) {
          const idx = emailConversations.findIndex(c => c.id === conv.id);
          if (idx !== -1) emailConversations[idx] = data.conversation;
          renderEmailConversationsList();
          renderEmailThread(data.conversation);
          showToast(`Email reply sent to \${conv.contact?.email}!`, 'success');
        } else {
          alert(data.error || 'Failed to send reply');
        }
      } catch (e) {
        alert('Send error: ' + e.message);
      } finally {
        btn.disabled = false;
        btn.innerHTML = `<svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg> Send Email Reply`;
      }
    });
  }

  function openSimulateInboundModal() {
    document.getElementById('simulate-email-modal')?.remove();

    const modal = document.createElement('div');
    modal.id = 'simulate-email-modal';
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in-50';
    modal.innerHTML = `
    <div class="relative w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl space-y-4">
      <div class="flex items-center justify-between border-b border-border pb-3">
        <h3 class="text-base font-bold text-foreground flex items-center gap-2">
          <svg class="size-4 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
          Simulate Incoming Customer Email
        </h3>
        <button id="btn-close-sim-modal" type="button" class="size-7 rounded-lg text-muted-foreground hover:bg-muted flex items-center justify-center">✕</button>
      </div>

      <form id="sim-email-form" class="space-y-3.5">
        <div>
          <label class="block text-xs font-semibold text-foreground mb-1">Customer Email Address</label>
          <input id="sim-from-email" type="email" required value="marcus.vance@innovatecorp.com" class="w-full rounded-xl border border-border bg-muted/40 p-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-foreground mb-1">Customer Full Name</label>
          <input id="sim-from-name" type="text" required value="Marcus Vance" class="w-full rounded-xl border border-border bg-muted/40 p-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-foreground mb-1">Email Subject Line</label>
          <input id="sim-subject" type="text" required value="Need quotation for 30 WhatsApp & Email seats" class="w-full rounded-xl border border-border bg-muted/40 p-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-foreground mb-1">Email Message Body</label>
          <textarea id="sim-body" rows="4" required class="w-full rounded-xl border border-border bg-muted/40 p-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary">Hello Vio Team,

Our company InnovateCorp is evaluating CRM platforms. We need to deploy 30 customer service agents across WhatsApp and Email.

Can you provide pricing tiers and confirm whether AI auto-replies can be overtaken by our live agents during business hours?

Thanks,
Marcus Vance</textarea>
        </div>

        <div class="pt-2 flex items-center justify-end gap-2">
          <button id="btn-cancel-sim" type="button" class="rounded-xl px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted">Cancel</button>
          <button id="btn-submit-sim" type="submit" class="inline-flex items-center gap-1.5 rounded-xl bg-primary hover:bg-primary/95 px-4 py-2 text-xs font-bold text-primary-foreground shadow-sm">
            Receive Email & Run AI
          </button>
        </div>
      </form>
    </div>
  `;

    document.body.appendChild(modal);

    document.getElementById('btn-close-sim-modal')?.addEventListener('click', () => modal.remove());
    document.getElementById('btn-cancel-sim')?.addEventListener('click', () => modal.remove());

    document.getElementById('sim-email-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-submit-sim');
      btn.disabled = true;
      btn.textContent = 'Processing & running AI...';

      const payload = {
        from: document.getElementById('sim-from-email').value.trim(),
        name: document.getElementById('sim-from-name').value.trim(),
        subject: document.getElementById('sim-subject').value.trim(),
        body: document.getElementById('sim-body').value.trim()
      };

      try {
        const res = await fetch('/api/email/conversations/simulate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        modal.remove();

        if (data.status === 'success' && data.conversation) {
          showToast('Inbound email received! AI auto-reply and summary processed.', 'success');
          activeEmailConvId = data.conversation.id;
          await loadEmailConversations(false);
          renderEmailThread(data.conversation);
        } else {
          alert(data.error || 'Failed to simulate email');
        }
      } catch (err) {
        alert('Error simulating: ' + err.message);
      }
    });
  }

  function showToast(msg, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold shadow-lg animate-in slide-in-from-bottom-5 duration-200 ${type === 'success' ? 'bg-emerald-600 text-white border-emerald-500' : 'bg-card text-foreground border-border'
      }`;
    toast.innerHTML = `<span>✓</span><span>${escapeHtml(msg)}</span>`;
    document.body.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  function formatRelativeTime(isoStr) {
    if (!isoStr) return '';
    const diff = Date.now() - new Date(isoStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  }

  function formatFullTime(isoStr) {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ', ' + d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }


  function initEmailChatEvents() {
    // Search input
    document.getElementById('email-search-input')?.addEventListener('input', (e) => {
      emailSearchQuery = e.target.value.trim();
      renderEmailConversationsList();
    });

    // Filter pills
    document.getElementById('email-chat-filters')?.querySelectorAll('.filter-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById('email-chat-filters')?.querySelectorAll('.filter-pill').forEach(b => {
          b.className = 'filter-pill rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground';
        });
        btn.className = 'filter-pill active rounded-lg px-2.5 py-1 text-xs font-semibold bg-card text-foreground shadow-xs';
        emailChatFilter = btn.dataset.filter;
        renderEmailConversationsList();
      });
    });

    // Refresh button
    document.getElementById('btn-refresh-email-chat')?.addEventListener('click', () => {
      loadEmailConversations(false);
      showToast('Conversations refreshed', 'info');
    });

    // Simulate Inbound Email Modal
    document.getElementById('btn-simulate-inbound')?.addEventListener('click', openSimulateInboundModal);
  }

  // Feature 5: Settings "Meta App Secret" Card under WhatsApp Connection
  let waSecretObserverAttached = false;

  function initSettingsWhatsAppAppSecret() {
    if (!waSecretObserverAttached && document.body) {
      waSecretObserverAttached = true;
      const obs = new MutationObserver(() => {
        if (window.location.pathname.startsWith('/settings')) {
          renderWhatsAppAppSecretCard();
        }
      });
      obs.observe(document.body, { childList: true, subtree: true });
    }
    renderWhatsAppAppSecretCard();
  }

  function renderWhatsAppAppSecretCard() {
    const currentTab = new URLSearchParams(window.location.search).get('tab');
    const existing = document.getElementById('vio-whatsapp-app-secret-card');

    if (currentTab === 'email') {
      if (existing) existing.remove();
      return;
    }

    // Find the Webhook Configuration card by looking for the read-only webhook URL input
    const webhookInput = Array.from(document.querySelectorAll('input[readonly]')).find(
      (inp) => typeof inp.value === 'string' && inp.value.includes('/api/whatsapp/webhook')
    );
    if (!webhookInput) {
      if (existing && currentTab && currentTab !== 'whatsapp') existing.remove();
      return;
    }

    // Find the parent card of the webhook input
    const webhookCard = webhookInput.closest('.rounded-xl, .rounded-lg, [class*="card"]') || webhookInput.parentElement?.parentElement?.parentElement;
    if (!webhookCard || !webhookCard.parentElement) return;
    if (document.getElementById('vio-whatsapp-app-secret-card')) return;

    const card = document.createElement('div');
    card.id = 'vio-whatsapp-app-secret-card';
    card.className = 'rounded-xl border border-border bg-card text-card-foreground shadow-xs p-6 space-y-4 mt-6';
    card.innerHTML = `
      <div class="space-y-1.5">
        <h3 class="text-base font-semibold text-foreground">Meta app secret</h3>
        <p class="text-sm text-muted-foreground">
          Meta signs every webhook delivery with your app&apos;s secret (<code>x-hub-signature-256</code>).
          Find it in your Meta app under <strong>App settings → Basic → App secret</strong> (click Show). It is 32 hex characters, not the access token.
        </p>
      </div>
      <div id="vio-wa-secret-status" class="text-sm text-muted-foreground flex items-center gap-2">
        <span>Checking status…</span>
      </div>
      <div id="vio-wa-secret-error" class="hidden rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive space-y-2"></div>
      <div class="space-y-2">
        <label for="vio-wa-app-secret-input" class="text-xs font-medium text-muted-foreground">App secret (32 hex characters)</label>
        <div class="flex gap-2">
          <input
            id="vio-wa-app-secret-input"
            type="password"
            autocomplete="off"
            placeholder="Paste 32-character Meta app secret"
            class="flex h-9 w-full rounded-md border border-border bg-muted px-3 py-1 text-sm font-mono text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
          <button
            id="vio-wa-secret-toggle"
            type="button"
            class="inline-flex h-9 items-center justify-center rounded-md border border-border bg-background px-3 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          >Show</button>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button
          id="vio-wa-secret-save"
          type="button"
          class="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >Save app secret</button>
        <button
          id="vio-wa-secret-remove"
          type="button"
          class="hidden inline-flex h-9 items-center justify-center rounded-md border border-destructive/40 px-4 text-sm font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50"
        >Remove</button>
      </div>
    `;

    webhookCard.parentElement.insertBefore(card, webhookCard.nextSibling);

    const statusEl = document.getElementById('vio-wa-secret-status');
    const errorEl = document.getElementById('vio-wa-secret-error');
    const inputEl = document.getElementById('vio-wa-app-secret-input');
    const toggleBtn = document.getElementById('vio-wa-secret-toggle');
    const saveBtn = document.getElementById('vio-wa-secret-save');
    const removeBtn = document.getElementById('vio-wa-secret-remove');

    toggleBtn?.addEventListener('click', () => {
      if (!inputEl) return;
      const isPwd = inputEl.type === 'password';
      inputEl.type = isPwd ? 'text' : 'password';
      toggleBtn.textContent = isPwd ? 'Hide' : 'Show';
    });

    async function loadStatus() {
      try {
        const res = await fetch('/api/whatsapp/config/app-secret', { cache: 'no-store' });
        if (!res.ok) {
          if (statusEl) statusEl.innerHTML = '<span class="text-xs text-muted-foreground">Only workspace admins can manage the Meta app secret.</span>';
          return;
        }
        const st = await res.json();
        const hasSecret = st.saved || st.server_secret;
        let msg = '';
        if (st.migration_required) {
          msg = '<span class="text-amber-600 dark:text-amber-400">SQL migration pending: add <code>app_secret</code> column to <code>whatsapp_config</code> in Supabase to save in-app.</span>';
        } else if (st.saved) {
          msg = '<span class="text-emerald-600 dark:text-emerald-400 font-medium">✓ Saved and active. Webhook signatures are verified.</span>';
        } else if (st.server_secret) {
          msg = '<span class="text-emerald-600 dark:text-emerald-400 font-medium">✓ Set via server environment (META_APP_SECRET). You can also save it here.</span>';
        } else {
          msg = '<span class="text-muted-foreground">Not set yet. Once saved, incoming Meta webhooks will be HMAC-SHA256 verified.</span>';
        }

        if (st.rejected_at && (!st.accepted_at || new Date(st.rejected_at) > new Date(st.accepted_at))) {
          msg += `<div class="text-xs text-destructive mt-1">Last webhook rejected (${formatRelativeTime(st.rejected_at)}): ${st.rejected_reason || 'Signature mismatch'}</div>`;
        } else if (st.accepted_at) {
          msg += `<div class="text-xs text-muted-foreground mt-1">Last signed webhook accepted: ${formatRelativeTime(st.accepted_at)}</div>`;
        }

        if (statusEl) statusEl.innerHTML = `<div>${msg}</div>`;
        if (removeBtn) {
          if (st.saved) removeBtn.classList.remove('hidden');
          else removeBtn.classList.add('hidden');
        }
      } catch {
        if (statusEl) statusEl.textContent = 'Could not load app secret status.';
      }
    }

    async function saveSecret(skipCheck) {
      if (!inputEl || !saveBtn || !errorEl) return;
      const val = inputEl.value.trim();
      errorEl.classList.add('hidden');
      errorEl.innerHTML = '';

      if (!/^[0-9a-f]{32}$/i.test(val)) {
        errorEl.textContent = "That isn't an app secret — it must be 32 hexadecimal characters from Meta App settings → Basic.";
        errorEl.classList.remove('hidden');
        return;
      }

      saveBtn.disabled = true;
      saveBtn.textContent = 'Checking & saving…';
      try {
        const res = await fetch('/api/whatsapp/config/app-secret', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ app_secret: val, skip_check: !!skipCheck }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          errorEl.innerHTML = `<div>${data.error || 'Could not save app secret.'}</div>`;
          if (data.mismatch) {
            const forceBtn = document.createElement('button');
            forceBtn.type = 'button';
            forceBtn.className = 'underline font-medium hover:opacity-80';
            forceBtn.textContent = 'Save anyway (skip Meta check)';
            forceBtn.addEventListener('click', () => saveSecret(true));
            errorEl.appendChild(forceBtn);
          }
          errorEl.classList.remove('hidden');
          return;
        }
        inputEl.value = '';
        showToast(data.checked === 'ok' ? 'Meta app secret verified and saved!' : 'Meta app secret saved!', 'success');
        await loadStatus();
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save app secret';
      }
    }

    saveBtn?.addEventListener('click', () => saveSecret(false));

    removeBtn?.addEventListener('click', async () => {
      if (!window.confirm('Remove the saved Meta app secret?')) return;
      removeBtn.disabled = true;
      try {
        const res = await fetch('/api/whatsapp/config/app-secret', { method: 'DELETE' });
        if (res.ok) {
          showToast('Saved Meta app secret removed.', 'info');
          await loadStatus();
        } else {
          showToast('Could not remove app secret.', 'error');
        }
      } finally {
        removeBtn.disabled = false;
      }
    });

    loadStatus();
  }

})();
