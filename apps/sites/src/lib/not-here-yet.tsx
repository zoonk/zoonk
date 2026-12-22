import { TaskNotFound } from "@zoonk/learner-web/components/learn/task-not-found";
import { Suspense } from "react";

/**
 * Stands in for a page the checkpoint links to until its own view moves to `@zoonk/learner-web`. A
 * file per page, not a catch-all, so a link to a page this app lacks still fails the type check.
 */
export default function NotHereYet() {
  return (
    <Suspense>
      <TaskNotFound />
    </Suspense>
  );
}
