import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { DoorOpenIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/** Says a school isn't theirs anymore to someone whose last role there ended, until they open another. */
export async function LeftSchool() {
  const [t, mine] = await Promise.all([getExtracted(), getMySchools()]);

  return (
    mine?.left && (
      <p
        className="bg-muted flex items-center gap-3 rounded-xl p-4 text-sm font-medium"
        role="status"
      >
        <DoorOpenIcon aria-hidden="true" className="size-5 shrink-0" />
        {t("You’re not at {school} anymore.", { school: mine.left.name })}
      </p>
    )
  );
}
