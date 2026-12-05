import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { tool } from "ai";
import { z } from "zod";

const MAX_PAGE_READS = 4;

export type PageReading =
  | { kind: "page"; cut: boolean; text: string; url: string }
  | { kind: "file"; contentType: string; url: string };

export type ReadPage = (url: string) => Promise<PageReading>;

type ReadPageResult = PageReading | { kind: "unavailable"; reason: "error" | "limit"; url: string };

const DESCRIPTION = `Reads a page as text with the address of every link on it, which search results leave out. Use it on an official page that offers the documents you need as links or download buttons (a page of each paper's files, a notice's page with its annexes): the address in the link is the document to return. At most ${MAX_PAGE_READS} pages. A \`file\` result means the address is a document itself.`;

export function createReadPageTool(readPage: ReadPage) {
  let reads = 0;

  return tool({
    description: DESCRIPTION,
    execute: async ({ url }): Promise<ReadPageResult> => {
      reads += 1;

      if (reads > MAX_PAGE_READS) {
        return { kind: "unavailable", reason: "limit", url };
      }

      const { data, error } = await safeAsync(() => readPage(url));

      return error ? { kind: "unavailable", reason: "error", url } : data;
    },
    inputSchema: z.object({ url: z.string().describe("The page's address, from a search result") }),
  });
}
