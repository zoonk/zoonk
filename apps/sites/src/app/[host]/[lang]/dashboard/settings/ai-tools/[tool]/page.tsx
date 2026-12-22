import { DashboardChildPage } from "@/components/dashboard/dashboard-page";
import { RowsSkeleton } from "@/components/dashboard/rows-skeleton";
import { ToolGuide } from "@/components/dashboard/settings/tool-guide";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { MCP_URL } from "@zoonk/auth/brand-access-contract";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import {
  CHATGPT_PLUGINS_URL,
  COMMAND_LINE_LOGIN,
  GROK_CONNECTORS_URL,
} from "@zoonk/utils/company-ai-tools";
import { BRANDS_URL } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/settings/ai-tools/[tool]">;

export function generateStaticParams() {
  return ["chatgpt", "grok", "command-line"].map((tool) => ({ tool }));
}

async function SubscribedGuide(guide: React.ComponentProps<typeof ToolGuide>) {
  const { person, subscribed } = await getBrandDashboard().then(readyOrMissing);

  return subscribed ? (
    <ToolGuide {...guide} />
  ) : (
    <SubscribeInvite isMain isOwner={person.role === "owner"} reason="tools" />
  );
}

/** How to connect a tool that has no link of its own to fill our address in. */
export default async function ToolPage({ params }: Props) {
  const [t, { tool }] = await Promise.all([getExtracted(), params]);

  const guides = new Map([
    [
      "chatgpt",
      {
        copy: { label: t("Address"), value: MCP_URL },
        open: { href: CHATGPT_PLUGINS_URL, label: t("Open ChatGPT") },
        steps: [
          t("In Plugins, choose + and Add custom MCP server."),
          t("Name it Zoonk, paste the address and choose OAuth."),
          t("Review the warning, choose Create as a plugin and install it."),
          t("Log in to Zoonk and pick your company."),
        ],
        title: "ChatGPT",
      },
    ],
    [
      "grok",
      {
        copy: { label: t("Address"), value: MCP_URL },
        open: { href: GROK_CONNECTORS_URL, label: t("Open Grok") },
        steps: [
          t("In Connectors, choose New Connector, then Custom."),
          t("Paste the address."),
          t("Log in to Zoonk and pick your company."),
        ],
        title: "Grok",
      },
    ],
    [
      "command-line",
      {
        copy: { label: t("Command"), value: COMMAND_LINE_LOGIN },
        guide: { href: `${BRANDS_URL}/docs/command-line`, label: t("Command line guide") },
        steps: [
          t("Run the command in your terminal. You need Node.js 24 or later."),
          t("Your browser opens. Check that it shows the same code, and approve."),
        ],
        title: t("Command line"),
      },
    ],
  ]);

  const guide = guides.get(tool);

  if (!guide) {
    notFound();
  }

  const { title, ...steps } = guide;

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/settings/ai-tools", label: t("Your AI tools") }}
      measure="column"
      title={title}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <SubscribedGuide {...steps} />
      </Suspense>
    </DashboardChildPage>
  );
}
