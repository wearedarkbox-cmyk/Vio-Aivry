const { createServerClient } = require('@supabase/ssr');
const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');
const { PassThrough } = require('stream');

const META_API_BASE = 'https://graph.facebook.com/v21.0';
const GCM_IV_LENGTH = 12;
const CBC_IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;

// In-memory webhook delivery outcome tracking
const webhookStatus = {
  accepted_at: null,
  rejected_at: null,
  rejected_reason: null,
};

// Cached saved app secrets
const CACHE_MS = 60_000;
const RECHECK_MS = 5_000;
let secretsCache = null;

function forgetSavedAppSecrets() {
  secretsCache = null;
}

function getEncryptionKey() {
  return process.env.ENCRYPTION_KEY || '';
}

function isLegacyFormat(encryptedText) {
  return typeof encryptedText === 'string' && encryptedText.split(':').length === 2;
}

function encrypt(text) {
  const key = getEncryptionKey();
  if (!key) throw new Error('ENCRYPTION_KEY is not configured');
  const iv = crypto.randomBytes(GCM_IV_LENGTH);
  const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${encrypted}:${authTag.toString('hex')}`;
}

function decrypt(encryptedText) {
  const key = getEncryptionKey();
  if (!key) throw new Error('ENCRYPTION_KEY is not configured');
  const parts = String(encryptedText).split(':');

  if (parts.length === 3) {
    const [ivHex, ctHex, tagHex] = parts;
    const iv = Buffer.from(ivHex, 'hex');
    if (iv.length !== GCM_IV_LENGTH) throw new Error('Invalid GCM IV length');
    const authTag = Buffer.from(tagHex, 'hex');
    if (authTag.length !== AUTH_TAG_LENGTH) throw new Error('Invalid GCM auth tag length');
    const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(ctHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }

  if (parts.length === 2) {
    const [ivHex, ctHex] = parts;
    const iv = Buffer.from(ivHex, 'hex');
    if (iv.length !== CBC_IV_LENGTH) throw new Error('Invalid CBC IV length');
    const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(key, 'hex'), iv);
    let decrypted = decipher.update(ctHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }

  throw new Error('Unrecognized encrypted token format');
}

function parseCookies(cookieHeader) {
  const cookies = [];
  if (!cookieHeader) return cookies;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const [name, ...val] = part.trim().split('=');
    if (name) {
      cookies.push({ name, value: decodeURIComponent(val.join('=')) });
    }
  }
  return cookies;
}

function getSupabaseClient(req, res) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const authHeader = req.headers['authorization'] || '';

  if (authHeader.startsWith('Bearer ')) {
    return createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    });
  }

  const cookies = parseCookies(req.headers['cookie'] || '');
  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookies;
      },
      setAll(cookiesToSet) {
        if (res && !res.headersSent) {
          const setCookieHeaders = cookiesToSet.map(
            (c) => `${c.name}=${encodeURIComponent(c.value)}; Path=/; HttpOnly; SameSite=Lax`
          );
          res.setHeader('Set-Cookie', setCookieHeaders);
        }
      },
    },
  });
}

function getSupabaseAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
}

function isAppSecretShape(value) {
  return typeof value === 'string' && /^[0-9a-f]{32}$/i.test(value);
}

function isNumericMetaId(value) {
  return typeof value === 'string' && /^\d+$/.test(value);
}

function parseAppSecrets(raw) {
  if (!raw) return [];
  return String(raw)
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function serverAppSecrets() {
  return parseAppSecrets(process.env.META_APP_SECRET);
}

function appSecretProof(accessToken, appSecret) {
  return crypto.createHmac('sha256', appSecret).update(accessToken).digest('hex');
}

function signatureMatches(rawBody, signatureHeader, secret) {
  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(signatureHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function verifyMetaWebhookSignature(rawBody, signatureHeader, savedSecrets = []) {
  const secrets = [...serverAppSecrets(), ...savedSecrets.filter(Boolean)];
  if (secrets.length === 0) return { hasSecrets: false, valid: true };
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return { hasSecrets: true, valid: false };
  }
  let ok = false;
  for (const secret of secrets) {
    if (signatureMatches(rawBody, signatureHeader, secret)) ok = true;
  }
  return { hasSecrets: true, valid: ok };
}

async function savedAppSecrets(db, opts = {}) {
  const maxAge = opts.recheck ? RECHECK_MS : CACHE_MS;
  if (secretsCache && Date.now() - secretsCache.at < maxAge) return secretsCache.secrets;

  const { data, error } = await db
    .from('whatsapp_config')
    .select('id, app_secret')
    .not('app_secret', 'is', null);

  if (error) {
    // Gracefully handle missing app_secret column before migration runs
    return secretsCache?.secrets ?? [];
  }

  const secrets = [];
  for (const row of data || []) {
    try {
      secrets.push(decrypt(row.app_secret));
    } catch {
      console.error(`[webhook] saved app secret for config ${row.id} could not be decrypted`);
    }
  }
  secretsCache = { at: Date.now(), secrets };
  return secrets;
}

async function checkAppSecretWithMeta({ phoneNumberId, accessToken, proof }) {
  try {
    const url = `${META_API_BASE}/${phoneNumberId}?fields=id&appsecret_proof=${proof}`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(10000),
    });
    if (response.ok) return 'ok';
    const body = await response.json().catch(() => ({}));
    const msg = body?.error?.message || '';
    return /appsecret_proof/i.test(msg) ? 'mismatch' : 'unknown';
  } catch {
    return 'unknown';
  }
}

async function listWabaPhoneNumbers(wabaId, accessToken) {
  const url = `${META_API_BASE}/${wabaId}/phone_numbers?fields=id,display_phone_number,verified_name`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data?.error?.message || `Meta API error: ${response.status}`);
    err.meta = data?.error || null;
    throw err;
  }
  return data.data || [];
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

function readRawBody(req, maxBytes = 2 * 1024 * 1024) {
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
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function forwardWithBody(req, res, rawBuf, nextListener) {
  const stream = new PassThrough();
  stream.end(rawBuf);
  const proxyReq = Object.assign(stream, {
    headers: req.headers,
    method: req.method,
    url: req.url,
    httpVersion: req.httpVersion,
    httpVersionMajor: req.httpVersionMajor,
    httpVersionMinor: req.httpVersionMinor,
    socket: req.socket,
    connection: req.connection,
  });
  return nextListener(proxyReq, res);
}

async function getAdminContext(req, res) {
  const supabase = getSupabaseClient(req, res);
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: 'Unauthorized', status: 401 };

  const { data: profile } = await supabase
    .from('profiles')
    .select('account_id, account_role')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!profile?.account_id) return { error: 'Profile is not linked to an account', status: 403 };
  if (profile.account_role !== 'owner' && profile.account_role !== 'admin') {
    return { error: 'Only admins can manage the WhatsApp connection.', status: 403 };
  }

  return { supabase, user, accountId: profile.account_id };
}

async function handleAppSecret(req, res) {
  const method = req.method.toUpperCase();
  const ctx = await getAdminContext(req, res);
  if (ctx.error) return sendJson(res, ctx.status, { error: ctx.error });

  if (method === 'GET') {
    const { data, error } = await ctx.supabase
      .from('whatsapp_config')
      .select('id, app_secret, app_secret_saved_at')
      .eq('account_id', ctx.accountId)
      .maybeSingle();

    if (error && /app_secret/i.test(error.message || '')) {
      const { data: baseRow } = await ctx.supabase
        .from('whatsapp_config')
        .select('id')
        .eq('account_id', ctx.accountId)
        .maybeSingle();
      return sendJson(res, 200, {
        connected: !!baseRow,
        saved: false,
        saved_at: null,
        server_secret: serverAppSecrets().length > 0,
        rejected_at: webhookStatus.rejected_at,
        rejected_reason: webhookStatus.rejected_reason,
        accepted_at: webhookStatus.accepted_at,
        migration_required: true,
      });
    }

    return sendJson(res, 200, {
      connected: !!data,
      saved: !!data?.app_secret,
      saved_at: data?.app_secret ? data.app_secret_saved_at || null : null,
      server_secret: serverAppSecrets().length > 0,
      rejected_at: webhookStatus.rejected_at,
      rejected_reason: webhookStatus.rejected_reason,
      accepted_at: webhookStatus.accepted_at,
      migration_required: false,
    });
  }

  if (method === 'PUT') {
    let body = {};
    try {
      const buf = await readRawBody(req, 64 * 1024);
      body = JSON.parse(buf.toString('utf8') || '{}');
    } catch {
      return sendJson(res, 400, { error: 'Invalid request body' });
    }

    const secret = typeof body.app_secret === 'string' ? body.app_secret.trim() : '';
    if (!isAppSecretShape(secret)) {
      return sendJson(res, 400, {
        error:
          "That isn't an app secret. It's 32 letters and numbers, under App settings → Basic in your Meta app. It isn't the access token or the verify token.",
      });
    }

    const { data: config } = await ctx.supabase
      .from('whatsapp_config')
      .select('id, phone_number_id, access_token')
      .eq('account_id', ctx.accountId)
      .maybeSingle();

    if (!config) {
      return sendJson(res, 400, {
        error: 'Connect the WhatsApp number above first, then save the app secret.',
      });
    }

    let checked = 'skipped';
    if (body.skip_check !== true) {
      let token = null;
      try {
        token = decrypt(config.access_token);
      } catch {
        token = null;
      }
      checked = token
        ? await checkAppSecretWithMeta({
            phoneNumberId: config.phone_number_id,
            accessToken: token,
            proof: appSecretProof(token, secret),
          })
        : 'unknown';

      if (checked === 'mismatch') {
        return sendJson(res, 400, {
          error:
            "Meta says this app secret doesn't belong to the app your access token was made in. Copy the App secret from the same Meta app (App settings → Basic), the one whose webhook points here.",
          mismatch: true,
        });
      }
    }

    const { error } = await ctx.supabase
      .from('whatsapp_config')
      .update({
        app_secret: encrypt(secret),
        app_secret_saved_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', config.id);

    if (error) {
      console.error('[whatsapp/app-secret] save failed:', error.message);
      if (/app_secret/i.test(error.message || '')) {
        return sendJson(res, 400, {
          error: 'Database migration required: please add the app_secret column to whatsapp_config in Supabase.',
        });
      }
      return sendJson(res, 500, { error: 'Could not save the app secret. Try again.' });
    }

    forgetSavedAppSecrets();
    return sendJson(res, 200, { saved: true, checked });
  }

  if (method === 'DELETE') {
    const { data: config } = await ctx.supabase
      .from('whatsapp_config')
      .select('id')
      .eq('account_id', ctx.accountId)
      .maybeSingle();

    if (config) {
      await ctx.supabase
        .from('whatsapp_config')
        .update({
          app_secret: null,
          app_secret_saved_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', config.id);
    }

    forgetSavedAppSecrets();
    return sendJson(res, 200, { saved: false });
  }

  return sendJson(res, 405, { error: 'Method not allowed' });
}

function maskSecret(val) {
  if (!val || typeof val !== 'string') return '(empty)';
  if (val.length <= 6) return '***';
  return `${val.slice(0, 3)}...${val.slice(-2)} (len=${val.length})`;
}

function describeSupabaseKeyRole() {
  const k = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!k) return 'missing (falling back to anon)';
  if (k.startsWith('sb_secret_')) return 'sb_secret';
  try {
    const parts = k.split('.');
    if (parts.length === 3) {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      return payload.role || 'unknown-jwt';
    }
  } catch {
    // ignore
  }
  return 'custom';
}

async function handleWebhookGet(req, res) {
  try {
    const parsedUrl = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
    const mode = parsedUrl.searchParams.get('hub.mode');
    const challenge = parsedUrl.searchParams.get('hub.challenge');
    const verifyToken = parsedUrl.searchParams.get('hub.verify_token');

    console.log('[webhook GET] incoming verification:', {
      mode,
      hasChallenge: !!challenge,
      incomingToken: maskSecret(verifyToken),
      envFallbackSet: !!process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN,
      supabaseKeyRole: describeSupabaseKeyRole(),
      encryptionKeySet: !!getEncryptionKey(),
    });

    if (mode !== 'subscribe' || !challenge || !verifyToken) {
      console.warn('[webhook GET] 400 missing verification parameters');
      return sendJson(res, 400, { error: 'Missing verification parameters' });
    }

    // Check env fallback first if configured
    if (process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN && process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN === verifyToken) {
      console.log('[webhook GET] 200 matched WHATSAPP_WEBHOOK_VERIFY_TOKEN env var');
      res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
      return res.end(challenge);
    }

    const db = getSupabaseAdmin();
    const { data: configs, error } = await db.from('whatsapp_config').select('id, verify_token');

    console.log('[webhook GET] db lookup:', {
      error: error ? error.message : null,
      rowCount: Array.isArray(configs) ? configs.length : 0,
    });

    if (error || !configs) {
      console.error('[webhook GET] 403 verification failed due to DB error:', error?.message);
      return sendJson(res, 403, { error: 'Verification failed' });
    }

    let matchedConfig = null;
    for (const cfg of configs) {
      if (!cfg.verify_token) {
        console.log(`[webhook GET] row ${cfg.id}: verify_token is null/empty`);
        continue;
      }
      try {
        const decrypted = decrypt(cfg.verify_token);
        const isMatch = decrypted === verifyToken;
        console.log(`[webhook GET] row ${cfg.id}: decrypted=${maskSecret(decrypted)}, match=${isMatch}`);
        if (isMatch) {
          matchedConfig = cfg;
          break;
        }
      } catch (decErr) {
        console.error(`[webhook GET] row ${cfg.id}: decrypt failed:`, decErr.message);
      }
    }

    if (matchedConfig) {
      if (isLegacyFormat(matchedConfig.verify_token)) {
        db.from('whatsapp_config')
          .update({ verify_token: encrypt(verifyToken) })
          .eq('id', matchedConfig.id)
          .then(() => {})
          .catch(() => {});
      }
      console.log(`[webhook GET] 200 verified via row ${matchedConfig.id}`);
      res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
      return res.end(challenge);
    }

    console.warn('[webhook GET] 403 Verification token mismatch (no matching row found)');
    return sendJson(res, 403, { error: 'Verification token mismatch' });
  } catch (err) {
    console.error('[webhook GET] error:', err);
    return sendJson(res, 500, { error: 'Internal server error' });
  }
}

async function handleWebhookPost(req, res, nextListener) {
  try {
    const rawBuf = await readRawBody(req, 2 * 1024 * 1024);
    const rawBody = rawBuf.toString('utf8');
    const signature = req.headers['x-hub-signature-256'] || null;

    const db = getSupabaseAdmin();
    let saved = await savedAppSecrets(db);
    let check = verifyMetaWebhookSignature(rawBody, signature, saved);

    if (check.hasSecrets && !check.valid && signature) {
      saved = await savedAppSecrets(db, { recheck: true });
      check = verifyMetaWebhookSignature(rawBody, signature, saved);
    }

    if (check.hasSecrets && !check.valid) {
      webhookStatus.rejected_at = new Date().toISOString();
      webhookStatus.rejected_reason = signature ? 'Signature mismatch' : 'Missing x-hub-signature-256 header';
      console.warn('[webhook POST] 401 rejected:', {
        reason: webhookStatus.rejected_reason,
        hasSignatureHeader: !!signature,
        serverSecretCount: serverAppSecrets().length,
        savedSecretCount: saved.length,
        bodyBytes: rawBuf.length,
      });
      return sendJson(res, 401, { error: 'Invalid webhook signature' });
    }

    if (check.hasSecrets && check.valid) {
      webhookStatus.accepted_at = new Date().toISOString();
      console.log('[webhook POST] signature verified, forwarding to Next.js');
    } else {
      console.log('[webhook POST] no app secrets configured, forwarding to Next.js');
    }

    return forwardWithBody(req, res, rawBuf, nextListener);
  } catch (err) {
    if (err?.status === 413) {
      return sendJson(res, 413, { error: 'Too large' });
    }
    console.error('[webhook POST] error:', err);
    return sendJson(res, 500, { error: 'Internal server error' });
  }
}

async function handleConfigPostPrecheck(req, res, nextListener) {
  try {
    const rawBuf = await readRawBody(req, 256 * 1024);
    let body = {};
    try {
      body = JSON.parse(rawBuf.toString('utf8') || '{}');
    } catch {
      return forwardWithBody(req, res, rawBuf, nextListener);
    }

    const { phone_number_id, waba_id, access_token } = body;

    if (phone_number_id && !isNumericMetaId(String(phone_number_id).trim())) {
      return sendJson(res, 400, {
        error: 'Phone Number ID must be digits only (copy the numeric ID from Meta → WhatsApp → API Setup, not the +phone number).',
        field: 'phone_number_id',
      });
    }

    if (waba_id && !isNumericMetaId(String(waba_id).trim())) {
      return sendJson(res, 400, {
        error: 'WhatsApp Business Account ID (WABA ID) must be digits only.',
        field: 'waba_id',
      });
    }

    // Verify phone_number_id belongs to waba_id before saving
    if (waba_id && phone_number_id && access_token && !String(access_token).includes('••••')) {
      try {
        const numbers = await listWabaPhoneNumbers(String(waba_id).trim(), String(access_token).trim());
        const belongs = numbers.some((n) => n.id === String(phone_number_id).trim());
        if (!belongs) {
          const listed = numbers
            .slice(0, 5)
            .map((n) => (n.display_phone_number ? `${n.display_phone_number} (${n.id})` : n.id))
            .join(', ');
          const extra =
            numbers.length === 0
              ? 'Meta lists no phone numbers under that WABA.'
              : `Meta lists these numbers under it: ${listed}.`;
          return sendJson(res, 400, {
            error: `Phone Number ID ${phone_number_id} does not belong to WhatsApp Business Account ${waba_id}. ${extra} Check both values in Meta → WhatsApp → API Setup.`,
            field: 'waba_id',
          });
        }
      } catch (err) {
        // If Meta returns an error (e.g. bad token or wrong WABA ID), surface a clear message
        const metaMsg = err?.meta?.message || err.message || 'Meta API verification failed';
        const code = err?.meta?.code || null;
        const fbtraceId = err?.meta?.fbtrace_id || null;
        return sendJson(res, 400, {
          error: `Meta could not verify WABA ${waba_id}: ${metaMsg}`,
          meta: { code, fbtrace_id: fbtraceId, step: 'waba_phone_numbers', field: 'waba_id', message: metaMsg },
        });
      }
    }

    // Preserve existing verify_token if the user left it blank when updating other fields
    if (!body.verify_token || !String(body.verify_token).trim()) {
      try {
        const supabase = getSupabaseClient(req, res);
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('account_id')
            .eq('user_id', user.id)
            .maybeSingle();
          if (profile?.account_id) {
            const { data: existing } = await supabase
              .from('whatsapp_config')
              .select('verify_token')
              .eq('account_id', profile.account_id)
              .maybeSingle();
            if (existing?.verify_token) {
              try {
                body.verify_token = decrypt(existing.verify_token);
                const updatedBuf = Buffer.from(JSON.stringify(body), 'utf8');
                const headers = { ...req.headers, 'content-length': String(updatedBuf.length) };
                const stream = new PassThrough();
                stream.end(updatedBuf);
                const proxyReq = Object.assign(stream, {
                  headers,
                  method: req.method,
                  url: req.url,
                  httpVersion: req.httpVersion,
                  httpVersionMajor: req.httpVersionMajor,
                  httpVersionMinor: req.httpVersionMinor,
                  socket: req.socket,
                  connection: req.connection,
                });
                return nextListener(proxyReq, res);
              } catch {
                // Keep original if decrypt fails
              }
            }
          }
        }
      } catch {
        // Fallback to original body
      }
    }

    return forwardWithBody(req, res, rawBuf, nextListener);
  } catch (err) {
    console.error('[whatsapp/config precheck] error:', err);
    return sendJson(res, 500, { error: 'Internal server error' });
  }
}

async function handle(req, res, nextListener) {
  const parsedPath = (req.url || '/').split('?')[0].replace(/\/$/, '');
  const method = req.method.toUpperCase();

  if (parsedPath === '/api/whatsapp/config/app-secret') {
    await handleAppSecret(req, res);
    return true;
  }

  if (parsedPath === '/api/whatsapp/webhook') {
    if (method === 'GET') {
      await handleWebhookGet(req, res);
      return true;
    }
    if (method === 'POST') {
      await handleWebhookPost(req, res, nextListener);
      return true;
    }
  }

  if (parsedPath === '/api/whatsapp/config' && method === 'POST') {
    await handleConfigPostPrecheck(req, res, nextListener);
    return true;
  }

  return false;
}

module.exports = { handle };
