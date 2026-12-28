import { getStudentFamily } from "@zoonk/core/schools/day/get-day";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";
import { Face } from "../class/face";
import { NobodyToWrite } from "../messages/nobody-to-write";
import { useRelationName } from "../people/role-name";

type Family = Extract<Awaited<ReturnType<typeof getStudentFamily>>, { status: "ready" }>["data"];

function Adults({ family, isReached }: { family: Family; isReached: boolean }) {
  const t = useExtracted();
  const toRelation = useRelationName();

  return (
    <PageSection>
      <PageSectionTitle>{t("Family")}</PageSectionTitle>
      {!isReached && <NobodyToWrite canAdd={false} />}
      <ListGroup>
        {family.map(({ id, mayPickUp, name, relation }) => (
          <ListRow key={id}>
            <ListRowLeading>
              <Face initials={name.initials} />
            </ListRowLeading>
            <ListRowContent className="py-2.5">
              <ListRowTitle>{name.full}</ListRowTitle>
              <ListRowDescription>
                {[toRelation(relation), mayPickUp && t("can pick up")].filter(Boolean).join(", ")}
              </ListRowDescription>
            </ListRowContent>
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** Who takes care of them, who may pick them up, and whether anybody gets what's written about them. */
export async function StudentFamily({
  isReached,
  personId,
}: {
  isReached: boolean;
  personId: string;
}) {
  const answer = await getStudentFamily({ personId });

  return (
    answer.status === "ready" &&
    (answer.data.length > 0 || !isReached) && <Adults family={answer.data} isReached={isReached} />
  );
}
