import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { generationPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { workflowEventsQuerySchema } from "@/lib/openapi/schemas/workflows";
import { readPathParams, readQueryParams } from "@/lib/request-input";
import { hasRunEnded, readRunState } from "@/workflows/_shared/run-activity";
import { StreamExpiredError } from "@workflow/errors";
import { safeAsync } from "@zoonk/utils/error";
import { getRun } from "workflow/api";

const SSE_HEADERS = {
  "Cache-Control": "no-cache, no-transform",
  "Content-Type": "text/event-stream",
};

/** Workflow drops an ended run's events once it passes storage retention, but keeps its status. */
async function readTailIndex(readable: { getTailIndex: () => Promise<number> }) {
  const { data, error } = await safeAsync(() => readable.getTailIndex());

  if (StreamExpiredError.is(error)) {
    return null;
  }

  if (error) {
    throw error;
  }

  return data;
}

/**
 * What an ended run wrote, then the end. Workflow can leave a cancelled run's stream open
 * (vercel/workflow#964), and a client can only tell it has every event once the stream ends.
 */
async function writtenEvents(
  runId: string,
  { namespace, startIndex = 0 }: { namespace?: string; startIndex?: number },
): Promise<ReadableStream<string> | string> {
  const readable = getRun(runId).getReadable<string>({ namespace, startIndex });
  const tailIndex = await readTailIndex(readable);

  if (tailIndex === null) {
    return "";
  }

  let left = tailIndex + 1 - startIndex;
  const reader = readable.getReader();

  return new ReadableStream<string>({
    cancel: (reason) => reader.cancel(reason),
    async pull(controller) {
      const next = left > 0 ? await reader.read() : null;

      if (!next || next.done) {
        controller.close();
        await reader.cancel();
        return;
      }

      left -= 1;
      controller.enqueue(next.value);
    },
  });
}

async function streamGenerationEvents(
  request: Request,
  context: RouteContext<"/v1/generations/[generationId]/events">,
) {
  const path = await readPathParams(context, generationPathParamsSchema);

  const query = readQueryParams(request, workflowEventsQuerySchema);

  const { activity, stalled, status } = await readRunState(path.generationId);

  if (activity === "unknown") {
    return errors.serviceUnavailable();
  }

  if (!status) {
    return errors.notFound("Generation not found");
  }

  if (stalled) {
    // A stalled run would hold the stream open forever.
    return new Response("", { headers: SSE_HEADERS });
  }

  const stream = hasRunEnded(status)
    ? await writtenEvents(path.generationId, query)
    : getRun(path.generationId).getReadable<string>(query);

  return new Response(stream, { headers: SSE_HEADERS });
}

export const GET = withApiErrorBoundary(streamGenerationEvents);
