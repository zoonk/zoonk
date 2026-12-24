package com.zoonk.schools.attendance

import com.zoonk.schools.api.models.SeeRollOutput
import com.zoonk.schools.api.models.SeeRollOutputCodesInner
import com.zoonk.schools.api.models.SeeRollOutputCodesInner.Meaning

/** A student's enrollment to the code of what they are. Whoever isn't in it is simply here. */
internal typealias RollMarks = Map<String, String>

internal fun List<SeeRollOutputCodesInner>.find(meaning: Meaning) = firstOrNull { it.meaning == meaning }

/** What a first tap says of somebody. */
internal val List<SeeRollOutputCodesInner>.away get() = find(Meaning.UNEXCUSED) ?: firstOrNull()

/** Whoever is here all the same, such as someone late or on a school trip. */
internal val SeeRollOutputCodesInner?.isHere get() = this == null || meaning == Meaning.LATE || meaning == Meaning.PRESENT

/** Everyone but who's away, for any reason. */
internal fun SeeRollOutput.countHere(marks: RollMarks): Int = students.count { student -> codes.of(marks[student.enrollmentId]).isHere }

internal fun List<SeeRollOutputCodesInner>.of(key: String?) = firstOrNull { it.key == key }
