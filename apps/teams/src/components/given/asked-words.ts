import { type WorkNeed } from "@zoonk/core/teams/work/work-facts";
import {
  Building2Icon,
  ClockIcon,
  FileSignatureIcon,
  type LucideIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";

/** What a course may still wait for once its lessons and its conversation are done, in the order somebody meets it. */
export const ASKED = [
  "companyWords",
  "time",
  "signature",
  "inPerson",
  "signedSheet",
] as const satisfies readonly WorkNeed[];

export function useAsked(): Record<(typeof ASKED)[number], { icon: LucideIcon; title: string }> {
  const t = useExtracted();

  return {
    companyWords: {
      icon: Building2Icon,
      title: t({
        description:
          "Over what a company wrote for its people about a course, such as who to tell and where the exits are.",
        message: "From your company",
      }),
    },
    inPerson: {
      icon: UsersIcon,
      title: t({
        description: "Part of a course at work: somebody has to teach it in person.",
        message: "A part taught in person",
      }),
    },
    signature: {
      icon: FileSignatureIcon,
      title: t({
        description: "Part of a course at work: reading a policy and signing it.",
        message: "Read and sign the policy",
      }),
    },
    signedSheet: {
      icon: FileSignatureIcon,
      title: t({
        description: "Part of a course at work: a paper signed by hand.",
        message: "Sign the sheet on paper",
      }),
    },
    time: {
      icon: ClockIcon,
      title: t({
        description:
          "Part of a course at work: the law asks for more minutes than somebody spent in its lessons.",
        message: "A few more minutes in the lessons",
      }),
    },
  };
}
