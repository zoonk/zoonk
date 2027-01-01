"use client";

import { getKindPicture } from "@/components/look/kind-stickers";
import { KindPicture } from "@/components/look/picture";
import { ON_COVER_CLASS, SchoolCover } from "@/components/look/school-cover";
import { useChange } from "@/lib/use-change";
import { type LanguageWeeks } from "@zoonk/core/schools/language/language-weeks";
import { ProgressRing } from "@zoonk/learn/_components/progress-ring";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { ChevronDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { minutesAction } from "./actions";
import { AmountAnswers, DEFAULT_MINUTES } from "./amount-tiles";
import { MinutesSheet } from "./minutes-sheet";
import { classProgress } from "./week";

const THIN_RING = 5;

/** A class that learns a language: who did this week's minutes, or how many to ask for. */
export function LanguageCover({
  classSubjectId,
  report,
  week,
}: {
  classSubjectId: string;
  report: LanguageWeeks;
  week: LanguageWeeks["weeks"][number];
}) {
  const t = useExtracted();
  const format = useFormatIsoDate();
  const router = useRouter();
  const { change, pending } = useChange();
  const { canTeach, own, rule, starts } = report;
  const asked = rule?.minutes ?? 0;
  const { count, done } = classProgress(week);
  const [isOpen, setIsOpen] = useState(false);
  const startsThen = t("Starts {date}", { date: format(starts) });

  const save = (given: { enrollmentIds: string[]; minutes: number }) =>
    change(() => minutesAction({ classSubjectId, ...given }), {
      onDone: () => {
        setIsOpen(false);
        router.refresh();

        // This week keeps what it had, so the page alone wouldn't say it was saved.
        if (given.minutes > 0 && starts > week.from) {
          showSuccessToast(startsThen);
        }
      },
    });

  const sheet = isOpen && (
    <MinutesSheet
      busy={pending}
      onClose={() => setIsOpen(false)}
      onSave={save}
      report={report}
      startsWith={asked || DEFAULT_MINUTES}
      week={week}
    />
  );

  const seeWho = (
    <LearnLink
      className={buttonVariants({ size: "lg" })}
      href={`/classes/language/${classSubjectId}`}
    >
      {t("See who")}
    </LearnLink>
  );

  // Nobody has any, this week or from the next: some students can have their own where the class has none.
  if (asked === 0 && count === 0 && own.length === 0 && canTeach) {
    return (
      <>
        <SchoolCover
          fields={
            <AmountAnswers
              disabled={pending}
              onAnswer={(minutes) => save({ enrollmentIds: [], minutes })}
            />
          }
          ground="language"
          note={
            <Button edge="start" onClick={() => setIsOpen(true)} size="sm" variant="ghost">
              {t("Another amount")}
            </Button>
          }
          picture={getKindPicture("minutes")}
          title={t("How much practice a week?")}
        />
        {sheet}
      </>
    );
  }

  const isAhead = asked > 0 && starts > week.from && count === 0;

  const weekly =
    asked > 0
      ? t("{count, plural, one {# minute} other {# minutes}} a week", { count: asked })
      : t("No weekly goal");

  return (
    <>
      <SchoolCover
        actions={seeWho}
        art={
          <ProgressRing
            className="size-28 lg:size-36"
            share={count > 0 ? done / count : 0}
            strokeWidth={THIN_RING}
          >
            <KindPicture className="size-14 lg:size-18" kind="minutes" />
          </ProgressRing>
        }
        chip={
          canTeach && (
            <Button
              className={ON_COVER_CLASS}
              onClick={() => setIsOpen(true)}
              size="lg"
              variant="outline"
            >
              {weekly}
              <ChevronDownIcon aria-hidden="true" data-icon="inline-end" />
            </Button>
          )
        }
        ground="language"
        line={isAhead ? startsThen : t("This week")}
        title={
          count > 0
            ? t({
                description:
                  "On a language class's page, over “This week”: how many of its students practiced all the minutes their teacher asks for.",
                message: "{done} of {count} did their minutes",
                values: { count: String(count), done: String(done) },
              })
            : weekly
        }
      />
      {sheet}
    </>
  );
}
