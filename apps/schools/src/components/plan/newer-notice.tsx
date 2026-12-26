"use client";

import { type NewerPlan } from "@zoonk/core/schools/teaching/newer-plan";
import {
  NoticeCard,
  NoticeCardActions,
  NoticeCardContent,
  NoticeCardTitle,
} from "@zoonk/learn/_components/notice-card";
import { Button } from "@zoonk/ui/components/button";
import { CircleAlertIcon, SparklesIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** A newer version is theirs to take. One that puts a mistake right shows the very words. */
export function NewerNotice({
  busy,
  canTake,
  language,
  newer: { corrects },
  onAnswer,
}: {
  busy: boolean;
  /** False once it was taught: then it's only to know. */
  canTake: boolean;
  language: string;
  newer: NewerPlan;
  onAnswer: (take: boolean) => void;
}) {
  const t = useExtracted();
  const isMistake = corrects.length > 0;

  return (
    <NoticeCard>
      {isMistake ? (
        <CircleAlertIcon aria-hidden="true" className="text-warning!" />
      ) : (
        <SparklesIcon aria-hidden="true" />
      )}
      <NoticeCardContent>
        <NoticeCardTitle>
          {isMistake ? t("We fixed a mistake in this class") : t("There’s a newer version")}
        </NoticeCardTitle>
        {isMistake && (
          <ul className="flex flex-col gap-1 pt-1 text-sm leading-6" lang={language}>
            {corrects.map(({ from, to }) => (
              <li key={`${from}:${to}`}>
                <del className="text-muted-foreground">{from}</del>{" "}
                <ins className="font-medium no-underline">{to}</ins>
              </li>
            ))}
          </ul>
        )}
        <NoticeCardActions>
          {canTake && (
            <Button disabled={busy} onClick={() => onAnswer(true)}>
              {isMistake ? t("Use the fixed one") : t("Use it")}
            </Button>
          )}
          <Button disabled={busy} onClick={() => onAnswer(false)} variant="outline">
            {canTake ? t("Keep mine") : t("Got it")}
          </Button>
        </NoticeCardActions>
      </NoticeCardContent>
    </NoticeCard>
  );
}
