type WorkflowAuthHeaders = { Authorization?: string };

let token: string | undefined;
let pending: ReturnType<typeof readSession> | undefined;

async function readSession(signal?: AbortSignal) {
  const { authClient } = await import("@zoonk/auth/client/guest");
  signal?.throwIfAborted();
  return authClient.getSession({ fetchOptions: { signal } });
}

/**
 * API calls send the last session the page learned of: from this read, which every browser read of
 * the session goes through, or from a guest sign-in, which hands its token to `keepSessionToken`. A
 * read that finds no session keeps the token, so one sent during a guest sign-in can't erase the
 * guest's. Calls while a read is in flight share it, so an older answer can't land after a newer one;
 * a guest sign-in ends that, since a read sent before it doesn't know the guest.
 */
export function readBrowserSession(signal?: AbortSignal): ReturnType<typeof readSession> {
  const reading =
    pending ??
    readSession(signal)
      .then((session) => {
        if (pending === reading && session.data) {
          token = session.data.session.token;
        }

        return session;
      })
      .finally(() => {
        if (pending === reading) {
          pending = undefined;
        }
      });

  pending = reading;
  return reading;
}

async function readSessionBefore(signal: AbortSignal) {
  signal.throwIfAborted();
  const reading = readBrowserSession(signal);
  const aborted = Promise.withResolvers<never>();

  const onAbort = () => {
    if (pending === reading) {
      pending = undefined;
    }

    aborted.reject(signal.reason);
  };

  signal.addEventListener("abort", onAbort, { once: true });

  try {
    await Promise.race([reading, aborted.promise]);
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

export function keepSessionToken(value: string) {
  token = value;
  pending = undefined;
}

/**
 * A bearer token, since cross-origin cookies are unreliable for previews, custom domains and remote
 * devices. It's kept from the last session the page learned of: Better Auth limits session reads per
 * network, and screens that ask the API every few seconds would use that limit up. The auth client
 * loads on the first call, so pages that never call the API don't ship it.
 */
export async function getWorkflowAuthHeaders(signal?: AbortSignal): Promise<WorkflowAuthHeaders> {
  if (!token) {
    await (signal ? readSessionBefore(signal) : readBrowserSession());
  }

  return token ? { Authorization: `Bearer ${token}` } : {};
}
