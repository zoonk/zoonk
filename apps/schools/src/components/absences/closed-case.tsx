import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getExtracted } from "next-intl/server";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";

/** Somebody else settled it meanwhile, which is good news for whoever opens an old link. */
export async function ClosedCase() {
  const t = await getExtracted();
  const today = t("Today");

  const title = t({
    description: "A page about a child who was away, after somebody else found out why.",
    message: "Somebody already closed this one",
  });

  return (
    <PlaceChildPage
      back={{ href: "/today", label: today }}
      header={
        <h1 className="sr-only">
          {t({ description: "Children who are away without a reason.", message: "Away" })}
        </h1>
      }
      measure="column"
    >
      <CoverShelf>
        <SchoolCover
          actions={
            <EnterLink href="/today" size="lg">
              {today}
            </EnterLink>
          }
          picture={getKindPicture("nothing")}
          title={title}
        />
      </CoverShelf>
    </PlaceChildPage>
  );
}
