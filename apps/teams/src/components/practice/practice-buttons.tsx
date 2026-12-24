/** Two buttons of a practice's bar: one over the other on a phone, side by side from a laptop. */
export function PracticeButtons({ children }: { children: React.ReactNode }) {
  return <div className="flex w-full flex-col gap-2 lg:w-auto lg:flex-row">{children}</div>;
}
