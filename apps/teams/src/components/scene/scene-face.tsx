import { PersonFace } from "@zoonk/learn/_components/person-face";
import { type ComponentProps } from "react";
import { FaceDrawing } from "../look/face/face-drawing";
import { type SceneFace } from "./finch-team";

/** Somebody of the made-up team, in `cqw` of what they're on. Decoration, so a screen reader skips them. */
export function TeamFace({
  person: { look, name },
  ...face
}: Pick<ComponentProps<typeof PersonFace>, "size" | "state"> & { person: SceneFace }) {
  return (
    <PersonFace isNamed person={{ id: name, name }} {...face}>
      <FaceDrawing look={look} />
    </PersonFace>
  );
}
