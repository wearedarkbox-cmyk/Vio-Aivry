"use client";

// ============================================================
// InviteMemberDialog
//
// Two-step modal:
//   1. Form  — role + expiry + optional label → POST creates the invite.
//   2. Result — the share URL, returned ONCE. Copy-to-clipboard, plus a
//              "Send via WhatsApp" deep link that pre-fills wa.me with
//              a friendly message containing the URL.
//
// The plaintext token is server-stored only as a SHA-256 hash, so once
// the result step is dismissed the link is gone forever — the dialog
// shouts this in copy.
// ============================================================

import { useState } from "react";
import { toast } from "sonner";
import { Copy, Loader2, Mail, MessageCircle } from "@/components/icons";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTranslations } from "next-intl";
import { useAuth } from "@/hooks/use-auth";

type InviteRole = "admin" | "agent" | "viewer";

interface InviteMemberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called after a successful create so the parent re-fetches the
   *  pending-invitations list. */
  onCreated: () => void;
}

const EXPIRY_OPTIONS = [
  { value: "1", labelKey: "days1" },
  { value: "7", labelKey: "days7" },
  { value: "30", labelKey: "days30" },
];

// Server caps label at 80 chars (see src/app/api/account/invitations/route.ts).
// Mirror it on the client so we short-circuit before the round-trip
// rather than letting the user submit and bounce off a 400.
const MAX_LABEL_LEN = 80;

interface CreatedInvite {
  url: string;
  role: InviteRole;
  expiresInDays: number;
  /** Snapshotted at creation time so a later account rename can't
   *  retroactively change the wa.me message text on the result step. */
  accountName: string;
  emailedTo?: string | null;
}

export function InviteMemberDialog({
  open,
  onOpenChange,
  onCreated,
}: InviteMemberDialogProps) {
  const t = useTranslations("Settings.invite");
  const tRoles = useTranslations("Settings.roles");
  const { account } = useAuth();
  const [role, setRole] = useState<InviteRole>("agent");
  const [expiry, setExpiry] = useState<string>("7");
  const [label, setLabel] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<CreatedInvite | null>(null);

  function reset() {
    setRole("agent");
    setExpiry("7");
    setLabel("");
    setInviteEmail("");
    setResult(null);
    setSubmitting(false);
  }

  async function handleCreate() {
    // Mirror the server's max-length check so we don't ship an
    // obviously-too-long label across the wire just to bounce off
    // a 400. The Input also has a `maxLength={MAX_LABEL_LEN}` cap
    // but a paste can land an over-limit string into state before
    // the limit kicks in on the next keystroke — this is the safety
    // net for that path.
    const trimmedLabel = label.trim();
    if (trimmedLabel.length > MAX_LABEL_LEN) {
      toast.error(t("labelTooLong", { max: MAX_LABEL_LEN }));
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/account/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          expiresInDays: Number(expiry),
          label: trimmedLabel || undefined,
        }),
      });

      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        toast.error(payload.error || "Failed to create invitation");
        return;
      }

      const data = (await res.json()) as {
        url: string;
        expiresInDays: number;
      };

      const accountName = account?.name ?? "our Vio CRM account";
      const trimmedEmail = inviteEmail.trim();
      const query = new URLSearchParams();
      if (trimmedEmail) query.set("email", trimmedEmail);
      if (trimmedLabel) query.set("name", trimmedLabel);
      const inviteUrl = query.toString()
        ? `${data.url}?${query.toString()}`
        : data.url;
      let emailedTo: string | null = null;

      if (trimmedEmail) {
        try {
          const emailRes = await fetch("/api/email/send", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              to: trimmedEmail,
              subject: `You're invited to join ${accountName} on Vio CRM`,
              text: `Hi${trimmedLabel ? ` ${trimmedLabel}` : ""},\n\nYou have been invited to join ${accountName} as ${role} on Vio CRM.\n\nAccept your invitation and set your password here (valid for ${data.expiresInDays} day(s)):\n${inviteUrl}\n`,
              html: `<div style="font-family: Arial, sans-serif; font-size: 15px; line-height: 1.6; color: #1e293b;">
                <p>Hi${trimmedLabel ? ` ${trimmedLabel}` : ""},</p>
                <p>You have been invited to join <strong>${accountName}</strong> as <strong>${role}</strong> on Vio CRM.</p>
                <p><a href="${inviteUrl}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">Accept invitation</a></p>
                <p style="font-size:13px;color:#64748b;">Or copy this link (valid for ${data.expiresInDays} day(s)):<br/>${inviteUrl}</p>
              </div>`,
            }),
          });
          if (emailRes.ok) {
            emailedTo = trimmedEmail;
            toast.success(`Invitation email sent to ${trimmedEmail}`);
          } else {
            const errData = await emailRes.json().catch(() => ({}));
            toast.warning(
              errData.error ||
                "Invite link created, but sending the email failed. Copy the link below to share manually.",
            );
          }
        } catch {
          toast.warning(
            "Invite link created, but could not send the email. Copy the link below to share manually.",
          );
        }
      }

      setResult({
        url: inviteUrl,
        role,
        expiresInDays: data.expiresInDays,
        accountName,
        emailedTo,
      });
      onCreated();
    } catch (err) {
      console.error("[InviteMemberDialog] create error:", err);
      toast.error("Could not reach the server. Try again?");
    } finally {
      setSubmitting(false);
    }
  }

  async function copyToClipboard() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.url);
      toast.success(t("copied"));
    } catch {
      // Most likely "not in a secure context" — happens on http://
      // local IPs. Surface the link in the toast so the admin can
      // hand-copy it.
      toast.error(t("clipboardBlocked"));
    }
  }

  function whatsappShareUrl(url: string): string {
    // Include the account name so the recipient knows which team
    // they're being invited to before clicking through. This matters
    // for users in multi-team contexts where "our wacrm account"
    // wouldn't be enough to disambiguate.
    const accountName = result?.accountName ?? "our wacrm account";
    const message = t("whatsappMessage", {
      accountName,
      expiresInDays: result?.expiresInDays ?? 0,
      url,
    });
    return `https://wa.me/?text=${encodeURIComponent(message)}`;
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Reset state when the dialog closes — both for cancel and
        // for dismissal after a successful create. The plaintext URL
        // is intentionally NOT preserved across opens.
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md">
        {result ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {t("inviteCreated")}
              </DialogTitle>
              <DialogDescription>
                {t.rich("inviteCreatedDesc", {
                  role: tRoles(result.role),
                  days: result.expiresInDays,
                  bold: (chunks: React.ReactNode) => <strong>{chunks}</strong>,
                })}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-2">
              <Label>{t("inviteLink")}</Label>
              <div className="flex gap-2">
                <Input
                  aria-label={t("inviteLink")}
                  readOnly
                  value={result.url}
                  className="tabular-nums"
                  onFocus={(e) => e.currentTarget.select()}
                />
                <Button
                  type="button"
                  onClick={copyToClipboard}
                  className="shrink-0"
                >
                  <Copy className="size-4" />
                  {t("copy")}
                </Button>
              </div>

              {result.emailedTo && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
                  <Mail className="size-4 shrink-0" />
                  <span>
                    Invitation email sent to <strong>{result.emailedTo}</strong>
                  </span>
                </div>
              )}

              <div className="rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
                <strong className="font-medium text-amber-100">
                  {t("saveLinkNow")}
                </strong>{" "}
                {t("saveLinkHint")}
              </div>

              {/* Anchor styled with `buttonVariants` rather than wrapping
                  in <Button asChild>. The app Button is the Base UI
                  ButtonPrimitive — it has no Radix-style asChild slot.
                  Direct anchor preserves right-click "Open in new tab"
                  behaviour too. */}
              <a
                href={whatsappShareUrl(result.url)}
                target="_blank"
                rel="noreferrer noopener"
                className={buttonVariants({
                  variant: "outline",
                  className: "w-full",
                })}
              >
                <MessageCircle className="size-4" />
                {t("sendViaWhatsApp")}
              </a>
            </div>

            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>{t("done")}</Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t("dialogTitle")}</DialogTitle>
              <DialogDescription>{t("dialogDesc")}</DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>{t("roleLabel")}</Label>
                <Select
                  value={role}
                  onValueChange={(v) => v && setRole(v as InviteRole)}
                >
                  <SelectTrigger aria-label={t("roleLabel")} className="w-full">
                    <SelectValue>{tRoles(role)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="admin">{tRoles("admin")}</SelectItem>
                    <SelectItem value="agent">{tRoles("agent")}</SelectItem>
                    <SelectItem value="viewer">{tRoles("viewer")}</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-sm text-muted-foreground">
                  {tRoles(
                    `${role}Hint` as "adminHint" | "agentHint" | "viewerHint",
                  )}
                </p>
              </div>

              <div className="space-y-2">
                <Label>{t("validForLabel")}</Label>
                <Select value={expiry} onValueChange={(v) => v && setExpiry(v)}>
                  <SelectTrigger
                    aria-label={t("validForLabel")}
                    className="w-full"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EXPIRY_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {t(opt.labelKey as Parameters<typeof t>[0])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>
                  Teammate email{" "}
                  <span className="text-xs text-muted-foreground">
                    {t("optional")}
                  </span>
                </Label>
                <Input
                  aria-label="Teammate email"
                  placeholder="teammate@company.com"
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                />
                <p className="text-sm text-muted-foreground">
                  If provided, Vio will email the invite link automatically.
                </p>
              </div>

              <div className="space-y-2">
                <Label>
                  {t("labelTitle")}{" "}
                  <span className="text-xs text-muted-foreground">
                    {t("optional")}
                  </span>
                </Label>
                <Input
                  aria-label={t("labelTitle")}
                  placeholder={t("labelPlaceholder")}
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  maxLength={MAX_LABEL_LEN}
                />
                <p className="text-sm text-muted-foreground">
                  {t("labelHint")}
                </p>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {t("cancel")}
              </Button>
              <Button onClick={handleCreate} disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    {t("creating")}
                  </>
                ) : (
                  t("generateLink")
                )}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
