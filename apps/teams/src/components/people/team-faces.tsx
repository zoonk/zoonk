"use client";

import { toFacePerson } from "@/components/look/to-face-person";
import { getGroupPath, getPersonPath } from "@/lib/lead-paths";
import { FaceWall, FaceWallAdd, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { GroupPeople } from "./group-people";
import { listShortNames } from "./short-names";
import { type SeenGroup } from "./team-gets";

const FACE_SIZE = 72;
const FACES_A_PAGE = 48;

/** Whoever leads a team, then everybody else by name. A large team brings its next ones on a press. */
export function TeamFaces({
  company,
  group: { faces, id, name, people },
  runs,
}: {
  company: string;
  group: SeenGroup;
  runs: boolean;
}) {
  const t = useExtracted();
  const [isAdding, setIsAdding] = useState(false);
  const labels = listShortNames(faces);

  return (
    <div className="flex flex-col gap-4">
      <FaceWall size={FACE_SIZE}>
        {faces.map((person) => (
          <FaceWallPerson
            detail={
              person.leads && (
                <span className="font-sans text-xs">
                  {t({ description: "Title over whoever leads a team.", message: "Leads" })}
                </span>
              )
            }
            key={person.id}
            label={labels.get(person.id)}
            open={{ href: getPersonPath(company, person.id) }}
            person={toFacePerson(person)}
          />
        ))}
        {runs && <FaceWallAdd label={t("Add people")} onClick={() => setIsAdding(true)} />}
      </FaceWall>
      {people > faces.length && (
        <LearnLink
          className={buttonVariants({ className: "self-start", variant: "outline" })}
          href={`${getGroupPath(company, id)}?shown=${faces.length + FACES_A_PAGE}`}
          scroll={false}
        >
          {t({
            description: "A button under some of the people of a team: shows the next ones.",
            message: "Show more",
          })}
        </LearnLink>
      )}
      {isAdding && (
        <GroupPeople company={company} group={{ id, name }} onClose={() => setIsAdding(false)} />
      )}
    </div>
  );
}
