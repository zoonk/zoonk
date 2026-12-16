import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { type OfficeContentNode } from "officeparser";
import { openPdf } from "../sources/render-pdf-page";

export function findTableNodes(nodes: readonly OfficeContentNode[]): OfficeContentNode[] {
  return nodes.flatMap((node) =>
    node.type === "table" || node.type === "sheet" ? [node] : findTableNodes(node.children ?? []),
  );
}

const MAX_TAGGED_PDF_PAGES = 100;

type PdfDocument = Awaited<Awaited<ReturnType<typeof openPdf>>["promise"]>;
type PdfPage = Awaited<ReturnType<PdfDocument["getPage"]>>;
type TaggedNode = NonNullable<Awaited<ReturnType<PdfPage["getStructTree"]>>>;

function listTaggedRows(node: TaggedNode, role: string): TaggedNode[] {
  return node.children.flatMap((child) => {
    if (!("role" in child)) {
      return [];
    }

    return child.role === role ? [child] : listTaggedRows(child, role);
  });
}

export async function listTaggedTables(bytes: Uint8Array): Promise<number[][][]> {
  const loading = await openPdf(Uint8Array.from(bytes));

  try {
    const pdf = await loading.promise;
    const markInfo = await pdf.getMarkInfo();

    const marked = markInfo instanceof Map ? markInfo.get("Marked") === true : markInfo?.Marked;

    const suspects =
      markInfo instanceof Map ? markInfo.get("Suspects") === true : markInfo?.Suspects;

    if (!marked || suspects || pdf.numPages > MAX_TAGGED_PDF_PAGES) {
      return [];
    }

    return await Promise.all(
      Array.from({ length: pdf.numPages }, async (_, index) => {
        const page = await pdf.getPage(index + 1);
        const tags = await page.getStructTree();

        return tags
          ? listTaggedRows(tags, "Table").map((table) =>
              listTaggedRows(table, "TR").map((row) => listTaggedRows(row, "TH").length),
            )
          : [];
      }),
    );
  } finally {
    await loading.destroy();
  }
}

function matchesTaggedTable({
  headers,
  table,
}: {
  headers: number[];
  table: OfficeContentNode;
}): boolean {
  const rows = table.children ?? [];

  return (
    rows.length === headers.length &&
    rows.every((row, index) => {
      const count = (row.children ?? []).filter(
        (cell) => isJsonObject(cell.metadata) && cell.metadata.style === "header",
      ).length;

      return count === headers[index];
    })
  );
}

export function pickTaggedPdfTables(
  content: OfficeContentNode[],
  tagged: number[][][],
): OfficeContentNode[] {
  return content.flatMap((page) => {
    const metadata = isJsonObject(page.metadata) ? page.metadata : {};
    const index = typeof metadata.pageNumber === "number" ? metadata.pageNumber - 1 : -1;
    const tags = tagged[index];
    const tables = findTableNodes(page.children ?? []);

    return tags?.length === tables.length &&
      tables.every((table, position) =>
        matchesTaggedTable({ headers: tags[position] ?? [], table }),
      )
      ? tables
      : [];
  });
}
