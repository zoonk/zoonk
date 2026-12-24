"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { Button } from "@zoonk/ui/components/button";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { Textarea } from "@zoonk/ui/components/textarea";
import { safeAsync } from "@zoonk/utils/error";
import { CheckIcon, ThumbsDownIcon, ThumbsUpIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { sayItHelped } from "./lesson-requests";

const MAX_WORDS = 600;

/** One tap, and a sentence for whoever keeps the course if they have one. Neither carries a name. */
export function DidItHelp({ company, givenId }: { company: string; givenId: string }) {
  const t = useExtracted();
  const failed = useChangeSaveFailed();
  const questionId = useId();
  const [helped, setHelped] = useState<boolean | null>(null);
  const [words, setWords] = useState("");
  const [isSent, setIsSent] = useState(false);
  const [isSending, startSending] = useTransition();

  const say = (answer: boolean) => {
    setHelped(answer);

    startSending(async () => {
      const { data: isSaved } = await safeAsync(() =>
        sayItHelped({ company, givenId, helped: answer }),
      );

      if (!isSaved) {
        setHelped(null);
        failed();
      }
    });
  };

  const send = () =>
    startSending(async () => {
      const { data: isSaved } = await safeAsync(() =>
        sayItHelped({ company, givenId, helped: helped === true, words }),
      );

      if (isSaved) {
        setIsSent(true);
      } else {
        failed();
      }
    });

  return (
    <section aria-labelledby={questionId} className="flex flex-col gap-3">
      <h2 className="text-base font-medium" id={questionId}>
        {t({
          description:
            "Question at the end of a course somebody took at work. The answers are Yes and No.",
          message: "Did this help?",
        })}
      </h2>
      <div className="flex gap-2">
        <Button
          aria-pressed={helped === true}
          icon={<ThumbsUpIcon aria-hidden="true" />}
          onClick={() => say(true)}
          size="lg"
          variant={helped === true ? "secondary" : "outline"}
        >
          {t({ description: "[pass-option] Answers a question with yes or no.", message: "Yes" })}
        </Button>
        <Button
          aria-pressed={helped === false}
          icon={<ThumbsDownIcon aria-hidden="true" />}
          onClick={() => say(false)}
          size="lg"
          variant={helped === false ? "secondary" : "outline"}
        >
          {t({ description: "[pass-option] Answers a question with yes or no.", message: "No" })}
        </Button>
      </div>
      {helped !== null &&
        (isSent ? (
          <p className="text-muted-foreground flex items-center gap-2 text-sm" role="status">
            <CheckIcon aria-hidden="true" className="text-success size-4" />
            {t({
              description: "After somebody sent a sentence about a course, with no name on it.",
              message: "Sent, without your name",
            })}
          </p>
        ) : (
          <div className="flex flex-col items-start gap-2">
            <Textarea
              aria-label={t({
                description: "Label of a box for one sentence about a course.",
                message: "What would make it better?",
              })}
              maxLength={MAX_WORDS}
              onChange={(event) => setWords(event.target.value)}
              placeholder={t({
                description: "Label of a box for one sentence about a course.",
                message: "What would make it better?",
              })}
              value={words}
            />
            {words.trim() && (
              <Button
                busy={isSending}
                icon={<SendIcon aria-hidden="true" />}
                onClick={send}
                size="sm"
                variant="outline"
              >
                {t({
                  description:
                    "A button. Sends a sentence about a course to whoever keeps it, with no name.",
                  message: "Send without my name",
                })}
              </Button>
            )}
          </div>
        ))}
    </section>
  );
}
