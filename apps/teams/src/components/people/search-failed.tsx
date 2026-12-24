import { AnswersSaveError } from "@zoonk/learn/_components/save-error";
import { useExtracted } from "next-intl";

/** In place of whoever a name finds, when asking didn't get through. */
export function SearchFailed({ failures, onRetry }: { failures: number; onRetry: () => void }) {
  const t = useExtracted();

  return (
    <div className="py-3">
      <AnswersSaveError
        failures={failures}
        message={t("Couldn’t load the list.")}
        onRetry={onRetry}
      />
    </div>
  );
}
