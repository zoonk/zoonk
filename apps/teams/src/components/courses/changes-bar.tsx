"use client";

import { PlanBar } from "@/components/billing/plan-button";
import { useChange } from "@/components/use-change";
import {
  addPointsAction,
  dropChangesAction,
  publishChangesAction,
  writeAgainAction,
} from "@/lib/actions/training-actions";
import { getDraftPath, getLessonEditPath, getPointsPath } from "@/lib/training-paths";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type Changes } from "./course-changes";
import { CheckCourse, TryAgain } from "./try-again";
import { useCourseRefusals } from "./use-refusals";
import { type WritingCost, useWritingPrice } from "./writing-price";

type BarProps = {
  company: string;
  cost: WritingCost;
  news: string;
  seen: Changes;
  trainingId: string;
};

function WriteAgain({ company, cost, seen: { changes }, trainingId }: Omit<BarProps, "news">) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const toPrice = useWritingPrice(cost);
  const { change, pending } = useChange();
  const open = changes.filter(({ state }) => state === "open");
  const lessons = new Set(open.map(({ id, lessonId }) => lessonId ?? id)).size;

  const label = t({
    description: "Has the lessons that teach the old thing written again.",
    message: "Update {count, plural, one {# lesson} other {# lessons}}",
    values: { count: lessons },
  });

  if (lessons > 0 && cost.kind === "noPlan") {
    return <PlanBar note={refusals.noPlan}>{label}</PlanBar>;
  }

  return (
    <BottomBar note={lessons > 0 && toPrice(lessons)}>
      <BottomBarActions>
        <EnterButton
          busy={pending}
          disabled={lessons === 0}
          onClick={() =>
            change(
              () => addPointsAction(company, { pointIds: open.map(({ id }) => id), trainingId }),
              { refusals },
            )
          }
        >
          {label}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}

function useNextLink({
  company,
  seen,
  trainingId,
}: Pick<BarProps, "company" | "seen" | "trainingId">) {
  const t = useExtracted();
  const { changes, isGoing, waiting } = seen;
  const unread = waiting.find(({ isRead, writing }) => !isRead && writing === "written");

  if (unread) {
    return {
      href: getLessonEditPath({ company, lessonId: unread.id, trainingId }),
      label: t({
        description: "Opens the next lesson nobody read yet.",
        message: "Read the next one",
      }),
    };
  }

  if (isGoing) {
    return { href: getDraftPath({ company, trainingId }), label: t("Back to the course") };
  }

  return changes.some(({ state }) => state === "open")
    ? { href: getPointsPath({ company, trainingId }), label: t("See what’s missing") }
    : null;
}

export function ChangesBar(props: BarProps) {
  const t = useExtracted();
  const router = useRouter();
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();
  const next = useNextLink(props);
  const toPrice = useWritingPrice(props.cost);
  const { company, news, seen, trainingId } = props;
  const { isGoing, isUnchecked, took, waiting } = seen;
  const willTell = took !== null && took > 0;
  const failed = waiting.filter(({ writing }) => writing === "failed").length;
  const hasFailed = failed > 0;
  const isWaiting = !hasFailed && isUnchecked && !isGoing;

  if (waiting.length === 0) {
    return <WriteAgain {...props} />;
  }

  const publish = () =>
    change(
      () => publishChangesAction(company, { news: willTell ? news.trim() : null, trainingId }),
      { onReady: () => router.push(getDraftPath({ company, trainingId })), refusals },
    );

  return (
    <BottomBar note={hasFailed && toPrice(failed)}>
      <BottomBarActions
        secondary={
          <Button
            disabled={pending}
            onClick={() => change(() => dropChangesAction(company, { trainingId }), { refusals })}
            variant="outline"
          >
            {t({
              description: "Throws away new versions of lessons, so a course stays as it is.",
              message: "Leave it as it was",
            })}
          </Button>
        }
      >
        {hasFailed && <TryAgain ask={() => writeAgainAction(company, { trainingId })} />}
        {isWaiting && <CheckCourse company={company} trainingId={trainingId} />}
        {!hasFailed && !isWaiting && next && <EnterLink href={next.href}>{next.label}</EnterLink>}
        {!hasFailed && !isWaiting && !next && (
          <EnterButton busy={pending} disabled={willTell && news.trim() === ""} onClick={publish}>
            {willTell
              ? t({
                  description: "Brings a course up to date and tells whoever took it.",
                  message:
                    "{count, plural, one {Update it and tell # person} other {Update it and tell # people}}",
                  values: { count: took },
                })
              : t({ description: "Brings a course up to date.", message: "Update it" })}
          </EnterButton>
        )}
      </BottomBarActions>
    </BottomBar>
  );
}
