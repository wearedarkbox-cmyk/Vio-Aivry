(function () {
  'use strict';

  // 1. Enforce 5-User Limit on /signup
  if (window.location.pathname === '/signup' || window.location.pathname.startsWith('/signup/')) {
    initSignupLimitGuard();
  }

  // 2. Account Deletion on /settings (Profile tab)
  if (window.location.pathname === '/settings' || window.location.pathname.startsWith('/settings/')) {
    initAccountDeletionOption();
  }

  // Also support SPA route transitions
  window.addEventListener('popstate', function () {
    if (window.location.pathname.startsWith('/signup')) {
      initSignupLimitGuard();
    }
    if (window.location.pathname.startsWith('/settings')) {
      initAccountDeletionOption();
    }
  });

  // -------------------------------------------------------------
  // Feature: 5-User Signup Limit Guard
  // -------------------------------------------------------------
  async function initSignupLimitGuard() {
    try {
      const res = await fetch('/api/auth/limit-status');
      if (!res.ok) return;
      const data = await res.json();

      // Wrap fetch to block any direct Supabase signup if limit reached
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
    const observer = new MutationObserver(() => {
      const form = document.querySelector('form');
      if (!form) return;

      if (!document.getElementById('vio-limit-banner')) {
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
      }

      // Disable inputs and submit button
      const inputs = form.querySelectorAll('input');
      inputs.forEach(input => {
        input.disabled = true;
      });

      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Registration Closed (Limit Reached)';
        submitBtn.classList.add('opacity-50', 'cursor-not-allowed');
      }

      // Prevent form submit
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        e.stopImmediatePropagation();
        alert('Registration limit reached: maximum 5 users allowed.');
        return false;
      }, true);
    });

    observer.observe(document.body, { childList: true, subtree: true });
  }

  // -------------------------------------------------------------
  // Feature: Account Deletion Option on Profile Page
  // -------------------------------------------------------------
  function initAccountDeletionOption() {
    const observer = new MutationObserver(() => {
      // Look for the profile section container
      const searchParams = new URLSearchParams(window.location.search);
      const tab = searchParams.get('tab') || 'overview';
      if (tab !== 'profile') return;

      const profileSection = document.querySelector('section form');
      if (!profileSection) return;

      if (document.getElementById('vio-danger-zone')) return;

      // Create Danger Zone Card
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

      // Handle Delete Click
      const triggerBtn = document.getElementById('btn-trigger-delete');
      if (triggerBtn) {
        triggerBtn.addEventListener('click', showDeleteConfirmModal);
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });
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

    cancelBtn.addEventListener('click', () => {
      modal.remove();
    });

    confirmBtn.addEventListener('click', async () => {
      confirmBtn.disabled = true;
      confirmBtn.textContent = 'Deleting account...';
      errorEl.classList.add('hidden');

      try {
        // Retrieve Supabase token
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
            } catch (e) {}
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
        if (!res.ok) {
          throw new Error(result.error || 'Failed to delete account');
        }

        // Successfully deleted: clear all storage and sign out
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
})();
