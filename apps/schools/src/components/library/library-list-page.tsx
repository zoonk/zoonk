import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useExtracted } from "next-intl";
import { Suspense } from "react";
import { SchoolOnly } from "../app/school-only";

type Guard = React.ComponentProps<typeof SchoolOnly>;

/** A list the library opens, with its frame there until what's on it is read. */
export function LibraryListPage({
  can,
  children,
  fallback,
  next,
  title,
}: Pick<Guard, "can" | "children" | "next"> & { fallback: React.ReactNode; title: string }) {
  const t = useExtracted();

  return (
    <PlaceChildPage
      back={{
        href: "/library",
        label: t({ description: "A school's official topics.", message: "Library" }),
      }}
      title={title}
    >
      <Suspense fallback={fallback}>
        <SchoolOnly can={can} next={next}>
          {children}
        </SchoolOnly>
      </Suspense>
    </PlaceChildPage>
  );
}
