"use client";

import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useContentFeedback } from "@zoonk/learn/feedback/feedback-context";
import { Button } from "@zoonk/ui/components/button";
import { DateLeaf } from "@zoonk/ui/components/date-leaf";
import { DrawerContent, DrawerFooter, DrawerTitle } from "@zoonk/ui/components/drawer";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { MonthSelect } from "./month-select";

export const YEAR_LENGTH = 4;

/** Any other year than the leaf's own, so it always says which year it means. */
const ANOTHER_YEAR = "2000-01-01";

/** After a year that keeps the page private: the day that changes, on a page that's still theirs. */
export function NotYet({ adultOn, onClose }: { adultOn: string; onClose: () => void }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const feedback = useContentFeedback();

  // The first year they give stands, so a slip is ours to clear. The form takes the sheet's place.
  const sayItsWrong = () => {
    onClose();

    feedback?.openFeedbackForm({
      context: { reportType: "birthYear", screen: "page-publish" },
      isReport: true,
    });
  };

  return (
    <>
      <SheetHeader>
        <DrawerTitle>
          {t({
            description: "To somebody under 18 who tried to make their page public.",
            message: "Just for you, for now",
          })}
        </DrawerTitle>
      </SheetHeader>
      <DrawerContent className="flex items-center gap-5 pt-3">
        <DateLeaf isoDate={adultOn} locale={locale} size="page" today={ANOTHER_YEAR} />
        <div className="flex flex-col items-start gap-1">
          <p className="text-base leading-6 text-pretty">
            {t({
              description:
                "To somebody under 18 who tried to make their page public. The day is drawn beside it.",
              message:
                "Public pages are for people 18 and over. You can publish yours from this day.",
            })}
          </p>
          {feedback && (
            <Button className="text-muted-foreground px-0" onClick={sayItsWrong} variant="ghost">
              {t({
                description:
                  "Under the day somebody can publish their page from: it opens a message that says they gave the wrong year of birth.",
                message: "Wrong year?",
              })}
            </Button>
          )}
        </div>
      </DrawerContent>
      <DrawerFooter>
        <Button onClick={onClose} size="lg">
          {t("Got it")}
        </Button>
      </DrawerFooter>
    </>
  );
}

/** Their year, or the month for the one year that alone doesn't say, which they may be asked on another day. */
export function BirthFields({
  asksMonth,
  month,
  onMonth,
  onYear,
  year,
}: {
  asksMonth: boolean;
  month: string;
  onMonth: (month: string) => void;
  onYear: (year: string) => void;
  year: string;
}) {
  const t = useExtracted();
  const id = useId();

  return (
    <div className="flex items-center justify-between gap-4">
      <label className="flex min-w-0 flex-col" htmlFor={id}>
        <span className="text-sm font-medium text-pretty">
          {asksMonth
            ? t({
                description: "Asked once before somebody's page is public, to know they're 18.",
                message: "What month were you born?",
              })
            : t({
                description: "Asked once before somebody's page is public, to know they're 18.",
                message: "What year were you born?",
              })}
        </span>
        <span className="text-muted-foreground text-xs">
          {t({
            description: "Under the question for somebody's birth year: nobody sees the answer.",
            message: "Never shown",
          })}
        </span>
      </label>
      {asksMonth ? (
        <MonthSelect className="w-36 shrink-0" id={id} onChange={onMonth} value={month} />
      ) : (
        <Input
          autoComplete="bday-year"
          className="w-24 shrink-0 text-center font-mono tabular-nums"
          id={id}
          inputMode="numeric"
          maxLength={YEAR_LENGTH}
          onChange={(event) => onYear(event.target.value.replaceAll(/\D/gu, ""))}
          placeholder={t({
            description: "In the empty field for a year: four letters that stand for its digits.",
            message: "YYYY",
          })}
          value={year}
        />
      )}
    </div>
  );
}
