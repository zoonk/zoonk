"use client";

import { type QuestionBank } from "@zoonk/core/schools/tests/question-bank";
import { QUESTIONS_AT_ONCE } from "@zoonk/core/schools/tests/test-rules";
import { safeAsync } from "@zoonk/utils/error";
import { useRef, useState } from "react";

const NOTHING: QuestionBank = {
  hasMore: false,
  making: null,
  questions: [],
  skillId: null,
  skills: [],
};

export type AskedBank = {
  /** The official code whose questions they are. */
  itemId?: string;
  most?: number;
  skillId?: string;
};

/** Some of the bank's questions, read again when another skill or topic is picked, or more of them asked for. */
export function useBank({
  first,
  read,
}: {
  /** Null until `load` is called. */
  first: QuestionBank | null;
  read: (asked: AskedBank) => Promise<QuestionBank | null>;
}) {
  const [bank, setBank] = useState(first);
  const [isReading, setIsReading] = useState(first === null);
  const asked = useRef<AskedBank>({});

  const load = async (next: AskedBank) => {
    // A topic's questions, skills and what can be made of it never show under another's name.
    if (next.itemId !== asked.current.itemId) {
      setBank(null);
    }

    asked.current = next;
    setIsReading(true);
    const { data } = await safeAsync(() => read(next));

    // Another one was asked for meanwhile, and what it finds is what's shown.
    if (asked.current === next) {
      setBank(data ?? NOTHING);
      setIsReading(false);
    }
  };

  return {
    /** The same ones, with whatever somebody wrote meanwhile. */
    again: () => void load({ ...asked.current }),
    bank,
    drop: (itemId: string) =>
      setBank(
        (now) => now && { ...now, questions: now.questions.filter((one) => one.itemId !== itemId) },
      ),
    isReading,
    load,
    more: () =>
      load({
        ...asked.current,
        most: (asked.current.most ?? QUESTIONS_AT_ONCE) + QUESTIONS_AT_ONCE,
      }),
    pick: (skillId: string) => {
      setBank((now) => now && { ...now, hasMore: false, making: null, questions: [], skillId });
      return load({ ...asked.current, most: undefined, skillId });
    },
  };
}
