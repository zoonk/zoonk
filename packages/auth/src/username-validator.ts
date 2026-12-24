import { RESERVED_NAMES } from "@zoonk/utils/reserved-names";
import { isUsernameSyntaxValid, normalizeUsername } from "./username-rules";

export function isUsernameAllowed(username: string): boolean {
  const normalizedUsername = normalizeUsername(username);

  if (!isUsernameSyntaxValid(normalizedUsername)) {
    return false;
  }

  return !RESERVED_NAMES.has(normalizedUsername);
}
