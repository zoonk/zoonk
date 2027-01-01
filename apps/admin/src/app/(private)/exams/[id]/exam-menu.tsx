"use client";

import { AdminBarMenu } from "@/components/admin-bar-buttons";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { MergeIcon } from "lucide-react";
import { useState } from "react";
import { MergeExamDialog } from "../merge-exam-dialog";

export function ExamMenu({ examId, examName }: { examId: string; examName: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <AdminBarMenu label="Exam actions">
        <DropdownMenuItem onClick={() => setOpen(true)} variant="destructive">
          <MergeIcon aria-hidden="true" />
          Merge into another exam
        </DropdownMenuItem>
      </AdminBarMenu>

      <MergeExamDialog examId={examId} examName={examName} onOpenChange={setOpen} open={open} />
    </>
  );
}
