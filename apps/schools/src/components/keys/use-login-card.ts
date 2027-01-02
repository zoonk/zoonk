import { type seeClassKeys } from "@zoonk/core/schools/keys/class-keys";
import { showCode } from "@zoonk/core/schools/keys/key-code";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type CardToPrint } from "@zoonk/print/print-cards";
import { SCHOOLS_URL } from "@zoonk/utils/url";
import { useExtracted } from "next-intl";
import { type z } from "zod";

export type SeenClassKeys = z.output<typeof seeClassKeys.output>;

/** As somebody types it. */
const STUDENT_ADDRESS = `${new URL(SCHOOLS_URL).host}/student`;

type MadeCard = {
  code: string;
  enrollmentId: string;
  link: string;
  name: string;
  number: number | null;
};

/** A card without a camera at hand is typed, so it says what the login page asks for, in the order it asks. */
export function useLoginCard(students: SeenClassKeys["students"]) {
  const t = useExtracted();
  const locale = useAppLocale();

  return ({
    card: { code, enrollmentId, link, name, number },
    classCode,
  }: {
    card: MadeCard;
    classCode: string;
  }): CardToPrint => {
    const tapsPictures = students.some(
      (student) => student.enrollmentId === enrollmentId && student.way === "pictures",
    );

    return {
      address: STUDENT_ADDRESS,
      name,
      // After the `#`, so no server ever writes down what opens a child's account. In the language it's printed in,
      // whatever the phone that scans it speaks.
      scans: `${location.origin}/${locale}/card#${link}`,
      steps: [
        { label: t("Class code"), value: showCode(classCode) },
        ...(number === null ? [] : [{ label: t("Your number"), value: String(number) }]),
        ...(tapsPictures ? [] : [{ label: t("Card code"), value: showCode(code) }]),
      ],
    };
  };
}
