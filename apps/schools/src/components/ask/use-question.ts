import { questionDraft } from "@/lib/typed-drafts";
import {
  type AnsweredQuestion,
  type QuestionAnswer,
} from "@zoonk/core/schools/ask/ask-school-question";
import { type SchoolQuery } from "@zoonk/core/schools/ask/school-query";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import { useEffect, useEffectEvent, useRef, useState } from "react";

export type Said = { answer: QuestionAnswer | "failed" | "tooMany" | null; isLooking: boolean };

const NOTHING: Said = { answer: null, isLooking: false };

function toShown(answered: AnsweredQuestion | null): NonNullable<Said["answer"]> {
  if (answered?.status === "ready") {
    return answered.data;
  }

  if (answered?.status === "notFound") {
    return { is: "refused", why: "notHere" };
  }

  return answered?.status === "tooMany" ? "tooMany" : "failed";
}

/** Asks one thing at a time: a newer question takes the place of one that's still on its way. */
export function useQuestion(schoolId: string) {
  const language = useAppLocale();
  const [typed, setTyped] = useState("");
  const [said, setSaid] = useState<Said>(NOTHING);
  const asked = useRef(0);

  const send = async (path: "/api/ask/query" | "/api/ask/question", body: object) => {
    asked.current += 1;
    const mine = asked.current;
    setSaid((before) => ({ ...before, isLooking: true }));

    const answered = await postToApp<AnsweredQuestion>({
      body: { ...body, language, schoolId },
      path,
    });

    if (mine === asked.current) {
      setSaid({ answer: toShown(answered), isLooking: false });
    }
  };

  const ask = (question: string) => {
    if (question.trim()) {
      void send("/api/ask/question", { said: question.trim() });
    }
  };

  const choose = (query: SchoolQuery) => void send("/api/ask/query", { query });

  const askDraft = useEffectEvent((draft: string) => {
    questionDraft.drop();
    setTyped(draft);
    ask(draft);
  });

  useEffect(() => questionDraft.listen((draft) => askDraft(draft)), []);
  return { ask, choose, said, setTyped, typed };
}
