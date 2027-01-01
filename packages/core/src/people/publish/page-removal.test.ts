import {
  captureAccountDeletionCleanup,
  deleteUserDependenciesBeforeAuthDelete,
} from "@zoonk/auth/account-deletion";
import { db, eq, tables } from "@zoonk/db";
import { personFixture } from "@zoonk/testing/fixtures/people";
import { getPagePictureFolder } from "@zoonk/utils/page-pictures";
import { PUBLIC_IMAGE_HOSTS } from "@zoonk/utils/public-image-hosts";
import { describe, expect, it } from "vitest";
import { deliverPageRemovals, listPageRemovals } from "../../_test-utils/page-removals";
import { getPersonNameCacheTag } from "../../cache/tags";
import { oweClosedPage, owePictureRemoval } from "./page-removal";

describe(oweClosedPage, () => {
  it("leaves a picture that isn't theirs, whatever address they signed up with", async () => {
    const [person, other] = await Promise.all([personFixture(), personFixture()]);
    const store = `https://${PUBLIC_IMAGE_HOSTS[0]}`;
    const own = getPagePictureFolder(person.id);

    const pictures = [
      `${store}/courses/cover.webp`,
      `${store}/${getPagePictureFolder(other.id)}photo.webp`,
      `${store}/${own}..%2F..%2Fcourses%2Fcover.webp`,
      `https://example.com/${own}photo.webp`,
    ];

    await db.transaction((tx) => owePictureRemoval(tx, { pictures, userId: person.id }));

    await expect(listPageRemovals(person.id)).resolves.toStrictEqual([]);
  });

  it("outlives the account until every app dropped its page and its pictures", async () => {
    const person = await personFixture();
    const photo = `https://${PUBLIC_IMAGE_HOSTS[0]}/${getPagePictureFolder(person.id)}photo.webp`;
    await db.update(tables.users).set({ image: photo }).where(eq(tables.users.id, person.id));

    await captureAccountDeletionCleanup({
      operation: async () => {
        await deleteUserDependenciesBeforeAuthDelete(person);
        await db.delete(tables.users).where(eq(tables.users.id, person.id));
      },
      oweClosedPage,
    });

    await expect(deliverPageRemovals(person.id, { answer: { status: 503 } })).rejects.toThrow(
      "503",
    );

    await expect(listPageRemovals(person.id)).resolves.toHaveLength(1);

    const { sent } = await deliverPageRemovals(person.id);
    const tags = expect.arrayContaining([getPersonNameCacheTag(person.username)]);

    expect(sent).toStrictEqual([{ tags }, { pictures: [photo], tags }]);
    await expect(listPageRemovals(person.id)).resolves.toStrictEqual([]);
  });
});
