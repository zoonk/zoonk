"use client";

import { SchoolLink } from "@/components/app/school-link";
import { getClassStagesPath } from "@/lib/school-paths";
import { type WritingStage } from "@zoonk/core/schools/places/writing-stages-schema";
import { type ClassStages } from "@zoonk/core/schools/writing/see-class-stages";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { TaskActions } from "@zoonk/learn/_components/task-layout";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { LayoutGridIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { WorkFiles, WorkTiles } from "../work/work-files";
import { PagePhoto } from "./page-photo";
import { StageSample, useStageName } from "./stage-sample";
import { useStageCheck } from "./use-stage-check";

type Student = ClassStages["students"][number];

/** The stages as big rows, the furthest first, as the class's page has them. One tap says it. */
function StageRows({
  current,
  languages,
  onPick,
  stages,
}: {
  current: string | null;
  languages: string[];
  onPick: (stageKey: string | null) => void;
  stages: readonly WritingStage[];
}) {
  const t = useExtracted();
  const nameOf = useStageName(languages);

  return (
    <div
      aria-label={t({
        description: "Over the ways a child may write: which one is most like the page they wrote.",
        message: "Most like",
      })}
      className="flex flex-col gap-2"
      role="group"
    >
      {stages.toReversed().map((stage) => {
        const isSet = stage.key === current;
        const name = nameOf(stage);

        return (
          <button
            aria-pressed={isSet}
            className={cn(
              "bg-muted/60 hover:bg-muted focus-visible:ring-ring/50 press flex min-h-16 w-full items-center justify-between gap-4 rounded-xl px-5 py-2 text-start outline-none [--press-scale:0.99] focus-visible:ring-[3px]",
              isSet && "bg-muted ring-foreground ring-2 ring-inset",
            )}
            key={stage.key}
            onClick={({ detail }) => {
              // The next child opens under the finger, so a double tap would say it of them too.
              if (detail < 2) {
                onPick(isSet ? null : stage.key);
              }
            }}
            type="button"
          >
            <StageSample className="text-2xl" name={name} stage={stage} />
            {stage.sample && (
              <span aria-hidden="true" className="text-muted-foreground text-end text-sm">
                {name}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

const WALL_FACE = 72;
const BAR_FACE = 32;

/** The whole class, a check on whoever is done. A press opens the page in the teacher's hand. */
function WhosePage({
  exitHref,
  isDone,
  onOpen,
  students,
}: {
  exitHref: string;
  isDone: (student: Student) => boolean;
  onOpen: (enrollmentId: string) => void;
  students: readonly Student[];
}) {
  const t = useExtracted();

  const title = t({
    description: "Over the faces of a class: the teacher taps whose page is in front of them.",
    message: "Whose page?",
  });

  const done = students.filter((student) => isDone(student)).length;

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={
        done === students.length && (
          <TaskActions>
            <EnterLink href={exitHref} link={SchoolLink}>
              {t({
                description: "[button] Leaves a screen where nothing is left.",
                message: "Done",
              })}
            </EnterLink>
          </TaskActions>
        )
      }
      headerEnd={
        <span className="text-muted-foreground text-sm tabular-nums">
          {t({
            description: "How many children were gone through, of the whole class.",
            message: "{count, number} of {of, number}",
            values: { count: done, of: students.length },
          })}
        </span>
      }
      headerTitle={<h1 className="text-base font-semibold">{title}</h1>}
    >
      <FaceWall aria-label={title} className="justify-between lg:pt-6" size={WALL_FACE}>
        {students.map((student) => (
          <FaceWallPerson
            key={student.enrollmentId}
            label={student.name.short}
            open={{ onClick: () => onOpen(student.enrollmentId) }}
            person={{ id: student.personId, name: student.name.full }}
            state={isDone(student) ? "done" : undefined}
          />
        ))}
      </FaceWall>
    </TaskFrame>
  );
}

/** Goes through a class's pages: a child, a photo if there's time, the stage, and the next one opens. */
export function StageCheck({
  classId,
  seen: { classSubjectId, languages, stages, students },
}: {
  classId: string;
  seen: ClassStages;
}) {
  const t = useExtracted();

  const { addPhoto, isDone, isSending, open, photoOf, pick, removePhoto, setOpenId, stageOf } =
    useStageCheck({ classSubjectId, students });

  const exitHref = getClassStagesPath(classId);

  if (!open) {
    return <WhosePage exitHref={exitHref} isDone={isDone} onOpen={setOpenId} students={students} />;
  }

  const { enrollmentId, name, personId } = open;
  const photo = photoOf(enrollmentId);

  return (
    <TaskFrame
      exitHref={exitHref}
      headerEnd={
        <Button
          aria-label={t({
            description: "[button] Goes back to the faces of the whole class.",
            message: "Everyone",
          })}
          icon={<LayoutGridIcon aria-hidden="true" />}
          onClick={() => setOpenId(null)}
          size="icon-bar"
          variant="ghost"
        />
      }
      headerTitle={
        <h1 className="flex min-w-0 items-center gap-2.5 text-base font-semibold">
          <PersonFace isNamed person={{ id: personId, name: name.full }} size={BAR_FACE} />
          <span className="truncate">{name.short}</span>
        </h1>
      }
    >
      <div className="flex flex-1 flex-col gap-5" key={enrollmentId}>
        {photo ? (
          <WorkTiles className="max-w-none grid-cols-1 *:aspect-auto *:h-64 sm:grid-cols-1 lg:grid-cols-1">
            <WorkFiles
              files={[{ kind: "photo", name: photo.name }]}
              isWhole
              onRemove={() => void removePhoto(enrollmentId)}
              workId={photo.workId}
            />
          </WorkTiles>
        ) : (
          <PagePhoto
            isBusy={isSending(enrollmentId)}
            label={t({
              description: "[button] A teacher takes a photo of the page a child wrote.",
              message: "Photo of the page",
            })}
            onPick={(files) => void addPhoto(open, files)}
          />
        )}
        <StageRows
          current={stageOf(enrollmentId)}
          languages={languages}
          onPick={(stageKey) => void pick(open, stageKey)}
          stages={stages}
        />
      </div>
    </TaskFrame>
  );
}
