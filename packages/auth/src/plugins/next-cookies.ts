import { nextCookies } from "better-auth/next-js";

const READ_SESSION = "/get-session";

/**
 * Better Auth's own, except that reading the session writes no cookie. Next.js takes any cookie a
 * Server Action writes as a change to everything: it would draw the whole page again in the action's
 * answer and drop every page the browser holds, and a press that then leaves the page would cut that
 * answer off, which Safari and Firefox show as an error. `/api/auth/get-session` answers with its
 * cookies itself.
 */
export function nextCookiesPlugin() {
  const { hooks, ...plugin } = nextCookies();

  return {
    ...plugin,
    hooks: {
      ...hooks,
      after: hooks.after.map(({ handler }) => ({
        handler,
        matcher: ({ path }: { path?: string }) => path !== READ_SESSION,
      })),
    },
  };
}
