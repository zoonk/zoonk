import { PUBLIC_IMAGE_HOSTS } from "@zoonk/utils/public-image-hosts";

const HOSTS = new Set<string>(PUBLIC_IMAGE_HOSTS);

/** One we stored after checking it, never one Google or another sign-in sent. */
export function isUploadedPicture(url: string | null): url is string {
  return url !== null && URL.canParse(url) && HOSTS.has(new URL(url).hostname);
}
