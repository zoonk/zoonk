/** An official code, in the data face, as the curriculum writes it. */
export function ItemCode({ children }: { children: string }) {
  return (
    <span className="truncate font-mono text-xs tabular-nums" dir="ltr">
      {children}
    </span>
  );
}
