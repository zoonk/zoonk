"use client";

import { useChange } from "@/components/use-change";
import { listPicturesAction } from "@/lib/actions/going-actions";
import { changeTrainingAction } from "@/lib/actions/training-actions";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { DrawerContent, DrawerTitle } from "@zoonk/ui/components/drawer";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState } from "react";
import { CourseSheet } from "./course-sheet";
import { useCourseRefusals } from "./use-refusals";

type Pictures = Extract<
  Awaited<ReturnType<typeof listPicturesAction>>,
  { status: "ready" }
>["data"];

const PICTURE_SIZE = 64;
const PLACES = Array.from({ length: 12 }, (_, place) => place);
const GRID_CLASS = "grid grid-cols-4 gap-2 sm:grid-cols-6";

/** The pictures of Zoonk's library a course's cover can have. */
export function PickPicture({
  company,
  onClose,
  trainingId,
}: {
  company: string;
  onClose: () => void;
  trainingId: string;
}) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const failed = useChangeSaveFailed();
  const { change, pending } = useChange();
  const [pictures, setPictures] = useState<Pictures | null>(null);

  const settle = useEffectEvent((answer: Awaited<ReturnType<typeof listPicturesAction>> | null) => {
    if (answer?.status === "ready") {
      setPictures(answer.data);
    } else {
      failed();
      onClose();
    }
  });

  useEffect(() => {
    void safeAsync(() => listPicturesAction(company)).then(({ data }) => settle(data));
  }, [company]);

  return (
    <CourseSheet isSaving={pending} onClose={onClose}>
      <SheetHeader>
        <DrawerTitle>
          {t({
            description: "Title of a sheet with the pictures a course's cover can have.",
            message: "Pick a picture",
          })}
        </DrawerTitle>
      </SheetHeader>
      <DrawerContent className="pt-2 pb-6">
        <div className={GRID_CLASS}>
          {pictures === null &&
            PLACES.map((place) => <Skeleton className="aspect-square rounded-lg" key={place} />)}
          {pictures?.map(({ name, picture }) => (
            <button
              aria-label={name}
              className="hover:bg-muted focus-visible:ring-ring/50 grid aspect-square place-items-center rounded-lg p-2 outline-none focus-visible:ring-[3px]"
              disabled={pending}
              key={name}
              onClick={() =>
                change(() => changeTrainingAction(company, { picture: name, trainingId }), {
                  onReady: onClose,
                  refusals,
                })
              }
              type="button"
            >
              <LessonPicture className="size-full" picture={picture} size={PICTURE_SIZE} />
            </button>
          ))}
        </div>
      </DrawerContent>
    </CourseSheet>
  );
}
