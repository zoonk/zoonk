import { Surface } from "@zoonk/learn/_components/surface";

/** The one thing a page puts first, with its one action. */
export function NowCard({
  action,
  children,
}: {
  action: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Surface className="flex flex-col gap-6 rounded-2xl p-5 sm:flex-row sm:items-end sm:justify-between sm:p-7">
      <div className="flex min-w-0 flex-col items-start gap-3">{children}</div>
      <div className="flex shrink-0 max-sm:*:w-full">{action}</div>
    </Surface>
  );
}

export function NowTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-2xl font-semibold tracking-[-0.03em] text-balance">{children}</h2>;
}
