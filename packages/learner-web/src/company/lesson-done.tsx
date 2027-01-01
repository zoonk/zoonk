import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { TaskBody } from "@zoonk/learn/_components/task-layout";

/** What a company's lesson ends on, under what's done. */
export function LessonDone({
  children,
  title,
}: {
  children?: React.ReactNode;
  /** What's done. Null where a list ticks it. */
  title: string | null;
}) {
  return (
    <TaskBody>
      <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
        <div className="flex flex-col items-center gap-4">
          <DoneMark className="size-12" />
          {title && <p className="text-title text-balance">{title}</p>}
        </div>
        {children}
      </div>
    </TaskBody>
  );
}
