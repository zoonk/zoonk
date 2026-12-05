import { updateExamNoticePlans } from "./read-exam-blueprint";

export function getExamNoticePlansToken(examBlueprintId: string): string {
  return `exam-notice-plans:${examBlueprintId}`;
}

export function getExamGraphFixPlansToken(fixId: string): string {
  return `exam-graph-fix-plans:${fixId}`;
}

/**
 * Brings one exam's shared graph and every active plan for it in line with its notice. A graph
 * correction also names the skills it removed, which leave the plans that didn't add them.
 */
export async function examNoticePlansWorkflow({
  droppedSkillIds,
  examBlueprintId,
}: {
  droppedSkillIds?: string[];
  examBlueprintId: string;
}): Promise<void> {
  "use workflow";

  await updateExamNoticePlans({
    droppedSkillIds,
    examBlueprintId,
    exceptGoalId: null,
    movesExamDays: false,
    noticeId: null,
  });
}
