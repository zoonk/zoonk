import { type Page } from "@playwright/test";

/** Whether this device keeps something of the school's by this name, such as the day, or one that starts with it. */
export function isKept(page: Page, name: string): Promise<boolean> {
  return page.evaluate(
    (start) =>
      new Promise<boolean>((resolve) => {
        const opening = indexedDB.open("zoonk-schools");

        opening.addEventListener("success", () => {
          const database = opening.result;
          const keys = database.transaction("kept").objectStore("kept").getAllKeys();

          keys.addEventListener("success", () => {
            database.close();
            resolve(keys.result.some((key) => typeof key === "string" && key.startsWith(start)));
          });
        });
      }),
    name,
  );
}

/** The app's own files are here too, so it opens with no signal. */
export function isAppKept(page: Page): Promise<boolean> {
  return page.evaluate(async () => {
    const cache = await caches.open("zoonk-schools-app");
    return Boolean(await cache.match("/offline"));
  });
}
