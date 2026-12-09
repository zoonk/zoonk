package com.zoonk.android.feature.goalcontent

import com.zoonk.api.models.GoalContentGoal
import com.zoonk.api.models.PathSyllabus
import com.zoonk.api.models.PathSyllabusChapter
import com.zoonk.api.models.PathSyllabusSubject
import com.zoonk.api.models.PathSyllabusTopic

internal val List<PathSyllabusChapter>.doneChapters: List<PathSyllabusChapter>
    get() = filter { it.state == PathSyllabusChapter.State.DONE }

/** An exam's plan lists subjects; any other plan lists modules, and its pages call each one a module. */
internal val PathSyllabus.isExam: Boolean
    get() = goal.kind == GoalContentGoal.Kind.EXAM

/** Language units and single-course paths keep the plan's path; exams and multi-module plans have subject pages. */
val PathSyllabus.hasSubjectPages: Boolean
    get() = goal.kind != GoalContentGoal.Kind.LANGUAGE && (kind == PathSyllabus.Kind.NOTICE || subjects.size > 1)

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

internal data class SubjectGroup(
    val extra: Boolean,
    val name: String?,
    val subjects: List<PathSyllabusSubject>,
)

/**
 * Subjects with no group of their own first, so none reads as part of the group above it; then the notice's groups in
 * its order, or one run of modules; then the optional study the learner added.
 */
internal fun groupSubjects(
    subjects: List<PathSyllabusSubject>,
    modules: Boolean,
): List<SubjectGroup> {
    fun key(subject: PathSyllabusSubject) =
        when {
            subject.isExtra -> null
            modules -> ""
            else -> subject.group.orEmpty()
        }

    return subjects
        .map(::key)
        .distinct()
        .sortedBy {
            when {
                it == null -> 2
                it.isEmpty() -> 0
                else -> 1
            }
        }.map { key ->
            SubjectGroup(extra = key == null, name = key?.ifEmpty { null }, subjects = subjects.filter { key(it) == key })
        }
}

/** Optional study beyond what the exam tests, such as exam strategy: it counts lessons, never readiness. */
internal val PathSyllabusSubject.isExtra: Boolean
    get() = extra == true

/** "Asked a lot" on every row tells nothing, so it only marks rows when it sets some apart. */
internal fun setsApart(frequencies: List<PathSyllabusTopic.Frequency?>): Boolean {
    val frequent = frequencies.count { it == PathSyllabusTopic.Frequency.HIGH }
    return frequent > 0 && frequent < frequencies.size
}

internal data class HeadingRun(
    val heading: String?,
    val topics: List<PathSyllabusTopic>,
)

/** Topics the notice lists under one heading come together, in order. */
internal fun splitByHeading(topics: List<PathSyllabusTopic>): List<HeadingRun> =
    topics.fold(emptyList()) { runs, topic ->
        val last = runs.lastOrNull()
        if (last != null && last.heading == topic.heading) {
            runs.dropLast(1) + last.copy(topics = last.topics + topic)
        } else {
            runs + HeadingRun(topic.heading, listOf(topic))
        }
    }

internal sealed interface TopicMark {
    data object Studied : TopicMark

    data object Known : TopicMark

    data object ToStudy : TopicMark

    data object NotPlanned : TopicMark

    data class InProgress(
        val share: Double,
    ) : TopicMark
}

private fun chaptersShare(chapters: List<PathSyllabusChapter>): Double {
    val total = chapters.sumOf { it.lessonsTotal }
    return if (total > 0) chapters.sumOf { it.lessonsDone }.toDouble() / total else 0.0
}

internal val PathSyllabusTopic.mark: TopicMark?
    get() =
        when (status) {
            null -> null
            PathSyllabusTopic.Status.UNKNOWN_DEFAULT_OPEN_API -> null
            PathSyllabusTopic.Status.STUDIED -> TopicMark.Studied
            PathSyllabusTopic.Status.KNOWN -> TopicMark.Known
            PathSyllabusTopic.Status.TO_STUDY -> TopicMark.ToStudy
            PathSyllabusTopic.Status.NOT_PLANNED -> TopicMark.NotPlanned
            PathSyllabusTopic.Status.IN_PROGRESS -> TopicMark.InProgress(chaptersShare(chapters))
        }

internal val TopicGroup<PathSyllabusTopic>.items: List<PathSyllabusTopic>
    get() = listOf(topic) + children.map { it.topic }

internal val TopicGroup<PathSyllabusTopic>.mark: TopicMark?
    get() {
        val topics = items
        if (topics.any { it.status == null }) return null

        val planned = topics.filter { it.status != PathSyllabusTopic.Status.NOT_PLANNED }
        val known = planned.count { it.status == PathSyllabusTopic.Status.KNOWN }
        val studied = planned.count { it.status == PathSyllabusTopic.Status.STUDIED || it.status == PathSyllabusTopic.Status.KNOWN }
        val begun = planned.count { it.status == PathSyllabusTopic.Status.IN_PROGRESS }

        return when {
            planned.isEmpty() -> TopicMark.NotPlanned
            known == planned.size -> TopicMark.Known
            studied == planned.size -> TopicMark.Studied
            studied + begun == 0 -> TopicMark.ToStudy
            else -> TopicMark.InProgress((studied + begun / 2.0) / planned.size)
        }
    }

/** Its topics studied (or known) of all of them; null for a single topic or one without a status. */
internal val TopicGroup<PathSyllabusTopic>.studiedCount: Pair<Int, Int>?
    get() {
        val topics = items
        if (children.isEmpty() || topics.any { it.status == null }) return null
        return topics.count { it.status == PathSyllabusTopic.Status.STUDIED || it.status == PathSyllabusTopic.Status.KNOWN } to topics.size
    }

internal val TopicGroup<PathSyllabusTopic>.chapters: List<PathSyllabusChapter>
    get() = items.flatMap { it.chapters }.distinctBy { it.chapterId?.toString() ?: it.title }

internal val TopicGroup<PathSyllabusTopic>.frequency: PathSyllabusTopic.Frequency?
    get() = if (items.any { it.frequency == PathSyllabusTopic.Frequency.HIGH }) PathSyllabusTopic.Frequency.HIGH else null

/** The chapter Continue opens: the first not done with a page, unless the subject is out of the plan. */
internal val PathSyllabusSubject.nextChapterId
    get() =
        if (notPlannedReason !=
            null
        ) {
            null
        } else {
            chapters.firstOrNull { it.state != PathSyllabusChapter.State.DONE && it.chapterId != null }?.chapterId
        }
