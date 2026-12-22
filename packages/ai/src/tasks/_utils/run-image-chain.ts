import { toError } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type ImageCall, buildImageCalls } from "../../provider-options";

async function drawWithCalls<T>({
  calls,
  draw,
}: {
  calls: readonly ImageCall[];
  draw: (call: ImageCall) => Promise<T>;
}): Promise<T> {
  const [call, ...rest] = calls;

  if (!call) {
    throw new Error("No image model to draw with");
  }

  try {
    return await draw(call);
  } catch (error) {
    if (rest.length === 0) {
      throw error;
    }

    logWarning(`${call.model} drew no picture; trying its fallback`, toError(error).name);
    return drawWithCalls({ calls: rest, draw });
  }
}

/** Draws with the task's model, then with each fallback in turn, on options each one accepts. */
export function runImageChain<T>({
  draw,
  ...chain
}: Parameters<typeof buildImageCalls>[0] & { draw: (call: ImageCall) => Promise<T> }): Promise<T> {
  return drawWithCalls({ calls: buildImageCalls(chain), draw });
}
