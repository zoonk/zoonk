"use client";

import { PlanButton } from "@/components/billing/plan-button";
import { DocumentPage } from "@/components/look/document-page";
import { Said } from "@/components/look/practice-face";
import { SettleCard } from "@/components/look/settle-card";
import { useChange } from "@/components/use-change";
import { addPointsAction, settlePointsAction } from "@/lib/actions/training-actions";
import { getDocumentPath } from "@/lib/training-paths";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type Point, usePlace } from "../place-link";
import { useCourseRefusals } from "../use-refusals";
import { type WritingCost, useWritingPrice } from "../writing-price";

/** Where it says it, and what's wrong with that. */
function PointLine({ company, point }: { company: string; point: Point }) {
  const t = useExtracted();
  const { document, documentId, earlierWords, id, page, words } = point;

  const place =
    page === null
      ? document
      : t({
          description: "Where a document says something: “Page 4 of Packing guide.pdf”.",
          message: "Page {page} of {document}",
          values: { document: document ?? "", page: String(page) },
        });

  const problem =
    (words === "" &&
      t({
        description: "After where a document said something, which its new version doesn't.",
        message: "It doesn’t say this anymore.",
      })) ||
    (earlierWords !== null &&
      t({
        description: "After where a document says something, which was different before.",
        message: "It changed.",
      })) ||
    t({
      description: "After where a document says something that a course's lessons leave out.",
      message: "No lesson says it.",
    });

  return (
    <>
      {place && (
        <>
          {documentId ? (
            <LearnLink href={getDocumentPath({ company, documentId, pointId: id })}>
              {place}
            </LearnLink>
          ) : (
            place
          )}
          {". "}
        </>
      )}
      {problem}
    </>
  );
}

/** What each button does to this one: it's new, it changed, it's gone, or it's a law's. */
function useSettleLabels({ earlierWords, isLaw, lesson, words }: Point) {
  const t = useExtracted();
  const isGone = words === "";
  const isChanged = earlierWords !== null && !isGone;

  const leaveLabel =
    (isLaw &&
      t({
        description:
          "A button. Somebody read a lesson they changed, and it still teaches what the law asks.",
        message: "It’s still there",
      })) ||
    (isGone &&
      t({
        description: "The document stopped saying something, and the lesson about it is fine.",
        message: "Keep the lesson",
      })) ||
    (isChanged &&
      t({
        description:
          "A button. A document says something else now, and the course goes on with what it said before.",
        message: "Keep the old rule",
      })) ||
    t({
      description: "A button. Something a document says stays out of a course, on purpose.",
      message: "Leave it out",
    });

  const addIt = t({
    description: "Puts something a document says in a course.",
    message: "Add it",
  });

  const changeIt = t({
    description: "A button. Has a lesson written again with what its document says now.",
    message: "Change it",
  });

  const addTo = lesson ? (
    <>
      <span className="sm:hidden">{isChanged ? changeIt : addIt}</span>
      <span className="max-sm:hidden">
        {isChanged
          ? t({
              description:
                "A button. Has a lesson written again with what its document says now. {title} is the lesson.",
              message: "Change “{title}”",
              values: { title: lesson.title },
            })
          : t({
              description:
                "A button. Has a lesson written again with something the document says. {title} is the lesson.",
              message: "Add it to “{title}”",
              values: { title: lesson.title },
            })}
      </span>
    </>
  ) : (
    addIt
  );

  const addLabel = isGone
    ? t({
        description: "Writes a lesson again without something the document stopped saying.",
        message: "Take it out",
      })
    : addTo;

  return { addLabel, leaveLabel };
}

/** One thing a document says and no lesson does: in a lesson, or left out on purpose. */
export function SettlePoint({
  company,
  cost,
  point,
  trainingId,
}: {
  company: string;
  cost: WritingCost;
  point: Point;
  trainingId: string;
}) {
  const toPlace = usePlace();
  const refusals = useCourseRefusals();
  const toPrice = useWritingPrice(cost);
  const adding = useChange();
  const leaving = useChange();
  const { addLabel, leaveLabel } = useSettleLabels(point);
  const { documentId, earlierWords, id, isLaw, page, words } = point;
  const isGone = words === "";
  const busy = adding.pending || leaving.pending;

  const leave = () =>
    leaving.change(
      () =>
        settlePointsAction(company, {
          as: isLaw ? "taught" : "leftOut",
          pointIds: [id],
          trainingId,
        }),
      { refusals },
    );

  return (
    <SettleCard
      amount={cost.kind === "noPlan" ? undefined : toPrice(1)}
      line={<PointLine company={company} point={point} />}
      picture={
        documentId &&
        page !== null && (
          <DocumentPage
            className="max-sm:hidden"
            label={toPlace(point) ?? undefined}
            open={{ href: getDocumentPath({ company, documentId, pointId: id }) }}
            page={page}
          />
        )
      }
      title={
        <>
          {earlierWords && (
            <>
              <s className="text-muted-foreground font-normal">
                <Said words={earlierWords} />
              </s>{" "}
            </>
          )}
          {!isGone && <Said words={words} />}
        </>
      }
    >
      <Button
        busy={leaving.pending}
        disabled={adding.pending}
        onClick={leave}
        size="lg"
        variant="outline"
      >
        {leaveLabel}
      </Button>
      {cost.kind === "noPlan" ? (
        <PlanButton>{addLabel}</PlanButton>
      ) : (
        <EnterButton
          busy={adding.pending}
          disabled={busy && !adding.pending}
          onClick={() =>
            adding.change(() => addPointsAction(company, { pointIds: [id], trainingId }), {
              refusals,
            })
          }
          size="lg"
        >
          {addLabel}
        </EnterButton>
      )}
    </SettleCard>
  );
}
