"use client";

import { PersonFace } from "@zoonk/learn/_components/person-face";
import { LearnLink } from "@zoonk/learn/learn-link";
import { ArrowUpIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const FACE = 48;

/** Faces in rows, each as wide as a first name needs. */
export function WriterFaces({ children }: React.PropsWithChildren) {
  return <ul className="-mx-1.5 flex flex-wrap gap-y-2">{children}</ul>;
}

/** One student by how they write, with a mark on whoever went further since the last time. */
export function WriterFace({
  href,
  isUp,
  name: { full, short },
  personId,
}: {
  href: string;
  isUp: boolean;
  name: { full: string; short: string };
  personId: string;
}) {
  const t = useExtracted();

  return (
    <li>
      <LearnLink
        className="focus-visible:ring-ring/50 press flex w-16 flex-col items-center gap-1 rounded-xl px-1 py-1 outline-none focus-visible:ring-[3px]"
        href={href}
      >
        <span className="relative">
          <PersonFace isNamed person={{ id: personId, name: full }} size={FACE} />
          {isUp && (
            <span className="bg-success ring-background absolute -inset-e-1 -top-1 grid size-5 place-items-center rounded-full ring-2 forced-color-adjust-none">
              <ArrowUpIcon aria-hidden="true" className="text-background size-3" strokeWidth={3} />
            </span>
          )}
        </span>
        <span
          aria-hidden="true"
          className="line-clamp-2 w-full text-center text-xs leading-4 wrap-anywhere"
        >
          {short}
        </span>
        <span className="sr-only">
          {isUp
            ? t({
                description: "A student whose writing went further since the last time.",
                message: "{name}, moved up",
                values: { name: full },
              })
            : full}
        </span>
      </LearnLink>
    </li>
  );
}
