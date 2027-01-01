import { getProofPath } from "@/lib/shown-proof";
import { type listPastLists } from "@zoonk/core/teams/proof/list-past-lists";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";

/** As what they are: nobody said yet which of the company's trainings they count for, if any. */
export function LooseTrainings({
  company,
  loose,
}: { company: string } & Pick<z.output<typeof listPastLists.output>, "loose">) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    loose.length > 0 && (
      <PageSection>
        <PageSectionTitle>
          {t({
            description:
              "Over trainings people took before the company used Zoonk, or at another school, each by the name it was kept by.",
            message: "Taken somewhere else",
          })}
        </PageSectionTitle>
        <ListGroup>
          {loose.map(({ lastDoneOn, people, title }) => (
            <ListRowLink href={getProofPath(company, { looseTitle: title })} key={title}>
              <ListRowIcon>
                <UploadIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{title}</ListRowTitle>
                <ListRowDescription>
                  {t({
                    description:
                      "Under the name of a training people took before the company used Zoonk. {day} is the day of the latest one.",
                    message: "Last on {day}",
                    values: {
                      day: formatIsoDate({
                        isoDate: lastDoneOn,
                        locale,
                        role: "sentence",
                        today: lastDoneOn,
                        year: "always",
                      }),
                    },
                  })}
                </ListRowDescription>
              </ListRowContent>
              <ListRowTrailing>
                {t("{count, plural, one {# person} other {# people}}", { count: people })}
              </ListRowTrailing>
            </ListRowLink>
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}
