/**
 * Sample data for the preview. Every name, number and message here is made
 * up. Nothing in this folder is loaded unless NEXT_PUBLIC_DEMO is "1".
 */
export type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const NOW = Date.now();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const ahead = (days: number, h: number, m = 0) => {
  const d = new Date(NOW + days * DAY);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};

export const ME = "u-meera";
export const ACCOUNT = "acc-1";
const base = { account_id: ACCOUNT, user_id: ME };

const profiles: Row[] = [
  ["u-meera", "Meera Iyer", "owner"],
  ["u-farhan", "Farhan Qureshi", "admin"],
  ["u-tanvi", "Tanvi Deshpande", "agent"],
  ["u-joel", "Joel D'Souza", "agent"],
  ["u-ritu", "Ritu Bansal", "viewer"],
].map(([id, full_name, account_role], i) => ({
  id: `p-${id}`,
  user_id: id,
  full_name,
  email: `${full_name.split(" ")[0].toLowerCase()}@example.com`,
  avatar_url: null,
  role: account_role,
  beta_features: [],
  account_id: ACCOUNT,
  account_role,
  created_at: ago((210 - i * 24) * DAY),
}));

const tags: Row[] = [
  ["t-new", "New lead", "#2f7d5f"],
  ["t-vip", "VIP", "#a3602b"],
  ["t-wholesale", "Wholesale", "#3f6f8f"],
  ["t-repeat", "Repeat buyer", "#6a7a2e"],
  ["t-refund", "Refund", "#b04a3f"],
].map(([id, name, color]) => ({ ...base, id, name, color, created_at: ago(120 * DAY) }));

const people: [string, string, string, string, string[]][] = [
  ["Ananya Rao", "+919812045671", "ananya.rao@example.com", "Rao Interiors", ["t-vip", "t-repeat"]],
  ["Imran Sheikh", "+919701223890", "imran@example.com", "Sheikh Traders", ["t-wholesale"]],
  ["Lakshmi Narayanan", "+919444187265", "lakshmi.n@example.com", "", ["t-new"]],
  ["Diego Fernández", "+34612884017", "diego@example.com", "Casa Fernández", ["t-wholesale", "t-vip"]],
  ["Pooja Malhotra", "+919899310462", "pooja.m@example.com", "", ["t-repeat"]],
  ["Samuel Okafor", "+2348031175529", "samuel@example.com", "Okafor & Sons", ["t-new"]],
  ["Harpreet Kaur", "+919815667201", "harpreet@example.com", "Kaur Furnishings", ["t-wholesale", "t-repeat"]],
  ["Vikram Shetty", "+919845092318", "", "", ["t-refund"]],
  ["Nadia Rahman", "+8801712448903", "nadia@example.com", "Rahman Studio", ["t-new"]],
  ["Kabir Anand", "+919920047712", "kabir@example.com", "", []],
  ["Sneha Pillai", "+919447263058", "sneha.p@example.com", "Pillai Homes", ["t-vip"]],
  ["Tomás Oliveira", "+351912305846", "tomas@example.com", "", ["t-new"]],
  ["Gayatri Kulkarni", "+919823716450", "gayatri@example.com", "Kulkarni Design", ["t-repeat"]],
  ["Arjun Menon", "+919567120934", "arjun.menon@example.com", "", []],
  ["Zoya Khan", "+919700518346", "zoya@example.com", "Zoya Living", ["t-vip"]],
  ["Prakash Yadav", "+919135278640", "", "Yadav Timber", ["t-wholesale"]],
];
const contacts: Row[] = people.map(([name, phone, email, company], i) => ({
  ...base,
  id: `c-${i + 1}`,
  name,
  phone,
  phone_normalized: phone.replace(/\D/g, ""),
  email: email || null,
  company: company || null,
  avatar_url: null,
  created_at: ago(i < 3 ? (i + 1) * 2 * HOUR : i * 5 * DAY),
  updated_at: ago(i * DAY),
}));
const contact_tags: Row[] = people.flatMap(([, , , , ids], i) =>
  ids.map((tag_id) => ({ id: `ct-${i}-${tag_id}`, contact_id: `c-${i + 1}`, tag_id })),
);

/** [contact, status, assignee, unread, minutes since last message, messages] */
type Line = ["c" | "a" | "b", string, number, Row?];
const threads: [number, string, string | null, number, Line[]][] = [
  [1, "open", "u-meera", 2, [
    ["c", "Hi, I ordered the walnut dining table last week. Has it left the workshop?", 200],
    ["a", "Hello Ananya. It has. The table was packed this morning and is with the courier now.", 188],
    ["c", "Lovely. Can they deliver after 5 pm? We are both at work until then.", 171],
    ["a", "I have asked for a 5 to 8 pm slot on Thursday. I will send you the driver's number once it is confirmed.", 164, { status: "read" }],
    ["c", "Thursday works.", 41],
    ["c", "One more thing, do you also do matching benches?", 38],
  ]],
  [2, "open", "u-tanvi", 1, [
    ["c", "Need a quote for 40 chairs, the cane back ones. Delivery to Pune.", 320],
    ["b", "Thanks for writing in. Which finish would you like: natural, walnut or black?", 319, { ai_generated: true }],
    ["c", "Natural. And please include GST in the price.", 126],
  ]],
  [3, "pending", null, 3, [
    ["c", "Hello, are you open on Sunday?", 96],
    ["b", "What would you like to do?", 95, {
      content_type: "interactive",
      interactive_payload: { kind: "buttons", body: "What would you like to do?", buttons: [{ id: "visit", title: "Book a visit" }, { id: "catalogue", title: "See the catalogue" }, { id: "human", title: "Talk to someone" }] },
    }],
    ["c", "Talk to someone", 94, { content_type: "interactive", interactive_reply_id: "human" }],
    ["c", "I want to see sofas before buying. My father will come with me, he uses a wheelchair. Is there a ramp?", 92],
  ]],
  [4, "open", "u-farhan", 0, [
    ["a", "Hi Diego, the sample swatches were posted on Monday.", 1500, { status: "read" }],
    ["c", "They arrived today. The green is perfect.", 540],
    ["a", "Good to hear. Shall I reserve 60 metres for you?", 520, { status: "delivered" }],
  ]],
  [5, "open", "u-meera", 0, [
    ["c", "The bookshelf is up. Thank you, it looks great in the study.", 1610],
    ["a", "That is great to hear, Pooja. Do send us a photo when you have a moment.", 1590, { status: "read" }],
  ]],
  [6, "open", null, 1, [["c", "Good morning. Do you ship to Lagos?", 64]]],
  [7, "closed", "u-joel", 0, [
    ["c", "Invoice received, payment done.", 2990],
    ["a", "Received with thanks. Your order moves to production tomorrow.", 2960, { status: "read" }],
  ]],
  [8, "pending", "u-joel", 1, [
    ["c", "One leg of the side table is shorter than the others. I would like a refund.", 260],
    ["a", "Sorry about that, Vikram. Could you send a photo of the leg?", 250, { status: "read" }],
    ["c", "Sent it on email just now.", 233],
  ]],
  [9, "open", "u-tanvi", 0, [
    ["b", "", 4400, { content_type: "template", template_name: "order_update", content_text: "Hello Nadia, your order 2291 is ready for pickup." }],
    ["c", "Thank you! Will collect on Saturday.", 4300],
  ]],
  [11, "open", "u-meera", 0, [["a", "Your site visit is confirmed for tomorrow at 11 am.", 5900, { status: "read" }]]],
  [13, "closed", "u-tanvi", 0, [["c", "All good now, thanks for the quick help.", 8700]]],
  [15, "open", "u-farhan", 0, [["c", "Please hold the brass lamps for me.", 10200]]],
];
const conversations: Row[] = [];
const messages: Row[] = [];
threads.forEach(([c, status, agent, unread, lines]) => {
  const id = `conv-${c}`;
  const last = lines[lines.length - 1];
  conversations.push({
    ...base,
    id,
    contact_id: `c-${c}`,
    status,
    assigned_agent_id: agent,
    unread_count: unread,
    last_message_text: last[3]?.content_text ?? last[1],
    last_message_at: ago(last[2] * MIN),
    created_at: ago(lines[0][2] * MIN + DAY),
    updated_at: ago(last[2] * MIN),
    ai_autoreply_disabled: c === 3,
    ai_reply_count: c === 2 ? 1 : 0,
    ai_handoff_summary: c === 3 ? "Asked for a person. Wants to visit with a wheelchair user." : null,
  });
  lines.forEach(([who, text, mins, extra], i) =>
    messages.push({
      id: `${id}-m${i}`,
      conversation_id: id,
      sender_type: who === "c" ? "customer" : who === "a" ? "agent" : "bot",
      sender_id: who === "a" ? agent : null,
      content_type: "text",
      content_text: text,
      message_id: `wamid.${id}.${i}`,
      status: who === "c" ? "delivered" : "read",
      created_at: ago(mins * MIN),
      ...extra,
    }),
  );
});
// Older traffic, so the 7, 30 and 90 day charts have something to draw.
for (let d = 1; d <= 60; d++) {
  const weekday = new Date(NOW - d * DAY).getDay();
  const n = (weekday === 0 ? 3 : 9) + ((d * 7) % 6);
  for (let i = 0; i < n; i++) {
    const at = d * DAY - i * 37 * MIN;
    const conversation_id = `conv-${[1, 2, 4, 5, 7, 9][(d + i) % 6]}`;
    messages.push({ id: `h-${d}-${i}c`, conversation_id, sender_type: "customer", content_type: "text", content_text: "Thanks, noted.", status: "delivered", created_at: ago(at + 40 * DAY * 0), history: true });
    if (i % 5 !== 4)
      messages.push({ id: `h-${d}-${i}a`, conversation_id, sender_type: "agent", content_type: "text", content_text: "Happy to help.", status: "read", created_at: ago(at - (4 + ((d + i) % 9)) * MIN), history: true });
  }
}
const message_reactions: Row[] = [
  { id: "r1", message_id: "conv-1-m3", conversation_id: "conv-1", actor_type: "customer", actor_id: null, emoji: "👍", created_at: ago(160 * MIN) },
];

const pipelines: Row[] = [
  { ...base, id: "pl-1", name: "Retail orders", created_at: ago(200 * DAY) },
  { ...base, id: "pl-2", name: "Wholesale", created_at: ago(150 * DAY) },
];
const pipeline_stages: Row[] = [
  ["s1", "pl-1", "Enquiry", "#7f9489"],
  ["s2", "pl-1", "Quote sent", "#4f8f76"],
  ["s3", "pl-1", "Site visit", "#c2742a"],
  ["s4", "pl-1", "Confirmed", "#2e5eb2"],
  ["w1", "pl-2", "Contacted", "#7f9489"],
  ["w2", "pl-2", "Samples", "#c2742a"],
  ["w3", "pl-2", "Contract", "#2e5eb2"],
].map(([id, pipeline_id, name, color], i) => ({ id, pipeline_id, name, color, position: i, created_at: ago(200 * DAY) }));
const deals: Row[] = (
  [
    ["Walnut dining set", "s4", 1, 184500, "u-meera", 3],
    ["Matching benches", "s1", 1, 42000, "u-meera", 9],
    ["40 cane chairs", "s2", 2, 236000, "u-tanvi", 6],
    ["Three-seat sofa", "s3", 3, 96500, null, 12],
    ["Study bookshelf", "s4", 5, 38900, "u-meera", -2],
    ["Export enquiry", "s1", 6, 150000, null, 21],
    ["Bedroom set", "s2", 11, 212000, "u-joel", 8],
    ["Brass lamps", "s3", 15, 27400, "u-farhan", 5],
    ["Upholstery fabric, 60 m", "w3", 4, 118000, "u-farhan", 4],
    ["Curtain stock", "w2", 7, 87500, "u-joel", 15],
    ["Teak planks", "w1", 16, 305000, null, 30],
  ] as [string, string, number, number, string | null, number][]
).map(([title, stage_id, c, value, who, due], i) => ({
  ...base,
  id: `d-${i + 1}`,
  pipeline_id: stage_id.startsWith("w") ? "pl-2" : "pl-1",
  stage_id,
  contact_id: `c-${c}`,
  assigned_to: who ? `p-${who}` : null,
  title,
  value,
  currency: "INR",
  notes: null,
  expected_close_date: ahead(due, 12).slice(0, 10),
  status: "open",
  created_at: ago((i + 2) * 3 * DAY),
  updated_at: ago((i + 1) * 9 * HOUR),
}));

const appointments: Row[] = (
  [
    ["Sneha Pillai", 11, 1, 11, "Site visit", "confirmed", 60],
    ["Lakshmi Narayanan", 3, 1, 16, "Showroom visit", "scheduled", 45],
    ["Ananya Rao", 1, 2, 17, "Delivery and assembly", "confirmed", 60],
    ["Diego Fernández", 4, 4, 14, "Video call", "rescheduled", 30],
    ["Harpreet Kaur", 7, -1, 12, "Showroom visit", "completed", 45],
    ["Kabir Anand", 10, -3, 15, "Measurement", "no_show", 30],
    ["Zoya Khan", 15, -4, 10, "Site visit", "cancelled", 60],
  ] as [string, number, number, number, string, string, number][]
).map(([customer_name, c, day, h, service_type, status, duration_minutes], i) => ({
  ...base,
  id: `ap-${i + 1}`,
  contact_id: `c-${c}`,
  conversation_id: `conv-${c}`,
  customer_name,
  customer_phone: people[c - 1][1],
  customer_email: people[c - 1][2] || null,
  scheduled_at: ahead(day, h),
  duration_minutes,
  service_type,
  meeting_link: null,
  notes: i === 1 ? "Father uses a wheelchair. Use the side entrance with the ramp." : null,
  status,
  created_at: ago((i + 1) * 7 * HOUR),
}));

const message_templates: Row[] = [
  { id: "tpl-1", name: "order_update", category: "Utility", language: "en", body_text: "Hello {{1}}, your order {{2}} is ready for pickup.", footer_text: "Reply to this message if you need help.", status: "APPROVED", quality_score: "GREEN", sample_values: { body: ["Nadia", "2291"] } },
  { id: "tpl-2", name: "festive_offer", category: "Marketing", language: "en", header_type: "text", header_content: "Festive offer", body_text: "Hi {{1}}, all cane furniture is 15% off until Sunday.", status: "APPROVED", quality_score: "YELLOW", sample_values: { body: ["Pooja"] }, buttons: [{ type: "QUICK_REPLY", text: "Show me" }, { type: "URL", text: "Open catalogue", url: "https://example.com" }] },
  { id: "tpl-3", name: "visit_reminder", category: "Utility", language: "en", body_text: "Hi {{1}}, this is a reminder of your visit on {{2}}.", status: "PENDING", sample_values: { body: ["Sneha", "Friday, 11 am"] } },
  { id: "tpl-4", name: "winback", category: "Marketing", language: "en", body_text: "We have not seen you in a while. Come back for free delivery.", status: "REJECTED", rejection_reason: "The message needs a clear way to opt out." },
].map((t, i) => ({ ...base, ...t, created_at: ago((i + 3) * 6 * DAY) }));

const broadcasts: Row[] = [
  ["b-1", "Cane furniture week", "festive_offer", "sent", 412, 405, 391, 268, 47, 7, 2],
  ["b-2", "November pickups", "order_update", "sent", 86, 86, 85, 79, 21, 0, 11],
  ["b-3", "Wholesale price list", "festive_offer", "sending", 140, 92, 74, 31, 6, 1, 0],
  ["b-4", "New Year showroom hours", "visit_reminder", "scheduled", 530, 0, 0, 0, 0, 0, 1],
].map(([id, name, template_name, status, total, sent, delivered, read, replied, failed, d]) => ({
  ...base, id, name, template_name, template_language: "en", status,
  total_recipients: total, sent_count: sent, delivered_count: delivered, read_count: read, replied_count: replied, failed_count: failed,
  scheduled_at: status === "scheduled" ? ahead(5, 9) : null,
  audience_filter: { type: "tags" }, created_at: ago((d as number) * DAY + HOUR),
}));
const states = ["replied", "read", "read", "delivered", "sent", "failed"];
const broadcast_recipients: Row[] = contacts.map((c, i) => ({
  id: `br-${i}`, broadcast_id: "b-1", contact_id: c.id, status: states[i % states.length],
  sent_at: ago(2 * DAY), delivered_at: i % 6 < 4 ? ago(2 * DAY - 2 * MIN) : null, read_at: i % 6 < 3 ? ago(2 * DAY - 30 * MIN) : null,
  replied_at: i % 6 === 0 ? ago(2 * DAY - HOUR) : null, error_message: i % 6 === 5 ? "This number is not on WhatsApp." : null,
  whatsapp_message_id: null, created_at: ago(2 * DAY),
}));

const automations: Row[] = [
  ["a-1", "Welcome new customers", "Greets anyone who writes in for the first time.", "first_inbound_message", {}, true, 184, 3 * HOUR],
  ["a-2", "Price enquiries", "Sends the price list when someone asks about cost.", "keyword_match", { keywords: ["price", "quote", "cost"], match_type: "contains" }, true, 97, 5 * HOUR],
  ["a-3", "Tag wholesale leads", "", "tag_added", { tag_id: "t-wholesale" }, false, 12, 9 * DAY],
].map(([id, name, description, trigger_type, trigger_config, is_active, execution_count, last]) => ({
  ...base, id, name, description, trigger_type, trigger_config, is_active, execution_count,
  last_executed_at: ago(last as number), created_at: ago(80 * DAY), updated_at: ago(4 * DAY),
}));
export const automationSteps: Record<string, Row[]> = {
  "a-1": [
    { id: "st-1", step_type: "send_message", step_config: { text: "Hello, and thanks for writing to us. How can we help?" }, branches: { yes: [], no: [] } },
    { id: "st-2", step_type: "wait", step_config: { amount: 10, unit: "minutes" }, branches: { yes: [], no: [] } },
    { id: "st-3", step_type: "condition", step_config: { subject: "message_content", operand: "", value: "visit" }, branches: {
      yes: [{ id: "st-4", step_type: "assign_conversation", step_config: { mode: "round_robin" }, branches: { yes: [], no: [] } }],
      no: [{ id: "st-5", step_type: "add_tag", step_config: { tag_id: "t-new" }, branches: { yes: [], no: [] } }],
    } },
  ],
  "a-2": [{ id: "st-6", step_type: "send_message", step_config: { text: "Our price list is on its way. Which piece are you looking at?" }, branches: { yes: [], no: [] } }],
  "a-3": [{ id: "st-7", step_type: "create_deal", step_config: { pipeline_id: "pl-2", stage_id: "w1", title: "Wholesale enquiry" }, branches: { yes: [], no: [] } }],
};
const automation_logs: Row[] = [1, 3, 6, 9, 14].map((c, i) => ({
  ...base, id: `al-${i}`, automation_id: "a-1", contact_id: `c-${c}`, trigger_event: "first_inbound_message",
  status: i === 2 ? "failed" : i === 3 ? "partial" : "success",
  error_message: i === 2 ? "The message could not be sent. The number is not on WhatsApp." : null,
  steps_executed: [
    { step_id: "st-1", step_type: "send_message", status: i === 2 ? "failed" : "success" },
    { step_id: "st-3", step_type: "condition", status: i === 2 ? "skipped" : "success", detail: "Took the No branch" },
  ],
  created_at: ago((i * 5 + 3) * HOUR),
}));

export const flows: Row[] = [
  { ...base, id: "f-1", name: "Main menu", description: "Offers a visit, the catalogue or a person.", status: "active", trigger_type: "keyword", trigger_config: { keywords: ["hi", "hello", "menu"] }, entry_node_id: "start", fallback_policy: { on_unknown_reply: "reprompt", max_reprompts: 2, on_timeout_hours: 24, on_exhaust: "handoff" }, execution_count: 326, last_executed_at: ago(94 * MIN), created_at: ago(60 * DAY), updated_at: ago(2 * DAY) },
  { ...base, id: "f-2", name: "Collect delivery address", description: null, status: "draft", trigger_type: "manual", trigger_config: {}, entry_node_id: "start", fallback_policy: { on_unknown_reply: "reprompt", max_reprompts: 2, on_timeout_hours: 24, on_exhaust: "handoff" }, execution_count: 0, last_executed_at: null, created_at: ago(6 * DAY), updated_at: ago(5 * DAY) },
];
const node = (node_key: string, node_type: string, x: number, y: number, config: Row): Row => ({ id: `n-${node_key}`, flow_id: "f-1", node_key, node_type, position_x: x, position_y: y, config, created_at: ago(60 * DAY) });
export const flowNodes: Row[] = [
  node("start", "start", 0, 160, { next_node_key: "menu" }),
  node("menu", "send_buttons", 340, 120, { text: "What would you like to do?", buttons: [{ reply_id: "visit", title: "Book a visit", next_node_key: "ask_day" }, { reply_id: "catalogue", title: "See the catalogue", next_node_key: "catalogue" }, { reply_id: "human", title: "Talk to someone", next_node_key: "handoff" }] }),
  node("ask_day", "collect_input", 720, 0, { prompt_text: "Which day suits you?", var_key: "visit_day", next_node_key: "handoff" }),
  node("catalogue", "send_message", 720, 200, { text: "Here is our catalogue: https://example.com", next_node_key: "end" }),
  node("handoff", "handoff", 1100, 60, { note: "Wants to visit on {{vars.visit_day}}" }),
  node("end", "end", 1100, 260, {}),
];
export const flowRuns: Row[] = ["completed", "handed_off", "active", "timed_out"].map((status, i) => ({
  id: `run-${i}`, status, current_node_key: status === "active" ? "ask_day" : null, started_at: ago((i + 1) * 3 * HOUR), last_advanced_at: ago((i + 1) * 3 * HOUR - 4 * MIN),
  ended_at: status === "active" ? null : ago((i + 1) * 3 * HOUR - 6 * MIN), end_reason: null, vars: i === 1 ? { visit_day: "Friday" } : {}, reprompt_count: i === 3 ? 2 : 0,
  contact: { id: `c-${i + 2}`, name: people[i + 1][0], phone: people[i + 1][1] },
}));
export const flowEvents: Row[] = flowRuns.flatMap((r) => [
  { flow_run_id: r.id, event_type: "started", node_key: "start", payload: {}, created_at: r.started_at },
  { flow_run_id: r.id, event_type: "message_sent", node_key: "menu", payload: {}, created_at: r.started_at },
  { flow_run_id: r.id, event_type: r.status, node_key: "handoff", payload: {}, created_at: r.last_advanced_at },
]);

const notifications: Row[] = (
  [
    ["urgent_message", "Vikram Shetty is waiting on a refund", "One leg of the side table is shorter than the others.", "conv-8", 25, false],
    ["human_handoff", "Lakshmi Narayanan asked for a person", "Wants to visit with a wheelchair user.", "conv-3", 92, false],
    ["conversation_assigned", "Farhan assigned you a chat", "Sneha Pillai", "conv-11", 260, false],
    ["appointment_booked", "New appointment", "Ananya Rao, delivery and assembly", null, 420, true],
    ["broadcast_completed", "Cane furniture week was sent", "405 of 412 messages went out.", null, 2800, true],
    ["conversation_assigned", "Tanvi assigned you a chat", "Pooja Malhotra", "conv-5", 3100, true],
  ] as [string, string, string, string | null, number, boolean][]
).map(([type, title, body, conversation_id, mins, read], i) => ({
  ...base, id: `nt-${i}`, type, title, body, conversation_id, contact_id: null, actor_user_id: "u-farhan", read_at: read ? ago(mins * MIN - MIN) : null, created_at: ago(mins * MIN),
}));

const custom_fields: Row[] = [
  { ...base, id: "cf-1", field_name: "City", field_type: "text", created_at: ago(90 * DAY) },
  { ...base, id: "cf-2", field_name: "Order number", field_type: "text", created_at: ago(80 * DAY) },
];
const contact_custom_values: Row[] = [
  { id: "cv-1", contact_id: "c-1", custom_field_id: "cf-1", value: "Hyderabad" },
  { id: "cv-2", contact_id: "c-1", custom_field_id: "cf-2", value: "2304" },
];
const contact_notes: Row[] = [
  { ...base, id: "cn-1", contact_id: "c-1", note_text: "Prefers evening deliveries. Third order this year.", created_at: ago(6 * DAY) },
];

export const db: Record<string, Row[]> = {
  accounts: [{ id: ACCOUNT, name: "Teak & Thread", owner_user_id: ME, default_currency: "INR", created_at: ago(210 * DAY), updated_at: ago(9 * DAY) }],
  profiles, tags, contacts, contact_tags, conversations, messages, message_reactions, pipelines, pipeline_stages, deals, appointments,
  message_templates, broadcasts, broadcast_recipients, automations, automation_logs, flows, notifications, custom_fields, contact_custom_values, contact_notes,
  member_presence: profiles.slice(0, 4).map((p, i) => ({ account_id: ACCOUNT, user_id: p.user_id, status: i === 2 ? "away" : "online", last_seen_at: i === 3 ? ago(3 * HOUR) : new Date(NOW + DAY).toISOString() })),
  whatsapp_config: [{ ...base, id: "wa-1", phone_number_id: "100000000000001", waba_id: "200000000000002", access_token: "sample", verify_token: null, status: "connected", connected_at: ago(100 * DAY), registered_at: ago(100 * DAY), subscribed_apps_at: ago(100 * DAY) }],
};

export const invitations: Row[] = [
  { id: "inv-1", role: "agent", label: "Weekend support", created_at: ago(DAY), expires_at: ahead(6, 12) },
];
export const quickReplies: Row[] = [
  { ...base, id: "q-1", title: "Opening hours", kind: "text", content_text: "We are open 10 am to 8 pm, Monday to Saturday.", interactive_payload: null, created_at: ago(30 * DAY), updated_at: ago(30 * DAY) },
  { ...base, id: "q-2", title: "Next step", kind: "interactive", content_text: null, interactive_payload: { kind: "buttons", body: "What would you like to do next?", buttons: [{ id: "visit", title: "Book a visit" }, { id: "call", title: "Get a call back" }] }, created_at: ago(20 * DAY), updated_at: ago(20 * DAY) },
];
export const apiKeys: Row[] = [
  { id: "k-1", name: "Website form", key_prefix: "sample_1", scopes: ["contacts:read", "contacts:write"], last_used_at: ago(2 * HOUR), expires_at: null, revoked_at: null, created_at: ago(40 * DAY) },
];
export const knowledge: Row[] = [
  { id: "kd-1", title: "Delivery and returns", content: "We deliver across India in 7 to 12 days.", updated_at: ago(8 * DAY) },
  { id: "kd-2", title: "Showroom", content: "Open 10 am to 8 pm, Monday to Saturday.", updated_at: ago(20 * DAY) },
];
export const usage = (days: number) => {
  const daily = Array.from({ length: days }, (_, i) => {
    const calls = 6 + ((i * 5) % 11);
    return { date: ago((days - 1 - i) * DAY).slice(0, 10), calls, tokens: calls * 640 };
  });
  const calls = daily.reduce((n, d) => n + d.calls, 0);
  const total = calls * 640;
  return {
    window_days: days, truncated: false,
    totals: { calls, prompt_tokens: Math.round(total * 0.8), completion_tokens: Math.round(total * 0.2), total_tokens: total },
    by_mode: { auto_reply: { calls: Math.round(calls * 0.7), tokens: Math.round(total * 0.7) }, draft: { calls: Math.round(calls * 0.3), tokens: Math.round(total * 0.3) } },
    by_model: [{ model: "Sample model", provider: "custom", calls, tokens: total }],
    daily,
  };
};

const mail = (id: string, name: string, email: string, subject: string, mins: number, msgs: [string, string][], extra: Row = {}): Row => ({
  id, contact: { name, email }, subject, channel: "email", status: "open", unread: false, aiAutoReplyDisabled: false, assignedAgent: null,
  createdAt: ago(mins * MIN + DAY), lastMessageAt: ago(mins * MIN),
  messages: msgs.map(([sender_type, body], i) => ({
    id: `${id}-${i}`, sender_type, body, sentAt: ago((mins + (msgs.length - i - 1) * 30) * MIN),
    from: sender_type === "customer" ? `${name} <${email}>` : sender_type === "ai" ? "Teak & Thread <hello@example.com>" : "Meera Iyer <hello@example.com>",
  })),
  ...extra,
});
export const emailConversations: Row[] = [
  mail("conv_e1", "Vikram Shetty", "vikram@example.com", "Photo of the side table", 233,
    [["customer", "Hello,\n\nPhoto attached. The back left leg is about 4 mm short, so the table rocks. I would like a refund.\n\nVikram"]],
    { unread: true, aiAutoReplyDisabled: true, assignedAgent: "Meera Iyer", summary: { summary: "Vikram says the side table has one short leg and asks for a refund.", intent: "Complaint", sentiment: "Frustrated", actionItems: ["Check the photo", "Offer a repair or a refund"] } }),
  mail("conv_e2", "Harpreet Kaur", "harpreet@example.com", "Curtain samples", 1500,
    [["customer", "Could you send the linen samples as well?"], ["ai", "Hello Harpreet,\n\nYes, we can add the linen samples. Which address should we send them to?"], ["customer", "The Koramangala one, please."], ["agent", "Thank you. They go out with tomorrow's courier."]],
    { aiAutoReplyDisabled: true, assignedAgent: "Meera Iyer", summary: { summary: "Harpreet asked for linen samples and confirmed the Koramangala address.", intent: "Sample request", sentiment: "Positive", actionItems: ["Add linen samples to tomorrow's courier"] } }),
  mail("conv_e3", "Samuel Okafor", "samuel@example.com", "Do you ship to Lagos?", 2900,
    [["customer", "We are fitting out a small office. Do you ship to Lagos, and how long does it take?"], ["ai", "Hello Samuel,\n\nWe deliver across India at the moment. I have passed your question to the team in case they can arrange it."]],
    { summary: { summary: "Samuel is fitting out an office and asks about shipping to Lagos.", intent: "Shipping question", sentiment: "Neutral", actionItems: ["Tell Samuel if overseas shipping is possible"] } }),
];
export const emailThreads = (): Row[] =>
  emailConversations.map((c) => {
    const first = c.messages[0];
    return { id: first.id, from: first.from, subject: c.subject, body: first.body, receivedAt: first.sentAt, summary: c.summary, aiReplySent: c.messages.some((m: Row) => m.sender_type === "ai") };
  });
export const emailBroadcasts: Row[] = [
  { id: "email_camp_1", name: "January hours", subject: "{{first_name}}, our showroom hours in January", totalCount: 214, sentCount: 212, failedCount: 2, status: "partial", createdAt: ago(6 * DAY) },
  { id: "email_camp_2", name: "New cane range", subject: "The new cane range is in the showroom", totalCount: 186, sentCount: 186, failedCount: 0, status: "completed", createdAt: ago(24 * DAY) },
];

/**
 * Harder sample data, for testing layouts. In the sample build, run
 * localStorage.setItem("vio.sample", "worst") and reload. Also "empty" and
 * "many". Remove the key to go back.
 */
const LONG = {
  names: ["Aleksandra Wiśniewska-Kowalczyk", "J", "نور الهدى عبد الرحمن", "Christopher Alexander Montgomery III", "🦊 Fox", "王秀英", "Đặng Thị Ngọc Hân", "", "dana", "Seán O'Brien-Ó Súilleabháin"],
  email: "bartholomew.fitzgerald@northwind-industries-holdings.example.com",
  company: "Northwind Industrial Furnishings and Holdings Private Limited",
  url: "https://example.com/workspaces/northwind/projects/q3-launch/docs/9f8e7d6c5b4a?tab=comments&filter=unresolved",
  title: "Benachrichtigungseinstellungen für Großhandelskunden und Wiederverkäufer in Süddeutschland",
};
function harder(kind: string) {
  if (kind === "empty") {
    for (const t of ["contacts", "contact_tags", "conversations", "messages", "message_reactions", "deals", "appointments", "message_templates", "broadcasts", "broadcast_recipients", "automations", "automation_logs", "flows", "notifications", "custom_fields", "tags", "contact_notes", "contact_custom_values", "pipelines", "pipeline_stages"]) db[t].length = 0;
    for (const list of [invitations, quickReplies, apiKeys, knowledge, emailBroadcasts, emailConversations]) list.length = 0;
    return;
  }
  if (kind === "many") {
    for (let i = 0; i < 1200; i++) {
      const c = { ...db.contacts[i % 16], id: `m-${i}`, name: `${db.contacts[i % 16].name} ${i + 1}` };
      db.contacts.push(c);
      if (i < 600) db.conversations.push({ ...db.conversations[i % 12], id: `mc-${i}`, contact_id: c.id, contact: c });
    }
    return;
  }
  const n = LONG.names;
  db.profiles.forEach((p, i) => { p.full_name = n[(i * 3) % n.length] || "Jo"; p.email = i % 2 ? "a@b.test" : LONG.email; });
  db.accounts[0].name = LONG.company;
  db.contacts.forEach((c, i) => { c.name = n[i % n.length] || null; c.email = i % 3 ? null : LONG.email; c.company = i % 2 ? null : LONG.company; });
  db.tags.forEach((t, i) => { t.name = i ? `${t.name} customer-feedback-from-enterprise-onboarding` : "q3"; });
  db.contacts.slice(0, 2).forEach((c) => db.tags.forEach((t) => { if (!db.contact_tags.some((x) => x.contact_id === c.id && x.tag_id === t.id)) db.contact_tags.push({ id: `w-${c.id}-${t.id}`, contact_id: c.id, tag_id: t.id }); }));
  db.conversations.forEach((c, i) => { c.unread_count = i % 2 ? 1 : 1284; if (i % 3 === 0) c.last_message_text = LONG.url; });
  db.messages.forEach((m, i) => { if (m.content_type === "text" || !m.content_type) m.content_text = [LONG.url, "ok", "Line one\nLine two\n<script>alert(1)</script> **bold**", `${LONG.title}. `.repeat(8)][i % 4]; });
  db.deals.forEach((d, i) => { d.title = i % 2 ? LONG.title : "x"; d.value = i % 3 ? 12345678.9 : 0; });
  db.pipelines.forEach((p) => { p.name = LONG.title; });
  db.pipeline_stages.forEach((s, i) => { if (i % 2) s.name = LONG.title; });
  for (const t of ["broadcasts", "automations", "flows", "message_templates", "notifications"]) db[t].forEach((r, i) => { const v = i % 2 ? "x" : LONG.title; if ("name" in r) r.name = t === "message_templates" ? "order_update_for_wholesale_customers_and_resellers_south_v12_final" : v; if ("title" in r) r.title = v; if ("body" in r) r.body = LONG.url; if ("description" in r) r.description = LONG.title; });
  db.broadcasts.forEach((b, i) => { for (const k of Object.keys(b)) if (/_count$|total_recipients/.test(k)) b[k] = i ? 1 : 1284000; });
  db.custom_fields.forEach((f) => { f.field_name = "Benachrichtigungseinstellungen"; });
  db.contact_custom_values.forEach((v) => { v.value = LONG.url; });
  db.contact_notes.forEach((v) => { v.note_text = LONG.url; });
  db.appointments.forEach((a, i) => { for (const k of ["title", "contact_name", "name", "notes", "service", "location", "customer_name"]) if (k in a) a[k] = i % 2 ? "x" : LONG.title; });
  quickReplies.forEach((q) => { q.title = LONG.title; });
  apiKeys.forEach((k) => { k.name = LONG.title; });
  knowledge.forEach((k) => { k.title = LONG.title; });
  invitations.forEach((k) => { k.label = LONG.title; });
  emailBroadcasts.forEach((e) => { for (const k of ["name", "subject"]) if (k in e) e[k] = LONG.title; });
  emailConversations.forEach((e) => { for (const k of ["subject", "contact_name", "name", "email", "contact_email"]) if (typeof e[k] === "string") e[k] = /email/.test(k) ? LONG.email : LONG.title; });
}
if (typeof window !== "undefined") {
  const kind = window.localStorage.getItem("vio.sample");
  if (kind) harder(kind);
}
