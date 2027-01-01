package com.zoonk.android.feature.goalcontent

import com.zoonk.api.models.PathSyllabusSubject

/** Shares from 0 to 1: an exam subject's preparation, or its lessons studied and known. */
data class SubjectBar(
    val studied: Double,
    val known: Double,
) {
    val share: Double get() = (studied + known).coerceIn(0.0, 1.0)
}

val PathSyllabusSubject.bar: SubjectBar
    get() {
        val preparation = preparation
        return when {
            preparation != null -> SubjectBar(studied = preparation, known = 0.0)
            lessonsTotal == 0L -> SubjectBar(studied = 0.0, known = 0.0)
            else -> SubjectBar(studied = lessonsDone.toDouble() / lessonsTotal, known = lessonsKnown.toDouble() / lessonsTotal)
        }
    }

data class SubjectGroup(
    val extra: Boolean,
    val name: String?,
    val subjects: List<PathSyllabusSubject>,
)

/** A test of its own at the top of the list would say its name twice. */
private fun List<PathSyllabusSubject>.repeatName(name: String): Boolean = size == 1 && first().shortName == name

/**
 * Subjects with no group of their own first, so none reads as part of the group above it; then the notice's groups in
 * their order, or one run of modules; then the optional study the learner added.
 */
fun groupSubjects(
    subjects: List<PathSyllabusSubject>,
    modules: Boolean,
    pending: List<String> = emptyList(),
): List<SubjectGroup> {
    fun key(subject: PathSyllabusSubject) =
        when {
            subject.isExtra -> null
            modules -> ""
            else -> subject.group.orEmpty()
        }

    return (subjects.map(::key) + pending)
        .distinct()
        .sortedBy {
            when {
                it == null -> 2
                it.isEmpty() -> 0
                else -> 1
            }
        }.mapIndexed { index, key ->
            val inGroup = subjects.filter { key(it) == key }
            val name = key?.takeUnless { it.isEmpty() || (index == 0 && inGroup.repeatName(it)) }
            SubjectGroup(extra = key == null, name = name, subjects = inGroup)
        }
}

/** Optional study beyond what the exam tests, such as exam strategy: it counts lessons, never readiness. */
val PathSyllabusSubject.isExtra: Boolean
    get() = extra == true
