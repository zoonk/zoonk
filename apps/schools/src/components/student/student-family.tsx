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
import { getExtracted } from "next-intl/server";
import { Face } from "../class/face";
import { getRelationNames } from "./relation-names";

/** Who takes care of them, and who may pick them up. */
export async function StudentFamily({ personId }: { personId: string }) {
  const [t, names, answer] = await Promise.all([
    getExtracted(),
    getRelationNames(),
    getStudentFamily({ personId }),
  ]);

  if (answer.status !== "ready" || answer.data.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{t("Family")}</PageSectionTitle>
      <ListGroup>
        {answer.data.map(({ id, mayPickUp, name, relation }) => (
          <ListRow key={id}>
            <ListRowLeading>
              <Face initials={name.initials} />
            </ListRowLeading>
            <ListRowContent className="py-2.5">
              <ListRowTitle>{name.full}</ListRowTitle>
              <ListRowDescription>
                {[names[relation] ?? relation, mayPickUp && t("can pick up")]
                  .filter(Boolean)
                  .join(", ")}
              </ListRowDescription>
            </ListRowContent>
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}
