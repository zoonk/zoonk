import { NotFoundPage } from "@/components/errors/not-found-page";
import { TaskNotFound } from "@/components/learn/task-not-found";

export function SessionNotFound() {
  return (
    <NotFoundPage>
      <TaskNotFound />
    </NotFoundPage>
  );
}
