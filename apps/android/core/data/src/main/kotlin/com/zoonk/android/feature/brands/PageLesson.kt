package com.zoonk.android.feature.brands

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.toLessonStep
import com.zoonk.api.models.CompanyCourse
import com.zoonk.api.models.CompanyCourseLesson
import com.zoonk.api.models.CompanyLesson
import com.zoonk.api.models.NextCompanyLesson
import com.zoonk.api.models.PlayableLibraryStepExplanationContentAction
import java.util.UUID

/** The lesson at [lessonSlug] in the course at [courseSlug] on a company's page, or null for a lesson by itself. */
data class PageLessonAddress(
    val brandSlug: String,
    val courseSlug: String,
    val lessonSlug: String?,
    val language: String,
)

@Immutable
data class PageLesson(
    val id: UUID,
    val title: String,
    val language: String,
    val company: BrandMark,
    val companySlug: String,
    val course: CompanyCourse,
    val steps: List<LessonStep>,
    /** In a course, what its last screen's button opens waits on the screen after it, beside the next lesson. */
    val endAction: PlayableLibraryStepExplanationContentAction?,
    val next: NextCompanyLesson?,
)

fun CompanyLesson.toPageLesson(): PageLesson {
    val steps = lesson.steps.mapIndexed { index, step -> step.toLessonStep(index) }
    val last = steps.lastOrNull()
    val said = last?.content as? StepContent.Explanation
    val endAction = said?.content?.action.takeIf { course.isCourse }
    return PageLesson(
        id = lesson.id,
        // A lesson by itself is named as its card is.
        title = if (course.isCourse) lesson.title else course.title,
        language = lesson.language,
        company = brand.mark,
        companySlug = brand.slug,
        course = course,
        steps =
            if (last == null || said == null || endAction == null) {
                steps
            } else {
                steps.dropLast(1) + last.copy(content = said.copy(content = said.content.copy(action = null)))
            },
        endAction = endAction,
        next = next,
    )
}

/** Its lessons in the order someone plays them. */
val CompanyCourse.lessons: List<CompanyCourseLesson> get() = chapters.flatMap { it.lessons }

/** A course has a page of its own; a lesson by itself plays at once. */
val CompanyCourse.isCourse: Boolean get() = lessons.size > 1
