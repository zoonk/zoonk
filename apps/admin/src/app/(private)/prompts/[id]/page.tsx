import {
  AdminDetailBody,
  AdminDetailHeader,
  AdminDetailHeaderSkeleton,
  AdminDetailPage,
} from "@/components/admin-detail";
import { AdminSection, AdminSectionSkeleton } from "@/components/admin-section";
import { DetailField, DetailFields } from "@/components/detail-field";
import { type AdminPrompt, getPrompt } from "@/data/prompts/get-prompt";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDateTime } from "@/lib/format";
import { languageName } from "@/lib/language-filter";
import { LINK_CLASS } from "@/lib/link-class";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  getPromptLearnerEmail,
  getPromptLearnerLabel,
  promptOutcomeLabels,
} from "../_utils/prompt-labels";
import { PromptGoals } from "./prompt-goals";
import { PromptReading } from "./prompt-reading";

export const metadata: Metadata = { title: "Goal request" };

const PROMPT_PARENTS = [{ href: "/prompts", label: "Goal requests" }];

export default function PromptDetailPage({ params }: PageProps<"/prompts/[id]">) {
  return (
    <AdminDetailPage>
      <Suspense fallback={<PromptDetailSkeleton />}>
        <PromptDetailContent params={params} />
      </Suspense>
    </AdminDetailPage>
  );
}

async function PromptDetails({ prompt }: { prompt: AdminPrompt }) {
  const timeZone = await getAdminTimeZone();
  const { user } = prompt;
  const email = getPromptLearnerEmail(user);

  return (
    <DetailFields>
      <DetailField label="Learner">
        <Link className={LINK_CLASS} href={`/users/${user.id}`} prefetch>
          {getPromptLearnerLabel(user)}
        </Link>
        {email && <span className="text-muted-foreground block">{email}</span>}
      </DetailField>
      <DetailField label="Time zone" mono={false}>
        {prompt.timeZone}
      </DetailField>
      <DetailField label="Run" mono>
        {prompt.runId}
      </DetailField>
      <DetailField label="Updated" mono={false}>
        {formatDateTime(prompt.updatedAt, { timeZone })}
      </DetailField>
    </DetailFields>
  );
}

async function PromptDetailContent({ params }: Pick<PageProps<"/prompts/[id]">, "params">) {
  const { id } = await params;

  if (!isUuid(id)) {
    notFound();
  }

  return <PromptDetail id={id} />;
}

async function PromptDetail({ id }: { id: string }) {
  "use cache: private";

  const timeZone = await getAdminTimeZone();
  const prompt = await getPrompt(id);

  if (!prompt) {
    notFound();
  }

  const failed = prompt.outcome === "failed";

  return (
    <>
      <AdminDetailHeader
        alert={failed ? { children: promptOutcomeLabels.failed, state: "failed" } : null}
        facts={[
          !failed && promptOutcomeLabels[prompt.outcome],
          languageName(prompt.language),
          `Typed ${formatDateTime(prompt.createdAt, { timeZone })}`,
        ]}
        parents={PROMPT_PARENTS}
        title={`Goal request from ${getPromptLearnerLabel(prompt.user)}`}
      />

      <AdminDetailBody>
        <AdminSection title="They typed">
          <p className="max-w-3xl leading-7 wrap-break-word whitespace-pre-wrap">{prompt.prompt}</p>
        </AdminSection>

        <AdminSection title="Zoonk read it as">
          <PromptReading prompt={prompt} />
        </AdminSection>

        <AdminSection title="Goals created">
          <PromptGoals prompt={prompt} />
        </AdminSection>

        <AdminSection title="Details">
          <PromptDetails prompt={prompt} />
        </AdminSection>
      </AdminDetailBody>
    </>
  );
}

function PromptDetailSkeleton() {
  return (
    <>
      <AdminDetailHeaderSkeleton parents={PROMPT_PARENTS} />

      <AdminDetailBody>
        <AdminSectionSkeleton>
          <div className="flex max-w-3xl flex-col gap-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/5" />
          </div>
        </AdminSectionSkeleton>
        <AdminSectionSkeleton rows={2} />
        <AdminSectionSkeleton rows={1} />
        <AdminSectionSkeleton rows={4} />
      </AdminDetailBody>
    </>
  );
}
