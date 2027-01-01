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
        {shownToMe.map(({ by, id, isAnswered, title }) => (
          <PictureRow
            art={<PersonFace isNamed person={toFacePerson(by)} size="100cqw" />}
            done={isAnswered}
            key={id}
            open={{ href: getShownPath({ company, shownId: id }) }}
            title={title}
          >
            <span className="font-sans">
              {t({
                description:
                  "At the end of a row with the name of a practice: a colleague showed it to the reader. {name} is the colleague.",
                message: "{name} showed you",
                values: { name: getFirstName(by.name) },
              })}
            </span>
          </PictureRow>
        ))}
        {shownByMe.map(({ answer, id, to, words }) => (
          <PictureRow
            art={<PersonFace isNamed person={toFacePerson(to)} size="100cqw" />}
            key={id}
            open={{ href: getCompanyPath(company, `/practice/shown/${id}`) }}
            title={words.title}
          >
            <span className="font-sans">
              {answer
                ? t({
                    description:
                      "A row, and the title of what it opens. {name} is a person who answered.",
                    message: "{name} answered you",
                    values: { name: getFirstName(to.name) },
                  })
                : t({
                    description:
                      "At the end of a row with the name of a practice: the reader showed it to a colleague, who can read it now. {name} is that colleague.",
                    message: "{name} can read it",
                    values: { name: getFirstName(to.name) },
                  })}
            </span>
          </PictureRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}
