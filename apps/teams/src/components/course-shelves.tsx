import { Field, Headline } from "@zoonk/ui/components/poster-field";
import { CourseArt, useShelves } from "./shelves";

/** Some of our courses, by kind of work. */
export function CourseShelves() {
  const shelves = useShelves();

  return (
    <Field tone="paper">
      <div className="st-wrap st-room teams-shelves">
        {shelves.map(({ courses, name }) => (
          <section key={name}>
            <Headline size="small">{name}</Headline>
            <ul>
              {courses.map((course) => (
                <li key={course.name}>
                  {course.name}
                  <CourseArt art={course.art} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Field>
  );
}
