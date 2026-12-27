"use client";

import { giveRoundAction } from "@/lib/rounds/round-actions";
import { useChange } from "@/lib/use-change";
import { type RoundPage } from "@zoonk/core/schools/rounds/get-round";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { formatIsoDateRange } from "@zoonk/utils/date-format";
import { CalendarDaysIcon, PlusIcon, SchoolIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { AddRoundTests, listOpenGrades } from "./add-round-tests";
import { RoundDays } from "./round-days";
import { DraftRoundMenu } from "./round-menu";
import { RoundSchools } from "./round-schools";
import { RoundTestsList } from "./round-tests-list";
import { useRoundReasons } from "./use-round-reasons";

/** A test for many classes being made: when, which schools, what each grade is asked, and one press to give it. */
export function DraftRound({
  back,
  gradeLabel,
  page,
}: {
  back: { href: string; label: string };
  gradeLabel: string;
  page: RoundPage;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { change, pending } = useChange(useRoundReasons());
  const [open, setOpen] = useState<"add" | "days" | "schools" | null>(null);
  const close = () => setOpen(null);
  const { classes, round, schools } = page;
  const { firstDay, forSchoolIds, id: roundId, lastDay, tests, title, today } = round;

  const isReady =
    firstDay !== null &&
    lastDay !== null &&
    lastDay >= today &&
    classes > 0 &&
    tests.every(({ questions }) => questions > 0);

  return (
    <PlaceChildPage
      actions={<DraftRoundMenu round={round} />}
      back={back}
      bar={
        tests.length > 0 && (
          <BottomBar>
            <EnterButton
              busy={pending}
              disabled={!isReady}
              onClick={() =>
                change(() => giveRoundAction(roundId), {
                  onDone: () => globalThis.scrollTo({ top: 0 }),
                })
              }
            >
              {classes > 0
                ? t({
                    description: "[button] Gives a test to every class of the grades it's for.",
                    message: "{count, plural, one {Give to # class} other {Give to # classes}}",
                    values: { count: classes },
                  })
                : t({
                    description:
                      "In place of the button that gives a test, when no class has school on the days picked for it.",
                    message: "No classes on these days",
                  })}
            </EnterButton>
          </BottomBar>
        )
      }
      title={title}
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setOpen("days")} size="lg" variant="outline">
            <CalendarDaysIcon aria-hidden="true" data-icon="inline-start" />
            {firstDay && lastDay
              ? formatIsoDateRange({ end: lastDay, locale, start: firstDay, today })
              : t({ description: "[button] Picks a test's first and last day.", message: "Days" })}
          </Button>
          {round.isTown && (
            <Button onClick={() => setOpen("schools")} size="lg" variant="outline">
              <SchoolIcon aria-hidden="true" data-icon="inline-start" />
              {t("{count, plural, one {# school} other {# schools}}", {
                count: forSchoolIds.length > 0 ? forSchoolIds.length : schools.length,
              })}
            </Button>
          )}
        </div>
        <div className="flex flex-col gap-2">
          {tests.length > 0 && <RoundTestsList page={page} />}
          {listOpenGrades(page).size > 0 && (
            <Button
              className={cn("self-start", tests.length > 0 && "-ms-(--control-pad)")}
              onClick={() => setOpen("add")}
              size="lg"
              variant={tests.length > 0 ? "ghost" : "default"}
            >
              <PlusIcon aria-hidden="true" data-icon="inline-start" />
              {t("Add a test")}
            </Button>
          )}
        </div>
      </div>
      {open === "days" && <RoundDays onClose={close} round={round} />}
      {open === "schools" && <RoundSchools onClose={close} page={page} />}
      {open === "add" && <AddRoundTests gradeLabel={gradeLabel} onClose={close} page={page} />}
    </PlaceChildPage>
  );
}
