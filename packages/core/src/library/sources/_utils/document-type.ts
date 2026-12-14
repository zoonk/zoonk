import { normalizeContentType } from "@zoonk/utils/upload";
import { PDF_CONTENT_TYPE } from "../source-contract";

const GENERIC_TYPES = new Set(["", "application/octet-stream", "binary/octet-stream"]);
const PDF_HEADER = Buffer.from("%PDF-");

export function documentType({ bytes, contentType }: { bytes: Uint8Array; contentType: string }) {
  const type = normalizeContentType(contentType);

  return GENERIC_TYPES.has(type) && PDF_HEADER.equals(bytes.subarray(0, PDF_HEADER.length))
    ? PDF_CONTENT_TYPE
    : type;
}
