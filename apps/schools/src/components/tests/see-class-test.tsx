import { TaskActionLabel } from "@zoonk/learn/_components/task-layout";
import { useExtracted } from "next-intl";

/** The way from a class's test, once it's read or played, to how the class did. */
export function SeeClassTest() {
  const t = useExtracted();

  return (
    <TaskActionLabel>
      {t({
        description:
          "[class-test] On a button a teacher presses, after a class's test: opens how the class did.",
        id: "seeClassTest",
        message: "See how it went",
      })}
    </TaskActionLabel>
  );
}
