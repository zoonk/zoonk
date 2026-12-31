"use client";

import { fitFile } from "@/lib/fit-file";
import { readTeacherFileAction, writeOwnLessonsAction } from "@/lib/teacher-file-actions";
import { useChange } from "@/lib/use-change";
import { type ReadTeacherFile } from "@zoonk/core/schools/library/teacher-file";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";

export type FileClass = {
  classSubjectId: string;
  gradeKey: string;
  /** "6A", or "6A, Science" for someone who teaches it more than one subject. */
  name: string;
};

export type Found = Extract<ReadTeacherFile, { status: "ready" }>["data"] & {
  /** Whose lessons they'd be. */
  for: FileClass;
  /** The file's, or the words they typed. */
  name: string;
};

/** What somebody brought, before its class is known. */
type Brought = { file: File; name: string };

/** Why a file gave nothing, in words that say what works instead. */
function useFileReasons() {
  const t = useExtracted();

  return {
    failed: t("We couldn’t read that file. Try again, or try a PDF."),
    noWords: t("We didn’t find any words in that file."),
    tooBig: t("That file is too big. Try one under 4 MB."),
    tooLong: t("That’s a lot of scanned pages. Bring up to 8 at a time."),
    tooMany: t("That’s all for today. You can bring more files tomorrow."),
    tooYoung: t("We don’t write lessons for students this young yet."),
  };
}

/** Which of what was found is picked first: what everybody would have, unless there's only the file's own. */
export function pickFirst({ topics }: Pick<Found, "topics">): number[] {
  const first = topics.some(({ is }) => is === "shared") ? "shared" : "own";
  return topics.flatMap(({ is }, index) => (is === first ? [index] : []));
}

/** From a teacher's file or words to lessons on them: whose they are, what's there already, and what can be made. */
export function useOwnLessons({
  classes,
  onMade,
}: {
  classes: readonly FileClass[];
  /** After they're asked for. */
  onMade: () => void;
}) {
  const t = useExtracted();
  const reasons = useFileReasons();
  const { change, pending } = useChange(reasons);
  const [isReading, startReading] = useTransition();
  const [brought, setBrought] = useState<Brought | null>(null);
  const [found, setFound] = useState<Found | null>(null);

  const read = ({ file: given, name }: Brought, chosen: FileClass) => {
    setBrought(null);

    startReading(async () => {
      const { classSubjectId, gradeKey } = chosen;

      const { data } = await safeAsync(async () => {
        const file = await fitFile(given);

        return file
          ? readTeacherFileAction(classSubjectId, gradeKey, file)
          : ({ reason: "tooBig", status: "refused" } as const);
      });

      if (data?.status === "ready") {
        setFound({ ...data.data, for: chosen, name });
      } else {
        showErrorToast(data?.status === "refused" ? reasons[data.reason] : reasons.failed);
      }
    });
  };

  const bring = (one: Brought) => {
    const [first, ...others] = classes;

    if (first && others.length === 0) {
      read(one, first);
    } else {
      setBrought(one);
    }
  };

  return {
    bringFile: (file: File) => bring({ file, name: file.name }),
    /** It's read as a file that says only this, so both find the same lessons. */
    bringWords: (words: string) =>
      bring({ file: new File([words], "topic.txt", { type: "text/plain" }), name: words }),
    found,
    /** A file is there and nobody said for which class. */
    isAsking: brought !== null,
    isMaking: pending,
    isReading,
    make: ({ mayUse, picked }: { mayUse: boolean; picked: number[] }) =>
      found &&
      change(
        () => writeOwnLessonsAction({ mayUse, picked, sealed: found.sealed, text: found.text }),
        {
          onDone: () => {
            showSuccessToast(t("We’re making it. You’ll find it in Yours."));
            setFound(null);
            onMade();
          },
        },
      ),
    pickClass: (chosen: FileClass) => brought && read(brought, chosen),
    startOver: () => {
      setBrought(null);
      setFound(null);
    },
  };
}

export type OwnLessonsMaker = ReturnType<typeof useOwnLessons>;
