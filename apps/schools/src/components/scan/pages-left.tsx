"use client";

import { SchoolLink } from "@/components/app/school-link";
import { getTestPath } from "@/lib/school-paths";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { ScanQuestion } from "./scan-question";
import { type Pile } from "./use-pile";

const FACE = 48;

/** Whose test isn't whole, before anybody reads a result. A page at the bottom of a bag is found now, or never. */
export function PagesLeft({
  assignmentId,
  missing,
  onRead,
}: {
  assignmentId: string;
  missing: Pile["missing"];
  onRead: () => void;
}) {
  const t = useExtracted();

  const rows = missing.flatMap(({ name, pages, personId, sheet }) =>
    pages.map((page) => ({ key: `${sheet}:${page}`, name, page, personId })),
  );

  return (
    <ScanQuestion
      footer={
        <>
          <SchoolLink
            className={buttonVariants({ size: "xl", variant: "outline" })}
            href={getTestPath(assignmentId)}
          >
            {t({
              description: "[button] Goes on to a test's results with some pages never read.",
              message: "Go on without them",
            })}
          </SchoolLink>
          <EnterButton onClick={onRead}>
            {t({
              description: "[button] Goes back to the camera for the pages still to read.",
              message: "Read them",
            })}
          </EnterButton>
        </>
      }
      title={t("{count, plural, one {# page left to read} other {# pages left to read}}", {
        count: rows.length,
      })}
    >
      <ul className="divide-border/60 flex flex-col divide-y">
        {rows.map(({ key, name, page, personId }) => (
          <li className="flex min-h-18 items-center gap-3.5 font-medium" key={key}>
            <PersonFace isNamed person={{ id: personId, name: name.full }} size={FACE} />
            <span className="min-w-0 wrap-anywhere">{name.full}</span>
            <span className="text-muted-foreground ms-auto shrink-0 font-normal">
              {t({
                description: "Which page of a student's paper test, from 1.",
                message: "Page {page, number}",
                values: { page },
              })}
            </span>
          </li>
        ))}
      </ul>
    </ScanQuestion>
  );
}
