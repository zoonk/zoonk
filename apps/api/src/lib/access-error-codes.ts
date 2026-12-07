import { ACCESS_ERROR_CODES } from "@zoonk/auth/access-contract";

export const accessErrorCodes = {
  ...ACCESS_ERROR_CODES,
  accountRequired: "ACCOUNT_REQUIRED",
  alreadyGuest: "ALREADY_A_GUEST",
  emailNotVerified: "EMAIL_NOT_VERIFIED",
  glassesNotEarned: "GLASSES_NOT_EARNED",
  goalNotFound: "GOAL_NOT_FOUND",
  phoneRequired: "PHONE_REQUIRED",
  readingScriptNotOffered: "READING_SCRIPT_NOT_OFFERED",
  timeNotOnQuarterHour: "TIME_NOT_ON_QUARTER_HOUR",
} as const;
