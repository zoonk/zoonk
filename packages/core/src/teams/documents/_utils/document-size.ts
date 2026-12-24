import { type BrandDocument } from "@zoonk/db";
import { sourceStructureSchema } from "../../../library/sources/source-contract";

/** What a query on a document brings, for `countPages`. */
export const WITH_SIZE = {
  _count: { select: { sources: true } },
  sources: { select: { source: { select: { structure: true } } }, take: 1 },
} as const;

type Sized = Pick<BrandDocument, "origin"> & {
  _count: { sources: number };
  sources: { source: { structure: unknown } }[];
};

/** Of a file, or how many were read of an address. Null while there are none. */
export function countPages({ _count, origin, sources }: Sized): number | null {
  const file = origin === "upload" ? sources[0]?.source : null;
  return sourceStructureSchema.safeParse(file?.structure).data?.pages ?? (_count.sources || null);
}
