import { getCompanyPath } from "@/lib/company-paths";
import { DOCUMENTS_PATH } from "@/lib/training-paths";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { useExtracted } from "next-intl";
import { HomeNeed } from "./home-need";
import { PracticeArt } from "./practice-art";

/** One of our own practices, whose customer is angry from the first line. */
const ANGRY = { age: 61, gender: "woman", name: "Diane", readyId: "sofa-arrived-torn" } as const;

/** Before a company gave anybody anything: the question, and four things to press instead of typing. */
export function FirstVisit({
  company,
  lawsTitle,
  need,
}: {
  company: string;
  lawsTitle: string;
  need: string | null;
}) {
  const t = useExtracted();

  return (
    <HomeNeed company={company} need={need ?? undefined} size="large">
      <PictureCards fill>
        <PictureCard
          art={<PracticeArt size="100cqw" who={ANGRY} />}
          ground="conversation"
          open={{ href: getCompanyPath(company, "/practice") }}
          title={t({
            description:
              "A picture to press on a company's first visit: a conversation to practice before a real one.",
            message: "Practice with an angry customer",
          })}
        />
        <PictureCard
          open={{ href: getCompanyPath(company, "/required/laws") }}
          picture={getSticker("balance scale")}
          title={lawsTitle}
        />
        <PictureCard
          open={{ href: getCompanyPath(company, "/courses/library") }}
          picture={getSticker("bar chart")}
          title={t({
            description: "A picture to press on a company's first visit: courses that are ready.",
            message: "Better at Excel",
          })}
        />
        <PictureCard
          open={{ href: getCompanyPath(company, DOCUMENTS_PATH) }}
          picture={getSticker("contract")}
          title={t({
            description:
              "A picture to press on a company's first visit: a course made from a document they have.",
            message: "A course from a file of yours",
          })}
        />
      </PictureCards>
    </HomeNeed>
  );
}
