import { type BrandDocument } from "@zoonk/db";
import { countSources } from "../../../brands/documents/_utils/count-sources";
import { sourceStructureSchema } from "../../../library/sources/source-contract";

export const WITH_SIZE = {
  extras: { pageCount: countSources },
  with: {
    sources: {
      columns: {},
      limit: 1,
      orderBy: { sourceId: "asc" },
      with: { source: { columns: { structure: true } } },
    },
  },
} as const;

type Sized = Pick<BrandDocument, "origin"> & {
  pageCount: number;
  sources: { source: { structure: unknown } }[];
};

/** Of a file, or how many were read of an address. Null while there are none. */
export function countPages({ origin, pageCount, sources }: Sized): number | null {
  const file = origin === "upload" ? sources[0]?.source : null;
  return sourceStructureSchema.safeParse(file?.structure).data?.pages ?? (pageCount || null);
}
