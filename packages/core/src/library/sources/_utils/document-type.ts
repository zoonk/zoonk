import { normalizeContentType } from "@zoonk/utils/upload";
import { PDF_CONTENT_TYPE } from "../source-limits";

const GENERIC_TYPES = new Set(["", "application/octet-stream", "binary/octet-stream"]);
/** A server that fills nothing in still sends the slash, as the European Commission's files do. */
const NAMED_TYPE = /^[^/\s]+\/[^/\s]+$/u;
const PDF_HEADER = Buffer.from("%PDF-");

export function documentType({ bytes, contentType }: { bytes: Uint8Array; contentType: string }) {
  const type = normalizeContentType(contentType);

  const saysNothing = GENERIC_TYPES.has(type) || !NAMED_TYPE.test(type);

  return saysNothing && PDF_HEADER.equals(bytes.subarray(0, PDF_HEADER.length))
    ? PDF_CONTENT_TYPE
    : type;
}
