"use client";

import { DocumentPage } from "@/components/look/document-page";
import { SettleCard } from "@/components/look/settle-card";
import { getRequiredPath } from "@/lib/required-paths";
import { getProofPath } from "@/lib/shown-proof";
import { type listPastLists } from "@zoonk/core/teams/proof/list-past-lists";
import { CourseCover, CourseShelf } from "@zoonk/learn/_components/course-cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { useExtracted } from "next-intl";
import { type z } from "zod";

type Lists = z.output<typeof listPastLists.output>;
type OfCompany = { company: string; lists: Lists };

function usePasted(): string {
  const t = useExtracted();

  return t({
    description: "A list of past training somebody pasted, with no file name.",
    message: "Pasted list",
  });
}

/** One at a time, before anything else: its people aren't in the company, so nobody has its records yet. */
export function WaitingList({ company, lists: { waiting } }: OfCompany) {
  const t = useExtracted();
  const pasted = usePasted();
  const [next] = waiting;

  return (
    next && (
      <SettleCard
        line={
          waiting.length > 1 &&
          t({
            description:
              "Under one list of old training records that waits for its people: how many other lists do too.",
            message: "{count, plural, one {# more list waits} other {# more lists wait}}",
            values: { count: waiting.length - 1 },
          })
        }
        picture={<DocumentPage />}
        title={t({
          description:
            "A list of old training records is kept until the people on it are at the company. {list} is its file, such as training-2025.csv.",
          message:
            "{count, plural, one {# person on “{list}” isn’t here yet} other {# people on “{list}” aren’t here yet}}",
          values: { count: next.people, list: next.fileName ?? pasted },
        })}
      >
        <EnterLink data-slot="button" href={getRequiredPath(company, `/past/${next.id}`)} size="lg">
          {t({
            description:
              "[button] A button. Opens a list of old training records, to say who the people on it are or add them.",
            message: "See who",
          })}
        </EnterLink>
      </SettleCard>
    )
  );
}

/** What came of it: each training by its own name, then the lists, which can be opened to be taken back. */
export function PastShelf({ company, lists: { added, loose } }: OfCompany) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();
  const pasted = usePasted();

  return (
    added.length + loose.length > 0 && (
      <PageSection className="gap-4">
        <PageSectionTitle className="text-base">
          {t({
            description: "Over the lists of past training a company added in the last 30 days.",
            message: "Added",
          })}
        </PageSectionTitle>
        <CourseShelf size="medium">
          {loose.map(({ people, title }) => (
            <CourseCover
              key={title}
              open={{ href: getProofPath(company, { looseTitle: title }) }}
              picture={getSticker("certificate")}
              title={title}
            >
              {t("{count, plural, one {# person} other {# people}}", { count: people })}
            </CourseCover>
          ))}
          {added.map(({ addedAt, fileName, id, records }) => (
            <CourseCover
              art={<DocumentPage className="aspect-3/4 h-[78%] w-auto" />}
              key={id}
              open={{ href: getRequiredPath(company, `/past/${id}`) }}
              picture={null}
              title={fileName ?? pasted}
            >
              <span>
                {t("{count, plural, one {# record} other {# records}}", { count: records })}
              </span>
              <span className="font-mono">{formatDate(addedAt)}</span>
            </CourseCover>
          ))}
        </CourseShelf>
      </PageSection>
    )
  );
}
