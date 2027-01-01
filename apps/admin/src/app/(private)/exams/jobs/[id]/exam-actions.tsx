"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { type AdminTarget } from "@/lib/admin-target";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { BookOpenTextIcon, CornerUpRightIcon, MergeIcon, RotateCcwIcon } from "lucide-react";
import { useState } from "react";
import { sendFreshnessCommandAction } from "../../../sources/_actions/send-freshness-command";
import { FreshnessActions } from "../../../sources/freshness-actions";
import { MergeExamDialog } from "../../merge-exam-dialog";
import { resetExamSkillGraphAction } from "./_actions/reset-exam-skill-graph";
import { MergeJobDialog } from "./merge-job-dialog";
import { MoveJobDialog } from "./move-job-dialog";

type Dialog = "merge" | "mergeExam" | "move" | "read" | "reset";

/**
 * "Check now" is one press. Reading the notice again rewrites what learners see, and the rest moves
 * or discards what they study from, so all of it sits in the menu and asks first.
 */
export function ExamActions({
  examId,
  hasNotice,
  hasSkillGraph,
  isOnly,
  isShared,
  jobId,
  name,
  mergeTargets,
}: {
  examId: string;
  hasNotice: boolean;
  hasSkillGraph: boolean;
  /** A learner's own exam is never merged with another. */
  /** The exam's one job, which moves with the whole exam. */
  isOnly: boolean;
  isShared: boolean;
  jobId: string;
  name: string;
  /** The exam's other jobs, phases or papers. */
  /** The exam's other jobs read in this one's language: the same job in another one is its own copy. */
  mergeTargets: AdminTarget[];
}) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const toggle = (next: Dialog) => (open: boolean) => setDialog(open ? next : null);

  return (
    <>
      <FreshnessActions
        menuEnd={
          <>
            {hasSkillGraph ? (
              <DropdownMenuItem onClick={() => setDialog("reset")} variant="destructive">
                <RotateCcwIcon aria-hidden="true" />
                Reset skill graph
              </DropdownMenuItem>
            ) : null}
            {isShared && !isOnly ? (
              <>
                <DropdownMenuItem onClick={() => setDialog("move")} variant="destructive">
                  <CornerUpRightIcon aria-hidden="true" />
                  Move to another exam
                </DropdownMenuItem>
                {mergeTargets.length > 0 ? (
                  <DropdownMenuItem onClick={() => setDialog("merge")} variant="destructive">
                    <MergeIcon aria-hidden="true" />
                    Merge into another job
                  </DropdownMenuItem>
                ) : null}
              </>
            ) : null}
            {isShared && isOnly ? (
              <DropdownMenuItem onClick={() => setDialog("mergeExam")} variant="destructive">
                <MergeIcon aria-hidden="true" />
                Merge into another exam
              </DropdownMenuItem>
            ) : null}
          </>
        }
        menuStart={
          hasNotice ? (
            <DropdownMenuItem onClick={() => setDialog("read")}>
              <BookOpenTextIcon aria-hidden="true" />
              Read notice again
            </DropdownMenuItem>
          ) : null
        }
        targetId={jobId}
        targetKind="exam"
        targetName={name}
      />

      <AdminConfirmDialog
        action={sendFreshnessCommandAction}
        confirmLabel="Read again"
        description="Zoonk reads the official notice with today's instructions. What changes reaches learners of this exam."
        onConfirmed={() => showSuccessToast("Reading the notice again.")}
        onOpenChange={toggle("read")}
        open={dialog === "read"}
        title={`Read the notice of ${name} again?`}
      >
        <input name="command" type="hidden" value="readAgain" />
        <input name="targetId" type="hidden" value={jobId} />
        <input name="targetKind" type="hidden" value="exam" />
      </AdminConfirmDialog>

      <AdminConfirmDialog
        action={resetExamSkillGraphAction}
        confirmLabel="Reset"
        description="The skill graph is discarded. The next learner who adds this exam writes a new one."
        destructive
        onConfirmed={() => showSuccessToast("Skill graph reset.")}
        onOpenChange={toggle("reset")}
        open={dialog === "reset"}
        title={`Reset the skill graph of ${name}?`}
      >
        <input name="examBlueprintId" type="hidden" value={jobId} />
      </AdminConfirmDialog>

      <MoveJobDialog
        examId={examId}
        jobId={jobId}
        name={name}
        onOpenChange={toggle("move")}
        open={dialog === "move"}
      />

      <MergeJobDialog
        jobId={jobId}
        name={name}
        onOpenChange={toggle("merge")}
        open={dialog === "merge"}
        others={mergeTargets}
      />

      <MergeExamDialog
        examId={examId}
        examName={name}
        onOpenChange={toggle("mergeExam")}
        open={dialog === "mergeExam"}
      />
    </>
  );
}
