"use client";

import { takeBackWork } from "@/lib/undo";
import { useChange } from "@/lib/use-change";
import { type SeenPath } from "@zoonk/core/schools/paths/get-paths";
import { type FoundStop } from "@zoonk/core/schools/paths/path-contract";
import { MOST_STOPS } from "@zoonk/core/schools/paths/path-shape";
import { ListLoadError } from "@zoonk/learn/_components/list-load-error";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { MoreStops, StopButton } from "./edit-path";
import { addToPathAction, findPathsAction } from "./path-actions";
import { StopPicture, useStopKinds } from "./stop-picture";
import { StopRow } from "./stop-row";

type Stop = SeenPath["stops"][number];

type Student = { classId: string; personId: string };

/** The same lesson, or a practice they still have to do, isn't offered again. */
function isOnPath(stops: readonly Stop[], { kind, lessonId, skillId }: FoundStop): boolean {
  return stops.some((stop) =>
    kind === "lesson"
      ? stop.lessonId === lessonId
      : stop.kind === kind && stop.skillId === skillId && !stop.isDone,
  );
}

/** An activity they already have, which can go while they haven't opened it. */
function GivenStop({ onTaken, stop }: { onTaken: () => void; stop: Stop }) {
  const t = useExtracted();
  const kinds = useStopKinds();
  const failed = useChangeSaveFailed();
  const [isTaking, startTaking] = useTransition();
  const { assignmentId, isDone, isOpened, title } = stop;

  const takeOut = () =>
    startTaking(async () => {
      const { data: isBack } = await safeAsync(() => takeBackWork(assignmentId));

      if (isBack === false) {
        showErrorToast(t("Someone has opened it already"));
      } else if (!isBack) {
        failed();
      }

      onTaken();
    });

  return (
    <li className="flex items-center gap-3">
      <div className="flex min-w-0 flex-1 items-center gap-4 py-2.5">
        <StopPicture className="size-13" stop={stop} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="leading-5 font-medium wrap-anywhere">{title}</span>
          <span className="text-muted-foreground text-sm">
            {isDone ? t("Done") : kinds[stop.kind]}
          </span>
        </span>
      </div>
      {!isOpened && <StopButton busy={isTaking} does="takeOut" onClick={takeOut} title={title} />}
    </li>
  );
}

/** What could go on a path: what a skill needs, for this student, read once the sheet opens. */
function Additions({
  onRetry,
  path: { classSubjectId, stops },
  skillId,
  student: { classId, personId },
}: {
  onRetry: () => void;
  path: SeenPath;
  /** What they came to add, when it isn't what the path is for. */
  skillId: string;
  student: Student;
}) {
  const t = useExtracted();
  const [found, setFound] = useState<FoundStop[] | "failed" | null>(null);
  const last = stops.at(-1);

  const { change, pending } = useChange({
    notThere: null,
    pathFull: t({
      description: "A learning path has as many activities as one may have.",
      message: "That’s as long as a path gets",
    }),
    tooOldForThem: t("This is for older students"),
    yearClosed: t("This year is closed"),
  });

  useEffect(() => {
    const reading = { isOver: false };
    const asked = { classId, classSubjectId, personIds: [personId], skillId };

    void safeAsync(() => findPathsAction(asked)).then(({ data }) => {
      if (!reading.isOver) {
        setFound(data ? data.flatMap(({ more, stops: first }) => [...first, ...more]) : "failed");
      }
    });

    return () => {
      reading.isOver = true;
    };
  }, [classId, classSubjectId, personId, skillId]);

  if (found === null) {
    return <Skeleton className="h-24 rounded-lg" />;
  }

  if (found === "failed") {
    return <ListLoadError onRetry={onRetry} />;
  }

  const add = (stop: FoundStop) => {
    if (last) {
      change(() =>
        addToPathAction({
          assignmentId: last.assignmentId,
          stop: stop.lessonId
            ? { kind: "lesson", lessonId: stop.lessonId }
            : { itemIds: stop.itemIds, kind: "practice", skillId: stop.skillId },
        }),
      );
    }
  };

  const more = found.filter((stop) => stop.state === "ready" && !isOnPath(stops, stop));

  return (
    more.length > 0 && (
      <MoreStops>
        {more.map((stop) => (
          <StopRow
            action={
              <StopButton busy={pending} does="add" onClick={() => add(stop)} title={stop.title} />
            }
            classSubjectId={classSubjectId}
            key={stop.key}
            paths={{ classId, classSubjectId, personIds: [personId], skillId }}
            stop={stop}
          />
        ))}
      </MoreStops>
    )
  );
}

function PathSheet({
  onClose,
  path,
  ...adding
}: Omit<React.ComponentProps<typeof Additions>, "onRetry"> & { onClose: () => void }) {
  const router = useRouter();
  const [tries, setTries] = useState(0);
  const { goal, stops } = path;

  return (
    <Drawer onOpenChange={(isOpen) => !isOpen && onClose()} open>
      <DrawerPopup opensOnField={false}>
        <SheetHeader>
          <DrawerTitle>{goal.name}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-8">
          <ol className="flex flex-col">
            {stops.map((stop) => (
              <GivenStop key={stop.assignmentId} onTaken={() => router.refresh()} stop={stop} />
            ))}
          </ol>
          {stops.length < MOST_STOPS && (
            <Additions key={tries} onRetry={() => setTries(tries + 1)} path={path} {...adding} />
          )}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

/** Changes the path a student is on: takes out what they haven't opened, and adds to its end. */
export function ChangePath({
  path,
  skillId,
  student,
}: {
  path: SeenPath;
  /** A skill somebody wants on it, which opens it by itself. */
  skillId: string | undefined;
  student: Student;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(skillId !== undefined);

  return (
    <>
      <Button
        className="bg-background hover:bg-background/70"
        onClick={() => setIsOpen(true)}
        size="lg"
        type="button"
        variant="outline"
      >
        {t({
          description:
            "[button] Opens a student's learning path to take something out or add to it.",
          message: "Change",
        })}
      </Button>
      {isOpen && (
        <PathSheet
          onClose={() => setIsOpen(false)}
          path={path}
          skillId={skillId ?? path.goal.id}
          student={student}
        />
      )}
    </>
  );
}
