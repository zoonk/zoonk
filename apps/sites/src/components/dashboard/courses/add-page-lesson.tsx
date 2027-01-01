"use client";

import { publishEditAction } from "@/lib/dashboard/change-actions";
import { listLessonsToAddAction } from "@/lib/dashboard/course-actions";
import { type OutlineChapter } from "@zoonk/core/brands/courses/get-brand-course";
import { type LessonToAdd } from "@zoonk/core/brands/courses/list-lessons-to-add";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { FieldError } from "@zoonk/ui/components/field";
import { safeAsync } from "@zoonk/utils/error";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { usePublish } from "../use-publish";
import { NamePart } from "./name-part";
import { useAddPart } from "./use-add-part";
import { type SheetState } from "./use-sheets";

type Found = readonly LessonToAdd[] | "failed" | null;

/** The page's own lessons, read each time the sheet opens, since it stays mounted once closed. */
function useLessonsToAdd({ courseId, isOpen }: { courseId: string; isOpen: boolean }): Found {
  const [found, setFound] = useState<Found>(null);

  useEffect(() => {
    let isLeft = false;

    const read = async () => {
      const { data } = await safeAsync(() => listLessonsToAddAction(courseId));

      if (!isLeft) {
        setFound(data?.status === "ready" ? data.lessons : "failed");
      }
    };

    if (isOpen) {
      void read();
    }

    return () => {
      isLeft = true;
    };
  }, [courseId, isOpen]);

  return found;
}

function LessonsToAdd({
  busy,
  found,
  onPick,
}: {
  busy: boolean;
  found: Found;
  onPick: (id: string) => void;
}) {
  const t = useExtracted();

  if (found === null) {
    return <RowsSkeleton />;
  }

  if (found === "failed") {
    return <FieldError>{t("That didn’t work. Try again.")}</FieldError>;
  }

  return (
    <ListGroup>
      {found.map(({ id, title }) => (
        <ListRowButton chevron={false} disabled={busy} key={id} onClick={() => onPick(id)}>
          <ListRowIcon>
            <PlusIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{title}</ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      ))}
    </ListGroup>
  );
}

/** A lesson for a chapter: one the page has, which stays there too, or a new one to make. */
export function AddPageLesson({
  chapter: { id: chapterId, lessons },
  courseId,
  sheet,
}: {
  chapter: OutlineChapter;
  courseId: string;
  sheet: SheetState;
}) {
  const t = useExtracted();
  const { publish, publishing } = usePublish();
  const { add, adding } = useAddPart();
  const found = useLessonsToAdd({ courseId, isOpen: sheet.isOpen });
  const [asksName, setAsksName] = useState(false);
  const isNew = asksName || (found !== null && found.length === 0);

  function pick(id: string) {
    const was = lessons.map((lesson) => lesson.id);

    publish({
      message: t("Lesson added"),
      onPublished: sheet.onDone,
      save: () =>
        publishEditAction({
          id: chapterId,
          model: "Chapter",
          setLessons: [...was, id],
          was: { setLessons: was },
        }),
    });
  }

  if (isNew) {
    return (
      <NamePart
        busy={adding}
        label={t("What will they be able to do?")}
        onSend={(title) =>
          add({
            courseId,
            message: t("Lesson added"),
            onAdded: sheet.onDone,
            opens: true,
            part: { chapterId, kind: "lesson", title },
          })
        }
        sheet={sheet}
        title={t("New lesson")}
      />
    );
  }

  return (
    <Drawer onOpenChange={(open) => !open && !publishing && sheet.onClose()} open={sheet.isOpen}>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("Add a lesson")}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2">
          <LessonsToAdd busy={publishing} found={found} onPick={pick} />
        </DrawerContent>
        <DrawerFooter>
          <Button onClick={() => setAsksName(true)} size="lg" variant="outline">
            {t("New lesson")}
          </Button>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
