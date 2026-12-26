import { type SchoolAction } from "@zoonk/core/schools/access/areas";
import { cn } from "@zoonk/ui/lib/utils";
import { EyeIcon, PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** An eye sees, a pencil changes, and nothing is nothing. */
export function LevelMark({ level }: { level: SchoolAction | undefined }) {
  const t = useExtracted();

  if (!level) {
    return <span className="sr-only">{t("Doesn’t see it")}</span>;
  }

  const Icon = level === "change" ? PencilIcon : EyeIcon;

  return (
    <span
      className={cn(
        "flex size-9 items-center justify-center rounded-lg",
        level === "change" ? "bg-muted" : "text-muted-foreground",
      )}
    >
      <Icon aria-hidden="true" className="size-4" />
      <span className="sr-only">{level === "change" ? t("Changes it") : t("Sees it")}</span>
    </span>
  );
}
