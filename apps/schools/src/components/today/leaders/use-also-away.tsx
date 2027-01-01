import { type WaitingThing } from "@/components/look/waiting-cards";
import { getAbsencePath, getAbsencesPath } from "@/lib/absence-paths";
import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";
import { FaceStack, PersonFace } from "@zoonk/learn/_components/person-face";
import { useExtracted } from "next-intl";

/** The children who aren't on the cover: the only one by name, and several as one card. */
export function useAlsoAway() {
  const t = useExtracted();

  return ({
    isMore,
    left,
    schoolId,
  }: {
    /** One of them is on the cover. */
    isMore: boolean;
    left: readonly WaitingAbsence[];
    schoolId: string;
  }): WaitingThing[] => {
    const [first, ...others] = left;

    if (!first) {
      return [];
    }

    if (others.length === 0) {
      return [
        {
          art: (
            <PersonFace isNamed person={{ id: first.personId, name: first.name }} size="88cqw" />
          ),
          key: "also-away",
          line: first.className,
          open: { href: getAbsencePath({ absenceId: first.absenceId, schoolId }) },
          title: t({
            description: "A child isn't at school and nobody said why.",
            message: "Where is {name}?",
            values: { name: first.firstName },
          }),
        },
      ];
    }

    return [
      {
        art: (
          <FaceStack
            isNamed
            people={left.map(({ name, personId }) => ({ id: personId, name }))}
            size="40cqw"
          />
        ),
        key: "also-away",
        open: { href: getAbsencesPath(schoolId) },
        title: isMore
          ? t({
              description:
                "Children who aren't at school, whom nobody explained yet, besides the one just named.",
              message: "{count, number} more away, and nobody knows why",
              values: { count: left.length },
            })
          : t({
              description: "Children who aren't at school, whom nobody explained yet.",
              message: "{count, number} away, and nobody knows why",
              values: { count: left.length },
            }),
      },
    ];
  };
}
