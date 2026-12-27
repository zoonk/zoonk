"use client";

import { DropFile } from "@/components/app/drop-file";
import { fitFile } from "@/lib/fit-file";
import { readTeacherFileAction, writeOwnLessonsAction } from "@/lib/teacher-file-actions";
import { useChange } from "@/lib/use-change";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { Toggle } from "@zoonk/ui/components/toggle";
import { safeAsync } from "@zoonk/utils/error";
import { UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { type Found, FoundTopics, hasOwn } from "./found-topics";

const ACCEPT = ".pdf,.docx,.pptx,.txt,.md,image/jpeg,image/png,image/webp";

export type FileClass = {
  classSubjectId: string;
  gradeKey: string;
  /** "6A", or "6A, Science" for someone who teaches it more than one subject. */
  name: string;
};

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

function PickFile({ busy, onPick }: { busy: boolean; onPick: (file: File) => void }) {
  const t = useExtracted();

  return (
    <DropFile busy={busy} className="max-w-162" onDrop={onPick}>
      <FileButton
        accept={ACCEPT}
        disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";

          if (file) {
            onPick(file);
          }
        }}
        size="lg"
      >
        {busy ? <Spinner aria-hidden="true" /> : <UploadIcon aria-hidden="true" />}
        {busy ? t("Reading your file…") : t("Choose a file")}
      </FileButton>
      <p className="text-muted-foreground text-sm">
        {t("Your notes, a handout or a photo of a page")}
      </p>
    </DropFile>
  );
}

/** From a teacher's own notes to lessons on them: those there are, and those to be written. */
export function TeacherFile({ classes }: { classes: readonly [FileClass, ...FileClass[]] }) {
  const t = useExtracted();
  const router = useRouter();
  const reasons = useFileReasons();
  const { change, pending } = useChange(reasons);
  const [reading, startReading] = useTransition();
  const [chosen, setChosen] = useState<FileClass>(classes[0]);
  const [found, setFound] = useState<Found | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [mayUse, setMayUse] = useState(false);
  const { classSubjectId, gradeKey } = chosen;

  const read = (given: File) => {
    startReading(async () => {
      const { data } = await safeAsync(async () => {
        const file = await fitFile(given);

        return file
          ? readTeacherFileAction(classSubjectId, gradeKey, file)
          : ({ reason: "tooBig", status: "refused" } as const);
      });

      if (data?.status !== "ready") {
        showErrorToast(data?.status === "refused" ? reasons[data.reason] : reasons.failed);
        return;
      }

      const { topics } = data.data;
      setFound({ ...data.data, fileName: given.name });
      // What only their school would have waits for them to pick it, unless there's nothing else.
      const first = topics.some(({ is }) => is === "shared") ? "shared" : "own";
      setPicked(topics.flatMap(({ is }, index) => (is === first ? [index] : [])));
      setMayUse(false);
    });
  };

  const write = () => {
    if (!found) {
      return;
    }

    change(
      () => writeOwnLessonsAction({ mayUse, picked, sealed: found.sealed, text: found.text }),
      { onDone: () => router.push("/library") },
    );
  };

  return (
    <PlaceChildPage
      back={{
        href: "/library",
        label: t({ description: "A school's official topics.", message: "Library" }),
      }}
      bar={
        found?.topics.some(({ is }) => is !== "ready") && (
          <BottomBar>
            <BottomBarActions>
              <EnterButton
                busy={pending}
                disabled={picked.length === 0 || (hasOwn({ ...found, picked }) && !mayUse)}
                onClick={write}
              >
                {t({
                  description: "[button] Asks for the lessons a teacher picked from their file.",
                  message: "{count, plural, one {Write the lesson} other {Write # lessons}}",
                  values: { count: Math.max(picked.length, 1) },
                })}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        )
      }
      title={found?.title || t("A lesson from your own file")}
    >
      <div className="flex flex-col gap-9">
        {!found && classes.length > 1 && (
          <div
            aria-label={t({ description: "The classes a lesson is for.", message: "Who it’s for" })}
            className="flex flex-wrap gap-2"
            role="group"
          >
            {classes.map((one) => (
              <Toggle
                disabled={reading}
                key={`${one.classSubjectId}:${one.gradeKey}`}
                onPressedChange={() => setChosen(one)}
                pressed={one === chosen}
                size="lg"
                variant="outline"
              >
                {one.name}
              </Toggle>
            ))}
          </div>
        )}
        {found ? (
          <FoundTopics
            found={found}
            mayUse={mayUse}
            onDrop={() => setFound(null)}
            onMayUse={setMayUse}
            onPick={setPicked}
            picked={picked}
            subjectId={classSubjectId}
          />
        ) : (
          <PickFile busy={reading} onPick={read} />
        )}
      </div>
    </PlaceChildPage>
  );
}
