import { getSiteHost } from "@zoonk/utils/site-host";

export function getSourceHost(url: string): string {
  return getSiteHost(url) ?? url;
}
