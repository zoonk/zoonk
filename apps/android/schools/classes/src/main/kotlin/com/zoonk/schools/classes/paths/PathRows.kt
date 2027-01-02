package com.zoonk.schools.classes.paths

import com.zoonk.schools.api.models.AskForStopsInputAsksInner
import com.zoonk.schools.api.models.FoundStop
import com.zoonk.schools.api.models.GivePathsInput
import com.zoonk.schools.api.models.PathRow
import com.zoonk.schools.api.models.PathToGive
import com.zoonk.schools.api.models.StopToGive
import com.zoonk.schools.api.models.StopToGiveLesson
import com.zoonk.schools.api.models.StopToGivePractice
import java.util.UUID

/** More than this is a course, and nobody finishes one beside their class's work. */
internal const val MOST_STOPS = 5

/** Nobody has two rows in one subject, so whoever is first in one names it. */
internal val PathRow.id: String get() = studentKeys.first()

internal val PathRow.isReady: Boolean get() = stops.all { it.state == FoundStop.State.READY }

/** Everybody in these rows, once however many subjects they'd have a path in. */
internal fun List<PathRow>.countStudents(): Int = flatMap { it.students }.distinctBy { it.enrollmentId }.size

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
