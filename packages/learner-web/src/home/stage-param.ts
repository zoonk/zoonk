/** Names a stage of the plan in Learn's address. */
const STAGE_PARAM = "stage";

const STAGE_ID = /^[1-9]\d{0,8}$/u;

export function getStageHref(stageId: number | null) {
  return stageId === null ? "/learn" : (`/learn?${STAGE_PARAM}=${stageId}` as const);
}

/** A picked stage is its goal's own, so it leaves the address when the learner switches goals. */
export function leavePickedStage() {
  const url = new URL(globalThis.location.href);

  if (url.searchParams.has(STAGE_PARAM)) {
    url.searchParams.delete(STAGE_PARAM);
    globalThis.history.replaceState(null, "", url);
  }
}

export function readStageParam(query: Record<string, string | string[] | undefined>) {
  const value = query[STAGE_PARAM];
  return typeof value === "string" && STAGE_ID.test(value) ? Number(value) : null;
}
