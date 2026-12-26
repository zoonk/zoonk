import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { checkSchoolViewers, exposureFindings } from "./exposure.mts";

const learner = { email: "v2-stocks@zoonk.test", id: "01J9Z7Q4M3", name: "Pedro Lima" };

describe("whether someone else received the learner's page", () => {
  it("finds a name the page escaped, in its HTML or its data", () => {
    const named = { ...learner, name: "Alice & Bob" };
    const html = exposureFindings({ body: "<p>Alice &amp; Bob</p>", learner: named, viewer: "x" });

    const data = exposureFindings({
      body: String.raw`<script>self.__next_f.push([1,"{\"name\":\"Alice \\\"Al\\\" \u0026"])</script><script>self.__next_f.push([1," Bob\"}"])</script>`,
      learner: { ...named, name: 'Alice "Al" & Bob' },
      viewer: "x",
    });

    assert.equal(html.length + data.length, 2);
  });

  it("doesn't take a first name in public content for the learner's", () => {
    const body = "<p>Ana paid $15.40 for two notebooks.</p>";

    assert.deepEqual(
      exposureFindings({ body, learner: { ...learner, name: "Ana" }, viewer: "x" }),
      [],
    );
  });

  it("checks a certificate for private names even though its address already names the id", () => {
    const path = `/certificates/${learner.id}/ABCD`;
    const viewer = "another school";
    const body = JSON.stringify({ path });
    assert.deepEqual(exposureFindings({ body, learner, path, viewer }), []);
    assert.equal(exposureFindings({ body, learner, path: "/today", viewer }).length, 1);
    assert.equal(exposureFindings({ body: learner.name, learner, path, viewer }).length, 1);
  });

  it("passes a login page or another learner's own page", () => {
    const body = String.raw`<h1>Sign in</h1><script>self.__next_f.push([1,"{\"name\":\"Ana Souza\"}"])</script>`;

    assert.deepEqual(exposureFindings({ body, learner, viewer: "a signed-out visitor" }), []);
  });

  it("fails when the learner's name or email arrives, even only in the page's data", () => {
    const body = String.raw`<main></main><script>self.__next_f.push([1,"{\"email\":\"v2-stocks@zoonk.test\"}"])</script>`;

    const [finding] = exposureFindings({ body, learner, viewer: "another learner" });

    assert.equal(finding?.level, "fail");
    assert.equal(finding?.message, "another learner got the learner's v2-stocks@zoonk.test");
  });

  it("checks classmates in a school's response even when the viewer never sees the teacher", () => {
    const teacher = { ...learner, schoolNames: ["Ava Moss", "Ben Ito"] };

    const [finding] = exposureFindings({
      body: String.raw`<script>self.__next_f.push([1,"{\"name\":\"Ben Ito\"}"])</script>`,
      learner: teacher,
      viewer: "another school",
    });

    assert.equal(finding?.level, "fail");
    assert.match(finding.message, /Ben Ito/u);
  });

  it("recognizes the short name on a class face without matching part of a public word", () => {
    const teacher = { ...learner, schoolNames: ["Ava Moss"] };

    const check = (body: string) =>
      exposureFindings({ body, learner: teacher, viewer: "another school" });

    assert.equal(check("<b>Ava</b>").length, 1);
    assert.equal(check(String.raw`{"short":"Ava"}`).length, 1);
    assert.equal(check(String.raw`{\"short\":\"Ava\"}`).length, 1);
    assert.deepEqual(check("<b>Available</b>"), []);
  });

  it("refuses to call someone who belongs to both schools an outsider", () => {
    const teacher = { ...learner, schools: ["home", "second"] };
    assert.throws(() => checkSchoolViewers(teacher, { ...learner, schools: ["second"] }));
    assert.throws(() => checkSchoolViewers(teacher, { ...learner, schools: [] }));
    checkSchoolViewers(teacher, { ...learner, schools: ["away"] });
  });
});
