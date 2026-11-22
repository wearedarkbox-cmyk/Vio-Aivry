const { createServerClient } = require('@supabase/ssr');
const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');

const STARTER_TEMPLATES = {
  welcome_message: {
    slug: "welcome_message",
    name: "Welcome Message",
    description: "Auto-reply to first-time contacts with a greeting.",
    trigger_type: "first_inbound_message",
    trigger_config: {},
    steps: [
      {
        step_type: "send_message",
        step_config: {
          text: "Hi! 👋 Thanks for reaching out. We'll get back to you shortly."
        }
      }
    ]
  },
  out_of_office: {
    slug: "out_of_office",
    name: "Out of Office",
    description: "Auto-reply during off-hours so nobody is left waiting.",
    trigger_type: "new_message_received",
    trigger_config: {},
    steps: [
      {
        step_type: "condition",
        step_config: { subject: "time_of_day", operand: "18:00-09:00" },
        branches: {
          yes: [
            {
              step_type: "send_message",
              step_config: {
                text: "Thanks for your message! Our team is offline right now (9am–6pm) and will reply first thing tomorrow."
              }
            }
          ],
          no: []
        }
      }
    ]
  },
  lead_qualifier: {
    slug: "lead_qualifier",
    name: "Lead Qualifier",
    description: "Ask qualification questions to filter inbound leads.",
    trigger_type: "keyword_match",
    trigger_config: { keywords: ["pricing", "quote", "buy"], match_type: "contains" },
    steps: [
      {
        step_type: "send_message",
        step_config: {
          text: "Great — happy to help with pricing! Quick question: roughly how many seats are you looking for?"
        }
      },
      {
        step_type: "wait",
        step_config: { amount: 10, unit: "minutes" }
      },
      {
        step_type: "assign_conversation",
        step_config: { mode: "round_robin" }
      }
    ]
  },
  follow_up_reminder: {
    slug: "follow_up_reminder",
    name: "Follow-up Reminder",
    description: "Send a nudge if a contact has not replied within 24 hours.",
    trigger_type: "new_message_received",
    trigger_config: {},
    steps: [
      {
        step_type: "wait",
        step_config: { amount: 1, unit: "days" }
      },
      {
        step_type: "send_message",
        step_config: {
          text: "Just circling back — did you have any other questions for us? Happy to help!"
        }
      }
    ]
  }
};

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

  // If Authorization: Bearer token is provided
  if (authHeader.startsWith('Bearer ')) {
    return createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false }
    });
  }

  // Otherwise, use cookie-based auth from SSR
  const cookies = parseCookies(req.headers['cookie'] || '');
  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookies;
      },
      setAll(cookiesToSet) {
        if (res && !res.headersSent) {
          const setCookieHeaders = cookiesToSet.map(c => 
            `${c.name}=${encodeURIComponent(c.value)}; Path=/; HttpOnly; SameSite=Lax`
          );
          res.setHeader('Set-Cookie', setCookieHeaders);
        }
      }
    }
  });
}

async function insertStepsTree(client, automationId, steps) {
  if (!steps || !Array.isArray(steps) || steps.length === 0) return null;

  const flattened = [];
  function recurse(list, parentId, branch) {
    list.forEach((step, idx) => {
      const stepId = step.id || crypto.randomUUID();
      flattened.push({
        id: stepId,
        automation_id: automationId,
        parent_step_id: parentId,
        branch: branch,
        step_type: step.step_type,
        step_config: step.step_config || {},
        position: idx
      });

      if (step.step_type === 'condition' && step.branches) {
        if (step.branches.yes && Array.isArray(step.branches.yes)) {
          recurse(step.branches.yes, stepId, 'yes');
        }
        if (step.branches.no && Array.isArray(step.branches.no)) {
          recurse(step.branches.no, stepId, 'no');
        }
      }
    });
  }

  // Handle flat steps with parent_index / branch format or tree format
  if (steps.some(s => s.parent_index !== undefined || s.branch !== undefined)) {
    const tree = [];
    const stepCopies = steps.map(s => ({ ...s, branches: { yes: [], no: [] } }));
    stepCopies.forEach((s, i) => {
      const raw = steps[i];
      if (raw.parent_index === null || raw.parent_index === undefined) {
        tree.push(s);
      } else {
        const parent = stepCopies[raw.parent_index];
        if (parent) {
          const b = raw.branch || 'yes';
          parent.branches = parent.branches || { yes: [], no: [] };
          parent.branches[b] = parent.branches[b] || [];
          parent.branches[b].push(s);
        }
      }
    });
    recurse(tree, null, null);
  } else {
    recurse(steps, null, null);
  }

  if (flattened.length === 0) return null;

  const { error } = await client.from('automation_steps').insert(flattened);
  return error ? error.message : null;
}

async function handle(req, res) {
  const parsedUrl = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  const pathname = parsedUrl.pathname.replace(/\/$/, '');
  const method = req.method.toUpperCase();

  const client = getSupabaseClient(req, res);
  const { data: { user }, error: authErr } = await client.auth.getUser();

  if (authErr || !user) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ error: 'Unauthorized' }));
  }

  // Ensure user has an account_id in profile
  let { data: profile } = await client
    .from('profiles')
    .select('account_id, account_role')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!profile || !profile.account_id) {
    // Create personal workspace account if missing
    const { data: acc } = await client.from('accounts').insert({ name: 'Personal Workspace' }).select().single();
    if (acc) {
      const { data: updatedProf } = await client.from('profiles').upsert({
        user_id: user.id,
        account_id: acc.id,
        account_role: 'owner',
        email: user.email || ''
      }).select().single();
      profile = updatedProf || { account_id: acc.id, account_role: 'owner' };
    }
  }

  const accountId = profile ? profile.account_id : null;

  // Route 1: GET /api/automations
  if (pathname === '/api/automations' && method === 'GET') {
    let query = client.from('automations').select('*').order('created_at', { ascending: false });
    if (accountId) {
      query = query.eq('account_id', accountId);
    } else {
      query = query.eq('user_id', user.id);
    }
    const { data, error } = await query;
    if (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: error.message }));
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ automations: data || [] }));
  }

  // Route 2: POST /api/automations
  if (pathname === '/api/automations' && method === 'POST') {
    let bodyStr = '';
    req.on('data', chunk => { bodyStr += chunk; });
    req.on('end', async () => {
      try {
        const body = JSON.parse(bodyStr || '{}');
        let { name, description, trigger_type, trigger_config, is_active, steps, template } = body;

        // Expand template if requested
        if (template && (!steps || steps.length === 0)) {
          const tmpl = STARTER_TEMPLATES[template];
          if (tmpl) {
            name = name || tmpl.name;
            description = description !== undefined ? description : tmpl.description;
            trigger_type = trigger_type || tmpl.trigger_type;
            trigger_config = trigger_config || tmpl.trigger_config;
            steps = tmpl.steps;
          }
        }

        // Clean steps: if add_tag has empty tag_id, remove it to avoid invalid config
        if (Array.isArray(steps)) {
          steps = steps.filter(s => {
            if (s.step_type === 'add_tag' && (!s.step_config || !s.step_config.tag_id)) {
              return false;
            }
            return true;
          });
        }

        if (!name || !trigger_type) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: 'name and trigger_type are required' }));
        }

        const insertPayload = {
          user_id: user.id,
          account_id: accountId,
          name: name,
          description: description || null,
          trigger_type: trigger_type,
          trigger_config: trigger_config || {},
          is_active: !!is_active
        };

        const { data: newAutomation, error: insertErr } = await client
          .from('automations')
          .insert(insertPayload)
          .select()
          .single();

        if (insertErr || !newAutomation) {
          console.error('[Automations] Insert error:', insertErr);
          res.writeHead(500, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: insertErr ? insertErr.message : 'Insert failed' }));
        }

        // Insert steps
        if (steps && steps.length > 0) {
          const stepsErr = await insertStepsTree(client, newAutomation.id, steps);
          if (stepsErr) {
            console.error('[Automations] Steps insert error:', stepsErr);
          }
        }

        res.writeHead(201, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ automation: newAutomation }));
      } catch (err) {
        console.error('[Automations] POST error:', err);
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: err.message || 'Invalid request body' }));
      }
    });
    return;
  }

  // Route 3: PATCH /api/automations/:id
  const patchMatch = pathname.match(/^\/api\/automations\/([a-zA-Z0-9_-]+)$/);
  if (patchMatch && method === 'PATCH') {
    const automationId = patchMatch[1];
    let bodyStr = '';
    req.on('data', chunk => { bodyStr += chunk; });
    req.on('end', async () => {
      try {
        const body = JSON.parse(bodyStr || '{}');
        const updateFields = {};
        for (const field of ['name', 'description', 'trigger_type', 'trigger_config', 'is_active']) {
          if (field in body) updateFields[field] = body[field];
        }

        if (Object.keys(updateFields).length > 0) {
          const { error: updateErr } = await client
            .from('automations')
            .update(updateFields)
            .eq('id', automationId);

          if (updateErr) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ error: updateErr.message }));
          }
        }

        if (Array.isArray(body.steps)) {
          // Delete old steps and insert new steps
          await client.from('automation_steps').delete().eq('automation_id', automationId);
          await insertStepsTree(client, automationId, body.steps);
        }

        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ ok: true }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: err.message }));
      }
    });
    return;
  }

  // Route 4: DELETE /api/automations/:id
  const deleteMatch = pathname.match(/^\/api\/automations\/([a-zA-Z0-9_-]+)$/);
  if (deleteMatch && method === 'DELETE') {
    const automationId = deleteMatch[1];
    await client.from('automation_steps').delete().eq('automation_id', automationId);
    const { error: delErr } = await client.from('automations').delete().eq('id', automationId);
    if (delErr) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: delErr.message }));
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true }));
  }

  // Route 5: POST /api/automations/:id/duplicate
  const duplicateMatch = pathname.match(/^\/api\/automations\/([a-zA-Z0-9_-]+)\/duplicate$/);
  if (duplicateMatch && method === 'POST') {
    const automationId = duplicateMatch[1];
    const { data: original, error: origErr } = await client
      .from('automations')
      .select('*')
      .eq('id', automationId)
      .maybeSingle();

    if (origErr || !original) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'Automation not found' }));
    }

    const { data: duplicated, error: dupErr } = await client
      .from('automations')
      .insert({
        user_id: user.id,
        account_id: original.account_id,
        name: `${original.name} (Copy)`,
        description: original.description,
        trigger_type: original.trigger_type,
        trigger_config: original.trigger_config,
        is_active: false
      })
      .select()
      .single();

    if (dupErr || !duplicated) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: dupErr ? dupErr.message : 'Duplication failed' }));
    }

    // Duplicate steps
    const { data: steps } = await client
      .from('automation_steps')
      .select('*')
      .eq('automation_id', automationId)
      .order('position', { ascending: true });

    if (steps && steps.length > 0) {
      const stepMap = new Map();
      const newSteps = steps.map(s => {
        const newId = crypto.randomUUID();
        stepMap.set(s.id, newId);
        return {
          id: newId,
          automation_id: duplicated.id,
          parent_step_id: s.parent_step_id ? (stepMap.get(s.parent_step_id) || null) : null,
          branch: s.branch,
          step_type: s.step_type,
          step_config: s.step_config,
          position: s.position
        };
      });
      await client.from('automation_steps').insert(newSteps);
    }

    res.writeHead(201, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ automation: duplicated }));
  }

  // Route 6: GET /api/automations/:id
  const getMatch = pathname.match(/^\/api\/automations\/([a-zA-Z0-9_-]+)$/);
  if (getMatch && method === 'GET') {
    const automationId = getMatch[1];
    const { data: automation, error: autoErr } = await client
      .from('automations')
      .select('*')
      .eq('id', automationId)
      .maybeSingle();

    if (autoErr || !automation) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'Automation not found' }));
    }

    const { data: rawSteps } = await client
      .from('automation_steps')
      .select('*')
      .eq('automation_id', automationId)
      .order('position', { ascending: true });

    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ automation, steps: rawSteps || [] }));
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Route not found' }));
}

module.exports = {
  handle,
  STARTER_TEMPLATES
};
