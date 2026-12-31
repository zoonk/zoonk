import { type FamilyChild } from "@zoonk/core/schools/families/list-children";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { ThingHead } from "../look/thing-head";
import { TodayLine } from "./today-line";

/** Who a family's page is about, and whether they're at school. */
export function ChildHead({
  child: { fullName, id, name, today },
  timeZone,
}: {
  child: FamilyChild;
  timeZone: string;
}) {
  return (
    <ThingHead
      art={<PersonFace isNamed person={{ id, name: fullName }} size="100cqw" />}
      line={today.state !== "unknown" && <TodayLine timeZone={timeZone} today={today} />}
      title={name}
    />
  );
}
