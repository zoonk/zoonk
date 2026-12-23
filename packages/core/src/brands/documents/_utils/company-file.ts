import { getSourceUploadFolder, isFileInFolder } from "@zoonk/utils/user-blobs";

const PRINTABLE_ASCII = /^[ -~]+$/u;

/** Whether a file someone names is one the company was given a place for. */
export function isCompanyFile({
  organizationId,
  pathname,
}: {
  organizationId: string;
  pathname: string;
}): boolean {
  return (
    PRINTABLE_ASCII.test(pathname) &&
    isFileInFolder({ folder: getSourceUploadFolder(organizationId), pathname })
  );
}
