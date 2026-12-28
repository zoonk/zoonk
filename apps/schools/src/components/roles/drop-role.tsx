"use client";

import { dropRoleAction } from "@/lib/access-actions";
import { useSettingChange } from "@/lib/use-setting-change";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type SeenRole } from "./role-table";
import { useRoleProblems } from "./use-role-problems";

/** Puts a role everyone knows back as it came, or takes away one the school made that nobody has. */
export function DropRole({
  role: { isChanged, isOurs, people, role },
  schoolId,
}: {
  role: SeenRole;
  schoolId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useSettingChange(useRoleProblems());
  const canDrop = isOurs ? isChanged : people.length === 0;

  return (
    canDrop && (
      <Button
        busy={pending}
        onClick={() =>
          change(() => dropRoleAction({ role, schoolId }), {
            onDone: () => !isOurs && router.push("/settings/roles"),
          })
        }
        size="bar"
        type="button"
        variant="outline"
      >
        {isOurs ? t("Back to how it was") : t("Delete this role")}
      </Button>
    )
  );
}
