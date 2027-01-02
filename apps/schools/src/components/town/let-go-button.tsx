"use client";

import { letGoOfSchoolAction } from "@/lib/town-actions";
import { SCHOOLS_PATH } from "@/lib/town-paths";
import { useChange } from "@/lib/use-change";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { SureButton } from "../app/sure-button";

/** A town lets go of one of its schools, last on that school's page. */
export function LetGoButton({
  isEmpty,
  school: { id: insideId, name },
  townId: schoolId,
}: {
  /** Nobody was ever in it, so nothing is left of it. */
  isEmpty: boolean;
  school: { id: string; name: string };
  townId: string;
}) {
  const t = useExtracted();
  const router = useRouter();

  const { change, pending } = useChange({
    notYours: t("Only someone who runs your town’s office for good can do this."),
  });

  return (
    <SureButton
      busy={pending}
      className="self-start"
      edge="start"
      description={
        isEmpty
          ? t("Nobody signed in to it yet. Its invitation stops working.")
          : t(
              "You won’t see it anymore. The school keeps its people and everything in it, and picks its own plan. If we haven’t checked who runs it, its students can’t log in until we do.",
            )
      }
      onSure={(close) =>
        change(() => letGoOfSchoolAction({ insideId, schoolId }), {
          onDone: () => {
            close();
            showSuccessToast(t("{school} is off your list", { school: name }));
            router.push(SCHOOLS_PATH);
          },
        })
      }
      title={t("Take {school} off your list?", { school: name })}
      variant="ghost"
    >
      {t({ description: "A town lets go of one of its schools.", message: "Take it off the list" })}
    </SureButton>
  );
}
