import { getSchoolSubject } from "@/lib/school-subject";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { readName } from "@zoonk/core/schools/places/read-name";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";

/** Who teaches what in a class, for everybody who opens it and doesn't keep it. */
export function ClassSubjects({ languages, taught }: Pick<SeenClass, "languages" | "taught">) {
  const t = useExtracted();
  const language = useAppLocale();

  return (
    <PageSection>
      <PageSectionTitle>{t("Subjects")}</PageSectionTitle>
      <ListGroup>
        {taught.map(({ id, key, name, teachers }) => (
          <ListRow key={id}>
            <ListRowLeading>
              <SubjectGlyph subject={getSchoolSubject(key)} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{readName({ language, languages, name })}</ListRowTitle>
              <ListRowDescription>
                {teachers ??
                  t({ description: "A subject that has no teacher.", message: "Nobody yet" })}
              </ListRowDescription>
            </ListRowContent>
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}
