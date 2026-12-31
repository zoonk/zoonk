"use client";

import { getPlanPath } from "@/lib/library-paths";
import { type BoardPhotos } from "@zoonk/core/schools/day/board-photos";
import { type DiaryLine } from "@zoonk/core/schools/teaching/get-plan-list";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { BoardSheet } from "../board-photos/board-sheet";
import { getKindPicture, getSubjectPicture } from "../look/kind-stickers";

/** What a class had on each day, or that there was no class, with the photos of its board. The latest first. */
export function DaysSoFar({
  boards,
  languages,
  past,
  today,
}: {
  /** For whoever teaches the class or leads the school. */
  boards: readonly BoardPhotos[];
  /** The school's. */
  languages: readonly string[];
  past: readonly DiaryLine[];
  today: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  if (past.length === 0) {
    return <p className="text-muted-foreground text-base">{t("Nothing yet")}</p>;
  }

  return (
    <ListGroup as="ul" className="max-w-column">
      {past.map(({ picture, plan, title, track }) => {
        const board = boards.find(({ sessionId }) => sessionId === plan.id);
        const isSkipped = plan.state === "skipped";

        const usual = t({
          description: "A day a class met, with nothing else written.",
          message: "Class as usual",
        });

        return (
          <li className="flex items-center gap-1" key={plan.id}>
            <div className="min-w-0 flex-1">
              <PictureRow
                done={plan.state === "taught" && plan.taughtItemIds.length > 0}
                open={plan.itemIds.length > 0 ? { href: getPlanPath(plan.id) } : undefined}
                picture={
                  isSkipped
                    ? getKindPicture("nothing")
                    : (picture ?? getSubjectPicture({ languages, subjectKey: track.subjectKey }))
                }
                title={isSkipped ? t("There was no class") : title || usual}
              >
                {formatIsoDate({ isoDate: plan.day, locale, today })}
              </PictureRow>
            </div>
            {board && <BoardSheet board={board} />}
          </li>
        );
      })}
    </ListGroup>
  );
}
