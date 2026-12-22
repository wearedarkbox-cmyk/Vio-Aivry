import { toast } from "sonner";

/* The shapes the Vio email service reads and returns. */

export interface EmailSummary {
  summary?: string;
  intent?: string;
  sentiment?: string;
  actionItems?: string[];
  suggestedReply?: string;
}

export interface EmailMessage {
  id: string;
  sender_type: "customer" | "ai" | "agent";
  from?: string;
  body: string;
  sentAt: string;
}

export interface EmailConversation {
  id: string;
  contact: { name?: string; email: string; company?: string };
  subject: string;
  unread?: boolean;
  aiAutoReplyDisabled?: boolean;
  assignedAgent?: string | null;
  lastMessageAt: string;
  messages: EmailMessage[];
  summary?: EmailSummary | null;
}

export interface EmailCampaign {
  id: string;
  name?: string;
  subject?: string;
  status: string;
  sentCount?: number;
  failedCount?: number;
  totalCount?: number;
  createdAt: string;
}

export interface EmailThread {
  id: string;
  from: string;
  subject: string;
  receivedAt: string;
  summary?: EmailSummary | null;
  aiReplySent?: boolean;
}

/** Calls the email service; shows the problem and returns null when it fails. */
export async function emailApi<T>(
  path: string,
  body?: unknown,
  problem = "That didn't work. Check your connection and try again.",
): Promise<T | null> {
  try {
    const res = await fetch(
      `/api/email/${path}`,
      body === undefined
        ? undefined
        : {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          },
    );
    const data = await res.json();
    if (!res.ok || data.success === false) {
      toast.error(data.error || problem);
      return null;
    }
    return data as T;
  } catch {
    toast.error(problem);
    return null;
  }
}

export interface RecipientPerson {
  email: string;
  name: string;
  company: string;
  source?: "contacts" | "appointments" | "manual" | "csv";
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

/** Fills {{first_name}} and friends the way the server does. */
export function personalise(
  template: string,
  person: { email: string; name: string; company: string },
) {
  const rawName = (person.name || "").trim();
  const hasRealName =
    Boolean(rawName) && rawName.toLowerCase() !== person.email.toLowerCase();
  const fullName = hasRealName ? rawName : "there";
  const firstName = hasRealName ? rawName.split(/\s+/)[0] || rawName : "there";

  return template
    .replace(/\{\{first_name\}\}/gi, firstName)
    .replace(/\{\{name\}\}/gi, fullName)
    .replace(/\{\{company\}\}/gi, person.company || "")
    .replace(/\{\{email\}\}/gi, person.email);
}

/** Parses pasted lines (comma, semicolon, or tab separated) into valid & invalid lists. */
export function parseRecipientsDetailed(
  text: string,
  source: RecipientPerson["source"] = "manual",
): { valid: RecipientPerson[]; invalid: string[] } {
  const valid: RecipientPerson[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const parts = line.split(/[,;\t]/).map((s) => s.trim().replace(/^["']|["']$/g, ""));
    const email = parts[0] || "";
    const lower = email.toLowerCase();

    // Skip common header rows like "email,name,company"
    if (lower === "email" || lower === "e-mail" || lower === "email address") {
      continue;
    }

    if (!isValidEmail(email)) {
      invalid.push(line);
      continue;
    }
    if (seen.has(lower)) continue;
    seen.add(lower);

    const name = parts[1] || "";
    const company = parts[2] || "";
    valid.push({
      email,
      name: name || email,
      company,
      source,
    });
  }

  return { valid, invalid };
}

/** One person per line: email, name, company. */
export function parseRecipients(text: string): RecipientPerson[] {
  return parseRecipientsDetailed(text).valid;
}

function splitCsvRow(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === "," || ch === ";" || ch === "\t") && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

/** Parses a CSV/TSV file with intelligent header detection. */
export function parseCsvRecipients(csv: string): {
  valid: RecipientPerson[];
  invalid: string[];
} {
  const lines = csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return { valid: [], invalid: [] };

  const firstCells = splitCsvRow(lines[0]).map((c) => c.toLowerCase());
  const emailIdx = firstCells.findIndex((c) =>
    ["email", "e-mail", "email address", "customer_email", "mail"].includes(c),
  );

  // If no header row detected, fall back to standard line parser
  if (emailIdx === -1) {
    return parseRecipientsDetailed(csv, "csv");
  }

  const nameIdx = firstCells.findIndex((c) =>
    ["name", "full_name", "full name", "customer_name", "contact"].includes(c),
  );
  const firstNameIdx = firstCells.findIndex((c) =>
    ["first_name", "first name", "firstname"].includes(c),
  );
  const lastNameIdx = firstCells.findIndex((c) =>
    ["last_name", "last name", "lastname"].includes(c),
  );
  const companyIdx = firstCells.findIndex((c) =>
    ["company", "organization", "org", "business", "account"].includes(c),
  );

  const valid: RecipientPerson[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();

  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvRow(lines[i]);
    const email = (cells[emailIdx] || "").trim();
    const lower = email.toLowerCase();
    if (!isValidEmail(email)) {
      invalid.push(lines[i]);
      continue;
    }
    if (seen.has(lower)) continue;
    seen.add(lower);

    let name = nameIdx >= 0 ? cells[nameIdx] || "" : "";
    if (!name && (firstNameIdx >= 0 || lastNameIdx >= 0)) {
      name = [
        firstNameIdx >= 0 ? cells[firstNameIdx] || "" : "",
        lastNameIdx >= 0 ? cells[lastNameIdx] || "" : "",
      ]
        .filter(Boolean)
        .join(" ");
    }
    const company = companyIdx >= 0 ? cells[companyIdx] || "" : "";
    valid.push({
      email,
      name: name || email,
      company,
      source: "csv",
    });
  }

  return { valid, invalid };
}
