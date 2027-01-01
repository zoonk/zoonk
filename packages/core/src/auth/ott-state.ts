/** The release before this one kept every login of a browser here, so logins it started finish. */
export const EARLIER_LOGIN_STATE_COOKIE = "zoonk-ott-login-state";

export const ONE_TIME_TOKEN_LOGIN_STATE_MAX_AGE_SECONDS = 10 * 60;

const LOGIN_STATE_BYTE_LENGTH = 32;
const HEX_RADIX = 16;
const MS_PER_SECOND = 1000;

function byteToHex(byte: number): string {
  return byte.toString(HEX_RADIX).padStart(2, "0");
}

/** Starts with when it was made, so the login page knows whether the login can still finish. */
export function createLoginState(): string {
  const randomBytes = globalThis.crypto.getRandomValues(new Uint8Array(LOGIN_STATE_BYTE_LENGTH));
  const random = Array.from(randomBytes, byteToHex).join("");

  return `${Date.now().toString(HEX_RADIX)}-${random}`;
}

/** Whether the app that made this state still has its cookie, without which its callback refuses the login. */
export function canLoginStateFinish(state: string | null): boolean {
  const [madeAt, random] = state?.split("-") ?? [];

  if (!madeAt || !random) {
    return false;
  }

  const age = Date.now() - Number.parseInt(madeAt, HEX_RADIX);
  return age < ONE_TIME_TOKEN_LOGIN_STATE_MAX_AGE_SECONDS * MS_PER_SECOND;
}

/** Each login has its own cookie, so one opened in another tab never replaces it. */
export function getLoginStateCookieName(state: string): string {
  return `zoonk-ott-login-state-${state}`;
}

export function addLoginStateToCallbackUrl({
  callbackUrl,
  state,
}: {
  callbackUrl: string;
  state: string;
}): string {
  const url = new URL(callbackUrl);
  url.searchParams.set("state", state);
  return url.toString();
}
