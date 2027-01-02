"use client";

import { type PathsFor } from "@/lib/learning-paths";
import { type PathRow } from "@zoonk/core/schools/paths/path-contract";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useState } from "react";
import { findPathsAction } from "./path-actions";
import { changePath, keepPathChanges, readPathChanges, showPaths } from "./path-changes";

/** The path to a skill picked before, as it is now. The same one when it didn't get through. */
async function readAgain(classId: string, row: PathRow): Promise<readonly PathRow[]> {
  const { data } = await safeAsync(() =>
    findPathsAction({
      classId,
      classSubjectId: row.classSubjectId,
      personIds: row.students.map(({ personId }) => personId),
      skillId: row.goal.id,
    }),
  );

  return data && data.length > 0 ? data : [row];
}

/** What's proposed with what the teacher changed in it, which outlives the proposal. */
export function usePathChanges({
  asked,
  proposed,
}: {
  asked: PathsFor;
  proposed: readonly PathRow[];
}) {
  const page = JSON.stringify(asked);
  const [changes, setChanges] = useState(() => readPathChanges(page));

  useEffect(() => keepPathChanges({ changes, page, proposed }), [changes, page, proposed]);

  return {
    change: (input: Omit<Parameters<typeof changePath>[0], "changes">) =>
      setChanges((now) => changePath({ ...input, changes: now })),
    /** The same students, for another skill. */
    pick: ({ found, row, skillId }: { found: readonly PathRow[]; row: PathRow; skillId: string }) =>
      setChanges((now) => {
        const next = changePath({ change: { skillId, stopIds: undefined }, changes: now, row });
        return { ...next, picked: [...found, ...now.picked] };
      }),
    /** The page proposes again by itself what it did, and knows nothing of the skills picked here. */
    readPickedAgain: async () => {
      const { picked } = changes;
      const again = await Promise.all(picked.map((row) => readAgain(asked.classId, row)));

      setChanges((now) => ({
        ...now,
        picked: [...now.picked.filter((row) => !picked.includes(row)), ...again.flat()],
      }));
    },
    rows: showPaths({ changes, proposed }),
  };
}
