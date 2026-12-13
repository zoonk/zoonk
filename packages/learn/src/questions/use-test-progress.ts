import { type TaskSegment } from "../_components/task-header";
import { useTestFacts } from "../placement-test/use-test-facts";

const PERCENT = 100;

export function useTestProgress() {
  const facts = useTestFacts();

  return ({ answered, total }: { answered: number; total: number }) => ({
    label: facts.question({ number: Math.min(answered + 1, total), total }),
    segments: Array.from({ length: total }, (_, index): TaskSegment => {
      if (index < answered) {
        return "done";
      }

      return index === answered ? "current" : "ahead";
    }),
    value: total > 0 ? (answered / total) * PERCENT : 0,
  });
}
