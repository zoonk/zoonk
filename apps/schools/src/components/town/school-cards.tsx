"use client";

import { SCHOOLS_PATH, getTownSchoolPath } from "@/lib/town-paths";
import { type TownSchools as Town } from "@zoonk/core/schools/town/get-town";
import { PageSection, PageSectionDetail, PageSectionHeader } from "@zoonk/learn/_components/page";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SchoolCrest } from "../class/school-crest";

type TownSchool = Town["schools"][number];

/** A town of more has the rest one press away, on the page that finds one by name. */
const MOST = 12;

/** A school's mark in the place of a card's picture. */
export function CrestArt({ school }: { school: Pick<TownSchool, "color" | "crestUrl" | "name"> }) {
  return (
    <span className="block size-[80cqw]">
      <SchoolCrest className="size-full text-2xl" school={school} />
    </span>
  );
}

/** How many are here, as a line that fills. Empty while no class of the school said. */
function HereLine({ here }: { here: TownSchool["here"] }) {
  const t = useExtracted();

  return (
    <>
      <Meter as="span" className="w-16">
        <MeterFill
          as="span"
          className="bg-success"
          share={here && here.of > 0 ? here.here / here.of : 0}
        />
      </Meter>
      <span className="sr-only">
        {here
          ? t({
              description: "How many students are at school today, of how many were expected.",
              message: "{here, number} of {of, number} here",
              values: here,
            })
          : t({
              description: "Classes whose attendance nobody took yet.",
              message: "No attendance yet",
            })}
      </span>
    </>
  );
}

/** A town's schools under its day, each opening its own page. The heading opens all of them, even before the first joins. */
export function SchoolCards({ schools }: { schools: readonly TownSchool[] }) {
  const t = useExtracted();
  const said = schools.flatMap(({ here }) => here ?? []);

  return (
    <PageSection>
      <PageSectionHeader>
        <h2 className="text-base font-semibold">
          <LearnLink
            className="hit-area focus-visible:ring-ring/50 relative flex items-center gap-1 rounded-md outline-none hover:underline focus-visible:ring-[3px]"
            href={SCHOOLS_PATH}
          >
            {t("Schools")}
            <ChevronRightIcon
              aria-hidden="true"
              className="text-muted-foreground size-4 rtl:rotate-180"
            />
          </LearnLink>
        </h2>
        {said.length > 0 && (
          <PageSectionDetail>
            {t({
              description: "How many students are at school today, of how many were expected.",
              message: "{here, number} of {of, number} here",
              values: {
                here: said.reduce((sum, { here }) => sum + here, 0),
                of: said.reduce((sum, { of }) => sum + of, 0),
              },
            })}
          </PageSectionDetail>
        )}
      </PageSectionHeader>
      {schools.length > 0 && (
        <PictureCards>
          {schools.slice(0, MOST).map((school) => (
            <PictureCard
              art={<CrestArt school={school} />}
              key={school.id}
              open={{ href: getTownSchoolPath(school.id) }}
              title={school.name}
            >
              <HereLine here={school.here} />
            </PictureCard>
          ))}
        </PictureCards>
      )}
    </PageSection>
  );
}
