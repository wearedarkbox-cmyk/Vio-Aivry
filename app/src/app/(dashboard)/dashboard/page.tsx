"use client"

import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useState } from 'react'
import { ActivityFeed } from '@/components/dashboard/activity-feed'
import { PipelineValue } from '@/components/dashboard/pipeline-value'
import { ResponseTimeChart } from '@/components/dashboard/response-time-chart'
import { Skeleton } from '@/components/dashboard/skeleton'
import { TodayFigures } from '@/components/dashboard/today-figures'
import { UpcomingAppointments } from '@/components/dashboard/upcoming-appointments'
import { WaitingList } from '@/components/dashboard/waiting-list'
import { Briefcase, ChevronDown, Radio, UserPlus, Zap } from '@/components/icons'
import MetricCard from '@/components/kokonutui/metric-card'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { PageHeader, Panel } from '@/components/ui/panel'
import { useAuth } from '@/hooks/use-auth'
import {
  loadActivity,
  loadConversationsSeries,
  loadMetrics,
  loadPipelineDonut,
  loadResponseTime,
  loadUpcomingAppointments,
  loadWaiting,
} from '@/lib/dashboard/queries'
import type {
  ActivityItem,
  ConversationsSeriesPoint,
  MetricsBundle,
  PipelineDonutData,
  ResponseTimeSummary,
  UpcomingAppointment,
  WaitingData,
} from '@/lib/dashboard/types'
import { createClient } from '@/lib/supabase/client'

const RANGES = [7, 30, 90]

const CREATE = [
  { key: 'newContact', href: '/contacts', icon: UserPlus },
  { key: 'newDeal', href: '/pipelines', icon: Briefcase },
  { key: 'newBroadcast', href: '/broadcasts/new', icon: Radio },
  { key: 'newAutomation', href: '/automations/new', icon: Zap },
] as const

/** `undefined` while loading, `null` when the query failed. */
type Loaded<T> = T | null | undefined

export default function DashboardPage() {
  const t = useTranslations('Dashboard.page')
  const tActions = useTranslations('Dashboard.quickActions')
  const tChart = useTranslations('Dashboard.conversationsChart')
  const router = useRouter()
  const { profile, defaultCurrency } = useAuth()

  const [waiting, setWaiting] = useState<Loaded<WaitingData>>()
  const [metrics, setMetrics] = useState<Loaded<MetricsBundle>>()
  const [pipeline, setPipeline] = useState<Loaded<PipelineDonutData>>()
  const [responseTime, setResponseTime] = useState<Loaded<ResponseTimeSummary>>()
  const [appointments, setAppointments] = useState<Loaded<UpcomingAppointment[]>>()
  const [activity, setActivity] = useState<Loaded<ActivityItem[]>>()

  const [range, setRange] = useState(30)
  // Every range already opened stays in memory, so going back is instant.
  const [series, setSeries] = useState<Record<number, ConversationsSeriesPoint[]>>({})
  const [seriesLoading, setSeriesLoading] = useState(true)

  // The chart compares with the period before, so it asks for twice the days.
  const loadSeries = useCallback((days: number) => {
    return loadConversationsSeries(createClient(), days * 2)
      .then((s) => setSeries((prev) => ({ ...prev, [days]: s })))
      .catch((err) => console.error('[dashboard] series failed:', err))
      .finally(() => setSeriesLoading(false))
  }, [])

  useEffect(() => {
    const db = createClient()
    // Each block fills in on its own, so one slow query holds up nothing else.
    const fill = <T,>(name: string, query: Promise<T>, set: (v: T | null) => void) => {
      void query.then(set).catch((err) => {
        console.error(`[dashboard] ${name} failed:`, err)
        set(null)
      })
    }
    fill('waiting', loadWaiting(db), setWaiting)
    fill('metrics', loadMetrics(db), setMetrics)
    fill('pipeline', loadPipelineDonut(db), setPipeline)
    fill('response time', loadResponseTime(db), setResponseTime)
    fill('appointments', loadUpcomingAppointments(db), setAppointments)
    fill('activity', loadActivity(db, 50), setActivity)
    void loadSeries(30)
  }, [loadSeries])

  const handleRangeChange = (days: number) => {
    setRange(days)
    if (!series[days]) {
      setSeriesLoading(true)
      void loadSeries(days)
    }
  }

  const firstName = profile?.full_name?.trim().split(/\s+/)[0]
  // While a new range loads, the previous one stays on screen.
  const shownRange = series[range] ? range : Number(Object.keys(series)[0])
  const shownSeries = series[shownRange]

  return (
    <div className="space-y-5">
      <PageHeader
        actions={
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button size="lg" />}>
              {t('create')}
              <ChevronDown className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              {CREATE.map(({ key, href, icon: Icon }) => (
                <DropdownMenuItem key={key} onClick={() => router.push(href)}>
                  <Icon className="size-4.5" />
                  {tActions(key)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        }
        className="pb-1"
        description={t('today')}
        title={firstName ? t('welcome', { name: firstName }) : t('title')}
      />

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="grid lg:col-span-6 xl:col-span-7">
          <WaitingList data={waiting ?? null} loading={waiting === undefined} />
        </div>
        <div className="grid lg:col-span-6 xl:col-span-5">
          <TodayFigures
            currency={defaultCurrency}
            loading={metrics === undefined}
            metrics={metrics ?? null}
          />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <Panel className="lg:col-span-8">
          {shownSeries ? (
            <MetricCard
              data={shownSeries.map((p) => ({
                date: p.day,
                parts: [p.incoming, p.outgoing],
              }))}
              label={tChart('title')}
              loading={seriesLoading}
              onPeriodChange={handleRangeChange}
              period={shownRange}
              periods={RANGES}
              segments={[tChart('incoming'), tChart('outgoing')]}
            />
          ) : seriesLoading ? (
            <Skeleton className="h-80" />
          ) : (
            <p className="text-sm text-muted-foreground">{t('updatedError')}</p>
          )}
        </Panel>
        <div className="grid lg:col-span-4">
          <UpcomingAppointments
            items={appointments ?? null}
            loading={appointments === undefined}
          />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="grid lg:col-span-5">
          <PipelineValue
            currency={defaultCurrency}
            data={pipeline ?? null}
            loading={pipeline === undefined}
          />
        </div>
        <div className="grid lg:col-span-7">
          <ResponseTimeChart
            data={responseTime ?? null}
            loading={responseTime === undefined}
          />
        </div>
      </div>

      <ActivityFeed items={activity ?? null} loading={activity === undefined} />
    </div>
  )
}
