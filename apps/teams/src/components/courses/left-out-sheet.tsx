"use client";

import { listPointsAction } from "@/lib/actions/going-actions";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { DrawerContent, DrawerTitle } from "@zoonk/ui/components/drawer";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState } from "react";
import { CourseSheet } from "./course-sheet";
import { PlaceLink, type Point, usePlace } from "./place-link";

export function useLeftOutLabel(): string {
  const t = useExtracted();

  return t({
    description:
      "Opens what a company's documents say that somebody left out of a course on purpose.",
    message: "What we left out",
  });
}

function LeftOutRow({ company, point }: { company: string; point: Point }) {
  const t = useExtracted();
  const toPlace = usePlace();
  const { settledBy, why, words } = point;

  const who =
    settledBy &&
    t({
      description: "Who left something a document says out of a course.",
      message: "{name} left it out",
      values: { name: settledBy },
    });

  return (
    <li>
      <ListRow>
        <ListRowContent className="py-3">
          <ListRowTitle>{words}</ListRowTitle>
          <ListRowDescription>
            <PlaceLink company={company} point={point}>
              {toPlace(point)}
            </PlaceLink>
          </ListRowDescription>
          {(who || why) && (
            <ListRowDescription>{[who, why].filter(Boolean).join(" · ")}</ListRowDescription>
          )}
        </ListRowContent>
      </ListRow>
    </li>
  );
}

/** What its documents say and somebody decided it doesn't have to, with who decided. */
export function LeftOutSheet({
  company,
  onClose,
  trainingId,
}: {
  company: string;
  onClose: () => void;
  trainingId: string;
}) {
  const title = useLeftOutLabel();
  const failed = useChangeSaveFailed();
  const [points, setPoints] = useState<readonly Point[] | null>(null);

  const settle = useEffectEvent(
    (answer: Awaited<ReturnType<typeof listPointsAction>> | null) => {
      if (answer?.status === "ready") {
        setPoints(answer.data.points.filter(({ state }) => state === "leftOut"));
      } else {
        failed();
        onClose();
      }
    },
  );

  useEffect(() => {
    void safeAsync(() => listPointsAction(company, trainingId)).then(({ data }) => settle(data));
  }, [company, trainingId]);

  return (
    <CourseSheet isSaving={false} onClose={onClose}>
      <SheetHeader>
        <DrawerTitle>{title}</DrawerTitle>
      </SheetHeader>
      <DrawerContent className="pt-2 pb-6">
        {points ? (
          <ListGroup as="ul">
            {points.map((point) => (
              <LeftOutRow company={company} key={point.id} point={point} />
            ))}
          </ListGroup>
        ) : (
          <RowsSkeleton />
        )}
      </DrawerContent>
    </CourseSheet>
  );
}
