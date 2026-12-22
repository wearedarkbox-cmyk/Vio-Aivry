'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { EmptyNote, Panel, PanelHeader } from '@/components/ui/panel';
import { StatusTag } from '@/components/ui/tag-chip';
import { createClient } from '@/lib/supabase/client';
import { Broadcast, BroadcastRecipient, RecipientStatus } from '@/types';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  ArrowLeft,
  Filter,
  Download,
  ChevronDown,
  Trash2,
} from '@/components/icons';
import { toast } from 'sonner';
import {
  getBroadcastStatus,
  getRecipientStatus,
} from '@/lib/broadcast-status';
import { useTranslations } from 'next-intl';

interface FunnelStep {
  label: string;
  value: number;
  tone?: 'bad';
}

/**
 * Where the broadcast stands: every stage as a number and a bar measured
 * against the people it was meant for.
 */
function Reach({ steps, total }: { steps: FunnelStep[]; total: number }) {
  const t = useTranslations('Broadcasts.detail');
  return (
    <dl className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
      {steps.map((step) => {
        const share = total > 0 ? step.value / total : 0;
        return (
          <div key={step.label} className="flex flex-col">
            <dt className="text-sm text-muted-foreground">{step.label}</dt>
            <dd className="mt-1 text-3xl leading-9 tabular-nums">
              {step.value.toLocaleString()}
            </dd>
            <dd
              aria-hidden="true"
              className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted"
            >
              <span
                className={cn(
                  'block h-full origin-left rounded-full transition-transform duration-300 ease-out motion-reduce:transition-none',
                  step.tone === 'bad' ? 'bg-destructive' : 'bg-primary'
                )}
                style={{ transform: `scaleX(${share})` }}
              />
            </dd>
            <dd className="mt-2 text-sm text-muted-foreground tabular-nums">
              {t('ofRecipients', {
                pct: Math.round(share * 100),
                total: total.toLocaleString(),
              })}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

const RECIPIENT_STATUSES: readonly RecipientStatus[] = [
  'pending',
  'sent',
  'delivered',
  'read',
  'replied',
  'failed',
];

/**
 * CSV export helper — RFC 4180 quoting. Quote every field so
 * commas/newlines/quotes round-trip cleanly.
 */
function toCsv(rows: string[][]): string {
  const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
  return rows.map((r) => r.map(escape).join(',')).join('\n');
}

function downloadBlob(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function day(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** "20 Dec, 13:23": compact enough for three columns side by side. */
function moment(iso?: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function BroadcastDetailPage() {
  const params = useParams();
  const router = useRouter();
  const t = useTranslations('Broadcasts.detail');
  const tStatus = useTranslations('Broadcasts.status');
  const broadcastId = params.id as string;

  const [broadcast, setBroadcast] = useState<Broadcast | null>(null);
  const [recipients, setRecipients] = useState<BroadcastRecipient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<RecipientStatus | 'all'>(
    'all',
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    async function fetchData() {
      try {
        const supabase = createClient();

        const { data: bc, error: bcError } = await supabase
          .from('broadcasts')
          .select('*')
          .eq('id', broadcastId)
          .single();

        if (bcError) throw bcError;
        setBroadcast(bc);

        const { data: recs, error: recsError } = await supabase
          .from('broadcast_recipients')
          .select('*, contact:contacts(*)')
          .eq('broadcast_id', broadcastId)
          .order('created_at', { ascending: false });

        if (recsError) throw recsError;
        setRecipients(recs ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : t('notFound'));
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, [broadcastId]);

  const filteredRecipients = useMemo(
    () =>
      statusFilter === 'all'
        ? recipients
        : recipients.filter((r) => r.status === statusFilter),
    [recipients, statusFilter],
  );

  function handleExport() {
    if (!broadcast) return;
    const header = [
      t('table.contact'),
      t('table.phone'),
      t('table.status'),
      t('table.sent'),
      t('table.delivered'),
      t('table.read'),
      t('table.error'),
    ];
    const rows = recipients.map((r) => [
      r.contact?.name ?? '',
      r.contact?.phone ?? '',
      r.status,
      r.sent_at ?? '',
      r.delivered_at ?? '',
      r.read_at ?? '',
      r.error_message ?? '',
    ]);
    const csv = toCsv([header, ...rows]);
    const safeName = broadcast.name.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase();
    downloadBlob(`broadcast-${safeName}-${broadcastId.slice(0, 8)}.csv`, csv);
  }

  async function handleDelete() {
    setDeleting(true);
    const supabase = createClient();
    // broadcast_recipients cascades on broadcasts.id (migration 001), so a
    // single delete is sufficient — the aggregate trigger in migration 003
    // is defined on broadcast_recipients but fires only on its own row
    // changes, not on a cascaded drop of the parent row.
    const { error: delErr } = await supabase
      .from('broadcasts')
      .delete()
      .eq('id', broadcastId);
    setDeleting(false);
    if (delErr) {
      toast.error(t('toastFailedDelete', { error: delErr.message }));
      return;
    }
    toast.success(t('toastDeleted'));
    router.push('/broadcasts');
  }

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="h-10 w-72 animate-pulse rounded-lg bg-muted" />
        <div className="h-48 animate-pulse rounded-2xl bg-card" />
        <div className="h-72 animate-pulse rounded-2xl bg-card" />
      </div>
    );
  }

  if (error || !broadcast) {
    return (
      <Panel>
        <EmptyNote
          title={error ? t('loadError') : t('notFound')}
          hint={error}
          action={
            <Button variant="outline" onClick={() => router.push('/broadcasts')}>
              {t('backToBroadcasts')}
            </Button>
          }
        />
      </Panel>
    );
  }

  const status = getBroadcastStatus(broadcast.status);

  const funnelSteps: FunnelStep[] = [
    { label: t('stats.sent'), value: broadcast.sent_count },
    { label: t('stats.delivered'), value: broadcast.delivered_count },
    { label: t('stats.read'), value: broadcast.read_count },
    { label: t('stats.replied'), value: broadcast.replied_count },
    { label: t('stats.failed'), value: broadcast.failed_count, tone: 'bad' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <Button
            variant="ghost"
            size="icon"
            className="-ml-2 mt-0.5"
            aria-label={t('backToBroadcasts')}
            onClick={() => router.push('/broadcasts')}
          >
            <ArrowLeft className="size-5" />
          </Button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="page-title">{broadcast.name}</h1>
              <StatusTag tone={status.tone}>{tStatus(status.label)}</StatusTag>
            </div>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {t('template', { name: broadcast.template_name })}.{' '}
              {t('createdAt', { date: day(broadcast.created_at) })}.
            </p>
          </div>
        </div>

        {/* Delete — inline-confirm pattern matches the pipeline-settings
            "Delete Pipeline" flow. Mid-send broadcasts can't be deleted
            because orphaning in-flight Meta messages would leave the
            funnel inconsistent. */}
        {confirmDelete ? (
          <div className="flex items-center gap-2 rounded-lg bg-destructive/10 py-1.5 pr-1.5 pl-3 text-sm">
            <span className="text-destructive">{t('deletePrompt')}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmDelete(false)}
              disabled={deleting}
            >
              {t('cancel')}
            </Button>
            <Button
              size="sm"
              onClick={handleDelete}
              disabled={deleting}
              variant="destructive"
            >
              {deleting ? t('deleting') : t('confirm')}
            </Button>
          </div>
        ) : (
          <Button
            variant="outline"
            size="sm"
            disabled={broadcast.status === 'sending'}
            onClick={() => setConfirmDelete(true)}
            title={
              broadcast.status === 'sending'
                ? t('cannotDeleteSending')
                : t('deleteHover')
            }
          >
            <Trash2 className="size-4" />
            {t('delete')}
          </Button>
        )}
      </div>

      <Panel>
        <PanelHeader
          title={t('funnel')}
          description={`${broadcast.total_recipients.toLocaleString()} ${t('stats.totalRecipients').toLowerCase()}`}
        />
        <Reach steps={funnelSteps} total={broadcast.total_recipients} />
      </Panel>

      {/* Recipients Table */}
      <div className="rounded-2xl bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-3 sm:px-6">
          <h2 className="text-lg leading-6 font-medium">
            {statusFilter !== 'all'
              ? t('recipientsHeader', { filtered: filteredRecipients.length, total: recipients.length })
              : t('recipientsHeaderAll', { total: recipients.length })}
          </h2>
          <div className="flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline"
                    size="sm"
                  />
                }
              >
                <Filter className="size-4" />
                {statusFilter === 'all'
                  ? t('allStatuses')
                  : tStatus(getRecipientStatus(statusFilter).label)}
                <ChevronDown className="size-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem
                  onClick={() => setStatusFilter('all')}
                  className={
                    statusFilter === 'all' ? 'text-primary' : 'text-popover-foreground'
                  }
                >
                  {t('allStatuses')}
                </DropdownMenuItem>
                {RECIPIENT_STATUSES.map((s) => (
                  <DropdownMenuItem
                    key={s}
                    onClick={() => setStatusFilter(s)}
                    className={
                      statusFilter === s
                        ? 'text-primary'
                        : 'text-popover-foreground'
                    }
                  >
                    {tStatus(getRecipientStatus(s).label)}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              variant="outline"
              size="sm"
              onClick={handleExport}
              disabled={recipients.length === 0}
            >
              <Download className="size-4" />
              {t('exportCsv')}
            </Button>
          </div>
        </div>

        {filteredRecipients.length === 0 ? (
          <EmptyNote
            className="px-5 sm:px-6"
            title={recipients.length === 0 ? t('noRecipients') : t('noRecipientsFilter')}
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('table.contact')}</TableHead>
                  <TableHead>{t('table.phone')}</TableHead>
                  <TableHead>{t('table.status')}</TableHead>
                  <TableHead>{t('table.sent')}</TableHead>
                  <TableHead>{t('table.delivered')}</TableHead>
                  <TableHead>{t('table.read')}</TableHead>
                  <TableHead>{t('table.error')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRecipients.map((recipient) => {
                  const rStatus = getRecipientStatus(recipient.status);
                  return (
                    <TableRow key={recipient.id} >
                      <TableCell className="font-medium text-foreground">
                        {recipient.contact?.name ?? 'Unknown'}
                      </TableCell>
                      <TableCell className="text-muted-foreground tabular-nums">
                        {recipient.contact?.phone ?? ''}
                      </TableCell>
                      <TableCell>
                        <StatusTag tone={rStatus.tone}>{tStatus(rStatus.label)}</StatusTag>
                      </TableCell>
                      <TableCell className="text-muted-foreground tabular-nums">
                        {moment(recipient.sent_at)}
                      </TableCell>
                      <TableCell className="text-muted-foreground tabular-nums">
                        {moment(recipient.delivered_at)}
                      </TableCell>
                      <TableCell className="text-muted-foreground tabular-nums">
                        {moment(recipient.read_at)}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-destructive">
                        {recipient.error_message ?? ''}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}
