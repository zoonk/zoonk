import { type PersonFace } from "@zoonk/learn/_components/person-face";
import { type Placed } from "@zoonk/ui/components/poster";
import { type ComponentProps } from "react";
import { type SceneFace } from "./finch-team";
import { Lying } from "./lying";
import { TeamFace } from "./scene-face";

/** One person, as large as the poster wants them. */
export function FacePiece({
  person,
  state,
  ...placed
}: Placed & Pick<ComponentProps<typeof PersonFace>, "state"> & { person: SceneFace }) {
  return (
    <Lying className="teams-face" {...placed}>
      <TeamFace person={person} size="100cqw" state={state} />
    </Lying>
  );
}

const MOST_ACROSS = 4;

/** A few people side by side: who something is for. */
export function FacesPiece({ people, ...placed }: Placed & { people: readonly SceneFace[] }) {
  return (
    <Lying className="teams-faces" {...placed}>
      {people.map((person) => (
        <TeamFace key={person.name} person={person} size={`${80 / MOST_ACROSS}cqw`} />
      ))}
    </Lying>
  );
}
