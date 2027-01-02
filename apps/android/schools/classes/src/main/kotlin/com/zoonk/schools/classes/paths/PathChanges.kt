package com.zoonk.schools.classes.paths

import com.zoonk.schools.api.models.FoundStop
import com.zoonk.schools.api.models.PathRow
import com.zoonk.schools.api.models.PathStudent
import com.zoonk.schools.data.PathsAsked
import kotlinx.serialization.Serializable

/**
 * What a teacher wants for one student in one subject instead of what's proposed. It's kept as what they want and not as the path
 * it made, so it holds when the paths are proposed again, such as with a lesson that's written now.
 */
@Serializable
internal data class PathChange(
    /** A path of their own, whoever else would do the same. */
    val isApart: Boolean = false,
    val isLeftOut: Boolean = false,
    /** What it's for. */
    val skillId: String? = null,
    /** All of its activities in order, by [stopId]. */
    val stopIds: List<String>? = null,
)

@Serializable
internal data class PathChanges(
    /** By [studentKey]. */
    val byStudent: Map<String, PathChange> = emptyMap(),
    /** What was asked for each skill they picked, the newest first. */
    val picked: List<PathsAsked> = emptyList(),
)

/** Students who'd do the same things. Nothing is given to those left out. */
internal data class ShownPath(
    val row: PathRow,
    val isLeftOut: Boolean,
)

internal fun List<ShownPath>.going(): List<PathRow> = filterNot { it.isLeftOut }.map { it.row }

/** An activity's `key` changes once its lesson is written, and what it teaches doesn't. */
private val FoundStop.stopId: String get() = "${kind.value}:$skillId"

/** Nobody has two paths in one subject. */
internal fun PathRow.studentKey(student: PathStudent): String = "$classSubjectId:${student.enrollmentId}"

internal val PathRow.studentKeys: List<String> get() = students.map(::studentKey)

/** What's proposed with every change in it, where [read] has the paths each picked skill got. Whoever would do the same stays together. */
internal fun List<PathRow>.with(
    changes: PathChanges,
    read: (PathsAsked) -> List<PathRow>,
): List<ShownPath> {
    val picked = changes.picked.flatMap(read)
    return flatMap { row ->
        row.students
            .groupBy { student ->
                val change = changes.byStudent[row.studentKey(student)] ?: PathChange()
                val own = change.skillId?.let { skillId -> picked.find { it.isFor(row, student, skillId) } }
                val path = (own ?: row).withStops(change.stopIds).copy(students = emptyList())
                ShownPath(path, change.isLeftOut) to student.enrollmentId.takeIf { change.isApart }
            }.map { (same, students) -> same.first.let { it.copy(row = it.row.copy(students = students)) } }
    }
}

private fun PathRow.isFor(
    row: PathRow,
    student: PathStudent,
    skillId: String,
) = classSubjectId == row.classSubjectId && goal.id == skillId && students.any { it.enrollmentId == student.enrollmentId }

/** The activities they want, those that are still there. */
private fun PathRow.withStops(stopIds: List<String>?): PathRow {
    val all = stops + more
    val wanted = stopIds.orEmpty().mapNotNull { id -> all.find { it.stopId == id } }
    return if (wanted.isEmpty()) this else copy(stops = wanted, more = all - wanted.toSet())
}

internal fun PathChanges.leaveOut(row: PathRow): PathChanges = change(row) { it.copy(isLeftOut = true) }

internal fun PathChanges.putBack(row: PathRow): PathChanges = change(row) { it.copy(isLeftOut = false) }

/** These are all of its activities now. */
internal fun PathChanges.setStops(
    row: PathRow,
    stops: List<FoundStop>,
): PathChanges = change(row) { it.copy(stopIds = stops.map(FoundStop::stopId)) }

internal fun PathChanges.setApart(
    row: PathRow,
    student: PathStudent,
): PathChanges = change(row, listOf(student)) { it.copy(isApart = true) }

/** The same students, for the skill [asked] is about. */
internal fun PathChanges.pick(
    row: PathRow,
    asked: PathsAsked,
): PathChanges = copy(picked = listOf(asked) + (picked - asked)).change(row) { it.copy(skillId = asked.skillId, stopIds = null) }

private fun PathChanges.change(
    row: PathRow,
    students: List<PathStudent> = row.students,
    change: (PathChange) -> PathChange,
): PathChanges = copy(byStudent = byStudent + students.map(row::studentKey).associateWith { change(byStudent[it] ?: PathChange()) })

/** Whoever isn't proposed a path anymore, such as after getting theirs, starts over the next time they are. */
internal fun PathChanges.onlyOf(studentKeys: Set<String>): PathChanges {
    val kept = byStudent.filterKeys { it in studentKeys }
    return PathChanges(
        kept,
        picked.filter { asked ->
            kept.any { (key, change) -> change.skillId == asked.skillId && key.startsWith("${asked.classSubjectId}:") }
        },
    )
}
