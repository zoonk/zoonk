import { getMyPlace } from "@/lib/my-company";
import { getExtracted } from "next-intl/server";
import { Shelf } from "./course-shelf";
import { type Shelved } from "./courses-page";
import { FromZoonk } from "./from-zoonk";
import { readShelf } from "./read-shelf";

/** Before its first course, a company that opens this finds what Zoonk has. */
export async function Yours({
  params,
  ...shelved
}: Shelved & { params: Promise<{ company: string }> }) {
  const { company, tabs } = shelved;

  const [t, { role }, { items, today }] = await Promise.all([
    getExtracted(),
    getMyPlace({ params, place: "courses" }),
    readShelf({ company, params }),
  ]);

  if (items.length > 0) {
    return <Shelf company={company} items={items} tabs={tabs} today={today} />;
  }

  // Zoonk's are for whoever makes courses, and not for somebody who only leads people.
  return role === "learns" ? (
    <p className="text-muted-foreground">{t("No courses yet")}</p>
  ) : (
    <FromZoonk opensOn={null} params={params} {...shelved} />
  );
}
