package com.zoonk.android.feature.brands

import androidx.compose.runtime.Immutable
import com.zoonk.api.models.CompanyCourse
import com.zoonk.api.models.CompanyCourseLesson
import java.util.UUID

/** How far someone is, as this device knows it: nobody needs an account to come back to a course. */
@Immutable
internal class CourseProgress(
    course: CompanyCourse,
    finished: Set<UUID>,
) {
    val lessons: List<CompanyCourseLesson> = course.lessons

    /** Null once every lesson is finished. */
    val next: CompanyCourseLesson? = lessons.find { it.id !in finished }

    /** Its chapters, each as far as someone is in it, from 0 to 1. */
    val parts: List<Float> =
        course.chapters.map { chapter -> chapter.lessons.count { it.id in finished }.toFloat() / chapter.lessons.size }

    val isStarted: Boolean = parts.any { it > 0f }
}
