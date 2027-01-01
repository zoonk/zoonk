"use client";

import { AdminBarMenu } from "@/components/admin-bar-buttons";
import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { AdminTargetPicker } from "@/components/admin-target-picker";
import { type AdminTarget } from "@/lib/admin-target";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { MergeIcon } from "lucide-react";
import { useState } from "react";
import { mergeSkillAction } from "./_actions/merge-skill";
import { searchSkillMergeTargetsAction } from "./_actions/search-skill-merge-targets";

export function SkillActionsMenu({ skillId, skillName }: { skillId: string; skillName: string }) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<AdminTarget | null>(null);

  return (
    <>
      <AdminBarMenu label="Skill actions">
        <DropdownMenuItem onClick={() => setOpen(true)} variant="destructive">
          <MergeIcon aria-hidden="true" />
          Merge into another skill
        </DropdownMenuItem>
      </AdminBarMenu>

      <AdminConfirmDialog
        action={mergeSkillAction}
        confirmDisabled={!target}
        confirmLabel="Merge"
        description="Everything that uses this skill moves to the one you keep: learners' progress, lessons and practice questions. This can't be undone."
        destructive
        onOpenChange={setOpen}
        open={open}
        title={
          target
            ? `Merge "${skillName}" into "${target.name}"?`
            : `Merge "${skillName}" into another skill?`
        }
      >
        <input name="duplicateId" type="hidden" value={skillId} />
        <input name="survivorId" type="hidden" value={target?.id ?? ""} />
        <AdminTargetPicker
          label="Skill to keep"
          noneNote="Both need the same language, country, audience and company."
          onPick={setTarget}
          placeholder="Search skills by name…"
          recordId={skillId}
          search={searchSkillMergeTargetsAction}
          target={target}
        />
      </AdminConfirmDialog>
    </>
  );
}
