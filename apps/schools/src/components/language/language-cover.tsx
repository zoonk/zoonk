"use client";

import { getKindPicture } from "@/components/look/kind-stickers";
import { ON_COVER_CLASS, SchoolCover } from "@/components/look/school-cover";
import { useChange } from "@/lib/use-change";
import { type LanguageWeeks } from "@zoonk/core/schools/language/language-weeks";
import { CoverFaces } from "@zoonk/learn/_components/cover-faces";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { ChevronDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { minutesAction } from "./actions";
import { AmountTiles, DEFAULT_MINUTES } from "./amount-tiles";
import { MinutesSheet } from "./minutes-sheet";
import { classProgress } from "./week";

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
  const { canTeach, rule, starts, suggest } = report;
  const asked = rule?.minutes ?? 0;
  const [minutes, setMinutes] = useState(asked || (suggest ?? DEFAULT_MINUTES));
  const [isOpen, setIsOpen] = useState(false);

  const save = (given: { enrollmentIds: string[]; minutes: number }) =>
    change(() => minutesAction({ classSubjectId, ...given }), {
      onDone: () => {
        setIsOpen(false);
        router.refresh();
      },
    });

  const sheet = isOpen && (
    <MinutesSheet
      busy={pending}
      onClose={() => setIsOpen(false)}
      onSave={save}
      report={report}
      startsWith={minutes}
      week={week}
    />
  );

  const people = week.students.map(({ name, personId }) => ({ id: personId, name: name.full }));

  const seeWho = (
    <LearnLink
      className={buttonVariants({ size: "lg" })}
      href={`/classes/language/${classSubjectId}`}
    >
      {t("See who")}
    </LearnLink>
  );

  if (asked === 0 && canTeach) {
    return (
      <>
        <SchoolCover
          actions={
            <Button
              busy={pending && !isOpen}
              onClick={() => save({ enrollmentIds: [], minutes })}
              size="lg"
            >
              {t({
                description:
                  "[button] A teacher asks a class to practice a language this much each week.",
                message: "Ask for {count, plural, one {# minute} other {# minutes}}",
                values: { count: minutes },
              })}
            </Button>
          }
          fields={<AmountTiles className={ON_COVER_CLASS} minutes={minutes} onPick={setMinutes} />}
          ground="language"
          note={
            <Button onClick={() => setIsOpen(true)} size="sm" variant="ghost">
              {t("Another amount")}
            </Button>
          }
          picture={getKindPicture("minutes")}
          title={t("How many minutes a week?")}
        />
        {sheet}
      </>
    );
  }

  const { count, done } = classProgress(week);

  const weekly = t("{count, plural, one {# minute} other {# minutes}} a week", { count: asked });
  const isAhead = asked > 0 && starts > week.from && count === 0;
  const none = asked > 0 ? weekly : t("No weekly goal");

  return (
    <>
      <SchoolCover
        actions={seeWho}
        art={<CoverFaces people={people} />}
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
        line={isAhead ? t("From {date}", { date: format(starts) }) : t("This week")}
        title={
          count > 0
            ? t("{done} of {count} did it", { count: String(count), done: String(done) })
            : none
        }
      />
      {sheet}
    </>
  );
}
