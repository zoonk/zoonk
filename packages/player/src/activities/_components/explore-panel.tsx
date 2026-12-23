/** The panel's tint is see-through, so on a reading screen's dotted paper it gets a plain ground. */
export function ExplorePanel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex w-full flex-col gap-2" data-slot="activity-explore">
      <div className="bg-background rounded-xl">{children}</div>
    </div>
  );
}
