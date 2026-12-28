import { TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** In place of a box whose words would reach nobody: what's missing, and who adds it. */
export function NobodyToWrite({ canAdd }: { canAdd: boolean }) {
  const t = useExtracted();

  return (
    <p className="flex items-start gap-2 text-sm">
      <TriangleAlertIcon aria-hidden="true" className="text-warning mt-0.5 size-4 shrink-0" />
      <span className="text-pretty">
        {canAdd
          ? t("Nobody in this family gets messages yet. Add an email.")
          : t("Nobody in this family gets messages yet. Ask the office to add an email.")}
      </span>
    </p>
  );
}
