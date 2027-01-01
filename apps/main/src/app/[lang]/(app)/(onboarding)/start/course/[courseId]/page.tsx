import { getCourseHref } from "@zoonk/learner-web/data/courses/course-href";
import { CourseStartPage } from "@zoonk/learner-web/onboarding/course-start-page";

export { getCourseStartMetadata as generateMetadata } from "@zoonk/learner-web/onboarding/course-start-page";

export default function Page(props: PageProps<"/[lang]/start/course/[courseId]">) {
  return <CourseStartPage {...props} coursesHref="/courses" getCoursePageHref={getCourseHref} />;
}
