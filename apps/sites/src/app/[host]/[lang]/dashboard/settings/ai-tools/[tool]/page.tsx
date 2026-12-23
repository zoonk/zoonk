import { ToolGuide } from "@/components/dashboard/settings/tool-guide";
import { MCP_URL } from "@zoonk/auth/brand-access-contract";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { DashboardChildPage } from "@zoonk/dashboard/page/child-page";
import { readyOrMissing } from "@zoonk/dashboard/page/dashboard-answer";
import { RowsSkeleton } from "@zoonk/dashboard/page/rows-skeleton";
import { SubscribeInvite } from "@zoonk/dashboard/page/subscribe-invite";
import {
  ANTIGRAVITY_INSTALL,
  CHATGPT_PLUGINS_URL,
  COMMAND_LINE_LOGIN,
  GROK_CONNECTORS_URL,
  getGrokBuildInstallUrl,
  getMuseCodeInstall,
} from "@zoonk/utils/company-ai-tools";
import { BRANDS_URL } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/settings/ai-tools/[tool]">;

export function generateStaticParams() {
  return ["chatgpt", "grok", "muse", "antigravity", "command-line"].map((tool) => ({ tool }));
}

function getGuide(page: string): string {
  return `${BRANDS_URL}/docs/${page}`;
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
        others: [{ href: getGuide("chatgpt"), label: "Codex", place: "terminal" as const }],
        steps: [
          t("In Plugins, choose + and Add custom MCP server."),
          t("Name it Zoonk, paste the address and choose OAuth."),
          t(
            "Choose “Create as a plugin”, then “I understand and want to continue”, and install it.",
          ),
          t("Log in to Zoonk and pick your company."),
          t("Start a new chat, type @ and pick Zoonk."),
        ],
        title: "ChatGPT",
      },
    ],
    [
      "grok",
      {
        copy: { label: t("Address"), value: MCP_URL },
        open: { href: GROK_CONNECTORS_URL, label: t("Open Grok") },
        others: [
          {
            href: getGrokBuildInstallUrl(MCP_URL),
            label: t("Grok Build app"),
            place: "app" as const,
          },
          { href: getGuide("grok"), label: t("Grok Build terminal"), place: "terminal" as const },
        ],
        steps: [
          t("In Connectors, choose New Connector, then Custom."),
          t("Paste the address."),
          t("Log in to Zoonk and pick your company."),
        ],
        title: "Grok",
      },
    ],
    [
      "muse",
      {
        copy: { label: t("Command"), value: getMuseCodeInstall(MCP_URL) },
        others: [{ href: getGuide("muse"), label: t("Muse app"), place: "app" as const }],
        steps: [
          t("Run the command in your terminal. You need Muse Code."),
          t("Your browser opens. Log in to Zoonk and pick your company."),
        ],
        title: "Muse",
      },
    ],
    [
      "antigravity",
      {
        copy: { label: t("Command"), value: ANTIGRAVITY_INSTALL },
        others: [
          { href: getGuide("antigravity"), label: t("Antigravity app"), place: "app" as const },
        ],
        steps: [
          t("Run the command in your terminal."),
          t("Open Antigravity there, type /plugin, open zoonk and choose Sign in."),
          t("Log in to Zoonk and pick your company."),
        ],
        title: "Antigravity",
      },
    ],
    [
      "command-line",
      {
        copy: { label: t("Command"), value: COMMAND_LINE_LOGIN },
        others: [
          {
            href: getGuide("command-line"),
            label: t("Command line guide"),
            place: "terminal" as const,
          },
        ],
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
