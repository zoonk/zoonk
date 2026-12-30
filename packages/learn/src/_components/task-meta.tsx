import { FactSegments } from "@zoonk/ui/components/fact-segments";

export function TaskMeta({ facts }: { facts: readonly (string | false | null | undefined)[] }) {
  if (!facts.some(Boolean)) {
    return null;
  }

  return (
    <p
      className="text-muted-foreground font-mono text-xs leading-5 text-balance tabular-nums"
      data-slot="task-meta"
    >
      <FactSegments facts={facts} />
    </p>
  );
}
