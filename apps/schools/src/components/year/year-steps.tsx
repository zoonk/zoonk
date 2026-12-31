"use client";

import { getPapersPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { closeYearAction, dropDraftAction, openYearAction } from "@/lib/year-actions";
import {
  ListGroup,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import {
  NoticeCard,
  NoticeCardActions,
  NoticeCardContent,
  NoticeCardDescription,
  NoticeCardTitle,
} from "@zoonk/learn/_components/notice-card";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zoonk/ui/components/alert-dialog";
import { Button } from "@zoonk/ui/components/button";
import { formatIsoDateRange } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type YearView } from "./year-view";

type Year = Pick<YearView, "ends" | "id" | "name" | "openClasses" | "starts" | "state">;

/** The classes whose marks somebody still has to close, each a tap from where that's done. */
function OpenClasses({ classes }: { classes: Year["openClasses"] }) {
  const t = useExtracted();

  return (
    classes.length > 0 && (
      <PageSection className="max-w-column">
        <PageSectionTitle>
          {t({
            description: "Over what a class still misses before its school year can be closed.",
            message: "Before the year closes",
          })}
        </PageSectionTitle>
        <ListGroup>
          {classes.map(({ id, name }) => (
            <ListRowLink href={`${getPapersPath(id)}?view=print`} key={id}>
              <ListRowContent>
                <ListRowTitle>{name}</ListRowTitle>
              </ListRowContent>
            </ListRowLink>
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}

function CloseYear({ year: { ends, id, name, starts } }: { year: Year }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const today = useIsoToday();
  const { change, pending } = useChange();
  const [asking, setAsking] = useState(false);

  return (
    <NoticeCard>
      <NoticeCardContent>
        <NoticeCardTitle>{t("{year} is over", { year: name })}</NoticeCardTitle>
        <NoticeCardDescription>
          {formatIsoDateRange({ end: ends, locale, start: starts, today })}
        </NoticeCardDescription>
        <NoticeCardActions>
          <Button onClick={() => setAsking(true)} size="sm" variant="outline">
            {t({ description: "Ends a school year for good.", message: "Close the year" })}
          </Button>
        </NoticeCardActions>
      </NoticeCardContent>
      <AlertDialog onOpenChange={setAsking} open={asking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Close {year}?", { year: name })}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "Everyone can still read it. Nobody can change its grades, attendance or classes again.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              busy={pending}
              enter="off"
              onClick={() => change(() => closeYearAction(id), { onDone: () => setAsking(false) })}
            >
              {t({ description: "Ends a school year for good.", message: "Close the year" })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </NoticeCard>
  );
}

function DraftYear({ year: { id, name } }: { year: Year }) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();
  const { change: drop, pending: dropping } = useChange();

  return (
    <NoticeCard>
      <NoticeCardContent>
        <NoticeCardTitle>
          {t({
            description: "On a school year being prepared: teachers and students don't see it yet.",
            message: "Only the office sees {year} until you open it",
            values: { year: name },
          })}
        </NoticeCardTitle>
        <NoticeCardActions>
          <Button busy={pending} onClick={() => change(() => openYearAction(id))} size="sm">
            {t({
              description:
                "Turns a school year that was being prepared into the one everyone uses.",
              message: "Open the year",
            })}
          </Button>
          <Button
            busy={dropping}
            onClick={() =>
              drop(() => dropDraftAction(id), {
                onDone: () => router.replace("/settings/year"),
                why: { inUse: t("Someone already planned a class in it, so it stays.") },
              })
            }
            size="sm"
            variant="outline"
          >
            {t({
              description: "Throws away a school year that was being prepared, to make it again.",
              message: "Start over",
            })}
          </Button>
        </NoticeCardActions>
      </NoticeCardContent>
    </NoticeCard>
  );
}

/** What this year is waiting for: to open, or to close once it's over. */
export function YearStep({ canClose, year }: { canClose: boolean; year: Year }) {
  const today = useIsoToday();

  if (year.state === "draft") {
    return <DraftYear year={year} />;
  }

  return (
    canClose &&
    year.state === "open" &&
    year.ends < today && (
      <>
        <CloseYear year={year} />
        <OpenClasses classes={year.openClasses} />
      </>
    )
  );
}

export function NextYearLink({ yearId }: { yearId: string }) {
  const t = useExtracted();

  return (
    <PageSection className="max-w-column">
      <PageSectionTitle>{t("Next year")}</PageSectionTitle>
      <ListGroup>
        <ListRowLink href={`/settings/year/next?from=${yearId}`}>
          <ListRowContent>
            <ListRowTitle>{t("Move everyone up and get it ready")}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      </ListGroup>
    </PageSection>
  );
}
