package com.zoonk.schools.attendance

import com.zoonk.schools.api.models.SeeRollOutput
import com.zoonk.schools.api.models.SeeRollOutputCodesInner
import com.zoonk.schools.api.models.SeeRollOutputCodesInner.Meaning

/** A student's enrollment to the code of what they are. Whoever isn't in it is simply here. */
internal typealias RollMarks = Map<String, String>

/** What a teacher changed of one student: what the screen said when they tapped, and what they say. Null is here. */
internal data class Tap(
    val was: String?,
    val now: String?,
)

/** By enrollment. They stay on top when a newer roll comes in under them. */
internal typealias RollTaps = Map<String, Tap>

/** The roll with each tapped student as [codeOf] reads their tap. */
internal fun RollMarks.with(
    taps: RollTaps,
    codeOf: (Tap) -> String?,
): RollMarks =
    toMutableMap().also { all ->
        for ((id, tap) in taps) {
            val code = codeOf(tap)
            if (code == null) all.remove(id) else all[id] = code
        }
    }

/** The taps that make a roll of [marks] say [next]. */
internal fun RollTaps.toSay(
    next: RollMarks,
    marks: RollMarks,
): RollTaps {
    val shown = marks.with(this, Tap::now)
    val changed = (shown.keys + next.keys).filter { shown[it] != next[it] }
    return this + changed.associateWith { id -> Tap(was = if (id in this) getValue(id).was else marks[id], now = next[id]) }
}

internal fun List<SeeRollOutputCodesInner>.find(meaning: Meaning) = firstOrNull { it.meaning == meaning }

/** What a first tap says of somebody. */
internal val List<SeeRollOutputCodesInner>.away get() = find(Meaning.UNEXCUSED) ?: firstOrNull()

/** Whoever is here all the same, such as someone late or on a school trip. */
internal val SeeRollOutputCodesInner?.isHere get() = this == null || meaning == Meaning.LATE || meaning == Meaning.PRESENT

/**
 * What a look at a class holding up its cards says: whoever was seen is here, and whoever wasn't is away unless they had a mark already,
 * such as a family's word that they'd be out. The teacher still puts it right by hand, and nothing counts until "Done".
 */
internal fun SeeRollOutput.markFromCards(
    marks: RollMarks,
    seen: Set<String>,
): RollMarks =
    students
        .mapNotNull { student ->
            val id = student.enrollmentId
            val code = marks[id]
            val after = if (id in seen) code?.takeIf { codes.of(it).isHere } else code ?: codes.away?.key
            after?.let { id to it }
        }.toMap()

/** Everyone but who's away, for any reason. */
internal fun SeeRollOutput.countHere(marks: RollMarks): Int = students.count { student -> codes.of(marks[student.enrollmentId]).isHere }

internal fun List<SeeRollOutputCodesInner>.of(key: String?) = firstOrNull { it.key == key }
