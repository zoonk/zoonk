"use client";

import { ListGroup } from "@zoonk/learn/_components/list-group";
import { useState } from "react";
import { CourseBox } from "./course-box";
import { type CourseAudience } from "./course-box-menus";
import { StartPageCourseRow, StartTeamCourseRow } from "./start-course";

/** Both ways into a course, from what the company has or by hand, for whoever it's picked for. */
export function NewCourse({
  language,
  products,
  startsFor,
}: {
  /** The page's main language, which its courses are made in. */
  language: string;
  /** What a course for everyone can be about. With none, there's only the team's own. */
  products: readonly { id: string; name: string }[];
  startsFor: CourseAudience;
}) {
  const [audience, setAudience] = useState(startsFor);

  return (
    <div className="flex flex-col gap-4">
      <CourseBox
        audience={audience}
        language={language}
        onAudience={setAudience}
        products={products}
      />
      <ListGroup>
        {audience === "team" ? (
          <StartTeamCourseRow />
        ) : (
          <StartPageCourseRow language={language} products={products} />
        )}
      </ListGroup>
    </div>
  );
}
