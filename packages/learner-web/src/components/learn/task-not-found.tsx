import { TaskActions, TaskStopMessage } from "@zoonk/learn/_components/task-layout";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { LearnerDocumentLink } from "../learner-document-link";
import { LearnerProvider } from "./learner-provider";
import { NOT_FOUND_ICON, getNotFoundWords } from "./not-found-words";

export async function TaskNotFound() {
  const words = await getNotFoundWords();

  return (
    <LearnerProvider>
      <TaskFrame
        exitHref="/today"
        exitToApp
        footer={
          <TaskActions>
            <LearnerDocumentLink href="/today">{words.today}</LearnerDocumentLink>
          </TaskActions>
        }
      >
        <div className="flex flex-1 flex-col gap-6 pt-4 pb-8">
          <TaskStopMessage
            description={words.description}
            heading="h1"
            icon={NOT_FOUND_ICON}
            title={words.title}
          />
        </div>
      </TaskFrame>
    </LearnerProvider>
  );
}
