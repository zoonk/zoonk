"use client";

import { removeClassAction } from "@/lib/class-actions";
import { useChange } from "@/lib/use-change";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { ClassFacts } from "./class-facts";
import { type ClassView } from "./class-setup-view";

/** An empty class can go. One that ever had anyone stays, with its record. */
function RemoveClass({ schoolClass: { id } }: { schoolClass: ClassView }) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();

  return (
    <Button
      busy={pending}
      className="self-start"
      onClick={() =>
        change(() => removeClassAction(id), {
          onDone: () => router.replace("/classes"),
          why: { inUse: t("Someone was in this class, so it stays with its record.") },
        })
      }
      size="sm"
      variant="outline"
    >
      {t("Remove class")}
    </Button>
  );
}

/** What a class is called, its grade, when it's there and what its room has. Who teaches it is on its own page. */
export function ClassSetup({ schoolClass }: { schoolClass: ClassView }) {
  return (
    <div className="flex flex-col gap-9">
      <ClassFacts schoolClass={schoolClass} />
      {schoolClass.students === 0 && <RemoveClass schoolClass={schoolClass} />}
    </div>
  );
}
