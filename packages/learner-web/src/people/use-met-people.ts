"use client";

import { type PersonSummary } from "@zoonk/core/people/public/contract";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useMemo, useState } from "react";
import { useLearnerSummary } from "../lib/learner/use-learner-summary";
import { readHiddenAmongAction } from "./people-actions";

const NOBODY: ReadonlySet<string> = new Set();

/** The people a page everyone shares lists, without those who blocked the reader or whom they blocked. */
export function useMetPeople(people: readonly PersonSummary[]): readonly PersonSummary[] {
  const { status } = useLearnerSummary();
  const [hidden, setHidden] = useState(NOBODY);
  const usernames = useMemo(() => people.map(({ username }) => username), [people]);

  useEffect(() => {
    if (status !== "ready" || usernames.length === 0) {
      return;
    }

    let isLeft = false;

    void safeAsync(() => readHiddenAmongAction(usernames)).then(({ data }) => {
      if (data?.length && !isLeft) {
        setHidden(new Set(data));
      }
    });

    return () => {
      isLeft = true;
    };
  }, [status, usernames]);

  return hidden.size > 0 ? people.filter(({ username }) => !hidden.has(username)) : people;
}
