import { db, foundRow } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { describe, expect, it, vi } from "vitest";
import { signApproval } from "../../../auth/src/passkeys/_test-utils/passkey-authenticator";
import { signInStaffWithPasskey, withApproval } from "../_test-utils/staff-approval";
import { uploadAudio } from "../audio/upload-audio";
import { setMissingAudioForAdmin } from "./missing-audio";

vi.mock("../audio/upload-audio", () => ({
  uploadAudio: vi.fn(async ({ fileName }: { fileName: string }) => ({
    data: `https://blob.example/${fileName}`,
    error: null,
  })),
}));

async function silentWord() {
  const organization = await organizationFixture();
  return wordFixture({ audioUrl: null, organizationId: organization.id });
}

describe(setMissingAudioForAdmin, () => {
  it("uploads the recording and sets it once staff approve that file with their passkey", async () => {
    const word = await silentWord();
    const { key } = await signInStaffWithPasskey();
    const upload = { audio: new Uint8Array([1, 2, 3]), extension: "mp3", resourceId: word.id };

    await expect(
      setMissingAudioForAdmin({ ...upload, resourceKind: "word" }),
    ).resolves.toMatchObject({ status: "approvalNeeded" });

    expect(uploadAudio).not.toHaveBeenCalled();

    await expect(
      withApproval(key, (approval) =>
        setMissingAudioForAdmin({ ...upload, approval, resourceKind: "word" }),
      ),
    ).resolves.toStrictEqual({ status: "saved" });

    await expect(
      db.query.words.findFirst({ where: { id: word.id } }).then(foundRow),
    ).resolves.toMatchObject({ audioUrl: `https://blob.example/audio/admin/word/${word.id}.mp3` });
  });

  it("refuses a signature for one recording on another", async () => {
    const word = await silentWord();
    const { key } = await signInStaffWithPasskey();
    const approved = { audio: new Uint8Array([1, 2, 3]), extension: "mp3", resourceId: word.id };
    const started = await setMissingAudioForAdmin({ ...approved, resourceKind: "word" });

    if (started.status !== "approvalNeeded") {
      throw new Error(`Expected a challenge, got ${started.status}`);
    }

    const approval = signApproval({ challenge: started.options.challenge, key });

    await expect(
      setMissingAudioForAdmin({
        ...approved,
        approval,
        audio: new Uint8Array([9, 9, 9]),
        resourceKind: "word",
      }),
    ).resolves.toStrictEqual({ status: "approvalRefused" });

    await expect(
      db.query.words.findFirst({ where: { id: word.id } }).then(foundRow),
    ).resolves.toMatchObject({ audioUrl: null });
  });
});
