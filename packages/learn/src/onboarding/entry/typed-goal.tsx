const BUBBLE_CLASS =
  "bg-muted self-end rounded-xl rounded-br-sm px-3.5 py-2.5 text-reading leading-relaxed whitespace-pre-wrap";

export function TypedGoal({ goal }: { goal: string }) {
  return <p className={BUBBLE_CLASS}>{goal}</p>;
}
