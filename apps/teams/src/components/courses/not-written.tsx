"use client";

import { useChange } from "@/components/use-change";
import { updateLanguageAction, writeAgainAction } from "@/lib/actions/training-actions";
import {
  NoticeCard,
  NoticeCardActions,
  NoticeCardContent,
  NoticeCardLeading,
  NoticeCardTitle,
} from "@zoonk/learn/_components/notice-card";
import { Button } from "@zoonk/ui/components/button";
import { CircleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useCourseRefusals } from "./use-refusals";
import { type WritingCost, useWritingPrice } from "./writing-price";

/** Over a lesson nobody gets. Under it, they can write it themselves. */
export function NotWritten({
  company,
  cost,
  hasScreens,
  languageId,
  lessons,
  trainingId,
}: {
  company: string;
  cost: WritingCost;
  /** Our checks found something wrong in what's there. */
  hasScreens: boolean;
  /** Of another of the course's languages, which is said again from the first one. */
  languageId?: string;
  /** How many the press writes, since it's for all that failed. */
  lessons?: number;
  trainingId: string;
}) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const toPrice = useWritingPrice(cost);
  const { change, pending } = useChange();

  const again = () =>
    languageId
      ? updateLanguageAction(company, { editionId: languageId, trainingId })
      : writeAgainAction(company, { trainingId });

  return (
    <NoticeCard>
      <NoticeCardLeading>
        <CircleAlertIcon />
      </NoticeCardLeading>
      <NoticeCardContent>
        <NoticeCardTitle>
          {hasScreens
            ? t("It didn’t pass our checks, so nobody gets it.")
            : t("This couldn’t be written.")}
        </NoticeCardTitle>
        <NoticeCardActions>
          <Button
            busy={pending}
            onClick={() => change<unknown>(again, { refusals })}
            size="sm"
            variant="outline"
          >
            {t({ description: "Writes again what couldn't be written.", message: "Try again" })}
          </Button>
          <span className="text-muted-foreground text-sm">
            {toPrice(lessons, { isTranslation: languageId !== undefined })}
          </span>
        </NoticeCardActions>
      </NoticeCardContent>
    </NoticeCard>
  );
}
