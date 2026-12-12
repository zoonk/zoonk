import { loadSkillDataTables } from "@zoonk/core/library/data-tables/load-data-tables";
import { storePicturedItems, storePlainItems } from "@zoonk/core/library/items/create-items";
import { drawPicture } from "../../images/library-image";

export async function loadSkillDataTablesStep(ids: string[]) {
  "use step";
  return loadSkillDataTables(ids);
}

async function storePlainItemsStep(input: Parameters<typeof storePlainItems>[0]) {
  "use step";
  const { created, plan, requests } = await storePlainItems(input);
  return { count: created.length, plan, requests };
}

async function storePicturedItemsStep(input: Parameters<typeof storePicturedItems>[0]) {
  "use step";
  const { created, unchecked } = await storePicturedItems(input);
  return { count: created.length, unchecked };
}

export async function saveItems(input: Parameters<typeof storePlainItems>[0]) {
  const { count, plan, requests } = await storePlainItemsStep(input);

  if (plan.entries.length === 0) {
    return { count, unchecked: [] };
  }

  const pictures = await Promise.all(
    requests.map(async (request) => (request ? drawPicture(request) : null)),
  );

  const pictured = await storePicturedItemsStep({ pictures, plan });
  return { count: count + pictured.count, unchecked: pictured.unchecked };
}
