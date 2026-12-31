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

const PROVIDER_ERROR_NAME = /^(?:AI_|Gateway)/u;
const PAYLOAD_FIELDS = ["payload", "request", "requestBodyValues", "response", "responseBody"];
const STACK_FRAME = /^\s+at /mu;
const ERROR_CODE = /^[A-Z][A-Z0-9_]+$/u;
const SQL_STATE = /^[0-9A-Z]{5}$/u;

function readField(error: Error, field: string): unknown {
  return Object.hasOwn(error, field) ? Reflect.get(error, field) : undefined;
}

function readStatus(error: Error): number | undefined {
  const status = readField(error, "statusCode") ?? readField(error, "status");
  return typeof status === "number" ? status : undefined;
}

function readModel(error: Error): string | undefined {
  const response = readField(error, "response");
  const responseModel: unknown = response instanceof Object && Reflect.get(response, "modelId");
  const model = readField(error, "modelId") ?? responseModel;

  return typeof model === "string" ? model : undefined;
}

/**
 * An AI SDK or provider error: its message, cause and fields can quote the request or the model's
 * answer, and so a learner's words.
 */
export function isProviderError(error: Error): boolean {
  return (
    PROVIDER_ERROR_NAME.test(error.name) ||
    PAYLOAD_FIELDS.some((field) => Object.hasOwn(error, field))
  );
}

/** Drizzle's error for a query the database refused. Its message quotes the query's values. */
export function isQueryError(error: unknown): error is Error & { name: "DrizzleQueryError" } {
  return error instanceof Error && error.name === "DrizzleQueryError";
}

/** A library's fixed code, such as Node's `ECONNRESET` or PostgreSQL's `23505`, never a value. */
export function getErrorCode(error: unknown): string | undefined {
  const source = isQueryError(error) ? error.cause : error;
  const code: unknown = source instanceof Error && Reflect.get(source, "code");

  return typeof code === "string" && (ERROR_CODE.test(code) || SQL_STATE.test(code))
    ? code
    : undefined;
}

function describeProviderError(error: Error): string {
  const model = readModel(error);
  const status = readStatus(error);

  return [error.name, model && `from ${model}`, status && `(status ${status})`]
    .filter(Boolean)
    .join(" ");
}

function withHeader(stack: string | undefined, header: string): string | undefined {
  const frames = stack?.search(STACK_FRAME) ?? -1;
  return frames === -1 ? header : `${header}\n${stack?.slice(frames)}`;
}

/**
 * The copy of an error a report may carry: never its cause or its own fields. An AI SDK or provider
 * error also loses its message, which can quote the request or the model's answer, for its kind,
 * model and status, and a refused query's, which quotes its values, for its code; our own errors
 * keep their message and stack.
 */
export function withoutPayload(error: Error): Error {
  if (isQueryError(error)) {
    const code = getErrorCode(error);
    const message = code ? `Failed query ${code}` : "Failed query";

    return Object.assign(new Error(message), {
      ...(code && { code }),
      name: error.name,
      stack: withHeader(error.stack, `${error.name}: ${message}`),
    });
  }

  if (!isProviderError(error)) {
    return Object.assign(new Error(error.message), { name: error.name, stack: error.stack });
  }

  const message = describeProviderError(error);

  return Object.assign(new Error(message), {
    modelId: readModel(error),
    name: error.name,
    stack: withHeader(error.stack, `${error.name}: ${message}`),
    statusCode: readStatus(error),
  });
}
