"use client";

import { findTestAction } from "@/lib/tests/test-actions";
import { safeAsync } from "@zoonk/utils/error";
import { useRef, useState } from "react";

/** A sheet in the pile that isn't one of this test's. */
export type Stranger =
  | { className: string; kind: "otherTest"; title: string }
  | { kind: "notInClass" }
  | { kind: "unknownTest" };

/** Says which test a sheet that got into the pile is from, asked once while it stays in sight. */
export function useStranger(schoolId: string) {
  const [stranger, setStranger] = useState<Stranger | null>(null);
  const seen = useRef<number | null>(null);

  return {
    meet: async (number: number) => {
      if (seen.current === number) {
        return;
      }

      seen.current = number;
      const { data } = await safeAsync(() => findTestAction({ number, schoolId }));

      // Another sheet may be in sight by now.
      if (seen.current === number) {
        setStranger(data ? { kind: "otherTest", ...data } : { kind: "unknownTest" });
      }
    },
    set: (next: Stranger | null) => {
      seen.current = null;
      setStranger(next);
    },
    stranger,
  };
}
