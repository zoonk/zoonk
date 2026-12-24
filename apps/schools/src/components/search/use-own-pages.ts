import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { ChartColumnIcon, HeartHandshakeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useSchoolPlaces } from "../app/school-navigation";
import { type PageTask } from "./use-page-tasks";

/** The pages a student has. A child who needs somebody finds the way there by any word for it. */
export function useOwnPages({
  hasMarks,
  words,
}: {
  hasMarks: boolean;
  words: Words | null;
}): PageTask[] {
  const t = useExtracted();
  const places = useSchoolPlaces({ isStudent: true });

  return [
    ...places.map(({ href, icon, label }) => ({
      href,
      icon,
      id: href,
      isPlace: true,
      label,
      words: label,
    })),
    ...(hasMarks && words
      ? [
          {
            href: "/my-marks",
            icon: ChartColumnIcon,
            id: "my-marks",
            isPlace: true,
            label: words.myMarks,
            words: `${words.myMarks}, ${words.marks}, ${words.reportCard}, ${t({
              description:
                "[search-words] What a student types to find how they did. Not shown: list the words children really use in this language, with commas between them, and leave out small words such as “the”.",
              message: "grades, test results, scores, how did I do",
            })}`,
          },
        ]
      : []),
    {
      href: "/talk",
      icon: HeartHandshakeIcon,
      id: "talk",
      isPlace: true,
      label: t({
        description:
          "Where a student asks for a person at school to talk to, with no reason asked.",
        message: "Need to talk?",
      }),
      words: t({
        description:
          "[search-words] What a child types when something is wrong or they want an adult: hurt, scared, bullied, sad, or only help. Not shown: list the words children really use in this language, with commas between them, and leave out small words such as “the”.",
        message:
          "help, talk, someone, teacher, counselor, sad, scared, afraid, hurt, alone, bullied, bullying, hit me, mean, crying, problem, secret, die, unsafe",
      }),
    },
  ];
}
