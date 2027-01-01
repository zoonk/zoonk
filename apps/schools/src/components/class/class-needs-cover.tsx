"use client";

import { getPathsPath } from "@/lib/learning-paths";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { type ClassPaths } from "@zoonk/core/schools/paths/get-paths";
import { CoverFaces } from "@zoonk/learn/_components/cover-faces";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import {
  Drawer,
  DrawerContent,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { OpenLineButton } from "../look/open-line";
import { SchoolCover } from "../look/school-cover";
import { useStudentNames } from "./student-names";

const MOST_NAMED = 3;
const MOST_FACES = 3;

type Needs = ClassPaths["needs"];

function NeedRow({
  classId,
  need: { name, personIds, skillId },
}: {
  classId: string;
  need: Needs[number];
}) {
  const t = useExtracted();

  return (
    <ListRowLink href={getPathsPath({ classId, skillId })} prefetch={false}>
      <ListRowContent>
        <ListRowTitle className="font-normal">{name}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing className="font-sans">
        {t("{count, plural, one {# student} other {# students}}", { count: personIds.length })}
      </ListRowTrailing>
    </ListRowLink>
  );
}

/** How many skills it is, and each of them a press away with how many need it. */
function NeedsLine({ classId, needs }: { classId: string; needs: Needs }) {
  const t = useExtracted();

  const words = t({
    description:
      "Under the names of some students of a class: how many skills they need help with.",
    message: "{count, plural, one {Need a hand with # skill} other {Need a hand with # skills}}",
    values: { count: needs.length },
  });

  return (
    <Drawer>
      <DrawerTrigger render={<OpenLineButton />}>{words}</DrawerTrigger>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description: "[heading] The skills some students of a class need help with.",
              message: "Need a hand",
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent>
          <ListGroup>
            {needs.map((need) => (
              <NeedRow classId={classId} key={need.skillId} need={need} />
            ))}
          </ListGroup>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

/** Who needs a hand and has no path yet, and the paths they'd be given. */
export function ClassNeedsCover({
  chip,
  needs,
  seen: { id: classId, students },
}: {
  chip?: React.ReactNode;
  needs: Needs;
  seen: Pick<SeenClass, "id" | "students">;
}) {
  const t = useExtracted();
  const nameStudents = useStudentNames();
  const ids = new Set(needs.flatMap(({ personIds }) => personIds));
  const who = students.filter(({ personId }) => ids.has(personId));

  return (
    <SchoolCover
      actions={
        <EnterLink href={getPathsPath({ classId })} prefetch={false} size="lg">
          {t({
            description:
              "[button] Opens the learning paths some students could be given, to look at first.",
            message: "See the paths",
          })}
        </EnterLink>
      }
      art={
        <CoverFaces
          people={who
            .slice(0, MOST_FACES)
            .map(({ name, personId }) => ({ id: personId, name: name.full }))}
        />
      }
      chip={chip}
      ground="needed"
      line={<NeedsLine classId={classId} needs={needs} />}
      title={nameStudents(who, MOST_NAMED)}
    />
  );
}
