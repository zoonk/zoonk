import { CheckpointView } from "@zoonk/learner-web/checkpoint/checkpoint-view";
import { LazyCallClient } from "./lazy-call-client";

export { getCheckpointMetadata as generateMetadata } from "@zoonk/learner-web/checkpoint/checkpoint-view";

export default function CheckpointPage(props: PageProps<"/[lang]/checkpoint/[blockId]">) {
  return (
    <CheckpointView
      {...props}
      renderCall={(call) => <LazyCallClient key={call.source.blockId} {...call} />}
    />
  );
}
