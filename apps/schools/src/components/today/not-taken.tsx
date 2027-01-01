"use client";

import { getRollPath } from "@/lib/school-paths";
import { type SchoolDay } from "@zoonk/core/schools/today/see-school-day";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { useExtracted } from "next-intl";
import { ClassCircle } from "../look/class-circle";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { useNow } from "./use-now";

/** Each class nobody took attendance in yet, to take it. Whose it is stays off the page: nobody is behind here. */
export function NotTaken({ day: { asOf, classes, day, today } }: { day: SchoolDay }) {
  const t = useExtracted();
  const now = useNow(asOf);

  const late = (day === today ? classes : []).flatMap(({ id, name, untaken }) => {
    const first = untaken.find(({ lateAt }) => Date.parse(lateAt) <= now);
    return first ? [{ classId: id, className: name, slot: first.slot }] : [];
  });

  if (late.length === 0) {
    return (
      <CoverShelf>
        <SchoolCover
          picture={getKindPicture("nothing")}
          title={t({
            description: "Every class that has begun took attendance.",
            message: "Every class took attendance",
          })}
        />
      </CoverShelf>
    );
  }

  return (
    <PictureCards>
      {late.map(({ classId, className, slot }) => (
        <PictureCard
          art={<ClassCircle isNamed name={className} size="88cqw" state="untaken" />}
          key={classId}
          open={{ href: getRollPath({ classId, day: today, slot }) }}
          title={className}
        />
      ))}
    </PictureCards>
  );
}
