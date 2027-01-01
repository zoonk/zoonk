import { ServerResponse } from "node:http";

const REWRITTEN_QUERY_HEADER = "x-nextjs-rewritten-query";

/**
 * `next start` tells the browser that an address behind a rewrite, as every `/c/…` is, has no query, so another search
 * or filter would count as the page already open: https://github.com/vercel/next.js/issues/101082. Without the header,
 * the browser reads the query from the address, as it does behind Vercel's routing, which never sends it empty.
 */
export function keepRewrittenQueries(): void {
  // oxlint-disable-next-line typescript/unbound-method -- It's called on the response it was called on.
  const { setHeader: write } = ServerResponse.prototype;

  ServerResponse.prototype.setHeader = function setHeader(name, value) {
    return name === REWRITTEN_QUERY_HEADER && value === "" ? this : write.call(this, name, value);
  };
}
