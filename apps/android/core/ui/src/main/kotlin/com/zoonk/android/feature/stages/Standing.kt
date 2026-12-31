package com.zoonk.android.feature.stages

import com.zoonk.api.models.GoalPreparation
import com.zoonk.api.models.GoalProgress
import com.zoonk.api.models.LanguageProgress
import com.zoonk.api.models.PathSyllabus
import java.util.UUID
import kotlin.math.min

/** What the learner studied and what they already knew, each of the same whole. */
data class StudyCounts(
    val studied: Long,
    val known: Long,
    val total: Long,
)

sealed interface Standing {
    /** [topics] is null until the exam's subjects load. */
    data class Preparation(
        val progress: GoalProgress,
        val topics: StudyCounts?,
    ) : Standing

    data class Progress(
        val progress: GoalProgress,
        val lessons: StudyCounts,
    ) : Standing {
        val done: Long get() = lessons.studied + lessons.known
        val share: Double get() = if (lessons.total > 0) min(1.0, done.toDouble() / lessons.total) else 0.0
    }

    data class Language(
        val progress: LanguageProgress,
    ) : Standing
}

/** How ready the learner is for [goalId]'s exam; null until it's measured. */
fun examStanding(
    goalId: UUID,
    progress: GoalProgress?,
    syllabus: PathSyllabus?,
): Standing.Preparation? {
    val preparation = progress?.preparation?.takeIf { it.goalId == goalId } ?: return null
    return Standing.Preparation(progress, syllabus?.let { topicCounts(it, preparation) })
}

/**
 * Main's `getPlanTopics`: the topics the exam's Plan counts. A plan that doesn't say which lessons teach them counts
 * the topics its preparation measured.
 */
private fun topicCounts(
    syllabus: PathSyllabus,
    preparation: GoalPreparation,
): StudyCounts {
    val coverage = preparation.components.coverage
    if (!syllabus.topicsMapped || syllabus.topicCount == 0L) return StudyCounts(coverage.studiedSkills, known = 0, coverage.totalSkills)
    return StudyCounts(
        studied = syllabus.subjects.sumOf { it.topicsStudied ?: 0 },
        known = syllabus.subjects.sumOf { it.topicsKnown ?: 0 },
        total = syllabus.topicCount,
    )
}
