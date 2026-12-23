const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const { createServerClient } = require('@supabase/ssr');

function parseCookies(cookieHeader) {
  const list = [];
  if (!cookieHeader) return list;
  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const name = pair.slice(0, idx).trim();
    const value = pair.slice(idx + 1).trim();
    if (name) list.push({ name, value });
  }
  return list;
}

function getSupabaseUserClient(req) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return parseCookies(req.headers.cookie);
      },
      setAll() {},
    },
  });
}

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(Object.assign(new Error('Too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(Object.assign(new Error('Invalid JSON'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

async function handleRemoveMember(req, res, targetUserId) {
  try {
    const userClient = getSupabaseUserClient(req);
    const db = getSupabaseAdmin();
    if (!userClient || !db) {
      sendJson(res, 500, { error: 'Server auth is not configured.' });
      return true;
    }

    const { data: { user }, error: authErr } = await userClient.auth.getUser();
    if (authErr || !user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }

    if (targetUserId === user.id) {
      sendJson(res, 400, { error: 'Cannot remove yourself.' });
      return true;
    }

    const [{ data: caller }, { data: target }] = await Promise.all([
      db.from('profiles').select('account_id, account_role').eq('user_id', user.id).maybeSingle(),
      db.from('profiles').select('account_id, account_role').eq('user_id', targetUserId).maybeSingle(),
    ]);

    if (!caller || !['owner', 'admin'].includes(caller.account_role)) {
      sendJson(res, 403, { error: 'Admin or Owner permission required.' });
      return true;
    }
    if (!target || target.account_id !== caller.account_id) {
      sendJson(res, 404, { error: 'Member not found in your account.' });
      return true;
    }
    if (target.account_role === 'owner') {
      sendJson(res, 400, { error: 'Cannot remove the account owner.' });
      return true;
    }

    // Delete member's profile and auth user so their session is immediately revoked on refresh
    await db.from('profiles').delete().eq('user_id', targetUserId);
    const { data: ownedAccounts } = await db
      .from('accounts')
      .select('id')
      .eq('owner_user_id', targetUserId);
    for (const acc of ownedAccounts || []) {
      if (acc.id !== caller.account_id) {
        await db.from('accounts').delete().eq('id', acc.id);
      }
    }

    const { error: delErr } = await db.auth.admin.deleteUser(targetUserId);
    if (delErr) {
      sendJson(res, 500, { error: delErr.message || 'Failed to delete member user.' });
      return true;
    }

    sendJson(res, 200, { ok: true, removedUserId: targetUserId });
    return true;
  } catch (err) {
    sendJson(res, 500, { error: err?.message || 'Failed to remove member.' });
    return true;
  }
}

async function handle(req, res) {
  const parsedPath = (req.url || '/').split('?')[0];

  const removeMatch = parsedPath.match(/^\/api\/account\/members\/([^/]+)$/);
  if (removeMatch && req.method === 'DELETE') {
    return handleRemoveMember(req, res, decodeURIComponent(removeMatch[1]));
  }

  const match = parsedPath.match(/^\/api\/invitations\/([^/]+)\/signup$/);
  if (!match || req.method !== 'POST') return false;

  const token = decodeURIComponent(match[1]);
  try {
    const body = await readJsonBody(req);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      sendJson(res, 400, { error: 'Please enter a valid email address.' });
      return true;
    }
    if (password.length < 6) {
      sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
      return true;
    }

    const db = getSupabaseAdmin();
    if (!db) {
      sendJson(res, 500, { error: 'Server auth is not configured.' });
      return true;
    }

    // Verify the invite token exists, is unused, and has not expired
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const { data: inv, error: invErr } = await db
      .from('account_invitations')
      .select('id, accepted_at, expires_at')
      .eq('token_hash', tokenHash)
      .maybeSingle();

    if (invErr || !inv) {
      sendJson(res, 404, { error: 'Invitation not found.' });
      return true;
    }
    if (inv.accepted_at) {
      sendJson(res, 409, { error: 'This invitation has already been used.' });
      return true;
    }
    if (new Date(inv.expires_at).getTime() <= Date.now()) {
      sendJson(res, 410, { error: 'This invitation has expired.' });
      return true;
    }

    const { data: created, error: createErr } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName || email.split('@')[0] },
    });

    if (createErr) {
      const msg = createErr.message || 'Could not create account.';
      const alreadyExists = /already|exists|registered/i.test(msg);
      sendJson(res, alreadyExists ? 409 : 400, {
        error: alreadyExists
          ? 'An account with this email already exists. Click "Sign in" below to accept the invitation.'
          : msg,
        alreadyExists,
      });
      return true;
    }

    sendJson(res, 200, { ok: true, userId: created.user?.id || null });
    return true;
  } catch (err) {
    sendJson(res, err?.status || 500, {
      error: err?.message || 'Could not create account.',
    });
    return true;
  }
}

module.exports = { handle };
