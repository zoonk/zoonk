/** Where a node's drop sits on the bus: its column's center. */
function dropLeft(index: number): string {
  return `calc(${index} * (var(--tree-col) + var(--tree-gap)) + var(--tree-col) / 2 - 0.5px)`;
}

/**
 * The tree's hairlines, for a tree of `count` nodes (`--tree-n` on `.st-tree`): a stem from the
 * bar's middle that breaks around the note, a bus with a 12px arc down to each end node, a drop
 * to every node between, and the stronger route to the node at `active`.
 */
export function TreeLines({ active, count }: { active: number | null; count: number }) {
  const side = active !== null && active >= count / 2 ? "right" : "left";
  const end = active === 0 || active === count - 1;
  const middle = Array.from({ length: Math.max(count - 2, 0) }, (_, index) => index + 1);

  return (
    <div aria-hidden="true" className="st-tree-lines">
      <i className="st-tree-stem" data-part="top" />
      <i className="st-tree-stem" data-part="bottom" />
      <i className="st-tree-bus" />
      {middle.map((index) => (
        <i
          className="st-tree-drop"
          data-on={active === index || undefined}
          key={index}
          style={{ left: dropLeft(index) }}
        />
      ))}
      {active !== null && (
        <i className="st-tree-route" data-end={end || undefined} data-side={side} />
      )}
    </div>
  );
}
