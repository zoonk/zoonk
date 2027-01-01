/** An official code, in the data face, as the curriculum writes it. */
export function ItemCode({ children }: { children: string }) {
  return (
    <span className="font-mono text-xs whitespace-nowrap tabular-nums" dir="ltr">
      {children}
    </span>
  );
}
