"use client";

import { PracticeSheet, type Situations } from "@/components/courses/course-practice";
import { type SignableDocument, SigningSheet } from "@/components/courses/course-signing";
import { TestSheet } from "@/components/courses/course-test";
import { useChange } from "@/components/use-change";
import { addLessonAction } from "@/lib/actions/training-actions";
import { getLessonEditPath } from "@/lib/training-paths";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PictureCardAdd } from "@zoonk/learn/_components/picture-card";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { type StickerName, getSticker } from "@zoonk/learn/stickers/stickers";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { DrawerContent, DrawerTitle } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useMemo, useState } from "react";
import { CourseSheet } from "../course-sheet";
import { type SeenTraining } from "../seen-training";
import { useCourseRefusals } from "../use-refusals";
import { type WritingCost } from "../writing-price";

const MAX_TITLE = 80;

type Part = "lesson" | "practice" | "signing" | "test";

function useParts({ isOwn, isRequired, policy, situation, state, test }: SeenTraining) {
  const t = useExtracted();

  const parts: { id: Part; is: boolean; picture: StickerName; there?: string; title: string }[] = [
    {
      id: "lesson",
      // A course people have changes for all of them at once, so a lesson that's still empty never goes in one.
      is: isOwn && state === "draft",
      picture: "notebook",
      title: t({
        description: "A row with a plus. Adds an empty lesson to a course, for somebody to write.",
        message: "A lesson",
      }),
    },
    {
      id: "practice",
      is: true,
      picture: "speech bubble",
      there: situation?.title,
      title: t({
        description: "Title of a sheet that picks the conversation a course opens with.",
        message: "Start with a practice",
      }),
    },
    {
      id: "test",
      is: isOwn,
      picture: "exam paper",
      there: test?.title,
      title: t({
        description: "Title of a sheet that adds a test to the end of a company's course.",
        message: "End with a test",
      }),
    },
    {
      id: "signing",
      is: true,
      picture: "contract",
      there: policy?.title,
      title: t({
        description:
          "Title of a sheet that picks a company's document people read and sign to finish a course.",
        message: "Something to sign",
      }),
    },
  ];

  return isRequired ? [] : parts.filter(({ is }) => is);
}

function NewLesson({
  company,
  onClose,
  title,
  trainingId,
}: {
  company: string;
  onClose: () => void;
  title: string;
  trainingId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const refusals = useCourseRefusals();
  const { save } = useChange();
  // The same press sent again, after a line that dropped, adds no second one.
  const requestId = useMemo(() => crypto.randomUUID(), []);

  return (
    <EditTextDialog
      label={t({
        description: "[item-name] A field: what a course is called.",
        id: "itemName",
        message: "Name",
      })}
      maxLength={MAX_TITLE}
      onClose={onClose}
      onSave={(name) =>
        save(() => addLessonAction(company, { requestId, title: name, trainingId }), {
          onReady: ({ lessonId }) =>
            router.push(getLessonEditPath({ company, lessonId, trainingId })),
          refusals,
        })
      }
      saveLabel={t("Add")}
      title={title}
      value=""
    />
  );
}

type PartsProps = {
  company: string;
  cost: WritingCost;
  signable: readonly SignableDocument[];
  situations: Situations;
  training: SeenTraining;
};

/** Adds to a course, or changes a part it has besides its lessons. */
export function PartsSheet({
  company,
  cost,
  onClose,
  signable,
  situations,
  training,
}: PartsProps & { onClose: () => void }) {
  const parts = useParts(training);
  const t = useExtracted();

  const title = t({
    description: "In a course's menu: adds a lesson, a practice, a test or something to sign.",
    message: "Add to it",
  });

  const [opened, setOpened] = useState<Part | "list">("list");

  return (
    <>
      {opened === "list" && (
        <CourseSheet isSaving={false} onClose={onClose}>
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="pt-2 pb-6">
            <ListGroup>
              {parts.map(({ id, picture, there, title: name }) => (
                <PictureRow
                  key={id}
                  open={{ onClick: () => setOpened(id) }}
                  picture={getSticker(picture)}
                  title={name}
                >
                  {there}
                </PictureRow>
              ))}
            </ListGroup>
          </DrawerContent>
        </CourseSheet>
      )}
      {opened === "lesson" && (
        <NewLesson
          company={company}
          onClose={onClose}
          title={parts.find(({ id }) => id === "lesson")?.title ?? title}
          trainingId={training.id}
        />
      )}
      {opened === "practice" && (
        <PracticeSheet
          company={company}
          onClose={onClose}
          situations={situations}
          training={training}
        />
      )}
      {opened === "test" && (
        <TestSheet company={company} cost={cost} onClose={onClose} training={training} />
      )}
      {opened === "signing" && (
        <SigningSheet
          company={company}
          documents={signable}
          onClose={onClose}
          training={training}
        />
      )}
    </>
  );
}

/** The last card of a draft. */
export function AddPart(props: PartsProps) {
  const t = useExtracted();

  const label = t({
    description:
      "On the last card of a course, with a plus: adds a lesson, a practice, a test or something to sign.",
    message: "Something else",
  });

  const [isOpen, setIsOpen] = useState(false);

  // A law's course is what the law asks, and takes nothing of the company's own here.
  return props.training.isRequired ? null : (
    <>
      <PictureCardAdd open={{ onClick: () => setIsOpen(true) }}>{label}</PictureCardAdd>
      {isOpen && <PartsSheet onClose={() => setIsOpen(false)} {...props} />}
    </>
  );
}
