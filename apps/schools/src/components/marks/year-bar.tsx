"use client";

import { closeClassYearAction, shareYearAction, takeBackYearAction } from "@/lib/marks-actions";
import { getCouncilPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { type ClassPapers } from "@zoonk/core/schools/marks/get-marks";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useShownNote } from "./use-shown-note";

/** A closed year goes out like a term: at the calm hour, and until then it can still be held back. */
function ShareYearBar({ papers: { classId, timeZone, year } }: { papers: ClassPapers }) {
  const t = useExtracted();
  const sayShown = useShownNote(timeZone);
  const { mayClose, shown } = year;

  const { change, pending } = useChange({
    alreadySeen: t("Students can already see it."),
    notClosed: t("Close it first."),
  });

  if (!mayClose || shown?.isOut) {
    return null;
  }

  return shown ? (
    <BottomBar note={sayShown(shown)}>
      <BottomBarActions>
        <Button
          busy={pending}
          onClick={() => change(() => takeBackYearAction({ classId }))}
          size="xl"
          variant="outline"
        >
          {t({
            description: "Stops results from coming out at the hour they were going to.",
            message: "Don’t share yet",
          })}
        </Button>
      </BottomBarActions>
    </BottomBar>
  ) : (
    <BottomBar>
      <EnterButton busy={pending} onClick={() => change(() => shareYearAction({ classId }))}>
        {t({
          description: "Tells students, and then families, how the year ended.",
          message: "Share the year",
        })}
      </EnterButton>
    </BottomBar>
  );
}

/** What's left of a class's year: whoever people still have to decide about, closing it, then sharing it. */
export function YearBar({
  isWholeYear,
  papers,
}: {
  /** Every term is closed. */
  isWholeYear: boolean;
  papers: ClassPapers;
}) {
  const t = useExtracted();

  const { change, pending } = useChange({
    missing: t("Some grades or attendance are still missing."),
    toDecide: t("Some students still need a decision."),
  });

  const {
    classId,
    year: { isClosed, mayClose, toDecide, waiting },
  } = papers;

  if (isClosed) {
    return <ShareYearBar papers={papers} />;
  }

  if (!mayClose || !isWholeYear || (toDecide === 0 && waiting > 0)) {
    return null;
  }

  return (
    <BottomBar>
      {toDecide > 0 ? (
        <EnterLink href={getCouncilPath(classId)}>
          {t("{count, plural, one {Decide about # student} other {Decide about # students}}", {
            count: toDecide,
          })}
        </EnterLink>
      ) : (
        <EnterButton busy={pending} onClick={() => change(() => closeClassYearAction({ classId }))}>
          {t({
            description: "Writes down who passed the year in one class, for good.",
            message: "Close the year",
          })}
        </EnterButton>
      )}
    </BottomBar>
  );
}
