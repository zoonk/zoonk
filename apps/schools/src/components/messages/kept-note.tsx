import { useExtracted } from "next-intl";

/** Nobody else reads a talk in the app, and the school may still have to answer for it one day. */
export function KeptNote() {
  const t = useExtracted();

  return (
    <span className="text-muted-foreground text-sm">
      {t({
        description: "Under where a family and a teacher write to each other.",
        message: "The school keeps these messages.",
      })}
    </span>
  );
}
