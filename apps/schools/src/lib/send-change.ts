import { type ChangeCapability } from "@zoonk/core/schools/access/define-school-capability";
import { type SchoolAnswer } from "@zoonk/core/schools/access/school-answer";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import { type z } from "zod";

/**
 * Makes one of `Changes` through the route that takes them (`changeRoute`). Null when it didn't get through, which
 * a screen can send again.
 */
export function createChangeSender<Changes extends Record<keyof Changes, ChangeCapability>>(
  route: `/api/${string}`,
) {
  return <Name extends keyof Changes & string>(
    name: Name,
    body: z.input<Changes[Name]["input"]>,
    { keepalive }: { keepalive?: boolean } = {},
  ): Promise<SchoolAnswer<z.output<Changes[Name]["output"]>> | null> =>
    postToApp({ body, keepalive, path: `${route}/${name}` });
}
