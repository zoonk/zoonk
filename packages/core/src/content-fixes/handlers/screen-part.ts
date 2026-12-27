import { type FixScope, isPrivateTo } from "../_utils/fix-scope";
import { NOT_CURRENT_SCREEN, PRIVATE_CONTENT } from "../_utils/resolved-change";

export const ON_SCREEN = {
  columns: { lessonId: true, retiredAt: true, staged: true },
  with: { lesson: { columns: { ownerId: true, visibility: true } } },
} as const;

type OnScreen = {
  lesson: { ownerId: string | null; visibility: string };
  retiredAt: Date | null;
  staged: boolean;
};

export function screenPartProblem(step: OnScreen, scope: FixScope): string | undefined {
  if (isPrivateTo(scope, step.lesson)) {
    return PRIVATE_CONTENT;
  }

  return step.retiredAt || step.staged ? NOT_CURRENT_SCREEN : undefined;
}
