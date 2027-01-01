import { resolveTxt } from "node:dns/promises";
import { safeAsync } from "@zoonk/utils/error";
import { parsePage } from "../../library/products/parse-page";
import { fetchDocument } from "../../library/sources/fetch-document";

const FILE_BYTES = 512;
const PAGE_BYTES = 2_000_000;
export async function hasTxt({ name, value }: { name: string; value: string }) {
  const { data, error } = await safeAsync(() => resolveTxt(name));

  if (error) {
    if ("code" in error && ["ENODATA", "ENOTFOUND"].includes(String(error.code))) {
      return false;
    }

    throw error;
  }

  return data.some((parts) => parts.join("") === value);
}

const proofPath = "/.well-known/zoonk-verification.txt";
export function proofInstructions({
  domain,
  method,
  token,
}: {
  domain: string;
  method: string;
  token: string;
}) {
  const value = `zoonk-verification=${token}`;

  if (method === "dns") {
    return { name: `_zoonk-challenge.${domain}`, value };
  }

  if (method === "file") {
    return { name: `https://${domain}${proofPath}`, value };
  }

  return {
    name: `https://${domain}/`,
    value: `<meta name="zoonk-verification" content="${token}">`,
  };
}

export async function checkWebProof(input: { domain: string; method: string; token: string }) {
  const { method, domain, token } = input;
  const { name, value } = proofInstructions(input);

  if (method === "dns") {
    return hasTxt({ name, value });
  }

  const { bytes, contentType } = await fetchDocument(name, {
    allowRedirect: (target) =>
      target.protocol === "https:" &&
      !target.port &&
      [domain, `www.${domain}`].includes(target.hostname) &&
      (method === "tag" || (!target.search && target.pathname === new URL(name).pathname)),
    deadlineMs: 6000,
    maxBytes: method === "file" ? FILE_BYTES : PAGE_BYTES,
  });

  const text = new TextDecoder().decode(bytes);

  if (method === "file") {
    return text.trim() === value;
  }

  if (!contentType.includes("html")) {
    return false;
  }

  const html = parsePage(text).childNodes.find(
    (node) => "tagName" in node && node.tagName === "html",
  );

  if (!html || !("childNodes" in html)) {
    return false;
  }

  const head = html.childNodes.find((node) => "tagName" in node && node.tagName === "head");

  if (!head || !("childNodes" in head)) {
    return false;
  }

  return head.childNodes.some(
    (node) =>
      "tagName" in node &&
      node.tagName === "meta" &&
      node.attrs.some((attr) => attr.name === "name" && attr.value === "zoonk-verification") &&
      node.attrs.some((attr) => attr.name === "content" && attr.value === token),
  );
}
