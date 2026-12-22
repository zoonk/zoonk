import { CheckpointView } from "./checkpoint-view";
import { LazyCallClient } from "./lazy-call-client";

export { getCheckpointMetadata as generateMetadata } from "./checkpoint-view";

export default function CheckpointPage(props: PageProps<"/[lang]/checkpoint/[blockId]">) {
  return (
    <CheckpointView
      {...props}
      renderCall={(call) => <LazyCallClient key={call.source.blockId} {...call} />}
    />
  );
}
