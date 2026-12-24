"use client";

import { useChange } from "@/components/use-change";
import { addPointsAction, settlePointsAction } from "@/lib/actions/training-actions";
import { getDraftPath, getLessonEditPath } from "@/lib/training-paths";
import { type listPoints } from "@zoonk/core/teams/trainings/list-points";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { StatusMark } from "@zoonk/learn/_components/status-mark";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { FileMinusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { useCourseRefusals } from "./use-refusals";
import { type WritingCost, useWritingPrice } from "./writing-price";

type Point = z.output<typeof listPoints.output>["points"][number];
type OfTraining = { company: string; trainingId: string };

const MAX_WHY = 400;

/** Which page of which document says it. */
function usePlace(): (point: Pick<Point, "document" | "page">) => string | null {
  const t = useExtracted();

  return ({ document, page }) => {
    if (page === null) {
      return document;
    }

    return document
      ? t({
          description: "Where a document says something, such as “Refund policy, page 4”.",
          message: "{document}, page {page}",
          values: { document, page: String(page) },
        })
      : t("page {page}", { page: String(page) });
  };
}

/** Something the documents say that no lesson does: a person adds it or leaves it out, with their name on it. */
function OpenPoint({
  company,
  isBusy,
  onAdd,
  point,
  trainingId,
}: OfTraining & { isBusy: boolean; onAdd: () => void; point: Point }) {
  const t = useExtracted();
  const toPlace = usePlace();
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();
  const [isLeaving, setIsLeaving] = useState(false);
  const { earlierWords, id, isLaw, words } = point;
  const isGone = words === "";

  return (
    <ListRow className="flex-wrap">
      <ListRowLeading>
        <StatusMark status="todo" />
      </ListRowLeading>
      <ListRowContent className="basis-56 py-3">
        <ListRowTitle>
          {earlierWords && <s className="text-muted-foreground font-normal">{earlierWords}</s>}
          {earlierWords && !isGone && " "}
          {words}
        </ListRowTitle>
        <ListRowDescription>{toPlace(point)}</ListRowDescription>
      </ListRowContent>
      <span className="flex items-center gap-2 self-center py-2">
        {isLaw ? (
          <Button
            busy={pending}
            disabled={isBusy}
            onClick={() =>
              change(
                () => settlePointsAction(company, { as: "taught", pointIds: [id], trainingId }),
                { refusals },
              )
            }
            variant="outline"
          >
            {t({
              description:
                "[button] Somebody read a lesson they changed, and it still teaches what the law asks.",
              message: "It’s still there",
            })}
          </Button>
        ) : (
          <Button disabled={isBusy || pending} onClick={() => setIsLeaving(true)} variant="outline">
            {isGone
              ? t({
                  description:
                    "The document stopped saying something, and the lesson about it is fine.",
                  message: "Keep the lesson",
                })
              : t({
                  description: "Leaves something a document says out of a course, on purpose.",
                  message: "Leave out",
                })}
          </Button>
        )}
        <Button disabled={isBusy || pending} onClick={onAdd} variant="outline">
          {isGone
            ? t({
                description: "Writes a lesson again without something the document stopped saying.",
                message: "Take it out",
              })
            : t({ description: "Puts something a document says in a course.", message: "Add" })}
        </Button>
      </span>
      {isLeaving && (
        <EditTextDialog
          label={t({
            description: "A field: why something a document says isn't in a course.",
            message: "Why?",
          })}
          maxLength={MAX_WHY}
          onClose={() => setIsLeaving(false)}
          onSave={async (why) => {
            const saved = await settlePointsAction(company, {
              as: "leftOut",
              pointIds: [id],
              trainingId,
              why,
            });

            if (saved.status !== "ready") {
              change(async () => saved, { refusals });
            }

            return saved.status === "ready";
          }}
          placeholder={t("Only the warehouse does this")}
          title={isGone ? (earlierWords ?? "") : words}
          value=""
        />
      )}
    </ListRow>
  );
}

function SettledPoint({ company, point, trainingId }: OfTraining & { point: Point }) {
  const t = useExtracted();
  const toPlace = usePlace();
  const { lesson, page, settledBy, state, why, words } = point;
  const isTaught = state === "taught" || state === "practiced";

  const body = (
    <>
      <ListRowLeading>
        {isTaught ? (
          <StatusMark
            label={t({ description: "A lesson teaches this rule.", message: "In the course" })}
            status="done"
          />
        ) : (
          <ListRowIcon>
            <FileMinusIcon />
          </ListRowIcon>
        )}
      </ListRowLeading>
      <ListRowContent className={isTaught ? undefined : "py-2.5"}>
        <ListRowTitle>{words}</ListRowTitle>
        {!isTaught && (
          <ListRowDescription>
            {[
              settledBy &&
                t({
                  description: "Who left something a document says out of a course.",
                  message: "{name} left it out",
                  values: { name: settledBy },
                }),
              why,
            ]
              .filter(Boolean)
              .join(" · ")}
          </ListRowDescription>
        )}
      </ListRowContent>
    </>
  );

  const place = page === null ? null : t("page {page}", { page: String(page) });

  return lesson ? (
    <ListRowLink
      end={
        <ListRowTrailing title={toPlace(point) ?? undefined}>
          {place}
          <RowChevron />
        </ListRowTrailing>
      }
      href={getLessonEditPath({ company, lessonId: lesson.id, trainingId })}
    >
      {body}
    </ListRowLink>
  ) : (
    <ListRow>
      {body}
      {place && <ListRowTrailing>{place}</ListRowTrailing>}
    </ListRow>
  );
}

/** Every rule the documents hold, backwards: what no lesson says first, then where each of the others is. */
export function LeftOut({
  company,
  cost,
  points,
  trainingId,
}: OfTraining & { cost: WritingCost; points: readonly Point[] }) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const toPrice = useWritingPrice(cost);
  const { change, pending } = useChange();
  const open = points.filter(({ state }) => state === "open");
  const about = open.filter(({ isAside }) => !isAside);
  const aside = open.filter(({ isAside }) => isAside);
  const settled = points.filter(({ state }) => state !== "open");

  const add = (added: readonly Point[]) =>
    change(() => addPointsAction(company, { pointIds: added.map(({ id }) => id), trainingId }), {
      refusals,
    });

  const toRow = (point: Point) => (
    <OpenPoint
      company={company}
      isBusy={pending}
      key={point.id}
      onAdd={() => add([point])}
      point={point}
      trainingId={trainingId}
    />
  );

  return (
    <>
      {about.length > 0 && <ListGroup>{about.map((point) => toRow(point))}</ListGroup>}
      {aside.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description:
                "Title over rules of a document that are about something else than the course.",
              message: "About something else",
            })}
          </PageSectionTitle>
          <ListGroup>{aside.map((point) => toRow(point))}</ListGroup>
          <Button
            busy={pending}
            className="self-start"
            onClick={() =>
              change(
                () =>
                  settlePointsAction(company, {
                    as: "leftOut",
                    pointIds: aside.map(({ id }) => id),
                    trainingId,
                    why: t("About something else"),
                  }),
                { refusals },
              )
            }
            variant="outline"
          >
            {t("Leave them all out")}
          </Button>
        </PageSection>
      )}
      {settled.length > 0 && (
        <ListGroup>
          {settled.map((point) => (
            <SettledPoint company={company} key={point.id} point={point} trainingId={trainingId} />
          ))}
        </ListGroup>
      )}
      <BottomBar note={about.length > 0 && toPrice()}>
        <BottomBarActions>
          {about.length > 0 ? (
            <EnterButton
              busy={pending}
              disabled={cost.kind === "noPlan"}
              onClick={() => add(about)}
            >
              {about.length === 1
                ? t({ description: "Puts something a document says in a course.", message: "Add" })
                : t({
                    description: "Puts everything a document says that a course doesn't in it.",
                    message: "Add all {count}",
                    values: { count: String(about.length) },
                  })}
            </EnterButton>
          ) : (
            <EnterLink href={getDraftPath({ company, trainingId })}>
              {t("Back to the course")}
            </EnterLink>
          )}
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
