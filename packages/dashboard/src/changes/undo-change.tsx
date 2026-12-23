"use client";

import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { usePublish } from "../use-publish";

/** Puts back what a change replaced, unless someone changed it since. */
export function UndoChange({ target }: { target: { batchId: string } | { fixId: string } }) {
  const t = useExtracted();
  const { publishing, undo } = usePublish();

  return (
    <Button
      busy={publishing}
      className="shrink-0"
      onClick={() => undo(target)}
      size="sm"
      variant="outline"
    >
      {t("Undo")}
    </Button>
  );
}
