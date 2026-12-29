"use client";

import { useQuestionOption } from "@zoonk/learn/_components/question-option";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { EarIcon, EarOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { CANT_LISTEN_TODAY, useTodayChoice } from "../lesson/use-today-choice";

export function useListeningOption({
  asksByEar,
  talkOption = null,
  unavailable = false,
}: {
  asksByEar: boolean;
  /** The choice to say the line instead, in the same menu, where this screen stands in for that. */
  talkOption?: React.ReactNode;
  unavailable?: boolean;
}) {
  const t = useExtracted();
  const [cantListen, setCantListen] = useTodayChoice(CANT_LISTEN_TODAY);

  const listenOption = asksByEar && (cantListen || !unavailable) && (
    <DropdownMenuItem onClick={() => setCantListen(!cantListen)}>
      {cantListen ? <EarIcon aria-hidden="true" /> : <EarOffIcon aria-hidden="true" />}
      {cantListen ? t("I can listen now") : t("I can’t listen now")}
    </DropdownMenuItem>
  );

  useQuestionOption(
    (talkOption || listenOption) && (
      <>
        {talkOption}
        {listenOption}
      </>
    ),
  );

  return cantListen;
}
