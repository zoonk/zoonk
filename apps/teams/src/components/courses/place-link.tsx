import { getDocumentPath } from "@/lib/training-paths";
import { type listPoints } from "@zoonk/core/teams/trainings/list-points";
import { LearnLink } from "@zoonk/learn/learn-link";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type z } from "zod";

export type Point = z.output<typeof listPoints.output>["points"][number];

/** Which page of which document says it. */
export function usePlace(): (point: Pick<Point, "document" | "page">) => string | null {
  const t = useExtracted();

  return ({ document, page }) => {
    if (page === null) {
      return document;
    }

    return document
      ? t({
          description: "Where a document says something, such as “Refund policy, page 4”.",
          message: "{document}, page {page}",
          values: { document, page: String(page) },
        })
      : t("page {page}", { page: String(page) });
  };
}

/** Where a document says it, which opens that page with the words marked. */
export function PlaceLink({
  children,
  className,
  company,
  point,
}: {
  children: React.ReactNode;
  className?: string;
  company: string;
  point: Point;
}) {
  const toPlace = usePlace();
  const { documentId, id } = point;

  return documentId ? (
    <LearnLink
      aria-label={toPlace(point) ?? undefined}
      className={cn(
        "hover:text-foreground hit-area relative w-fit underline decoration-1 underline-offset-4",
        className,
      )}
      href={getDocumentPath({ company, documentId, pointId: id })}
    >
      {children}
    </LearnLink>
  ) : (
    <span className={className}>{children}</span>
  );
}
