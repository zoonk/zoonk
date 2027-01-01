"use client";

import { useChange } from "@/components/use-change";
import { setOpeningPracticeAction } from "@/lib/actions/training-actions";
import { type listSituations } from "@zoonk/core/practice/situations";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import {
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { MessagesSquareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { PickPartRow, TakeOutButton } from "./course-part";
import { CourseSheet } from "./course-sheet";
import { type SeenTraining } from "./seen-training";
import { useCourseRefusals } from "./use-refusals";

export type Situations = Pick<z.output<typeof listSituations.output>, "ready" | "yours">;

type Practice = Parameters<typeof setOpeningPracticeAction>[1];

export function PracticeSheet({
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
    <CourseSheet isSaving={pending} onClose={onClose}>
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
            message: "After the practice, each person gets only the lessons that would help them.",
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
                  icon={MessagesSquareIcon}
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
                  icon={MessagesSquareIcon}
                  key={readyId}
                  onPick={() => save({ readyId })}
                  title={title}
                />
              ))}
            </ListGroup>
          </PageSection>
        )}
      </DrawerContent>
      {situation && (
        <DrawerFooter>
          <TakeOutButton busy={pending} onClick={() => save(null)} />
        </DrawerFooter>
      )}
    </CourseSheet>
  );
}
