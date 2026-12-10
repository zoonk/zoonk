export function toError(error: unknown): Error {
  if (error instanceof Error) {
    return error;
  }

  return new Error(typeof error === "string" ? error : JSON.stringify(error));
}

export type SafeReturn<T> = { data: T; error: null } | { data: null; error: Error };

export async function safeAsync<T>(fn: () => Promise<T>): Promise<SafeReturn<T>> {
  try {
    const data = await fn();
    return { data, error: null };
  } catch (error) {
    return { data: null, error: toError(error) };
  }
}

/**
 * An AI provider's error keeps the request, the model's text or the response on fields of its own,
 * and any of them can hold a learner's words. The copy keeps what a report needs: kind, message and
 * stack.
 */
export function withoutPayload(error: Error): Error {
  return Object.assign(new Error(error.message), { name: error.name, stack: error.stack });
}
