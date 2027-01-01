import { type ListedPeople } from "@/components/people/listed-people";
import { getExtracted } from "next-intl/server";
import { ClassCircle } from "../look/class-circle";
import { Door, Doors } from "../look/doors";
import { PeopleStack } from "../look/student-stack";
import { type Classes } from "./class-row";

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
            <span className="flex w-full justify-center gap-[6cqw]">
              {classes.classes.slice(0, 2).map(({ id, name }) => (
                <ClassCircle
                  className="**:data-[slot=class-circle-face]:bg-background"
                  key={id}
                  isNamed
                  name={name}
                  size="72cqw"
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
        art={<PeopleStack people={students.people} />}
        open={{ href: "/people/students" }}
        title={t("Students")}
      >
        {students.counts.students}
      </Door>
      {families && (
        <Door
          art={<PeopleStack people={families.people} />}
          open={{ href: "/people/families" }}
          title={t("Families")}
        >
          {families.counts.families}
        </Door>
      )}
      <Door
        art={<PeopleStack people={staff.people} />}
        open={{ href: "/people/staff" }}
        title={t("Staff")}
      >
        {staff.counts.staff}
      </Door>
    </Doors>
  );
}
