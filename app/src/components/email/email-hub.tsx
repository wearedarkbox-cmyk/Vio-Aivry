"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { Plus, Settings } from "@/components/icons";
import { SmoothTabs } from "@/components/kokonutui/smooth-tabs";
import { Button, buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/panel";

import { CampaignDialog } from "./campaign-dialog";
import { CampaignList } from "./campaign-list";
import { type EmailCampaign, type EmailThread, emailApi } from "./email";
import { EmailChat } from "./email-chat";
import { SummaryList } from "./summary-list";

type Tab = "chat" | "campaigns" | "summaries";

/** Email chat, bulk email and summaries, at /broadcasts?channel=email. */
export function EmailHub() {
  const [tab, setTab] = useState<Tab>("chat");
  const [campaigns, setCampaigns] = useState<EmailCampaign[] | null>(null);
  const [threads, setThreads] = useState<EmailThread[] | null>(null);
  const [composing, setComposing] = useState(false);

  const loadCampaigns = useCallback(async () => {
    const data = await emailApi<{ broadcasts?: EmailCampaign[] }>("broadcasts");
    setCampaigns(data?.broadcasts ?? []);
  }, []);

  const loadThreads = useCallback(async () => {
    const data = await emailApi<{ threads?: EmailThread[] }>("threads");
    setThreads(data?.threads ?? []);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadCampaigns();
    void loadThreads();
  }, [loadCampaigns, loadThreads]);

  const sent = campaigns?.reduce((n, c) => n + (c.sentCount || 0), 0);

  return (
    <div>
      <PageHeader
        actions={
          <>
            <Link
              className={buttonVariants({ variant: "outline" })}
              href="/settings?tab=email"
            >
              <Settings className="size-4" />
              Mail settings
            </Link>
            <Button onClick={() => setComposing(true)}>
              <Plus className="size-4" />
              New email campaign
            </Button>
          </>
        }
        description={
          sent === undefined || threads === null
            ? "Answer customer emails and send personal emails in bulk."
            : `${sent.toLocaleString()} campaign emails sent. ${threads.length.toLocaleString()} incoming emails summarised.`
        }
        title="Email Hub"
      />
      <SmoothTabs
        className="mt-6 max-w-full"
        items={[
          { id: "chat", title: "Email chat" },
          { id: "campaigns", title: "Campaigns", count: campaigns?.length },
          { id: "summaries", title: "Summaries", count: threads?.length },
        ]}
        label="Email Hub sections"
        onChange={(id) => {
          setTab(id as Tab);
          if (id === "campaigns") void loadCampaigns();
          if (id === "summaries") void loadThreads();
        }}
        panelId="email-hub-panel"
        value={tab}
      />
      <div className="mt-4" id="email-hub-panel" role="tabpanel">
        {tab === "chat" && <EmailChat onReceived={loadThreads} />}
        {tab === "campaigns" && (
          <CampaignList
            campaigns={campaigns}
            onCreate={() => setComposing(true)}
          />
        )}
        {tab === "summaries" && <SummaryList threads={threads} />}
      </div>
      {composing && (
        <CampaignDialog
          onClose={() => setComposing(false)}
          onSent={() => {
            setComposing(false);
            setTab("campaigns");
            void loadCampaigns();
          }}
        />
      )}
    </div>
  );
}
