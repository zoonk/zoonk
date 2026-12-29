import { getPagePictureFolder } from "@zoonk/utils/page-pictures";
import { PUBLIC_IMAGE_HOSTS } from "@zoonk/utils/public-image-hosts";

const HOSTS = new Set<string>(PUBLIC_IMAGE_HOSTS);
const FILE_NAME = /^[\w-]+\.webp$/u;

/**
 * One we stored after checking it, for this very person. Whoever signs up can name any address as
 * their picture, so one from Google, or of a course in the same store, isn't: taking it back would
 * delete it for everyone.
 */
export function isUploadedPicture(url: string | null, userId: string): url is string {
  if (url === null || !URL.canParse(url)) {
    return false;
  }

  const { hostname, pathname } = new URL(url);
  const folder = `/${getPagePictureFolder(userId)}`;

  return (
    HOSTS.has(hostname) &&
    pathname.startsWith(folder) &&
    FILE_NAME.test(pathname.slice(folder.length))
  );
}
