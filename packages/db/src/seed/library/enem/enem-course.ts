import { t } from "../../_utils/localize";
import { enemCovers } from "../covers/enem-covers";
import { type SeedCourse } from "../types";
import { enemAreaItems } from "./enem-area-items";
import { enemChallengeItems } from "./enem-challenge-items";
import { enemAreaChapters, enemMathChapters } from "./enem-chapters";
import { enemDayOneItems } from "./enem-day-one-items";
import { enemExamSkills } from "./enem-exam-skills";
import { enemMathItems } from "./enem-math-items";
import { enemPlacementLanguageItems } from "./enem-placement-language-items";
import { enemPlacementScienceItems } from "./enem-placement-science-items";
import { enemAreaSkills, enemMathSkills } from "./enem-skills";

/**
 * What ENEM's plans are taught from, in one course where the app writes one per subject. It keeps
 * the key its rows' ids are made of; ENEM's own page is `writeEnemPage`.
 */
export const enemCourse: SeedCourse = {
  category: "science",
  chapters: [...enemMathChapters, ...enemAreaChapters],
  covers: enemCovers,
  description: t(
    "Math, sciences, humanities and languages as high school teaches them, topic by topic.",
    "Matemática, ciências, humanas e linguagens como o ensino médio ensina, assunto por assunto.",
  ),
  format: "core",
  goalKind: "exam",
  items: [
    ...enemMathItems,
    ...enemAreaItems,
    ...enemChallengeItems,
    ...enemDayOneItems,
    ...enemPlacementScienceItems,
    ...enemPlacementLanguageItems,
  ],
  key: "enem",
  languages: ["en", "pt"],
  skills: [...enemMathSkills, ...enemAreaSkills, ...enemExamSkills],
  slug: t("high-school-subjects", "materias-do-ensino-medio-pt"),
  title: t("High school subjects", "Matérias do ensino médio"),
};
