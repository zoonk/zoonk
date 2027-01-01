import { toFacePerson } from "@/components/look/to-face-person";
import { getCompanyPath } from "@/lib/company-paths";
import { getShownPath } from "@/lib/lead-paths";
import { getMyShown, getShownToMe } from "@/lib/my-practice";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { getFirstName } from "@zoonk/utils/first-name";
import { getExtracted } from "next-intl/server";

/** What colleagues picked to show the reader, and what the reader showed, which can be taken back there. */
export async function ShownRows({ company }: { company: string }) {
  const [t, mine, toMe] = await Promise.all([
    getExtracted(),
    getMyShown(company),
    getShownToMe(company),
  ]);

  const shownToMe = toMe.status === "ready" ? toMe.data.shown : [];
  const shownByMe = mine.status === "ready" ? mine.data.shown : [];

  if (shownToMe.length + shownByMe.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description:
            "Title over practices one person showed another: what colleagues showed the reader, and what the reader showed.",
          message: "Shown",
        })}
      </PageSectionTitle>
      <ListGroup>
        {shownToMe.map(({ by, id, isAnswered }) => (
          <PictureRow
            art={<PersonFace isNamed person={toFacePerson(by)} size="100cqw" />}
            done={isAnswered}
            key={id}
            open={{ href: getShownPath({ company, shownId: id }) }}
            title={t({
              description: "A practice a colleague showed the reader. {name} is the colleague.",
              message: "{name} showed you one",
              values: { name: getFirstName(by.name) },
            })}
          />
        ))}
        {shownByMe.map(({ answer, id, to }) => (
          <PictureRow
            art={<PersonFace isNamed person={toFacePerson(to)} size="100cqw" />}
            key={id}
            open={{ href: getCompanyPath(company, `/practice/shown/${id}`) }}
            title={
              answer
                ? t({
                    description:
                      "A row, and the title of what it opens. {name} is a person who answered.",
                    message: "{name} answered you",
                    values: { name: getFirstName(to.name) },
                  })
                : t({
                    description:
                      "Title over the reader's own practices that a colleague can read now. {name} is that colleague.",
                    message: "{name} can read",
                    values: { name: getFirstName(to.name) },
                  })
            }
          />
        ))}
      </ListGroup>
    </PageSection>
  );
}
