import { useQuestionOption } from "@zoonk/learn/_components/question-option";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { ClockIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Leaving a drawing for later is off the way to the work, so it waits in the header's menu. */
export function useDeferOption(onDefer: (() => void) | null) {
  const t = useExtracted();

  useQuestionOption(
    onDefer && (
      <DropdownMenuItem onClick={onDefer}>
        <ClockIcon aria-hidden="true" />
        {t("Not now")}
      </DropdownMenuItem>
    ),
  );
}
