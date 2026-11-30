package com.zoonk.android.feature.player

import com.zoonk.api.models.ChapterLesson

/**
 * Main's `getLessonRouting`: after a lesson the plan has, the next one it has that the learner hasn't finished. A
 * lesson the plan set aside or leaves out leads nowhere, so finishing one never walks the learner past the plan.
 */
internal fun nextPlannedLesson(
    lessons: List<ChapterLesson>,
    lessonId: String,
): ChapterLesson? {
    val index = lessons.indexOfFirst { it.lessonId.toString() == lessonId }
    if (lessons.getOrNull(index)?.plan != ChapterLesson.Plan.PLANNED) return null
    return lessons.drop(index + 1).firstOrNull { it.plan == ChapterLesson.Plan.PLANNED && it.state != ChapterLesson.State.DONE }
}
