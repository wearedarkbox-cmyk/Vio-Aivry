const { createServerClient } = require('@supabase/ssr');
const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');

const FLOW_TEMPLATES = {
  welcome_menu: {
    slug: "welcome_menu",
    name: "Welcome menu",
    description: "Greet customers who type a keyword and route them to the right agent based on whether they're new or existing.",
    icon: "MessageSquare",
    trigger_type: "keyword",
    trigger_config: { keywords: ["support", "help", "hi"], match_type: "contains" },
    entry_node_id: "start",
    nodes: [
      { node_key: "start", node_type: "start", config: { next_node_key: "welcome" } },
      {
        node_key: "welcome",
        node_type: "send_buttons",
        config: {
          text: "Hi! 👋 Welcome to support. Are you an existing customer or new here?",
          footer_text: "Tap a button below to continue.",
          buttons: [
            { reply_id: "existing", title: "Existing customer", next_node_key: "existing_handoff" },
            { reply_id: "new", title: "New customer", next_node_key: "new_handoff" }
          ]
        }
      },
      {
        node_key: "existing_handoff",
        node_type: "handoff",
        config: { note: "Existing customer needs assistance — please check account history before replying." }
      },
      {
        node_key: "new_handoff",
        node_type: "handoff",
        config: { note: "New customer — share pricing + onboarding link." }
      }
    ]
  },
  faq_bot: {
    slug: "faq_bot",
    name: "FAQ bot",
    description: "Answer common questions automatically. Customer picks a topic from a list; the bot replies with the answer and ends.",
    icon: "HelpCircle",
    trigger_type: "keyword",
    trigger_config: { keywords: ["faq", "question", "info"], match_type: "contains" },
    entry_node_id: "start",
    nodes: [
      { node_key: "start", node_type: "start", config: { next_node_key: "topics" } },
      {
        node_key: "topics",
        node_type: "send_list",
        config: {
          text: "What can I help you with?",
          button_label: "View topics",
          sections: [
            {
              title: "Common questions",
              rows: [
                { reply_id: "hours", title: "Opening hours", next_node_key: "answer_hours" },
                { reply_id: "pricing", title: "Pricing", next_node_key: "answer_pricing" },
                { reply_id: "refunds", title: "Refund policy", next_node_key: "answer_refunds" }
              ]
            },
            {
              title: "Other",
              rows: [
                { reply_id: "human", title: "Talk to a human", next_node_key: "human_handoff" }
              ]
            }
          ]
        }
      },
      {
        node_key: "answer_hours",
        node_type: "send_message",
        config: { text: "We're open Mon–Fri, 9am–6pm local time. Weekend support is limited to urgent issues.", next_node_key: "end" }
      },
      {
        node_key: "answer_pricing",
        node_type: "send_message",
        config: { text: "Our pricing starts at $9/mo. Visit https://example.com/pricing for the full breakdown.", next_node_key: "end" }
      },
      {
        node_key: "answer_refunds",
        node_type: "send_message",
        config: { text: "Refunds are honored within 30 days of purchase. Reply with your order number and we'll process it.", next_node_key: "end" }
      },
      {
        node_key: "human_handoff",
        node_type: "handoff",
        config: { note: "Customer asked to talk to a human from the FAQ bot." }
      },
      { node_key: "end", node_type: "end", config: {} }
    ]
  },
  lead_capture: {
    slug: "lead_capture",
    name: "Lead capture",
    description: "Greet first-time inbounds, capture name + email + company, then hand off to sales with the answers in the note.",
    icon: "UserPlus",
    trigger_type: "first_inbound_message",
    trigger_config: {},
    entry_node_id: "start",
    nodes: [
      { node_key: "start", node_type: "start", config: { next_node_key: "intro" } },
      {
        node_key: "intro",
        node_type: "send_message",
        config: { text: "Welcome! 👋 I'll ask a few quick questions so we can get you to the right person.", next_node_key: "ask_name" }
      },
      {
        node_key: "ask_name",
        node_type: "collect_input",
        config: { prompt_text: "What's your name?", var_key: "name", next_node_key: "ask_email" }
      },
      {
        node_key: "ask_email",
        node_type: "collect_input",
        config: { prompt_text: "Thanks {{vars.name}}! What's your work email?", var_key: "email", next_node_key: "ask_company" }
      },
      {
        node_key: "ask_company",
        node_type: "collect_input",
        config: { prompt_text: "Almost done — what's your company name?", var_key: "company", next_node_key: "handoff" }
      },
      {
        node_key: "handoff",
        node_type: "handoff",
        config: { note: "New lead — name={{vars.name}}, email={{vars.email}}, company={{vars.company}}." }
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

  if (authHeader.startsWith('Bearer ')) {
    return createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false }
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
          const setCookieHeaders = cookiesToSet.map(c => 
            `${c.name}=${encodeURIComponent(c.value)}; Path=/; HttpOnly; SameSite=Lax`
          );
          res.setHeader('Set-Cookie', setCookieHeaders);
        }
      }
    }
  });
}

async function handle(req, res) {
  const parsedUrl = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  const pathname = parsedUrl.pathname.replace(/\/$/, '');
  const method = req.method.toUpperCase();

  res.setHeader('Content-Type', 'application/json');

  // Route 1: GET /api/flows/templates (Public / Authenticated template list)
  if (pathname === '/api/flows/templates' && method === 'GET') {
    res.writeHead(200);
    return res.end(JSON.stringify({ templates: Object.values(FLOW_TEMPLATES) }));
  }

  const client = getSupabaseClient(req, res);
  const { data: { user }, error: authErr } = await client.auth.getUser();

  if (authErr || !user) {
    res.writeHead(401);
    return res.end(JSON.stringify({ error: 'Unauthorized' }));
  }

  // Ensure user has an account_id in profile
  let { data: profile } = await client
    .from('profiles')
    .select('account_id, account_role')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!profile || !profile.account_id) {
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

  // Route 2: GET /api/flows
  if (pathname === '/api/flows' && method === 'GET') {
    let query = client.from('flows').select('*').order('created_at', { ascending: false });
    if (accountId) {
      query = query.eq('account_id', accountId);
    } else {
      query = query.eq('user_id', user.id);
    }
    const { data, error } = await query;
    if (error) {
      console.error('[Flows] GET error:', error);
      res.writeHead(500);
      return res.end(JSON.stringify({ error: error.message }));
    }
    res.writeHead(200);
    return res.end(JSON.stringify({ flows: data || [] }));
  }

  // Route 3: POST /api/flows (Create Flow or Clone Starter Template)
  if (pathname === '/api/flows' && method === 'POST') {
    let bodyStr = '';
    req.on('data', chunk => { bodyStr += chunk; });
    req.on('end', async () => {
      try {
        const body = JSON.parse(bodyStr || '{}');

        // Check if template slug provided
        if (body.template_slug) {
          const tmpl = FLOW_TEMPLATES[body.template_slug];
          if (!tmpl) {
            res.writeHead(400);
            return res.end(JSON.stringify({ error: `Unknown template_slug "${body.template_slug}"` }));
          }

          const flowPayload = {
            user_id: user.id,
            account_id: accountId,
            name: body.name?.trim() || tmpl.name,
            description: tmpl.description,
            status: "draft",
            trigger_type: tmpl.trigger_type,
            trigger_config: tmpl.trigger_config || {},
            entry_node_id: tmpl.entry_node_id || "start"
          };

          const { data: newFlow, error: flowErr } = await client
            .from('flows')
            .insert(flowPayload)
            .select()
            .single();

          if (flowErr || !newFlow) {
            console.error('[Flows] Insert flow template error:', flowErr);
            res.writeHead(500);
            return res.end(JSON.stringify({ error: flowErr ? flowErr.message : 'Flow insert failed' }));
          }

          if (tmpl.nodes && tmpl.nodes.length > 0) {
            const nodesPayload = tmpl.nodes.map(n => ({
              flow_id: newFlow.id,
              node_key: n.node_key,
              node_type: n.node_type,
              config: n.config || {}
            }));
            const { error: nodeErr } = await client.from('flow_nodes').insert(nodesPayload);
            if (nodeErr) {
              console.error('[Flows] Insert flow nodes error:', nodeErr);
            }
          }

          res.writeHead(201);
          return res.end(JSON.stringify({ flow: newFlow }));
        }

        // Custom flow creation
        const flowName = (body.name || '').trim();
        if (!flowName) {
          res.writeHead(400);
          return res.end(JSON.stringify({ error: 'name is required' }));
        }

        const flowPayload = {
          user_id: user.id,
          account_id: accountId,
          name: flowName,
          description: body.description || null,
          status: 'draft',
          trigger_type: body.trigger_type || 'keyword',
          trigger_config: body.trigger_config || { keywords: [] },
          entry_node_id: body.entry_node_id || 'start'
        };

        const { data: customFlow, error: customErr } = await client
          .from('flows')
          .insert(flowPayload)
          .select()
          .single();

        if (customErr || !customFlow) {
          console.error('[Flows] Custom flow insert error:', customErr);
          res.writeHead(500);
          return res.end(JSON.stringify({ error: customErr ? customErr.message : 'Insert failed' }));
        }

        // Insert initial start node
        await client.from('flow_nodes').insert({
          flow_id: customFlow.id,
          node_key: 'start',
          node_type: 'start',
          config: {}
        });

        res.writeHead(201);
        return res.end(JSON.stringify({ flow: customFlow }));
      } catch (err) {
        console.error('[Flows] POST error:', err);
        res.writeHead(400);
        return res.end(JSON.stringify({ error: err.message || 'Invalid request body' }));
      }
    });
    return;
  }

  // Route 4: GET /api/flows/:id
  const getMatch = pathname.match(/^\/api\/flows\/([a-zA-Z0-9_-]+)$/);
  if (getMatch && method === 'GET') {
    const flowId = getMatch[1];
    const { data: flow, error: flowErr } = await client
      .from('flows')
      .select('*')
      .eq('id', flowId)
      .maybeSingle();

    if (flowErr || !flow) {
      res.writeHead(404);
      return res.end(JSON.stringify({ error: 'Flow not found' }));
    }

    const { data: nodes } = await client
      .from('flow_nodes')
      .select('*')
      .eq('flow_id', flowId);

    res.writeHead(200);
    return res.end(JSON.stringify({ flow, nodes: nodes || [] }));
  }

  // Route 5: PUT /api/flows/:id (Update Flow & Nodes)
  if (getMatch && (method === 'PUT' || method === 'PATCH')) {
    const flowId = getMatch[1];
    let bodyStr = '';
    req.on('data', chunk => { bodyStr += chunk; });
    req.on('end', async () => {
      try {
        const body = JSON.parse(bodyStr || '{}');
        const updateFields = {};
        for (const f of ['name', 'description', 'trigger_type', 'trigger_config', 'status', 'entry_node_id']) {
          if (f in body) updateFields[f] = body[f];
        }

        if (Object.keys(updateFields).length > 0) {
          const { error: updErr } = await client.from('flows').update(updateFields).eq('id', flowId);
          if (updErr) {
            res.writeHead(500);
            return res.end(JSON.stringify({ error: updErr.message }));
          }
        }

        if (Array.isArray(body.nodes)) {
          await client.from('flow_nodes').delete().eq('flow_id', flowId);
          if (body.nodes.length > 0) {
            const mapped = body.nodes.map(n => ({
              flow_id: flowId,
              node_key: n.node_key,
              node_type: n.node_type,
              config: n.config || {}
            }));
            await client.from('flow_nodes').insert(mapped);
          }
        }

        res.writeHead(200);
        return res.end(JSON.stringify({ ok: true }));
      } catch (err) {
        res.writeHead(500);
        return res.end(JSON.stringify({ error: err.message }));
      }
    });
    return;
  }

  // Route 6: POST /api/flows/:id/activate (Activate / Pause Flow)
  const activateMatch = pathname.match(/^\/api\/flows\/([a-zA-Z0-9_-]+)\/activate$/);
  if (activateMatch && method === 'POST') {
    const flowId = activateMatch[1];
    let bodyStr = '';
    req.on('data', chunk => { bodyStr += chunk; });
    req.on('end', async () => {
      try {
        const body = JSON.parse(bodyStr || '{}');
        const newStatus = body.status === 'active' ? 'active' : 'draft';
        const { error: actErr } = await client.from('flows').update({ status: newStatus }).eq('id', flowId);
        if (actErr) {
          res.writeHead(500);
          return res.end(JSON.stringify({ error: actErr.message }));
        }
        res.writeHead(200);
        return res.end(JSON.stringify({ status: newStatus }));
      } catch (err) {
        res.writeHead(500);
        return res.end(JSON.stringify({ error: err.message }));
      }
    });
    return;
  }

  // Route 7: DELETE /api/flows/:id
  if (getMatch && method === 'DELETE') {
    const flowId = getMatch[1];
    await client.from('flow_nodes').delete().eq('flow_id', flowId);
    const { error: delErr } = await client.from('flows').delete().eq('id', flowId);
    if (delErr) {
      res.writeHead(500);
      return res.end(JSON.stringify({ error: delErr.message }));
    }
    res.writeHead(200);
    return res.end(JSON.stringify({ ok: true }));
  }

  // Route 8: GET /api/flows/:id/runs
  const runsMatch = pathname.match(/^\/api\/flows\/([a-zA-Z0-9_-]+)\/runs$/);
  if (runsMatch && method === 'GET') {
    const flowId = runsMatch[1];
    const { data: flow } = await client.from('flows').select('*').eq('id', flowId).maybeSingle();
    if (!flow) {
      res.writeHead(404);
      return res.end(JSON.stringify({ error: 'Flow not found' }));
    }
    res.writeHead(200);
    return res.end(JSON.stringify({ flow, runs: [], events: [] }));
  }

  res.writeHead(404);
  res.end(JSON.stringify({ error: 'Route not found' }));
}

module.exports = {
  handle,
  FLOW_TEMPLATES
};
