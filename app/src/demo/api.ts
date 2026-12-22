import { apiKeys, automationSteps, db, emailBroadcasts, emailConversations, emailThreads, flowEvents, flowNodes, flowRuns, flows, invitations, knowledge, quickReplies, usage, type Row } from "./data";

let n = 0;
const id = () => `new-${++n}-${Date.now()}`;
const now = () => new Date().toISOString();

const aiConfig: Row = {
  configured: true, provider: "custom", model: "Sample model", has_key: true, has_embeddings_key: false, base_url: "",
  system_prompt: "We make solid wood furniture. Be warm and brief. Offer a showroom visit when it helps.",
  is_active: true, auto_reply_enabled: true, auto_reply_max_per_conversation: 3, handoff_agent_id: "",
  fluency_config: { persona: "human_empathetic", responseLength: "balanced", temperature: 0.7, languageMode: "match_customer", latencyMode: "natural_human" },
  tools_config: { googleCalendar: { enabled: true, connectionMode: "url", bookingUrl: "https://example.com/book-a-visit", timezone: "Asia/Kolkata" } },
};
const emailConfig: Row = {
  provider: "smtp", smtpHost: "smtp.example.com", smtpPort: 465, smtpSecure: true, smtpUser: "hello@example.com", smtpPass: "••••••••", smtpFrom: "Teak & Thread <hello@example.com>",
  aiEnabled: true, aiSummariesEnabled: true, aiProvider: "builtin", aiSystemPrompt: "Write warmly and keep it short. Sign off as Teak & Thread.",
};

/** Answers one /api call from the sample data. */
function answer(method: string, path: string, query: URLSearchParams, body: Row): [number, unknown] {
  const is = (re: RegExp) => path.match(re);
  let m: RegExpMatchArray | null;

  if (path === "/api/account/members") return [200, { members: db.profiles.map((p) => ({ user_id: p.user_id, full_name: p.full_name, email: p.email, avatar_url: null, role: p.account_role, joined_at: p.created_at })) }];
  if (path === "/api/account/invitations") return method === "GET" ? [200, { invitations }] : [201, { invitation: { id: id(), ...body }, url: `${location.origin}/join/sample`, token: "sample" }];
  if (path === "/api/account/api-keys") return method === "GET" ? [200, { keys: apiKeys }] : [201, { plaintext: "sample-key-not-real", key: {} }];
  if (is(/^\/api\/invitations\/[^/]+\/peek$/)) return [200, { ok: true, account_name: "Teak & Thread", role: "agent", expires_at: invitations[0].expires_at }];

  if (path === "/api/quick-replies" && method === "GET") return [200, { quick_replies: quickReplies }];
  if (path === "/api/tags") return [200, { tags: db.tags }];

  if (path === "/api/automations" && method === "POST") {
    const row = { id: id(), account_id: "acc-1", user_id: "u-meera", is_active: false, execution_count: 0, last_executed_at: null, created_at: now(), updated_at: now(), ...body };
    db.automations.unshift(row);
    automationSteps[row.id] = [];
    return [201, { automation: row }];
  }
  if ((m = is(/^\/api\/automations\/([^/]+)(\/duplicate)?$/))) {
    const row = db.automations.find((a) => a.id === m![1]);
    if (!row) return [404, { error: "Not found" }];
    if (m[2]) {
      const copy = { ...row, id: id(), name: `${row.name} (copy)`, is_active: false, execution_count: 0 };
      db.automations.push(copy);
      automationSteps[copy.id] = automationSteps[row.id] ?? [];
      return [201, { automation: copy }];
    }
    if (method === "DELETE") db.automations = db.automations.filter((a) => a !== row);
    if (method === "PATCH" || method === "PUT") Object.assign(row, body);
    return [200, { success: true, automation: row, steps: automationSteps[row.id] ?? [] }];
  }

  if (path === "/api/flows") {
    if (method === "GET") return [200, { flows }];
    const row = { ...flows[1], id: id(), name: body.name ?? "New flow", trigger_type: body.trigger_type ?? "keyword", trigger_config: body.trigger_config ?? {}, created_at: now(), updated_at: now() };
    flows.unshift(row);
    return [201, { flow: row }];
  }
  if (path === "/api/flows/templates") return [200, { templates: [
    { slug: "welcome_menu", name: "Welcome menu", description: "Greet new people and show them three choices.", icon: "MessageSquare", trigger_type: "first_inbound_message", node_count: 6 },
    { slug: "faq_bot", name: "Common questions", description: "Answer questions on hours, delivery and returns.", icon: "HelpCircle", trigger_type: "keyword", node_count: 8 },
    { slug: "lead_capture", name: "Lead details", description: "Ask for a name, email and what they need.", icon: "UserPlus", trigger_type: "keyword", node_count: 7 },
  ] }];
  if ((m = is(/^\/api\/flows\/([^/]+)(\/runs|\/activate)?$/))) {
    const row = flows.find((f) => f.id === m![1]);
    if (!row) return [404, { error: "Not found" }];
    if (m[2] === "/runs") return [200, { flow: row, runs: row.id === "f-1" ? flowRuns : [], events: flowEvents }];
    if (method === "DELETE") flows.splice(flows.indexOf(row), 1);
    if (m[2] === "/activate") row.status = body.status ?? (row.status === "active" ? "draft" : "active");
    else if (method === "PUT" || method === "PATCH") Object.assign(row, { name: body.name ?? row.name });
    const nodes = row.id === "f-1" ? flowNodes : [{ ...flowNodes[0], flow_id: row.id, config: { next_node_key: "" } }];
    return [200, { success: true, flow: row, nodes: body.nodes ?? nodes }];
  }

  if (path === "/api/ai/config") {
    if (method === "POST" || method === "PUT") Object.assign(aiConfig, body, { configured: true });
    if (method === "DELETE") aiConfig.configured = false;
    return [200, { success: true, ...aiConfig }];
  }
  if (path === "/api/ai/models") return [200, { success: true, source: "live", models: ["Sample model", "Sample model mini"].map((n) => ({ id: n, name: n })) }];
  if (path === "/api/ai/test") return [200, { success: true, ok: true }];
  if (path === "/api/ai/usage") return [200, usage(Number(query.get("days") ?? 30))];
  if (path === "/api/ai/draft") return [200, { draft: "Yes, we make matching benches in walnut. Shall I send you the sizes and price?" }];
  if (path === "/api/ai/playground") return [200, { reply: "We are open 10 am to 8 pm, Monday to Saturday. Would you like to book a visit?", handoff: false }];
  if (path === "/api/ai/knowledge" && method === "GET") return [200, { documents: knowledge }];
  if ((m = is(/^\/api\/ai\/knowledge\/(kd-\d)$/)) && method === "GET") return [200, knowledge.find((k) => k.id === m![1])];
  if (path === "/api/ai/knowledge/url") return [200, { success: true, title: "Sample page", content: "In the sample version, web pages are not read. On your server, the text of the page appears here." }];
  if (is(/^\/api\/ai\/knowledge/)) return [200, { success: true, reindexed: knowledge.length }];

  if (path === "/api/whatsapp/config" && method === "GET") return [200, { connected: true, phone_info: { display_phone_number: "+91 90000 00000", verified_name: "Teak & Thread" } }];
  if (path === "/api/whatsapp/config/verify-registration") return [200, { ok: true, success: true, checks: {} }];
  if (path === "/api/whatsapp/config/app-secret") return [200, { success: true, saved: true, accepted_at: new Date(Date.now() - 9e5).toISOString() }];
  if (path === "/api/whatsapp/send") return [200, { success: true, message_id: `wamid.${id()}`, whatsapp_message_id: `wamid.${id()}` }];

  if (path === "/api/appointments") {
    if (method === "GET") return [200, { appointments: db.appointments }];
    const row = { id: id(), created_at: now(), status: "scheduled", ...body };
    db.appointments.push(row);
    return [201, { appointment: row }];
  }
  if ((m = is(/^\/api\/appointments\/([^/]+)$/))) {
    const row = db.appointments.find((a) => a.id === m![1]);
    if (!row) return [404, { error: "Not found" }];
    if (method === "DELETE") db.appointments = db.appointments.filter((a) => a !== row);
    else Object.assign(row, body);
    return [200, { success: true, appointment: row }];
  }

  if (path === "/api/email/config") { if (method === "POST") Object.assign(emailConfig, body); return [200, { success: true, message: "Settings saved successfully", config: emailConfig }]; }
  if (path === "/api/email/status") return [200, { status: "online", activeProvider: emailConfig.provider, aiAutoReplyEnabled: true, aiSummariesEnabled: true }];
  if (path === "/api/email/test-connection") return [200, { success: true, message: "Test email sent." }];
  if (path === "/api/email/broadcasts") {
    if (method === "GET") return [200, { broadcasts: emailBroadcasts }];
    const n = body.recipients?.length ?? 0;
    const row = { id: `email_camp_${id()}`, name: body.campaignName, subject: body.subject, totalCount: n, sentCount: n, failedCount: 0, createdAt: now(), status: "completed" };
    emailBroadcasts.unshift(row);
    return [200, { success: true, broadcast: row }];
  }
  if (path === "/api/email/history" || path === "/api/email/threads") return [200, { threads: emailThreads(), history: emailThreads() }];
  if (path === "/api/email/conversations") return [200, { conversations: [...emailConversations] }];
  if (path === "/api/email/conversations/simulate") {
    const row = {
      id: `conv_${id()}`, contact: { name: body.name, email: body.from }, subject: body.subject, channel: "email", status: "open", unread: true, aiAutoReplyDisabled: false, assignedAgent: null, createdAt: now(), lastMessageAt: now(),
      messages: [{ id: id(), sender_type: "customer", from: `${body.name} <${body.from}>`, body: body.body, sentAt: now() }],
      summary: { summary: `${body.name} wrote about "${body.subject}".`, intent: "General inquiry", sentiment: "Neutral", actionItems: ["Read the email and reply"] },
    };
    emailConversations.unshift(row);
    return [200, { status: "success", conversation: row, autoReplySent: false }];
  }
  if ((m = is(/^\/api\/email\/conversations\/(conv_[\w-]+)(\/\w+)?$/))) {
    const row = emailConversations.find((c) => c.id === m![1]);
    if (!row) return [404, { error: "Conversation not found" }];
    if (m[2] === "/draft") return [200, { success: true, draft: `Hello ${row.contact.name.split(" ")[0]},\n\nThank you for writing. We are looking into this and will reply with the details today.\n\nTeak & Thread` }];
    if (m[2] === "/takeover") Object.assign(row, { aiAutoReplyDisabled: !!body.paused, assignedAgent: body.paused ? body.agentName : null });
    if (m[2] === "/reply") {
      row.messages = [...row.messages, { id: id(), sender_type: "agent", from: `${body.agentName} <hello@example.com>`, body: body.text, sentAt: now() }];
      Object.assign(row, { aiAutoReplyDisabled: true, assignedAgent: body.agentName, unread: false, lastMessageAt: now() });
    }
    return [200, { success: true, conversation: { ...row } }];
  }
  if (path === "/api/auth/limit-status") return [200, { count: 3, max: 5, allowed: true }];
  return [200, { success: true, id: id() }];
}

const realFetch = typeof window === "undefined" ? undefined : window.fetch.bind(window);

export function installDemoApi() {
  if (!realFetch) return;
  window.fetch = async (input, init) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const at = raw.indexOf("/api/");
    if (at === -1 || (at > 0 && !raw.startsWith(location.origin))) return realFetch(input, init);
    const url = new URL(raw.slice(at), "http://sample.local");
    let body: Row = {};
    try { body = typeof init?.body === "string" ? JSON.parse(init.body) : {}; } catch { /* not JSON */ }
    await new Promise((r) => setTimeout(r, 180));
    const [status, data] = answer((init?.method ?? "GET").toUpperCase(), url.pathname, url.searchParams, body);
    return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  };
}
