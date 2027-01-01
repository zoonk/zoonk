import { TOWN_AGREEMENT_PATH } from "@/lib/town-paths";
import { type TownStart } from "@zoonk/core/schools/town/town-start";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { getExtracted } from "next-intl/server";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";

/** What comes before a town adds a school: somebody signs for its records, and our team calls to check. */
export async function TownFirstStep({ confirmed }: Pick<TownStart, "confirmed">) {
  const t = await getExtracted();

  return (
    <CoverShelf>
      {confirmed === "checking" ? (
        <SchoolCover
          line={t({
            description: "Under “We’re calling your office to check”: what happens after.",
            message: "We’ll email you, and then you add your schools",
          })}
          picture={getKindPicture("call")}
          title={t({
            description: "Our team calls a town's office before it can add its schools.",
            message: "We’re calling your office to check",
          })}
        />
      ) : (
        <SchoolCover
          actions={
            <EnterLink href={TOWN_AGREEMENT_PATH} size="lg">
              {t({
                description: "[button] Opens the agreement somebody signs for a town.",
                message: "Sign",
              })}
            </EnterLink>
          }
          picture={getKindPicture("writing")}
          title={t("Sign for your town, then add your schools")}
        />
      )}
    </CoverShelf>
  );
}
