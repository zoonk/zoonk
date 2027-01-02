import { randomUUID } from "node:crypto";
import { put } from "@vercel/blob";
import sharp from "sharp";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { changeSchool } from "../access/run-school-capability";
import { changeCrest } from "./change-crest";
import { getSchoolLook } from "./get-school-look";
import { changeSchoolCrest, signCrest } from "./school-look";

const EDGE = 200;

describe(changeCrest, () => {
  let world: SchoolWorld;
  let image: Uint8Array;

  beforeAll(async () => {
    world = await makeSchoolWorld();

    image = await sharp({
      create: { background: "#1d4ed8", channels: 3, height: EDGE, width: EDGE },
    })
      .png()
      .toBuffer();
  });

  it("stores the picture in the school's own folder, and shows it", async () => {
    const { schoolId } = world.home;
    const url = `https://store.example.test/schools/${schoolId}/crest/${randomUUID()}.webp`;
    vi.mocked(put).mockResolvedValue({ url } as Awaited<ReturnType<typeof put>>);
    await world.signIn("principal");

    await expect(changeCrest({ image, schoolId })).resolves.toMatchObject({ status: "ready" });

    expect(vi.mocked(put).mock.calls[0]?.[0]).toBe(`schools/${schoolId}/crest/crest.webp`);

    await expect(getSchoolLook({ schoolId })).resolves.toMatchObject({ data: { crestUrl: url } });
  });

  it("stores nothing for someone who may not change it", async () => {
    await world.signIn("homeroom");

    await expect(changeCrest({ image, schoolId: world.home.schoolId })).resolves.toStrictEqual({
      status: "notFound",
    });

    expect(put).not.toHaveBeenCalled();
  });

  it("refuses an address we didn't store, and one stored for another school", async () => {
    const { schoolId } = world.home;
    const url = `https://elsewhere.example.test/schools/${schoolId}/crest/crest.webp`;
    const foreign = signCrest({ crestUrl: url, schoolId: world.sibling.schoolId });
    await world.signIn("principal");

    await expect(
      changeSchool(changeSchoolCrest, { crest: { proof: foreign, url }, schoolId }),
    ).resolves.toStrictEqual({ reason: "notOurs", status: "refused" });
  });

  it("says why a file can't be used", async () => {
    await world.signIn("principal");
    const { schoolId } = world.home;

    await expect(
      changeCrest({ image: new TextEncoder().encode("not a picture"), schoolId }),
    ).resolves.toStrictEqual({ status: "unreadable" });
  });
});
