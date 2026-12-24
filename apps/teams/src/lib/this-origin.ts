import "server-only";
import { headers } from "next/headers";

/** This site's own address as this request named it, for a link another phone opens. */
export async function getThisOrigin(): Promise<string> {
  const sent = await headers();
  const host = sent.get("x-forwarded-host") ?? sent.get("host") ?? "";
  return `${sent.get("x-forwarded-proto") ?? "http"}://${host}`;
}
