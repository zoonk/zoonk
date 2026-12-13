import "server-only";

/** One instant per request, including when the request spans midnight. */
export async function getRequestInstant(): Promise<Date> {
  "use cache: private";

  return new Date();
}
