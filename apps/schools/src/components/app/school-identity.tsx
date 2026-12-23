import { PlaceIdentity } from "@zoonk/learn/shell/place-identity";
import { SiteLogo } from "@zoonk/ui/components/site-logo";
import { getExtracted } from "next-intl/server";

/** Who this place belongs to: ours, until the person is in a school. */
export async function SchoolIdentity() {
  const t = await getExtracted();

  return (
    <PlaceIdentity
      href="/today"
      mark={<SiteLogo className="size-7" />}
      name={t({
        description: "The product's name. Zoonk is the company's name and stays as it is.",
        message: "Zoonk for Schools",
      })}
    />
  );
}
