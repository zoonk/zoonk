package com.zoonk.schools.classes.paths

import com.zoonk.schools.api.models.AskForStopsInputAsksInner
import com.zoonk.schools.api.models.FoundStop
import com.zoonk.schools.api.models.GivePathsInput
import com.zoonk.schools.api.models.PathRow
import com.zoonk.schools.api.models.PathToGive
import com.zoonk.schools.api.models.StopToGive
import com.zoonk.schools.api.models.StopToGiveLesson
import com.zoonk.schools.api.models.StopToGivePractice
import com.zoonk.schools.data.PathsAsked
import kotlinx.serialization.Serializable
import java.util.UUID

/** More than this is a course, and nobody finishes one beside their class's work. */
internal const val MOST_STOPS = 5

/** Nobody has two rows in one subject, so whoever is first in one names it. */
internal val PathRow.id: String get() = "$classSubjectId:${students.firstOrNull()?.enrollmentId}"

internal val PathRow.isReady: Boolean get() = stops.all { it.state == FoundStop.State.READY }

/**
 * One thing a teacher changed in the paths they're shown, before giving them. Kept as what was done and not as what came of it, so
 * it holds when the same paths are read again, such as with a lesson that's written now.
 */
@Serializable
internal sealed interface PathEdit {
    /** [PathRow.id], as it was then. */
    val row: String

    @Serializable
    data class TakeOut(
        override val row: String,
        val stop: String,
    ) : PathEdit

    @Serializable
    data class Add(
        override val row: String,
        val stop: String,
    ) : PathEdit

    /** Gives one of its students a path apart from the others'. */
    @Serializable
    data class Split(
        override val row: String,
        val personId: String,
    ) : PathEdit

    /** Gives its students nothing. */
    @Serializable
    data class Drop(
        override val row: String,
    ) : PathEdit

    /** Puts the paths to another skill in its place. */
    @Serializable
    data class Swap(
        override val row: String,
        val asked: PathsAsked,
    ) : PathEdit
}

/** The paths with every change in them. [read] has what each swap asked for. */
internal fun List<PathRow>.edited(
    edits: List<PathEdit>,
    read: (PathsAsked) -> List<PathRow>,
): List<PathRow> =
    edits.fold(this) { rows, edit ->
        rows.flatMap { if (it.id == edit.row) it.after(edit, read) else listOf(it) }
    }

private fun PathRow.after(
    edit: PathEdit,
    read: (PathsAsked) -> List<PathRow>,
): List<PathRow> =
    when (edit) {
        is PathEdit.TakeOut -> {
            val stop = stops.find { it.key == edit.stop }?.takeIf { stops.size > 1 }
            listOf(if (stop == null) this else copy(stops = stops - stop, more = more + stop))
        }

        is PathEdit.Add -> {
            val stop = more.find { it.key == edit.stop }?.takeIf { stops.size < MOST_STOPS }
            listOf(if (stop == null) this else copy(stops = stops + stop, more = more - stop))
        }

        is PathEdit.Split -> {
            val (own, others) = students.partition { it.personId == edit.personId }
            if (own.isEmpty() || others.isEmpty()) listOf(this) else listOf(copy(students = others), copy(students = own))
        }

        is PathEdit.Drop -> {
            emptyList()
        }

        is PathEdit.Swap -> {
            read(edit.asked)
        }
    }

/** Each activity nobody wrote, once however many rows have it, by the class's subject and grade that need it. */
internal fun List<PathRow>.listMissing(): List<AskForStopsInputAsksInner> =
    groupBy { it.classSubjectId to it.gradeKey }.mapNotNull { (_, rows) ->
        val missing = rows.flatMap { row -> row.stops.filter { it.state == FoundStop.State.MISSING }.map { row to it } }
        val (first) = missing.firstOrNull() ?: return@mapNotNull null
        AskForStopsInputAsksInner(
            age = first.age,
            classSubjectId = UUID.fromString(first.classSubjectId),
            gradeKey = first.gradeKey,
            itemIds = missing.mapNotNull { (_, stop) -> stop.itemId }.distinct().map(UUID::fromString),
            skillIds =
                missing
                    .filter { (_, stop) -> stop.kind == FoundStop.Kind.PRACTICE }
                    .map { (_, stop) -> stop.skillId }
                    .distinct()
                    .map(UUID::fromString),
        )
    }

/** What's given of these rows: the very lessons and questions that were shown. */
internal fun List<PathRow>.toGive(classId: String) =
    GivePathsInput(
        classId = UUID.fromString(classId),
        paths =
            map { row ->
                PathToGive(
                    classSubjectId = UUID.fromString(row.classSubjectId),
                    enrollmentIds = row.students.map { UUID.fromString(it.enrollmentId) },
                    goalSkillId = UUID.fromString(row.goal.id),
                    stops = row.stops.map(FoundStop::toGive),
                )
            },
    )

internal fun FoundStop.toGive(): StopToGive {
    val lesson = lessonId
    return if (lesson != null) {
        StopToGive.StopToGiveLessonValue(StopToGiveLesson(kind = StopToGiveLesson.Kind.LESSON, lessonId = UUID.fromString(lesson)))
    } else {
        StopToGive.StopToGivePracticeValue(
            StopToGivePractice(
                itemIds = itemIds.map(UUID::fromString),
                kind = StopToGivePractice.Kind.PRACTICE,
                skillId = UUID.fromString(skillId),
            ),
        )
    }
}
