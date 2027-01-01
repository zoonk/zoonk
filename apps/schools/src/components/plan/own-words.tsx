"use client";

import { writePlanWordsAction } from "@/lib/plan-actions";
import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { usePlanChange } from "./use-plan-reasons";

const MOST_WORDS = 5000;

/** The teacher's own plan, for a class with none of ours. It saves by itself when they leave the box. */
export function OwnWords({
  mayWrite,
  revision: shownRevision,
  sessionId,
  words: shownWords,
}: {
  mayWrite: boolean;
  revision: number;
  sessionId: string;
  words: string;
}) {
  const t = useExtracted();
  const [acknowledged, setAcknowledged] = useState({ revision: shownRevision, words: shownWords });
  const [draft, setDraft] = useState<typeof acknowledged | null>(null);

  const { revision, words: saved } =
    acknowledged.revision > shownRevision
      ? acknowledged
      : { revision: shownRevision, words: shownWords };

  const { change, pending } = usePlanChange();
  const queued = useRef(false);
  const words = draft?.words ?? saved;
  const conflict = draft && draft.revision < revision && words.trim() !== saved;

  function save() {
    if (words.trim() === saved) {
      setDraft(null);
      return;
    }

    change(() => writePlanWordsAction({ revision, sessionId, words }), {
      onDone: (answer) => {
        setAcknowledged({ revision: answer.revision, words: words.trim() });

        setDraft((current) =>
          current && current.words !== words
            ? { revision: answer.revision, words: current.words }
            : null,
        );
      },
    });
  }

  const saveAfterBlur = useEffectEvent(() => {
    if (queued.current && !conflict && draft && mayWrite) {
      save();
    }

    queued.current = false;
  });

  useEffect(() => {
    if (!pending) {
      saveAfterBlur();
    }
  }, [pending]);

  const label = t({
    description: "In the empty box where a teacher writes a class's plan.",
    message: "Write your plan",
  });

  if (!mayWrite && !draft) {
    return saved && <p className="max-w-column text-base leading-7 whitespace-pre-line">{saved}</p>;
  }

  return (
    <div className="max-w-column flex flex-col gap-3">
      <Textarea
        aria-busy={pending}
        aria-label={label}
        className="min-h-60 text-base leading-7"
        maxLength={MOST_WORDS}
        onBlur={() => {
          if (!mayWrite || conflict) {
            return;
          }

          if (pending) {
            queued.current = true;
          } else if (draft) {
            save();
          }
        }}
        onChange={(event) => {
          queued.current = false;
          setDraft({ revision: draft?.revision ?? revision, words: event.target.value });
        }}
        placeholder={label}
        readOnly={!mayWrite}
        value={words}
      />
      {conflict && !pending && (
        <div className="bg-muted/60 flex flex-col gap-3 rounded-xl p-4" role="status">
          <span className="font-medium">{t("There’s a newer version")}</span>
          <p className="wrap-anywhere whitespace-pre-wrap">{saved}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setDraft(null)}>
              {t("Use it")}
            </Button>
            {mayWrite && (
              <Button variant="outline" onClick={save}>
                {t("Keep mine")}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
