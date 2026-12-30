package com.zoonk.android.feature.brands

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.toLessonStep
import com.zoonk.api.models.CompanyCourse
import com.zoonk.api.models.CompanyLesson
import com.zoonk.api.models.NextCompanyLesson
import java.util.UUID

/** The lesson at [place], from 1, of the course at [courseSlug] on a company's page. */
data class PageLessonAddress(
    val brandSlug: String,
    val courseSlug: String,
    val place: Int,
    val language: String,
)

/** A lesson on a company's page, for anyone: nothing about it is anybody's own. */
@Immutable
data class PageLesson(
    val id: UUID,
    val title: String,
    val language: String,
    val company: BrandMark,
    val companySlug: String,
    val course: CompanyCourse,
    val steps: List<LessonStep>,
    val next: NextCompanyLesson?,
)

fun CompanyLesson.toPageLesson() =
    PageLesson(
        id = lesson.id,
        // A lesson of one course is named as its card is.
        title = if (course.isSeries) lesson.title else course.title,
        language = lesson.language,
        company = brand.mark,
        companySlug = brand.slug,
        course = course,
        steps = lesson.steps.mapIndexed { index, step -> step.toLessonStep(index) },
        next = next,
    )

/** A few lessons that go in order, which list before they play. */
val CompanyCourse.isSeries: Boolean get() = lessons.size > 1
