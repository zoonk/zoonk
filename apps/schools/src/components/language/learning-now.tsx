"use client";
import { useChange } from "@/lib/use-change";
import { type seeLanguageStudent } from "@zoonk/core/schools/language/placement";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { CheckIcon, ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { moveLanguageAction } from "./actions";

type Place = z.output<typeof seeLanguageStudent.output>;

export function LearningNow({
  classSubjectId,
  courseId,
  personId,
  place,
  name,
  canTeach,
}: {
  classSubjectId: string;
  courseId: string;
  personId: string;
  place: Place;
  name: string;
  canTeach: boolean;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();
  const [edit, setEdit] = useState(false);
  const [previous, setPrevious] = useState<string | null>();
  const current = place.chapters.find((one) => one.id === place.chapterId);

  function move(chapterId: string | null, undo = false) {
    change(() => moveLanguageAction({ chapterId, classSubjectId, courseId, personId }), {
      onDone: ({ before }) => {
        setPrevious(undo ? undefined : before);
        setEdit(false);
        router.refresh();
      },
    });
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-muted-foreground text-sm">{t("Learning now")}</h2>
      {current && <p className="text-xl font-semibold">{current.title}</p>}
      {canTeach && (
        <Button variant="outline" onClick={() => setEdit(!edit)}>
          {edit ? t("Cancel") : t("Start {name} somewhere else", { name })}
        </Button>
      )}
      {edit &&
        place.chapters.map(({ id, picture, title }) => (
          <button
            key={id}
            type="button"
            disabled={pending}
            onClick={() => move(id)}
            className="bg-muted/60 hover:bg-muted flex items-center gap-3 rounded-xl p-3 text-start font-medium"
          >
            {picture && <LessonPicture picture={picture} size={64} className="size-16" />}
            <span className="grow">{title}</span>
            {current?.id === id ? (
              <CheckIcon aria-hidden="true" />
            ) : (
              <ChevronRightIcon aria-hidden="true" />
            )}
          </button>
        ))}
      {previous !== undefined && (
        <Button busy={pending} onClick={() => move(previous, true)}>
          {t("Undo")}
        </Button>
      )}
    </section>
  );
}
