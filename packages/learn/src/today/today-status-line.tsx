import { useSentenceSpace } from "../_utils/locale";

/** A status, so a day that changes while the learner is here (lessons that arrive) is announced. */
export function TodayStatusLine({
  children,
  icon,
}: {
  children: React.ReactNode;
  icon: React.ReactNode;
}) {
  return (
    <div
      className="flex items-center gap-3 border-y py-3"
      data-slot="today-status-line"
      role="status"
    >
      <span
        aria-hidden="true"
        className="text-muted-foreground flex h-5 w-4 shrink-0 items-center justify-center [&>svg]:size-4"
      >
        {icon}
      </span>
      <p className="min-w-0 text-sm leading-5">{children}</p>
    </div>
  );
}

export function TodayStatusSentence({ children }: { children: React.ReactNode }) {
  const space = useSentenceSpace();

  return (
    <span className="font-medium">
      {children}
      {space}
    </span>
  );
}
