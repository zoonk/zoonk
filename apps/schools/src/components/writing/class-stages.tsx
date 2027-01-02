"use client";

import { getStageCheckPath } from "@/lib/check-paths";
import { getClassPath, getStudentPath } from "@/lib/school-paths";
import { type ClassStages } from "@zoonk/core/schools/writing/see-class-stages";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { ListGroup, ListRow, ListRowTitle } from "@zoonk/learn/_components/list-group";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { showStagesAction } from "./early-actions";
import { StageSample, useStageName } from "./stage-sample";
import { WriterFace, WriterFaces } from "./writer-face";

type Student = ClassStages["students"][number];

function StageRow({ children, students }: React.PropsWithChildren<{ students: Student[] }>) {
  return (
    <ListRow className="flex-col gap-2 py-4 sm:flex-row sm:gap-6">
      <ListRowTitle className="flex shrink-0 items-center sm:min-h-13 sm:w-40">
        {children}
      </ListRowTitle>
      {students.length > 0 && (
        <WriterFaces>
          {students.map(({ isUp, name, personId }) => (
            <WriterFace
              href={getStudentPath(personId)}
              isUp={isUp}
              key={personId}
              name={name}
              personId={personId}
            />
          ))}
        </WriterFaces>
      )}
    </ListRow>
  );
}

function ShowFamilies({
  classSubjectId,
  workIds,
}: {
  classSubjectId: string;
  /** Checks their families haven't seen. */
  workIds: string[];
}) {
  const t = useExtracted();
  const router = useRouter();
  const failed = useChangeSaveFailed();
  const [isSaving, startSaving] = useTransition();

  const show = (ids: string[], isShown: boolean) =>
    startSaving(async () => {
      const { data: shown } = await safeAsync(() =>
        showStagesAction({ classSubjectId, isShown, workIds: ids }),
      );

      if (!shown) {
        failed();
        return;
      }

      router.refresh();

      if (isShown) {
        showSuccessToast(
          t({
            description: "Each family can now see the page their own child wrote.",
            message: "Their families can see it",
          }),
          { label: t("Undo"), onClick: () => show(shown, false) },
        );
      }
    });

  return (
    <Button busy={isSaving} onClick={() => show(workIds, true)} size="xl" variant="outline">
      {t({
        description:
          "[button] Lets each child's own family see the page they wrote, with what they can do now. {count} is how many children.",
        message: "{count, plural, one {Show # family} other {Show # families}}",
        values: { count: workIds.length },
      })}
    </Button>
  );
}

/** A class by how each child writes, the furthest first, and who moved since the last check. */
export function ClassStagesScreen({ classId, seen }: { classId: string; seen: ClassStages }) {
  const t = useExtracted();
  const { className, classSubjectId, languages, mayCheck, mayShow, stages, students } = seen;
  const nameOf = useStageName(languages);

  const unchecked = students.filter(({ stageKey }) => stageKey === null);
  const isFirstTime = unchecked.length === students.length;
  const unshown = students.flatMap(({ unshownWorkId }) => unshownWorkId ?? []);

  return (
    <PlaceChildPage
      back={{ href: getClassPath(classId), label: className }}
      bar={
        mayCheck && (
          <BottomBar>
            <BottomBarActions>
              {mayShow && unshown.length > 0 && (
                <ShowFamilies classSubjectId={classSubjectId} workIds={unshown} />
              )}
              <EnterLink href={getStageCheckPath(classId)}>
                {t({
                  description:
                    "[button] A teacher goes through what each child of a class wrote, to say how each one writes.",
                  message: "Check their writing",
                })}
              </EnterLink>
            </BottomBarActions>
          </BottomBar>
        )
      }
      title={t({
        description:
          "Opens how each child of a class writes, while they learn to: what stage each one is at.",
        message: "Writing",
      })}
    >
      <ListGroup>
        {!isFirstTime &&
          stages.toReversed().map((stage) => (
            <StageRow
              key={stage.key}
              students={students.filter(({ stageKey }) => stageKey === stage.key)}
            >
              <StageSample className="text-xl" name={nameOf(stage)} stage={stage} />
            </StageRow>
          ))}
        {unchecked.length > 0 && (
          <StageRow students={unchecked}>
            <span className="text-muted-foreground text-sm">
              {t({
                description: "Beside the children whose writing nobody checked so far.",
                message: "Not checked yet",
              })}
            </span>
          </StageRow>
        )}
      </ListGroup>
    </PlaceChildPage>
  );
}
