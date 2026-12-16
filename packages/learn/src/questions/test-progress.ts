import { type TaskSegment } from "../_components/task-header";

const PERCENT = 100;

export function getTestProgress({ answered, total }: { answered: number; total: number }) {
  return {
    segments: Array.from({ length: total }, (_, index): TaskSegment => {
      if (index < answered) {
        return "done";
      }

      return index === answered ? "current" : "ahead";
    }),
    value: total > 0 ? (answered / total) * PERCENT : 0,
  };
}
