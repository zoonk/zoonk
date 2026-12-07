import { describe, expect, it, vi } from "vitest";
import { runDisputedTakes } from "./disputed-takes.ts";

const TAKE = { flaggedWords: [], id: "take-1", label: "understandable", language: "pt" };

describe(runDisputedTakes, () => {
  it("follows every page and adds each take's recording as base64", async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce({ nextCursor: "take-1", takes: [TAKE] })
      .mockResolvedValueOnce({ nextCursor: null, takes: [{ ...TAKE, id: "take-2" }] });

    const sendFile = vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3]));
    const result = await runDisputedTakes({ send, sendFile });

    expect(send.mock.calls).toStrictEqual([
      [{ method: "GET", path: "/staff/disputed-takes" }],
      [{ method: "GET", path: "/staff/disputed-takes?cursor=take-1" }],
    ]);

    expect(sendFile.mock.calls).toStrictEqual([
      ["/staff/disputed-takes/take-1/recording"],
      ["/staff/disputed-takes/take-2/recording"],
    ]);

    expect(result).toStrictEqual({
      takes: [
        { ...TAKE, audio: "AQID" },
        { ...TAKE, audio: "AQID", id: "take-2" },
      ],
    });
  });

  it("stops on an answer in another shape", async () => {
    const send = vi.fn().mockResolvedValue({ takes: "none" });

    await expect(runDisputedTakes({ send, sendFile: vi.fn() })).rejects.toThrow(
      "Unexpected response for disputed takes.",
    );
  });
});
