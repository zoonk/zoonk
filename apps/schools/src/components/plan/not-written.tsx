import { useExtracted } from "next-intl";

/** Nobody has written it yet, or somebody is. It says what happens next, once. */
export function NotWritten({ isAsked }: { isAsked: boolean }) {
  const t = useExtracted();

  return (
    <div className="bg-muted/60 flex flex-col gap-1 rounded-2xl p-5" role="status">
      <p className="text-base font-medium">
        {isAsked
          ? t({ description: "Zoonk is writing this class.", message: "Being written" })
          : t({
              description: "Nobody has written the class for this official code yet.",
              message: "Not written yet",
            })}
      </p>
      <p className="text-muted-foreground text-sm leading-6">
        {isAsked
          ? t("Today tells you when it’s ready.")
          : t("Plan it and we write the class, its activity and a worksheet.")}
      </p>
    </div>
  );
}
