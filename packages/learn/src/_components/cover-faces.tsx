import { coverSize } from "./cover-size";
import { type FacePerson, FaceStack } from "./person-face";

/** In rem: what one, two or three of them leave room for in a cover's art. */
const SIZES = [
  { phone: 6.5, wide: 9.25 },
  { phone: 6, wide: 5.75 },
  { phone: 5, wide: 4.25 },
] as const;

/** A low screen shrinks a cover's art, and its faces with it. */
const LOW_SCREEN = "15dvh";

/** Whom a cover is about, up to three of them; its title says their names. */
export function CoverFaces({ people }: { people: readonly FacePerson[] }) {
  const most = SIZES.length;
  const { phone, wide } = SIZES[Math.min(people.length, most) - 1] ?? SIZES[0];
  const size = `min(${coverSize({ phone, wide })}, ${LOW_SCREEN} + var(--cover-room, 0rem) * ${wide - phone})`;

  return <FaceStack isNamed most={most} people={people} size={size} />;
}
