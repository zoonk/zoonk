import { namesMatch } from "../_utils/name-match";
import { type MockCandidate } from "./mock-plan";

export type SubjectShare = {
  even?: boolean;
  group?: string | null;
  name: string;
  partOf?: string | null;
  questions: number | null;
};

type CountedShare = Omit<SubjectShare, "questions"> & { questions: number };

export function isSubjectArea({ candidate, name }: { candidate: MockCandidate; name: string }) {
  return candidate.area !== null && namesMatch(candidate.area, name);
}

function countSkills({
  candidates,
  name,
}: {
  candidates: readonly MockCandidate[];
  name: string;
}): number {
  const own = candidates.filter((candidate) => isSubjectArea({ candidate, name }));
  return new Set(own.map((candidate) => candidate.skillId)).size;
}

export function splitPartShares({
  candidates,
  shares,
}: {
  candidates: readonly MockCandidate[];
  shares: readonly SubjectShare[];
}): CountedShare[] {
  const nested = shares.filter(
    (share, index) =>
      share.questions === null &&
      Boolean(share.partOf) &&
      shares.findIndex((other) => other.questions === null && other.name === share.name) === index,
  );

  const parts = nested.flatMap((share): CountedShare[] => {
    if (!share.partOf) {
      return [];
    }

    const own = shares.filter((other) => other.name === share.name);
    const named = own.flatMap((other) => (other.group ? [other.group] : []));

    const counted = new Set(
      own.flatMap((other) => (other.questions !== null && other.group ? [other.group] : [])),
    );

    const wholes = shares.filter(
      (other) =>
        other.name === share.partOf &&
        (named.length === 0 || named.includes(other.group ?? "")) &&
        !counted.has(other.group ?? ""),
    );

    if (wholes.length === 0) {
      return [{ ...share, questions: 0 }];
    }

    const skills = countSkills({ candidates, name: share.name });
    const theirs = countSkills({ candidates, name: share.partOf });
    const fraction = skills + theirs > 0 ? skills / (skills + theirs) : 0;

    return wholes.map(({ group, questions }) => ({
      ...share,
      group,
      questions: (questions ?? 0) * fraction,
    }));
  });

  return shares.flatMap((share): CountedShare[] => {
    if (share.questions === null) {
      return nested.includes(share) ? parts.filter((part) => part.name === share.name) : [];
    }

    const carved = parts
      .filter((part) => part.partOf === share.name && part.group === share.group)
      .reduce((sum, part) => sum + part.questions, 0);

    return [{ ...share, questions: share.questions - carved }];
  });
}
