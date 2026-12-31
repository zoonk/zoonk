import { describe, expect, it, vi } from "vitest";
import { findRoleBrand } from "./find-role-brand";
import { runSearchTask } from "./run-search-task";

vi.mock("server-only", () => ({}));
vi.mock("./run-search-task", () => ({ runSearchTask: vi.fn() }));

describe(findRoleBrand, () => {
  it.each(["https://www.facebook.com/padariasaojose", "https://sites.google.com/view/padaria"])(
    "never credits a job to the site hosting the employer’s page at %s",
    async (website) => {
      vi.mocked(runSearchTask, { partial: true }).mockResolvedValue({
        isSearched: () => true,
        output: { website },
        steps: [],
      });

      const { data } = await findRoleBrand({
        city: null,
        country: "BR",
        kind: "work",
        name: "Padaria São José",
      });

      expect(data.website).toBeNull();
    },
  );
});
