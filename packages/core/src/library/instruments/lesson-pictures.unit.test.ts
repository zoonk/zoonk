import { LIBRARY_PICTURES } from "@zoonk/ai/tasks/drawn-lesson/library-pictures";
import { describe, expect, it } from "vitest";
import { instruments } from "./find-instrument";
import { listLessonPictures } from "./lesson-pictures";
import { methodOf } from "./method/method-of";

describe(listLessonPictures, () => {
  it.each(instruments)("gives each lesson of the $id its own picture", ({ id: instrument }) => {
    const pictures = methodOf(instrument).map(({ key }) => listLessonPictures({ instrument, key }));
    const first = pictures.map(([name]) => name);

    expect(pictures.flat().filter((name) => !LIBRARY_PICTURES.has(name))).toStrictEqual([]);
    expect(first.filter((name, index) => first.indexOf(name) !== index)).toStrictEqual([]);
  });
});
