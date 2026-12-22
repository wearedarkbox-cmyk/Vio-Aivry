'use client';

import { useEffect, useState } from 'react';

import { AgentTools } from '@/components/agents/agent-tools';
import { AiPlayground } from '@/components/agents/ai-playground';
import { AiUsageCard } from '@/components/agents/ai-usage';
import { AiConfig } from '@/components/settings/ai-config';
import { PageHeader } from '@/components/ui/panel';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/use-auth';
import { canEditSettings } from '@/lib/auth/roles';

type Tab = 'playground' | 'tools' | 'setup' | 'usage';

export default function AgentsPage() {
  const { accountRole } = useAuth();
  const canViewUsage = accountRole ? canEditSettings(accountRole) : false;
  const [tab, setTab] = useState<Tab>('playground');
  const [decided, setDecided] = useState(false);

  // First visit opens Setup. Once a key is saved, the Playground opens first.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/ai/config');
        const data = await res.json().catch(() => ({}));
        if (!cancelled) setTab(data?.configured ? 'playground' : 'setup');
      } catch {
        if (!cancelled) setTab('setup');
      } finally {
        if (!cancelled) setDecided(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div>
      <PageHeader
        description="Set up the agent that answers on WhatsApp, and try it here before it talks to customers."
        title="AI agents"
      />

      {decided && (
        <Tabs
          className="mt-6"
          onValueChange={(v) => setTab(v as Tab)}
          value={tab}
        >
          <TabsList className="no-scrollbar max-w-full justify-start overflow-x-auto">
            <TabsTrigger value="playground">Playground</TabsTrigger>
            <TabsTrigger value="tools">Tools</TabsTrigger>
            <TabsTrigger value="setup">Setup</TabsTrigger>
            {canViewUsage && <TabsTrigger value="usage">Usage</TabsTrigger>}
          </TabsList>

          <TabsContent className="mt-4" value="playground">
            <AiPlayground onGoToSetup={() => setTab('setup')} />
          </TabsContent>
          <TabsContent className="mt-4" value="tools">
            <AgentTools onGoToPlayground={() => setTab('playground')} />
          </TabsContent>
          <TabsContent className="mt-4" value="setup">
            <AiConfig />
          </TabsContent>
          {canViewUsage && (
            <TabsContent className="mt-4" value="usage">
              <AiUsageCard />
            </TabsContent>
          )}
        </Tabs>
      )}
    </div>
  );
}
