import { AskYourAI, ThenAskYourAI } from "@/components/dashboard/courses/ask-your-ai";
import { DashboardChildPage } from "@/components/dashboard/dashboard-page";
import { getOwnToolKinds } from "@/components/dashboard/settings/tool-kinds";
import { ToolList } from "@/components/dashboard/settings/tool-list";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { MCP_URL } from "@zoonk/auth/brand-access-contract";
import { listBrandConnections } from "@zoonk/core/brands/connections/list-connections";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function YourAI() {
  const [t, { connections }, { company, person, subscribed }] = await Promise.all([
    getExtracted(),
    listBrandConnections().then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  if (!subscribed) {
    return <SubscribeInvite isMain isOwner={person.role === "owner"} reason="tools" />;
  }

  const words = t({
    description:
      "What a person pastes into their own AI, such as Claude, to have it write a course. {company} is the company and {address} its page, like acme.zoonk.app.",
    message:
      "Write a course for {company}’s Zoonk page, {address}. Look at what customers struggle with, our sources and the courses we already have, then suggest one and its lessons. Once I agree, write it and give me the link to approve it.",
    values: { address: company.address, company: company.name },
  });

  const own = getOwnToolKinds(connections, person.id);

  return own.length > 0 ? (
    <AskYourAI words={words} />
  ) : (
    <>
      <ToolList connected={own} mcpUrl={MCP_URL} />
      <ThenAskYourAI words={words} />
    </>
  );
}

/** What to ask an AI the company already uses, so it writes the course. */
export default async function YourAIPage() {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/courses/new", label: t("New course") }}
      className="gap-10"
      measure="column"
      title={t({
        description:
          "Title of the page with a request to paste into your own AI, such as Claude, so it writes a new course. “Ask” is asking it to do something, never asking it a question.",
        message: "Ask your own AI",
      })}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <YourAI />
      </Suspense>
    </DashboardChildPage>
  );
}
