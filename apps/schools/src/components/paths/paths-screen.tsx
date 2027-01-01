"use client";

import { type PathsFor } from "@/lib/learning-paths";
import { useChange } from "@/lib/use-change";
import { useLookAgain } from "@/lib/use-look-again";
import { useSentKey } from "@/lib/use-sent-key";
import {
  type FoundStop,
  type PathRow,
  type PathsToGive,
  type StopToGive,
} from "@zoonk/core/schools/paths/path-contract";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { EditPath } from "./edit-path";
import { askForMissingAction, givePathsAction } from "./path-actions";
import { dropPathDrafts, keepPathDraft, readPathDraft } from "./path-drafts";
import { StopChain } from "./stop-chain";

const FACE = 36;
const MOST_FACES = 6;

const isReady = ({ stops }: PathRow) => stops.every(({ state }) => state === "ready");

/** Nobody has two rows in one subject, so whoever is first in one names it. */
const idOf = ({ classSubjectId, students }: PathRow) =>
  `${classSubjectId}:${students[0]?.enrollmentId}`;

function toGive(stop: FoundStop): StopToGive {
  return stop.kind === "lesson"
    ? { kind: "lesson", lessonId: stop.lessonId ?? "" }
    : { itemIds: stop.itemIds, kind: "practice", skillId: stop.skillId };
}

const idsOf = (ids: (string | null)[]) => [...new Set(ids.filter((id) => id !== null))];

/** Each missing activity once, however many rows have it, by the class's subject and grade that need it. */
function listMissing(rows: readonly PathRow[]) {
  const missing = rows.flatMap(({ classSubjectId, gradeKey, stops }) =>
    stops
      .filter(({ state }) => state === "missing")
      .map((stop) => ({ classSubjectId, gradeKey, stop })),
  );

  const groups = [
    ...Map.groupBy(missing, ({ classSubjectId, gradeKey }) => `${classSubjectId}:${gradeKey}`),
  ].map(([, own]) => own);

  const asks = groups.flatMap((own) =>
    own[0]
      ? [
          {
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

/** Students who would do the same things, and what they'd do. A press opens it to change. */
function PathRowButton({ onOpen, row }: { onOpen: () => void; row: PathRow }) {
  const t = useExtracted();
  const { goal, stops, students } = row;

  return (
    <li className="border-border/60 border-b last:border-b-0">
      <div className="relative isolate flex flex-col gap-3.5 py-5">
        <button
          aria-label={t({
            description:
              "[button] Opens a learning path to change it. {goal} is the skill it's for.",
            message: "Change {goal}",
            values: { goal: goal.name },
          })}
          className="hover:bg-muted/50 active:bg-muted/70 focus-visible:ring-ring/50 absolute -inset-x-3 inset-y-1 -z-10 rounded-xl outline-none focus-visible:ring-[3px]"
          onClick={onOpen}
          type="button"
        />
        <div className="pointer-events-none flex items-center justify-between gap-3">
          <FaceStack
            most={MOST_FACES}
            people={students.map(({ name, personId }) => ({ id: personId, name: name.full }))}
            size={FACE}
          />
          <ChevronRightIcon
            aria-hidden="true"
            className="text-muted-foreground size-4 shrink-0 rtl:rotate-180"
          />
        </div>
        <p className="pointer-events-none text-base font-medium wrap-anywhere">{goal.name}</p>
        <div className="pointer-events-none">
          <StopChain stops={stops} />
        </div>
      </div>
    </li>
  );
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
        stops: stops.map((stop) => toGive(stop)),
      })),
    };

    change(() => givePathsAction(keyOf(input), input), {
      onDone: ({ givenTo }) => {
        dropPathDrafts();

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
  const t = useExtracted();
  const { change, pending } = useChange();

  const make = (asks: ReturnType<typeof listMissing>["asks"]) =>
    change(() => askForMissingAction({ asks }), {
      onDone: ({ isAllAsked }) => {
        if (!isAllAsked) {
          showErrorToast(
            t({
              description:
                "Questions for a practice couldn't be written now. What's already there can still be given.",
              message: "We can’t make the practice yet. You can give the rest.",
            }),
          );
        }
      },
    });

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
  const [rows, setRows] = useState(() => readPathDraft(proposed) ?? [...proposed]);
  const [openId, setOpenId] = useState<string | null>(null);
  const { give, pending: isGiving } = useGivePaths({ back, classId: asked.classId });
  const { make, pending: isAsking } = useMakeMissing();

  const isMaking = rows.some(({ stops }) => stops.some(({ state }) => state === "making"));
  useLookAgain(isMaking);

  const save = (next: PathRow[]) => {
    setRows(next);
    keepPathDraft(proposed, next);
  };

  const open = rows.find((row) => idOf(row) === openId);

  const replace = (next: PathRow[]) => {
    save(rows.flatMap((row) => (row === open ? next : [row])));
    // Without its first student a row goes by the next one, and it's still the one that's open.
    setOpenId(next[0] ? idOf(next[0]) : null);
  };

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

  const ready = rows.filter((row) => isReady(row));
  const { asks, count } = needsPlan ? { asks: [], count: 0 } : listMissing(rows);

  const students = new Set(
    ready.flatMap((row) => row.students.map(({ enrollmentId }) => enrollmentId)),
  ).size;

  const giveWords = t({
    description: "[button] Gives some students of a class their learning paths.",
    message: "{count, plural, one {Give it to # student} other {Give them to # students}}",
    values: { count: students },
  });

  // Beside what's still to be made, it says it's only for the ones that have everything.
  const giveReadyWords = t({
    description:
      "[button] Gives the learning paths that have all of their activities, and leaves the others for later.",
    message: "{count, plural, one {Give the one that’s ready} other {Give the # that are ready}}",
    values: { count: ready.length },
  });

  const giveReady = () => give(ready, { isAll: ready.length === rows.length });

  return (
    <>
      <ul className="flex flex-col">
        {rows.map((row) => (
          <PathRowButton key={idOf(row)} onOpen={() => setOpenId(idOf(row))} row={row} />
        ))}
      </ul>
      {(count > 0 || ready.length > 0 || needsPlan || isMaking) && (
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
              <Button busy={isAsking} onClick={() => make(asks)} size="xl" type="button">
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
      {open && (
        <EditPath
          onClose={() => setOpenId(null)}
          onDrop={() => save(rows.filter((row) => row !== open))}
          onReplace={replace}
          paths={asked}
          row={open}
        />
      )}
    </>
  );
}
