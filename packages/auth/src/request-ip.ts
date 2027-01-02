import { getIP } from "better-auth/api";

/** The whole address, which an access record keeps, where Better Auth would shorten a long one. */
export function getRequestIp(headers: Headers): string | null {
  return getIP(headers, { advanced: { ipAddress: { ipv6Subnet: 128 } } });
}
