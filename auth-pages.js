function getAuthCallbackHtml(supabaseUrl, supabaseAnonKey) {
  return `<!DOCTYPE html>
<html lang="en" data-theme="emerald" data-mode="light" class="h-full antialiased">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>Verifying Reset Link — Vio WhatsApp CRM</title>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml"/>
  <link rel="stylesheet" href="/_next/static/chunks/0ufwdnnr9y1d-.css"/>
  <link rel="stylesheet" href="/_next/static/chunks/0n-5_zrwsfidy.css"/>
  <script>
    (function(){
      try {
        var d = document.documentElement;
        var THEME_KEY = "wacrm.theme";
        var savedTheme = localStorage.getItem(THEME_KEY);
        d.dataset.theme = savedTheme || "emerald";
        var MODE_KEY = "wacrm.mode.v2";
        var savedMode = localStorage.getItem(MODE_KEY);
        var targetMode = savedMode || "light";
        d.dataset.mode = targetMode;
        if (targetMode === 'dark') d.classList.add('dark');
        else d.classList.remove('dark');
      } catch(e) {}
    })();
  </script>
  <script src="/supabase.js"></script>
</head>
<body class="min-h-full bg-background text-foreground font-sans">
  <div class="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-12">
    <div class="pointer-events-none absolute -top-40 left-1/2 h-[500px] w-[600px] -translate-x-1/2 rounded-full bg-gradient-to-tr from-primary/15 via-primary/5 to-transparent blur-3xl"></div>
    <div class="pointer-events-none absolute -bottom-40 right-10 h-[400px] w-[500px] rounded-full bg-gradient-to-tl from-emerald-500/10 via-primary/5 to-transparent blur-3xl"></div>
    
    <div class="relative w-full max-w-md">
      <div class="rounded-3xl border border-border/80 bg-card/90 p-8 shadow-xl backdrop-blur-xl text-center sm:p-10">
        <div class="mb-5 flex items-center justify-center">
          <img src="/logo.png" alt="Vio" class="h-10 w-auto max-w-[150px] object-contain"/>
        </div>
        
        <div id="loading-state">
          <div class="inline-block h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mb-4"></div>
          <h2 class="text-xl font-bold text-foreground">Verifying secure link...</h2>
          <p class="mt-2 text-sm text-muted-foreground">Please wait while we authenticate your reset request.</p>
        </div>

        <div id="error-state" class="hidden">
          <div class="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-500/10 text-red-500">
            <svg class="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
          </div>
          <h2 class="text-xl font-bold text-foreground">Link Expired or Invalid</h2>
          <p id="error-message" class="mt-2 text-sm text-muted-foreground">The password reset link is invalid or has expired.</p>
          <div class="mt-6 flex flex-col gap-2">
            <a href="/forgot-password" class="inline-flex h-11 w-full items-center justify-center rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/95 transition-all">Request New Reset Link</a>
            <a href="/login" class="inline-flex h-11 w-full items-center justify-center rounded-xl border border-border text-sm font-medium text-muted-foreground hover:bg-muted transition-all">Back to Sign In</a>
          </div>
        </div>
      </div>
    </div>
  </div>

  <script>
    (async function() {
      const urlParams = new URLSearchParams(window.location.search);
      const code = urlParams.get('code');
      const next = urlParams.get('next') || '/reset-password';
      const hash = window.location.hash;

      const supabaseUrl = ${JSON.stringify(supabaseUrl)};
      const supabaseAnonKey = ${JSON.stringify(supabaseAnonKey)};
      
      try {
        const supabase = window.supabase.createClient(supabaseUrl, supabaseAnonKey);

        if (code) {
          const { data, error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            console.warn('exchangeCodeForSession error:', error.message);
            // If already exchanged or session exists, check session
            const { data: sessionData } = await supabase.auth.getSession();
            if (sessionData && sessionData.session) {
              window.location.href = next;
              return;
            }
            showError(error.message);
            return;
          }
          // Success! Redirect to reset-password
          window.location.href = next;
        } else if (hash && hash.includes('access_token')) {
          // Token in hash fragment (implicit flow)
          window.location.href = next + hash;
        } else {
          // Check if session already active
          const { data } = await supabase.auth.getSession();
          if (data && data.session) {
            window.location.href = next;
          } else {
            showError('No verification code or session found in link.');
          }
        }
      } catch (err) {
        showError(err.message || 'An error occurred during authentication.');
      }

      function showError(msg) {
        document.getElementById('loading-state').classList.add('hidden');
        document.getElementById('error-state').classList.remove('hidden');
        if (msg) document.getElementById('error-message').innerText = msg;
      }
    })();
  </script>
</body>
</html>`;
}

function getResetPasswordHtml(supabaseUrl, supabaseAnonKey) {
  return `<!DOCTYPE html>
<html lang="en" data-theme="emerald" data-mode="light" class="h-full antialiased">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>Reset Password — Vio WhatsApp CRM</title>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml"/>
  <link rel="stylesheet" href="/_next/static/chunks/0ufwdnnr9y1d-.css"/>
  <link rel="stylesheet" href="/_next/static/chunks/0n-5_zrwsfidy.css"/>
  <script>
    (function(){
      try {
        var d = document.documentElement;
        var THEME_KEY = "wacrm.theme";
        var savedTheme = localStorage.getItem(THEME_KEY);
        d.dataset.theme = savedTheme || "emerald";
        var MODE_KEY = "wacrm.mode.v2";
        var savedMode = localStorage.getItem(MODE_KEY);
        var targetMode = savedMode || "light";
        d.dataset.mode = targetMode;
        if (targetMode === 'dark') d.classList.add('dark');
        else d.classList.remove('dark');
      } catch(e) {}
    })();
  </script>
  <script src="/supabase.js"></script>
  <script src="/password-toggle.js" defer></script>
</head>
<body class="min-h-full bg-background text-foreground font-sans">
  <div class="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-12">
    <div class="pointer-events-none absolute -top-40 left-1/2 h-[500px] w-[600px] -translate-x-1/2 rounded-full bg-gradient-to-tr from-primary/15 via-primary/5 to-transparent blur-3xl"></div>
    <div class="pointer-events-none absolute -bottom-40 right-10 h-[400px] w-[500px] rounded-full bg-gradient-to-tl from-emerald-500/10 via-primary/5 to-transparent blur-3xl"></div>

    <div class="relative w-full max-w-md">
      <div class="rounded-3xl border border-border/80 bg-card/90 p-8 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.07),0_2px_4px_rgba(0,0,0,0.02)] backdrop-blur-xl transition-all sm:p-10">
        
        <div class="flex flex-col items-center text-center">
          <div class="mb-5 flex items-center justify-center">
            <img src="/logo.png" alt="Vio" class="h-11 w-auto max-w-[160px] object-contain"/>
          </div>
          <h1 class="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Set new password</h1>
          <p class="mt-2 text-sm text-muted-foreground">Please choose a strong password with at least 6 characters.</p>
        </div>

        <div id="alert-banner" class="hidden mt-6 rounded-xl border p-4 text-sm font-medium"></div>

        <form id="reset-password-form" class="mt-6 flex flex-col gap-4.5">
          <div class="flex flex-col gap-1.5">
            <label for="password" class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">New Password</label>
            <input id="password" name="password" type="password" placeholder="At least 6 characters" required minlength="6"
              class="h-11 rounded-xl border border-input bg-background/80 px-3.5 text-sm text-foreground placeholder:text-muted-foreground/70 shadow-2xs transition-all focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/15"/>
          </div>

          <div class="flex flex-col gap-1.5">
            <label for="confirm-password" class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Confirm New Password</label>
            <input id="confirm-password" name="confirm-password" type="password" placeholder="Repeat your new password" required minlength="6"
              class="h-11 rounded-xl border border-input bg-background/80 px-3.5 text-sm text-foreground placeholder:text-muted-foreground/70 shadow-2xs transition-all focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/15"/>
          </div>

          <button id="submit-btn" type="submit"
            class="mt-3 h-11 w-full rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/95 hover:shadow-md hover:scale-[1.005] active:scale-[0.99] disabled:opacity-50">
            Reset Password
          </button>
        </form>

        <div id="success-view" class="hidden mt-6 text-center">
          <div class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <svg class="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
          </div>
          <h3 class="text-lg font-bold text-foreground">Password Reset Successfully!</h3>
          <p class="mt-1 text-sm text-muted-foreground">Your account has been updated. Redirecting to sign in...</p>
          <a href="/login" class="mt-5 inline-flex h-10 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-all">Go to Sign in</a>
        </div>

        <div class="mt-8 border-t border-border/80 pt-6 text-center">
          <a href="/login" class="inline-flex items-center justify-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
            <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m12 19-7-7 7-7m14 7H5"/></svg>
            Back to sign in
          </a>
        </div>
      </div>
      <p class="mt-6 text-center text-xs text-muted-foreground/70">CRM Template for WhatsApp • Self-Hosted &amp; Secure</p>
    </div>
  </div>

  <script>
    (function() {
      const supabaseUrl = ${JSON.stringify(supabaseUrl)};
      const supabaseAnonKey = ${JSON.stringify(supabaseAnonKey)};
      const supabase = window.supabase.createClient(supabaseUrl, supabaseAnonKey);

      const form = document.getElementById('reset-password-form');
      const submitBtn = document.getElementById('submit-btn');
      const alertBanner = document.getElementById('alert-banner');
      const successView = document.getElementById('success-view');

      function showAlert(msg, isError = true) {
        alertBanner.classList.remove('hidden', 'border-red-500/30', 'bg-red-500/10', 'text-red-600', 'dark:text-red-400', 'border-emerald-500/30', 'bg-emerald-500/10', 'text-emerald-600', 'dark:text-emerald-400');
        if (isError) {
          alertBanner.classList.add('border-red-500/30', 'bg-red-500/10', 'text-red-600', 'dark:text-red-400');
        } else {
          alertBanner.classList.add('border-emerald-500/30', 'bg-emerald-500/10', 'text-emerald-600', 'dark:text-emerald-400');
        }
        alertBanner.textContent = msg;
      }

      form.addEventListener('submit', async function(e) {
        e.preventDefault();
        alertBanner.classList.add('hidden');

        const password = document.getElementById('password').value;
        const confirmPassword = document.getElementById('confirm-password').value;

        if (password.length < 6) {
          showAlert('Password must be at least 6 characters long.');
          return;
        }

        if (password !== confirmPassword) {
          showAlert('Passwords do not match.');
          return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = 'Updating password...';

        try {
          // If code is still in search params, exchange it first
          const urlParams = new URLSearchParams(window.location.search);
          const code = urlParams.get('code');
          if (code) {
            await supabase.auth.exchangeCodeForSession(code);
          }

          const { data, error } = await supabase.auth.updateUser({ password });
          if (error) {
            showAlert(error.message || 'Failed to update password. Reset link may have expired.');
            submitBtn.disabled = false;
            submitBtn.textContent = 'Reset Password';
            return;
          }

          form.classList.add('hidden');
          successView.classList.remove('hidden');
          setTimeout(() => {
            window.location.href = '/login';
          }, 2000);
        } catch (err) {
          showAlert(err.message || 'An unexpected error occurred.');
          submitBtn.disabled = false;
          submitBtn.textContent = 'Reset Password';
        }
      });
    })();
  </script>
</body>
</html>`;
}

module.exports = {
  getAuthCallbackHtml,
  getResetPasswordHtml
};
