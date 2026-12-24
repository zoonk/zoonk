"use client";

import { useChange } from "@/components/use-change";
import { setOpeningPracticeAction } from "@/lib/actions/training-actions";
import { getSituationPath } from "@/lib/training-paths";
import { type listSituations } from "@zoonk/core/practice/situations";
import {
  ListGroup,
  ListRowContent,
  ListRowLeading,
  ListRowLinkWithAction,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { StatusMark } from "@zoonk/learn/_components/status-mark";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { ArrowLeftRightIcon, MessagesSquareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { type SeenTraining } from "./course-draft";
import { AddPartRow, PickPartRow, TakeOutFooter } from "./course-part";
import { useCourseRefusals } from "./use-refusals";

/** What of the company's and of ours can open a course. */
export type Situations = Pick<z.output<typeof listSituations.output>, "ready" | "yours">;

type Practice = Parameters<typeof setOpeningPracticeAction>[1];

/** One of the company's, or a ready one it doesn't use yet, and the way to take it off. */
function PracticeSheet({
  company,
  onClose,
  situations: { ready, yours },
  training: { id: trainingId, situation },
}: {
  company: string;
  onClose: () => void;
  situations: Situations;
  training: SeenTraining;
}) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();
  const others = yours.filter(({ id, isDraft }) => !isDraft && id !== situation?.id);

  const save = (practice: Extract<Practice, { practice: unknown }>["practice"]) =>
    change(() => setOpeningPracticeAction(company, { practice, trainingId }), {
      onReady: onClose,
      refusals,
    });

  return (
    <Drawer onOpenChange={(open) => !open && !pending && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description: "Title of a sheet that picks the conversation a course opens with.",
              message: "Start with a practice",
            })}
          </DrawerTitle>
          <DrawerDescription>
            {t({
              description:
                "Under “Start with a practice”, for whoever writes a course: what happens after it.",
              message:
                "After the practice, each person gets only the lessons that would help them.",
            })}
          </DrawerDescription>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-8 pt-2 pb-6">
          {others.length > 0 && (
            <PageSection>
              <PageSectionTitle>{t("Your company’s")}</PageSectionTitle>
              <ListGroup>
                {others.map(({ id: situationId, title }) => (
                  <PickPartRow
                    busy={pending}
                    icon={<MessagesSquareIcon aria-hidden="true" />}
                    key={situationId}
                    onPick={() => save({ situationId })}
                    title={title}
                  />
                ))}
              </ListGroup>
            </PageSection>
          )}
          {ready.length > 0 && (
            <PageSection>
              <PageSectionTitle>{t("Ready to use")}</PageSectionTitle>
              <ListGroup>
                {ready.map(({ id: readyId, title }) => (
                  <PickPartRow
                    busy={pending}
                    icon={<MessagesSquareIcon aria-hidden="true" />}
                    key={readyId}
                    onPick={() => save({ readyId })}
                    title={title}
                  />
                ))}
              </ListGroup>
            </PageSection>
          )}
        </DrawerContent>
        {situation && <TakeOutFooter busy={pending} onClick={() => save(null)} />}
      </DrawerPopup>
    </Drawer>
  );
}

/** A course's first row: the practice that opens it, or the way to add one. */
export function CoursePractice({
  company,
  situations,
  training,
}: {
  company: string;
  situations: Situations;
  training: SeenTraining;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);
  const { id: trainingId, situation, state } = training;

  return (
    <li>
      {situation ? (
        <ListRowLinkWithAction
          action={
            <Button
              aria-label={t({
                description: "A button. Picks another conversation for a course to open with.",
                message: "Change the practice",
              })}
              edge="end"
              icon={<ArrowLeftRightIcon aria-hidden="true" />}
              onClick={() => setIsOpen(true)}
              size="icon-sm"
              variant="ghost"
            />
          }
          href={getSituationPath({ company, situationId: situation.id, trainingId })}
        >
          <ListRowLeading>
            {situation.isRead && state === "draft" ? (
              <StatusMark
                label={t({ description: "Somebody opened this lesson.", message: "Read" })}
                status="done"
              />
            ) : (
              <MessagesSquareIcon aria-hidden="true" className="text-muted-foreground size-4" />
            )}
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{situation.title}</ListRowTitle>
          </ListRowContent>
          {!situation.isTested && <ListRowTrailing>{t("Draft")}</ListRowTrailing>}
        </ListRowLinkWithAction>
      ) : (
        <AddPartRow
          onClick={() => setIsOpen(true)}
          title={t({
            description: "Title of a sheet that picks the conversation a course opens with.",
            message: "Start with a practice",
          })}
        />
      )}
      {isOpen && (
        <PracticeSheet
          company={company}
          onClose={() => setIsOpen(false)}
          situations={situations}
          training={training}
        />
      )}
    </li>
  );
}
