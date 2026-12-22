import { CheckpointView } from "@zoonk/learner-web/checkpoint/checkpoint-view";
import { TaskNotFound } from "@zoonk/learner-web/components/learn/task-not-found";

export { getCheckpointMetadata as generateMetadata } from "@zoonk/learner-web/checkpoint/checkpoint-view";

export default function CheckpointPage(props: PageProps<"/[host]/[lang]/checkpoint/[blockId]">) {
  return <CheckpointView {...props} renderCall={() => <TaskNotFound />} />;
}
