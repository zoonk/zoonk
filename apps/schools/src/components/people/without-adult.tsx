import { getFamiliesLeft } from "@zoonk/core/schools/roles/get-access";
import { type MySchool, type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import { ListGroup, ListRowIconLink } from "@zoonk/learn/_components/list-group";
import { ContactRoundIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/** Students the school has nobody at home for, for whoever adds a parent. It's what their teachers ask the office. */
export async function WithoutAdult({ areas, school }: { areas: SchoolAreas; school: MySchool }) {
  if (areas.contacts !== "change" || !school.keepsRecords || !school.hasFamilies) {
    return null;
  }

  const [t, left] = await Promise.all([getExtracted(), getFamiliesLeft({ schoolId: school.id })]);
  const classes = left.status === "ready" ? left.data : [];
  const first = classes.find(({ withoutAdult }) => withoutAdult > 0);
  const count = classes.reduce((sum, { withoutAdult }) => sum + withoutAdult, 0);

  return (
    first && (
      <ListGroup>
        <ListRowIconLink
          href={`/people/invite?class=${first.id}`}
          icon={<ContactRoundIcon />}
          title={t(
            "{count, plural, one {# student has no adult yet} other {# students have no adult yet}}",
            { count },
          )}
        />
      </ListGroup>
    )
  );
}
