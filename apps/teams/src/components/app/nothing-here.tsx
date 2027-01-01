import { MY_COMPANY_PATH } from "@/lib/company-paths";
import {
  Cover,
  CoverActions,
  CoverArt,
  CoverBody,
  CoverShelf,
  CoverTitle,
} from "@zoonk/learn/_components/cover";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

/** A page that isn't there, as every way in that leads nowhere: one cover, with the way back. */
export function NothingHere({ title }: { title: string }) {
  const t = useExtracted();

  return (
    <CoverShelf className="lg:pt-3">
      <Cover>
        <CoverArt
          subject={{ ground: "neutral", kind: "sticker", picture: getSticker("compass rose") }}
        />
        <CoverBody>
          <CoverTitle as="h1">{title}</CoverTitle>
          <CoverActions>
            <LearnLink
              className={buttonVariants({ size: "lg" })}
              href={MY_COMPANY_PATH}
              prefetch={false}
            >
              {t({
                description: "Leads to the first page of somebody's own company, Home.",
                message: "Back to Home",
              })}
            </LearnLink>
          </CoverActions>
        </CoverBody>
      </Cover>
    </CoverShelf>
  );
}
