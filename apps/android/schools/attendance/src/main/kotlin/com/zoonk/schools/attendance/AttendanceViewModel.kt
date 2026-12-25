package com.zoonk.schools.attendance

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import com.zoonk.schools.api.models.RollMark
import com.zoonk.schools.api.models.SeeRollOutput
import com.zoonk.schools.api.models.SeeRollOutputCodesInner
import com.zoonk.schools.api.models.TakeAttendanceInputSeen
import com.zoonk.schools.data.AttendanceStore
import com.zoonk.schools.data.RollOnPhone
import com.zoonk.schools.data.RollPlace
import com.zoonk.schools.data.Waiting
import com.zoonk.schools.data.marks
import kotlinx.datetime.LocalDate
import java.util.UUID

/** What the screen starts from: what this phone last said about the class, or else what the school has. */
internal class RollBase(
    private val roll: SeeRollOutput,
    val waiting: Waiting<RollOnPhone>?,
) {
    /** Somebody said "Done" before, so no marks means everyone was here. */
    val isTaken = waiting != null || roll.revision > 0
    val marks: RollMarks = (waiting?.content?.input?.marks ?: roll.marks).associate { it.enrollmentId.toString() to it.code }

    /** Under a tap the school hears what the screen said then, so it can ask when somebody said otherwise since. */
    fun seenUnder(taps: RollTaps): TakeAttendanceInputSeen {
        val shown = roll.students.map { UUID.fromString(it.enrollmentId) }
        val before = waiting?.content?.input?.seen
        if (before != null) return before.copy(students = shown)
        val was = marks.with(taps, Tap::was).map { (id, code) -> RollMark(code = code, enrollmentId = UUID.fromString(id)) }
        return TakeAttendanceInputSeen(was, roll.revision, shown)
    }
}

/** Who's missing in one class. Nothing counts until "Done", and another day or lesson starts with none of this one's taps. */
class AttendanceViewModel(
    private val store: AttendanceStore,
    first: RollPlace,
    private val saved: SavedStateHandle,
) : ViewModel() {
    internal var place by mutableStateOf(
        RollPlace(first.classId, saved.get<String>(DAY)?.let(LocalDate::parse) ?: first.day, saved[SLOT] ?: first.slot),
    )
        private set

    private var taps by mutableStateOf(restoreTaps())

    /** Whoever was tapped last, unless a second tap brought them back. */
    internal var pickedId by mutableStateOf<String?>(saved[PICKED])
        private set

    /** Whose cards the camera has seen. Null while it's closed. */
    internal var seen by mutableStateOf<Set<String>?>(null)
        private set

    internal val onPhone = store.onPhone

    internal fun roll() = store.roll(place)

    internal fun marksOver(base: RollBase): RollMarks = base.marks.with(taps, Tap::now)

    internal fun mark(
        base: RollBase,
        enrollmentId: String,
        code: SeeRollOutputCodesInner?,
    ) {
        val before = marksOver(base)
        keep(taps.toSay(if (code == null) before - enrollmentId else before + (enrollmentId to code.key), base.marks))
        pick(enrollmentId.takeIf { code != null })
    }

    internal fun openCards() {
        pick(null)
        seen = emptySet()
    }

    internal fun see(enrollmentIds: Collection<String>) {
        seen = seen?.plus(enrollmentIds)
    }

    internal fun closeCards() {
        seen = null
    }

    /** The faces then say who's missing, to be put right with a tap before "Done". */
    internal fun keepCards(
        roll: SeeRollOutput,
        base: RollBase,
    ) {
        seen?.let { keep(taps.toSay(roll.markFromCards(marksOver(base), it), base.marks)) }
        seen = null
    }

    internal fun open(
        day: LocalDate,
        slot: Long?,
    ) {
        place = RollPlace(place.classId, day, slot)
        saved[DAY] = day.toString()
        saved[SLOT] = slot
        keep(emptyMap())
        pick(null)
    }

    internal fun finish(
        roll: SeeRollOutput,
        base: RollBase,
    ) {
        val marks = marksOver(base)
        store.take(roll, base.seenUnder(taps), marks, roll.countHere(marks))
        keep(emptyMap())
        pick(null)
    }

    private fun keep(next: RollTaps) {
        taps = next
        saved[WAS] = HashMap(next.mapValues { it.value.was })
        saved[NOW] = HashMap(next.mapValues { it.value.now })
    }

    private fun restoreTaps(): RollTaps {
        val was = saved.get<Map<String, String?>>(WAS).orEmpty()
        return saved.get<Map<String, String?>>(NOW).orEmpty().mapValues { (id, now) -> Tap(was[id], now) }
    }

    private fun pick(id: String?) {
        pickedId = id
        saved[PICKED] = id
    }

    private companion object {
        const val DAY = "day"
        const val SLOT = "slot"
        const val WAS = "was"
        const val NOW = "now"
        const val PICKED = "picked"
    }
}
