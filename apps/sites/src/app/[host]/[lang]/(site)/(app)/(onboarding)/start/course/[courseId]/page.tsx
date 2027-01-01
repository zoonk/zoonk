import { CourseStartPage } from "@zoonk/learner-web/onboarding/course-start-page";

export { getCourseStartMetadata as generateMetadata } from "@zoonk/learner-web/onboarding/course-start-page";

/** A company's site lists its courses on its home. */
export default function Page(props: PageProps<"/[host]/[lang]/start/course/[courseId]">) {
  return (
    <CourseStartPage
      {...props}
      coursesHref="/"
      getCoursePageHref={({ courseSlug }) => `/courses/${courseSlug}`}
    />
  );
}
