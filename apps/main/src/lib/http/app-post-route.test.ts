import { describe, expect, it, vi } from "vitest";
import { appPostRoute } from "./app-post-route";

function request(origin = "http://localhost:9000") {
  return new Request("http://localhost:9000/api/app-post-test", {
    headers: { Host: "localhost:9000", Origin: origin },
    method: "POST",
  });
}

describe(appPostRoute, () => {
  it("refuses a foreign origin without running the write", async () => {
    const write = vi.fn();
    const post = appPostRoute("app-post-test", write);

    const response = await post(request("https://foreign.example"), {
      params: Promise.resolve({}),
    });

    expect(response.status).toBe(403);
    expect(write).not.toHaveBeenCalled();
  });
});
