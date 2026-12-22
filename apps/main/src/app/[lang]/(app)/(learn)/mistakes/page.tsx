import { getCurrentGoal } from "@zoonk/core/goals/get-active-goal-id";
import { getNoticedPattern } from "@zoonk/core/language/patterns/get-noticed-pattern";
import { mistakeListInputSchema } from "@zoonk/core/mistakes/contract";
import { listCurrentUserMistakes } from "@zoonk/core/mistakes/list-current-user-mistakes";
import { MistakesNotebookBar } from "@zoonk/learn/mistakes/mistakes-notebook";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { AuthGatePage } from "@zoonk/learner-web/components/auth-gate";
import { DetailSkeleton } from "@zoonk/learner-web/components/learn/detail-skeleton";
import { LearnNotFound } from "@zoonk/learner-web/frame/learn-not-found";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { MistakesNotebookClient } from "./mistakes-notebook-client";

type Props = PageProps<"/[lang]/mistakes">;

const NOTEBOOK_PAGE_SIZE = 50;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Mistakes notebook") };
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function readQuery(query: Awaited<Props["searchParams"]>) {
  // A page holds as many as the list allows, so a skill's count is rarely split across pages.
  const parsed = mistakeListInputSchema.safeParse({
    limit: NOTEBOOK_PAGE_SIZE,
    offset: first(query.offset),
    status: first(query.status) ?? "open",
  });

  return parsed.success
    ? parsed.data
    : mistakeListInputSchema.parse({ limit: NOTEBOOK_PAGE_SIZE, status: "open" });
}

async function MistakesBody({ searchParams }: Pick<Props, "searchParams">) {
  const [goal, query] = await Promise.all([getCurrentGoal(), searchParams]);

  const input = readQuery(query);

  const [result, language] = await Promise.all([
    listCurrentUserMistakes({ ...input, goalId: goal?.id }),
    goal ? getNoticedPattern({ goalId: goal.id }) : null,
  ]);

  if (result.status === "unauthorized") {
    const t = await getExtracted();

    return (
      <>
        <MistakesNotebookBar />
        <AuthGatePage
          description={t(
            "The questions you got wrong, why, and practice until you get them right.",
          )}
          next="/mistakes"
          title={t("Mistakes notebook")}
        />
      </>
    );
  }

  if (result.status !== "ready") {
    return <LearnNotFound />;
  }

  return (
    <DrawnMath content={result}>
      <MistakesNotebookClient
        filters={{
          nextOffset: result.hasMore ? input.offset + input.limit : null,
          status: input.status ?? "open",
        }}
        hrefs={{
          lesson: "/learn",
          notebook: "/mistakes",
          pattern: "/pattern",
          practice: "/mistakes/practice",
        }}
        notebook={result}
        pattern={language?.status === "ready" ? language.pattern : null}
      />
    </DrawnMath>
  );
}

async function NotebookSkeleton() {
  const t = await getExtracted();

  return (
    <DetailSkeleton aside={false} bar={<MistakesNotebookBar />} title={t("Mistakes notebook")} />
  );
}

export default function MistakesPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<NotebookSkeleton />}>
      <MistakesBody searchParams={searchParams} />
    </Suspense>
  );
}
