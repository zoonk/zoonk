package com.zoonk.android.feature.player

import com.zoonk.api.models.PathChapterLesson

/**
 * Main's `getLessonRouting`: after a lesson the plan counts, set aside or not, the next planned one the learner hasn't
 * finished. A lesson the plan leaves out leads nowhere, so finishing one never walks the learner past the plan.
 */
internal fun nextPlannedLesson(
    lessons: List<PathChapterLesson>,
    lessonId: String,
): PathChapterLesson? {
    val index = lessons.indexOfFirst { it.lessonId.toString() == lessonId }
    val finished = lessons.getOrNull(index)
    if (finished == null || finished.plan == PathChapterLesson.Plan.NOT_PLANNED) return null
    return lessons.drop(index + 1).firstOrNull { it.plan == PathChapterLesson.Plan.PLANNED && it.state != PathChapterLesson.State.DONE }
}
