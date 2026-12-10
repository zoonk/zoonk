import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { unstable_rethrow } from "next/navigation";

export async function loadOptionalData<Result>(
  load: () => Promise<Result>,
): Promise<Result | null> {
  const { data, error } = await safeAsync(load);

  if (error) {
    // Next's own signals (dynamic rendering, redirects) must keep propagating.
    unstable_rethrow(error);
    reportFailure("Couldn't read a section of a stats page", { error });
  }

  return data;
}
