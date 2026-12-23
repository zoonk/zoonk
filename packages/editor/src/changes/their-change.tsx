import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

/** Under something this person is changing, once someone else changed it too. Both stay in sight. */
export function TheirChange({
  onTake,
  told,
  words,
}: {
  onTake: () => void;
  /** What they changed, where it isn't words. */
  told?: string;
  /** What it says now; null when they left it empty, and nothing when it isn't words. */
  words?: string | null;
}) {
  const t = useExtracted();

  const said = words
    ? t("Someone else changed this to “{words}”.", { words })
    : t("Someone else left this empty.");

  return (
    <div
      className="flex items-start justify-between gap-3 text-sm"
      data-their-change=""
      role="status"
    >
      <p className="line-clamp-4 min-w-0 pt-1.5 wrap-anywhere">
        {words === undefined ? (told ?? t("Someone else changed this too.")) : said}
      </p>
      <Button className="shrink-0" onClick={onTake} size="sm" variant="outline">
        {t({
          description: "Drops what I typed and keeps what a teammate wrote instead.",
          message: "Use theirs",
        })}
      </Button>
    </div>
  );
}
