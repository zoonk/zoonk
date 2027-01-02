"use client";

import { useChange } from "@/components/use-change";
import { addPointsAction, settlePointsAction } from "@/lib/actions/training-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { PlaceLink, type Point, usePlace } from "../place-link";
import { useCourseRefusals } from "../use-refusals";
import { type WritingCost, useWritingPrice } from "../writing-price";

function PointRow({ company, point }: { company: string; point: Point }) {
  const toPlace = usePlace();

  return (
    <li>
      <ListRow>
        <ListRowContent className="py-3">
          <ListRowTitle>{point.words || point.earlierWords}</ListRowTitle>
          <ListRowDescription>
            <PlaceLink company={company} point={point}>
              {toPlace(point)}
            </PlaceLink>
          </ListRowDescription>
        </ListRowContent>
      </ListRow>
    </li>
  );
}

/** Everything its documents say that it doesn't, for whoever would rather settle them together. */
export function AllPoints({
  company,
  cost,
  onClose,
  points,
  toWrite,
  trainingId,
}: {
  company: string;
  cost: WritingCost;
  onClose: () => void;
  points: readonly Point[];
  toWrite: number | null;
  trainingId: string;
}) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const toPrice = useWritingPrice(cost);
  const adding = useChange();
  const leaving = useChange();
  const about = points.filter(({ isAside }) => !isAside);
  const mayLeave = points.every(({ isLaw }) => !isLaw);
  const busy = adding.pending || leaving.pending;
  const options = { onReady: onClose, refusals };

  return (
    <Drawer onOpenChange={(open) => !open && !busy && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description: "Title over what a company's documents say that its new course doesn't.",
              message: "No lesson says these",
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2">
          <ListGroup as="ul">
            {points.map((point) => (
              <PointRow company={company} key={point.id} point={point} />
            ))}
          </ListGroup>
        </DrawerContent>
        <DrawerFooter
          note={
            about.length > 0 && (
              <p className="text-muted-foreground text-sm">
                {cost.kind === "noPlan" ? refusals.noPlan : toPrice(toWrite ?? undefined)}
              </p>
            )
          }
        >
          {mayLeave && (
            <Button
              busy={leaving.pending}
              disabled={adding.pending}
              onClick={() =>
                leaving.change(
                  () =>
                    settlePointsAction(company, {
                      as: "leftOut",
                      pointIds: points.map(({ id }) => id),
                      trainingId,
                    }),
                  options,
                )
              }
              size="lg"
              variant="outline"
            >
              {t("Leave them all out")}
            </Button>
          )}
          {about.length > 0 && (
            <EnterButton
              busy={adding.pending}
              disabled={leaving.pending}
              onClick={() =>
                adding.change(
                  () =>
                    addPointsAction(company, { pointIds: about.map(({ id }) => id), trainingId }),
                  options,
                )
              }
              size="lg"
            >
              {t({
                description: "Puts everything a document says that a course doesn't in it.",
                message: "{count, plural, one {Add} =2 {Add both} other {Add all #}}",
                values: { count: about.length },
              })}
            </EnterButton>
          )}
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
