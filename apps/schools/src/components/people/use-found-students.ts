"use client";

import { type FoundStudent, findStudentsAction } from "@/lib/people-actions";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useState } from "react";

const PAUSE_MS = 200;
const NOBODY: FoundStudent[] = [];

/** Students by name as somebody types, asked for once they stop for a moment. */
export function useFoundStudents({
  query,
  schoolId,
}: {
  query: string;
  schoolId: string;
}): FoundStudent[] {
  const [found, setFound] = useState<{ query: string; students: FoundStudent[] }>({
    query: "",
    students: NOBODY,
  });

  const asked = query.trim();

  useEffect(() => {
    const closed = new AbortController();

    const timer = globalThis.setTimeout(() => {
      if (asked) {
        void safeAsync(() => findStudentsAction({ query: asked, schoolId })).then(({ data }) => {
          if (!closed.signal.aborted && data) {
            setFound({ query: asked, students: data });
          }
        });
      }
    }, PAUSE_MS);

    return () => {
      closed.abort();
      globalThis.clearTimeout(timer);
    };
  }, [asked, schoolId]);

  // What was found for other words stays while the new ones are on their way, and goes with the words.
  return asked ? found.students : NOBODY;
}
