import { type Classes } from "@/components/classes/to-class-groups";
import { type ListedPeople } from "@/components/people/listed-people";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import { getExtracted } from "next-intl/server";
import { ClassCircle } from "../look/class-circle";
import { Door, Doors } from "../look/doors";

const FACES = 3;
const FACE_SIZE = "54cqw";

function Faces({ people }: { people: ListedPeople["people"] }) {
  return <FaceStack isNamed people={people.slice(0, FACES)} size={FACE_SIZE} />;
}

/** Everybody a school has, behind four pictures of who they are. */
export async function SchoolDoors({
  classes,
  families,
  staff,
  students,
}: {
  classes: Classes | null;
  /** Null where the school keeps no families. */
  families: ListedPeople | null;
  staff: ListedPeople;
  students: ListedPeople;
}) {
  const t = await getExtracted();

  return (
    <Doors>
      {classes && classes.classes.length > 0 && (
        <Door
          art={
            <span className="flex w-full justify-center gap-[4cqw]">
              {classes.classes.slice(0, 2).map(({ id, name }) => (
                <ClassCircle
                  className="**:data-[slot=class-circle-face]:bg-background"
                  key={id}
                  isNamed
                  name={name}
                  size="50cqw"
                />
              ))}
            </span>
          }
          open={{ href: "/classes" }}
          title={t({ description: "The groups of students a school teaches.", message: "Classes" })}
        >
          {classes.classes.length}
        </Door>
      )}
      <Door
        art={<Faces people={students.people} />}
        open={{ href: "/people/students" }}
        title={t("Students")}
      >
        {students.counts.students}
      </Door>
      {families && (
        <Door
          art={<Faces people={families.people} />}
          open={{ href: "/people/families" }}
          title={t("Families")}
        >
          {families.counts.families}
        </Door>
      )}
      <Door
        art={<Faces people={staff.people} />}
        open={{ href: "/people/staff" }}
        title={t("Staff")}
      >
        {staff.counts.staff}
      </Door>
    </Doors>
  );
}
