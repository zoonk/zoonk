const FOLLOW_NOTICE = "followNotice";
const operationsPath = ["operations"];

export const noticeGraphPayload = {
  array_contains: [{ kind: FOLLOW_NOTICE }],
  path: operationsPath,
};
