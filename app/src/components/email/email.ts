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

/** Fills {{first_name}} and friends the way the server does. */
export function personalise(
  template: string,
  person: { email: string; name: string; company: string },
) {
  return template
    .replace(/\{\{first_name\}\}/gi, person.name.split(" ")[0] || person.name)
    .replace(/\{\{name\}\}/gi, person.name)
    .replace(/\{\{company\}\}/gi, person.company)
    .replace(/\{\{email\}\}/gi, person.email);
}

/** One person per line: email, name, company. */
export function parseRecipients(text: string) {
  return text
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => {
      const [email, name, company] = line.split(",").map((s) => s.trim());
      return { email, name: name || email, company: company || "" };
    });
}
