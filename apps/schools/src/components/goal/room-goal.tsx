"use client";

import { type ClassGoal } from "@zoonk/core/schools/goal/class-goal";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useState } from "react";
import { ClassGoalLine } from "./class-goal-line";
import { readClassGoalAction } from "./goal-action";

/** What the round did for the class's week. It comes under everything else, and never with no internet. */
export function RoomGoal({ classId }: { classId: string }) {
  const [goal, setGoal] = useState<ClassGoal | null>(null);

  useEffect(() => {
    const leaving = new AbortController();

    void safeAsync(() => readClassGoalAction(classId)).then(({ data }) => {
      if (!leaving.signal.aborted) {
        setGoal(data ?? null);
      }
    });

    return () => leaving.abort();
  }, [classId]);

  return goal && <ClassGoalLine goal={goal} />;
}
