import { describe, expect, it } from "vitest";
import { LIBRARY_PICTURES } from "../drawn-lesson/library-pictures";
import { TOPIC_PICTURES } from "./topic-pictures";

describe("the pictures a topic can wear", () => {
  it("are all the library's, so none is left blank", () => {
    expect([...TOPIC_PICTURES].filter((name) => !LIBRARY_PICTURES.has(name))).toStrictEqual([]);
  });
});
