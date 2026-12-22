import { db, ME, type Row } from "./data";

/** Which column on a table points at which parent table. */
const PARENT: Record<string, string> = {
  contacts: "contact_id", conversations: "conversation_id", automations: "automation_id", tags: "tag_id",
  pipeline_stages: "stage_id", pipelines: "pipeline_id", profiles: "assigned_to", broadcasts: "broadcast_id",
};

function splitTop(text: string) {
  const parts: string[] = [];
  let depth = 0, from = 0;
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i];
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (i === text.length || (ch === "," && depth === 0)) {
      parts.push(text.slice(from, i).trim());
      from = i + 1;
    }
  }
  return parts.filter(Boolean);
}

/** Adds the joined rows a select such as `*, contact:contacts(*)` asks for. */
function embed(table: string, row: Row, select: string): Row {
  const out = { ...row };
  for (const part of splitTop(select)) {
    const m = part.match(/^(?:(\w+):)?(\w+)(?:!(\w+))?\(([\s\S]*)\)$/);
    if (!m) continue;
    const [, alias, target, , inner] = m;
    const key = PARENT[target];
    if (key && key in row) {
      const hit = db[target]?.find((r) => r.id === row[key]);
      out[alias ?? target] = hit ? embed(target, hit, inner) : null;
    } else {
      const back = PARENT[table];
      out[alias ?? target] = (db[target] ?? [])
        .filter((r) => r[back] === row.id)
        .map((r) => embed(target, r, inner));
    }
  }
  return out;
}

const like = (value: unknown, pattern: string) =>
  String(value ?? "").toLowerCase().includes(pattern.replace(/[%"*]/g, "").toLowerCase());
const cmp = (a: unknown, b: unknown) => {
  const x = a as string, y = b as string;
  return x === y ? 0 : x == null ? 1 : y == null ? -1 : x > y ? 1 : -1;
};
let serial = 0;

class Query implements PromiseLike<Row> {
  private tests: ((r: Row) => boolean)[] = [];
  private sorts: [string, boolean][] = [];
  private cols = "*";
  private head = false;
  private from?: number;
  private to?: number;
  private one: false | "single" | "maybe" = false;
  private action: "read" | "insert" | "update" | "delete" | "upsert" = "read";
  private payload: Row[] = [];
  constructor(private table: string) {}

  select(cols = "*", opts: Row = {}) { this.cols = cols; this.head = !!opts.head; return this; }
  insert(v: Row | Row[]) { this.action = "insert"; this.payload = [v].flat(); return this; }
  upsert(v: Row | Row[]) { this.action = "upsert"; this.payload = [v].flat(); return this; }
  update(v: Row) { this.action = "update"; this.payload = [v]; return this; }
  delete() { this.action = "delete"; return this; }
  private test(fn: (r: Row) => boolean) { this.tests.push(fn); return this; }
  eq(k: string, v: unknown) { return this.test((r) => !(k in r) || r[k] === v); }
  neq(k: string, v: unknown) { return this.test((r) => r[k] !== v); }
  gt(k: string, v: unknown) { return this.test((r) => r[k] != null && cmp(r[k], v) > 0); }
  gte(k: string, v: unknown) { return this.test((r) => r[k] != null && cmp(r[k], v) >= 0); }
  lt(k: string, v: unknown) { return this.test((r) => r[k] != null && cmp(r[k], v) < 0); }
  lte(k: string, v: unknown) { return this.test((r) => r[k] != null && cmp(r[k], v) <= 0); }
  in(k: string, v: unknown[]) { return this.test((r) => v.includes(r[k])); }
  is(k: string, v: unknown) { return this.test((r) => (r[k] ?? null) === v); }
  not(k: string, op: string, v: unknown) { return this.test((r) => (op === "is" ? (r[k] ?? null) !== v : r[k] !== v)); }
  ilike(k: string, v: string) { return this.test((r) => like(r[k], v)); }
  filter(k: string, _op: string, v: unknown) { return this.eq(k, v); }
  match(v: Row) { Object.entries(v).forEach(([k, x]) => this.eq(k, x)); return this; }
  or(expr: string, opts: Row = {}) {
    const checks = expr.split(",").map((e) => e.match(/^(\w+)\.(\w+)\.(.*)$/)).filter(Boolean) as RegExpMatchArray[];
    const table = opts.referencedTable ?? opts.foreignTable;
    return this.test((r) => {
      const row = table ? (db.contacts.find((c) => c.id === r.contact_id) ?? {}) : r;
      return checks.some(([, k, op, v]) => (op === "ilike" ? like(row[k], v) : String(row[k]) === v));
    });
  }
  order(k: string, o: Row = {}) { this.sorts.push([k, o.ascending !== false]); return this; }
  limit(n: number) { this.from = 0; this.to = n - 1; return this; }
  range(a: number, b: number) { this.from = a; this.to = b; return this; }
  abortSignal() { return this; }
  returns() { return this; }
  single() { this.one = "single"; return this; }
  maybeSingle() { this.one = "maybe"; return this; }

  private run(): Row {
    const rows = (db[this.table] ??= []);
    let hit: Row[];
    if (this.action === "insert" || this.action === "upsert") {
      hit = this.payload.map((v) => {
        const now = new Date().toISOString();
        const row = { id: `new-${++serial}`, created_at: now, updated_at: now, ...v };
        rows.push(row);
        return row;
      });
    } else {
      hit = rows.filter((r) => this.tests.every((t) => t(r)));
      if (this.action === "update") hit.forEach((r) => Object.assign(r, this.payload[0]));
      if (this.action === "delete") db[this.table] = rows.filter((r) => !hit.includes(r));
    }
    // Filler history only feeds the charts; keep it out of open threads.
    if (this.table === "messages" && this.cols === "*") hit = hit.filter((r) => !r.history);
    const count = hit.length;
    if (this.sorts.length)
      hit = [...hit].sort((a, b) => {
        for (const [k, up] of this.sorts) {
          const c = cmp(a[k], b[k]);
          if (c) return up ? c : -c;
        }
        return 0;
      });
    if (this.from !== undefined) hit = hit.slice(this.from, this.to! + 1);
    const data = hit.map((r) => embed(this.table, r, this.cols));
    if (this.head) return { data: null, error: null, count };
    if (this.one) {
      const error = !data[0] && this.one === "single" ? { message: "Not found", code: "PGRST116" } : null;
      return { data: data[0] ?? null, error, count };
    }
    return { data, error: null, count };
  }
  then<A = Row, B = never>(ok?: ((v: Row) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return new Promise<Row>((resolve) => setTimeout(() => resolve(this.run()), 60)).then(ok, bad);
  }
}

const user = { id: ME, email: "meera@example.com", user_metadata: { full_name: "Meera Iyer" }, app_metadata: {}, aud: "authenticated", created_at: "2026-01-01T00:00:00Z" };
const signedOut = () => typeof location !== "undefined" && /\/(login|signup|forgot-password|join|reset-password)/.test(location.pathname + location.hash);
const session = () => (signedOut() ? null : { access_token: "sample", refresh_token: "sample", user });
const ok = (data: unknown) => Promise.resolve({ data, error: null });
const channel = () => {
  const ch = {
    on: () => ch,
    subscribe: (cb?: (s: string) => void) => { setTimeout(() => cb?.("SUBSCRIBED"), 0); return ch; },
    unsubscribe: () => ok(null), send: () => ok(null), track: () => ok(null),
  };
  return ch;
};

export const demoClient = {
  from: (table: string) => new Query(table),
  rpc: (name: string, args: Row = {}) => {
    if (name === "filter_contacts_by_tags") {
      const wanted: string[] = Object.values(args).find(Array.isArray) ?? [];
      const ids = new Set(db.contact_tags.filter((c) => wanted.includes(c.tag_id)).map((c) => c.contact_id));
      const rows = db.contacts.filter((c) => ids.has(c.id));
      return ok(rows.map((contact) => ({ ...contact, contact, total_count: rows.length })));
    }
    return ok(null);
  },
  channel,
  removeChannel: () => ok(null),
  removeAllChannels: () => ok(null),
  auth: {
    getSession: () => ok({ session: session() }),
    getUser: () => ok({ user: session()?.user ?? null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signOut: () => ok(null),
    signInWithPassword: () => ok({ user, session: { user } }),
    signUp: () => ok({ user, session: null }),
    resetPasswordForEmail: () => ok({}),
    updateUser: () => ok({ user }),
    setSession: () => ok({ session: { user } }),
    exchangeCodeForSession: () => ok({ session: { user } }),
  },
  storage: {
    from: () => ({
      upload: () => ok({ path: "sample.png" }),
      remove: () => ok(null),
      getPublicUrl: () => ({ data: { publicUrl: "" } }),
    }),
  },
};
