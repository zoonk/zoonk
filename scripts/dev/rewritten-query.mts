import { type OutgoingHttpHeader, OutgoingMessage, ServerResponse } from "node:http";

/**
 * For a page `next.config.ts` rewrote, Next.js's own server tells the browser it was drawn without a
 * query, so every `?at=…` of it opens the first one fetched. Vercel sends no such header
 * (https://github.com/vercel/next.js/pull/102665).
 */
Object.assign(ServerResponse.prototype, {
  setHeader(this: ServerResponse, name: string, value: OutgoingHttpHeader) {
    return name === "x-nextjs-rewritten-query" && value === ""
      ? this
      : OutgoingMessage.prototype.setHeader.call(this, name, value);
  },
});
