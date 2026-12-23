import { type getCurricula } from "@zoonk/core/schools/settings/get-settings";

type Answer = Awaited<ReturnType<typeof getCurricula>>;
export type Curricula = Extract<Answer, { data: unknown }>["data"];

/** One curriculum the school follows, with the grades that follow it. */
export type FollowedRow = { grades: string; id: string; name: string };
