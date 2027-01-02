"use client";

import { type PathsFor } from "@/lib/learning-paths";
import { useChange } from "@/lib/use-change";
import { useLookAgain } from "@/lib/use-look-again";
import { useSentKey } from "@/lib/use-sent-key";
import { type PathRow, type PathsToGive } from "@zoonk/core/schools/paths/path-contract";
import { toStopToGive } from "@zoonk/core/schools/paths/stop-to-give";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { EditPath } from "./edit-path";
import { askForMissingAction, givePathsAction } from "./path-actions";
import { getStudentKey } from "./path-changes";
import { PathListRow } from "./path-list-row";
import { usePathChanges } from "./use-path-changes";

const isReady = ({ stops }: PathRow) => stops.every(({ state }) => state === "ready");

/** Nobody has two rows in one subject, so whoever is first in one names it. */
const idOf = (row: PathRow) => getStudentKey(row, row.students[0] ?? { enrollmentId: "" });

const countStudents = (rows: readonly PathRow[]) =>
  new Set(rows.flatMap(({ students }) => students.map(({ enrollmentId }) => enrollmentId))).size;

const idsOf = (ids: (string | null)[]) => [...new Set(ids.filter((id) => id !== null))];

/** Each missing activity once, however many rows have it, by the class's subject and grade that need it. */
function listMissing(rows: readonly PathRow[]) {
  const missing = rows.flatMap(({ age, classSubjectId, gradeKey, stops }) =>
    stops
      .filter(({ state }) => state === "missing")
      .map((stop) => ({ age, classSubjectId, gradeKey, stop })),
  );

  const groups = [
    ...Map.groupBy(missing, ({ classSubjectId, gradeKey }) => `${classSubjectId}:${gradeKey}`),
  ].map(([, own]) => own);

  const asks = groups.flatMap((own) =>
    own[0]
      ? [
          {
            age: own[0].age,
            classSubjectId: own[0].classSubjectId,
            gradeKey: own[0].gradeKey,
            itemIds: idsOf(own.map(({ stop }) => stop.itemId)),
            skillIds: idsOf(
              own.map(({ stop }) => (stop.kind === "practice" ? stop.skillId : null)),
            ),
          },
        ]
      : [],
  );

  return {
    asks,
    count: asks.reduce((sum, { itemIds, skillIds }) => sum + itemIds.length + skillIds.length, 0),
  };
}

function useGivePaths({ back, classId }: { back: string; classId: string }) {
  const t = useExtracted();
  const router = useRouter();
  const keyOf = useSentKey();

  const { change, pending } = useChange({
    nobody: t("Someone you picked isn’t in the class anymore"),
    notThere: t({
      description: "An activity of a learning path was taken away before it could be given.",
      message: "Something here isn’t there anymore. Look again.",
    }),
    tooOldForThem: t("This is for older students"),
    yearClosed: t("This year is closed"),
  });

  const give = (rows: readonly PathRow[], { isAll }: { isAll: boolean }) => {
    const input = {
      classId,
      paths: rows.map(({ classSubjectId, goal, stops, students }) => ({
        classSubjectId,
        enrollmentIds: students.map(({ enrollmentId }) => enrollmentId),
        goalSkillId: goal.id,
        stops: stops.map((stop) => toStopToGive(stop)),
      })),
    };

    change(() => givePathsAction(keyOf(input), input), {
      onDone: ({ givenTo }) => {
        showSuccessToast(
          t({
            description: "Learning paths were just given to some students of a class.",
            message:
              "{count, plural, =0 {They already have a path} one {# student has a path} other {# students have a path}}",
            values: { count: givenTo.length },
          }),
        );

        if (isAll) {
          router.push(back);
        }
      },
    });
  };

  return { give, pending };
}

function useMakeMissing() {
  const { change, pending } = useChange();

  const make = (asks: ReturnType<typeof listMissing>["asks"], onDone: () => void) =>
    change(() => askForMissingAction({ asks }), { onDone });

  return { make, pending };
}

/** The paths about to be given: who does what, each a press from being changed, and one button for all of them. */
export function PathsScreen({
  asked,
  back,
  paths: { needsPlan, rows: proposed },
}: {
  asked: PathsFor;
  /** Where they go once everybody has theirs. */
  back: string;
  paths: PathsToGive;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pick, readPickedAgain, rows } = usePathChanges({ asked, proposed });
  const [openKey, setOpenKey] = useState<string | null>(null);
  const { give, pending: isGiving } = useGivePaths({ back, classId: asked.classId });
  const { make, pending: isAsking } = useMakeMissing();

  const isMaking = rows.some(({ stops }) => stops.some(({ state }) => state === "making"));

  useLookAgain(isMaking, () => {
    router.refresh();
    void readPickedAgain();
  });

  const open = rows.find((row) =>
    row.students.some((student) => getStudentKey(row, student) === openKey),
  );

  if (rows.length === 0) {
    return (
      <CoverShelf>
        <SchoolCover
          ground="calm"
          picture={getKindPicture("nothing")}
          title={t({
            description: "No student of a class needs a learning path now.",
            message: "Nobody needs a path now",
          })}
        />
      </CoverShelf>
    );
  }

  const going = rows.filter(({ isLeftOut }) => !isLeftOut);
  const ready = going.filter((row) => isReady(row));
  const { asks, count } = needsPlan ? { asks: [], count: 0 } : listMissing(going);
  const students = countStudents(ready);

  const giveWords = t({
    description: "[button] Gives some students of a class their learning paths.",
    message: "{count, plural, one {Give it to # student} other {Give them to # students}}",
    values: { count: students },
  });

  // Beside what's still to be made, it says it's only what there is.
  const giveReadyWords = t({
    description:
      "[button] Gives some students of a class the learning paths that have all of their activities, and leaves the others for later.",
    message:
      "{count, plural, one {Give what’s ready to # student} other {Give what’s ready to # students}}",
    values: { count: students },
  });

  const giveReady = () => give(ready, { isAll: ready.length === going.length });

  return (
    <>
      <ul className="flex flex-col">
        {rows.map((row) => (
          <PathListRow
            key={idOf(row)}
            onOpen={() => setOpenKey(idOf(row))}
            onPutBack={() => change({ change: { isLeftOut: false }, row })}
            row={row}
          />
        ))}
      </ul>
      {going.length > 0 && (count > 0 || ready.length > 0 || needsPlan || isMaking) && (
        <BottomBar
          note={
            (needsPlan &&
              t({
                description: "Activities nobody wrote wait until the school picks a plan.",
                message: "What isn’t made yet waits for your school’s plan",
              })) ||
            (count === 0 &&
              isMaking &&
              t({
                description: "Some activities are being written. They show up by themselves.",
                message: "Being made. It takes a few minutes.",
              }))
          }
        >
          <BottomBarActions
            secondary={
              count > 0 &&
              ready.length > 0 && (
                <Button
                  busy={isGiving}
                  onClick={giveReady}
                  size="xl"
                  type="button"
                  variant="outline"
                >
                  {giveReadyWords}
                </Button>
              )
            }
          >
            {count > 0 && (
              <Button
                busy={isAsking}
                onClick={() => make(asks, () => void readPickedAgain())}
                size="xl"
                type="button"
              >
                {t({
                  description:
                    "[button] Has the lessons and questions some learning paths are missing written.",
                  message: "Make {count, plural, one {# activity} other {# activities}}",
                  values: { count },
                })}
              </Button>
            )}
            {count === 0 && ready.length > 0 && (
              <Button busy={isGiving} onClick={giveReady} size="xl" type="button">
                {giveWords}
              </Button>
            )}
          </BottomBarActions>
        </BottomBar>
      )}
      {open && !open.isLeftOut && (
        <EditPath
          key={openKey}
          onChange={(next) => change({ change: next, row: open })}
          onClose={() => setOpenKey(null)}
          onPick={(skillId, found) => pick({ found, row: open, skillId })}
          onSplit={(student) => {
            change({ change: { isApart: true }, row: open, students: [student] });
            setOpenKey(getStudentKey(open, student));
          }}
          paths={asked}
          row={open}
        />
      )}
    </>
  );
}
