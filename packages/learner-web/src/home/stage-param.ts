/** Names a stage of the plan in Learn's address. */
const STAGE_PARAM = "stage";

const STAGE_ID = /^[1-9]\d{0,8}$/u;

export function getStageHref(stageId: number | null) {
  return stageId === null ? "/learn" : (`/learn?${STAGE_PARAM}=${stageId}` as const);
}

export function readStageParam(query: Record<string, string | string[] | undefined>) {
  const value = query[STAGE_PARAM];
  return typeof value === "string" && STAGE_ID.test(value) ? Number(value) : null;
}
