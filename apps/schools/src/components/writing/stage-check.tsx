"use client";

import { getClassStagesPath } from "@/lib/school-paths";
import { type WritingStage } from "@zoonk/core/schools/places/writing-stages-schema";
import { type ClassStages } from "@zoonk/core/schools/writing/see-class-stages";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { LayoutGridIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { FaceGrid, FaceTile } from "../class/face-grid";
import { WorkFiles, WorkTiles } from "../work/work-files";
import { AddPage } from "./add-page";
import { StageSample, useStageName } from "./stage-sample";
import { useStageCheck } from "./use-stage-check";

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
              "focus-visible:ring-ring/50 hover:bg-muted/60 press flex min-h-16 w-full items-center justify-between gap-4 rounded-2xl border px-4 py-2 text-start outline-none [--press-scale:0.99] focus-visible:ring-[3px]",
              isSet && "border-foreground bg-muted/60",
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

  const title = t({
    description: "Over the faces of a class: the teacher taps whose page is in front of them.",
    message: "Whose page?",
  });

  const back = { href: getClassStagesPath(classId), label: t("How they write") };

  if (!open) {
    return (
      <PlaceChildPage
        back={back}
        bar={
          students.every((student) => isDone(student)) && (
            <BottomBar>
              <EnterLink href={back.href}>
                {t({
                  description: "[button] Leaves a screen where nothing is left.",
                  message: "Done",
                })}
              </EnterLink>
            </BottomBar>
          )
        }
        title={title}
      >
        <FaceGrid label={title}>
          {students.map((student) => (
            <FaceTile
              checked={isDone(student)}
              id={student.enrollmentId}
              initials={student.name.initials}
              key={student.enrollmentId}
              mark={isDone(student) && <DoneMark />}
              name={student.name}
              onPress={() => setOpenId(student.enrollmentId)}
              tone="plain"
            />
          ))}
        </FaceGrid>
      </PlaceChildPage>
    );
  }

  const { enrollmentId, name } = open;
  const photo = photoOf(enrollmentId);

  return (
    <PlaceChildPage
      actions={
        <Button
          aria-label={title}
          icon={<LayoutGridIcon aria-hidden="true" />}
          onClick={() => setOpenId(null)}
          size="icon-bar"
          variant="outline"
        />
      }
      back={back}
      measure="column"
      title={name.full}
    >
      <div className="flex flex-1 flex-col gap-6" key={enrollmentId}>
        {photo ? (
          <WorkTiles>
            <WorkFiles
              files={[{ kind: "photo", name: photo.name }]}
              onRemove={() => void removePhoto(enrollmentId)}
              workId={photo.workId}
            />
          </WorkTiles>
        ) : (
          <AddPage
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
    </PlaceChildPage>
  );
}
