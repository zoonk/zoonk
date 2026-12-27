package com.zoonk.schools.today

import com.zoonk.schools.api.models.ClassState
import com.zoonk.schools.api.models.ListTodayOutputMeetingsInner
import java.time.Duration
import java.time.Instant
import kotlin.time.toJavaInstant

/** The next class shows this long before it starts, since the room fills up first. */
private val EARLY = Duration.ofMinutes(10)

/** Which class the clock is at, as the web's `pickNow` says it. */
internal data class DayNow(
    /** On now, or next when nothing is. Two at once when two schools gave the same hour. */
    val current: List<ListTodayOutputMeetingsInner>,
    val later: List<ListTodayOutputMeetingsInner>,
    /** Over, and nobody said who was there. */
    val untaken: List<ListTodayOutputMeetingsInner>,
)

private val ListTodayOutputMeetingsInner.start: Instant? get() = startsAt?.toJavaInstant()
private val ListTodayOutputMeetingsInner.end: Instant? get() = endsAt?.toJavaInstant()
private val ListTodayOutputMeetingsInner.isUntaken get() = roll != null && roll?.taken == null

/** One roll for the whole day is asked for once, however many of its classes went by. */
private val ListTodayOutputMeetingsInner.rollKey get() = classId to roll?.slot

internal fun overlaps(
    one: ListTodayOutputMeetingsInner,
    other: ListTodayOutputMeetingsInner,
): Boolean {
    val (start, end) = (one.start ?: return false) to (one.end ?: return false)
    return start < (other.end ?: return false) && (other.start ?: return false) < end
}

/** Its room is filling up, or it has no time to wait for. */
internal fun ListTodayOutputMeetingsInner.hasBegun(now: Instant): Boolean = start?.let { it.minus(EARLY) <= now } ?: true

/** A class nobody gave a time comes after the ones that have one, and may be on all day. */
internal fun pickNow(
    meetings: List<ListTodayOutputMeetingsInner>,
    now: Instant,
): DayNow {
    val (timed, untimed) = meetings.partition { it.start != null }
    val (over, ahead) = timed.partition { meeting -> meeting.end?.let { it <= now } ?: false }
    val on = ahead.filter { it.hasBegun(now) }
    // While one class ends, the next one's ten minutes have begun: the one still on comes first.
    val started = on.filter { it.start!! <= now }
    val first = started.ifEmpty { on }.firstOrNull() ?: ahead.firstOrNull() ?: untimed.firstOrNull { it.isUntaken } ?: untimed.firstOrNull()
    val current = first?.let { listOf(it) + ahead.filter { other -> other !== it && overlaps(other, it) } }.orEmpty()
    val shown = current.map { it.rollKey }.toSet()
    return DayNow(
        current = current,
        later = (ahead + untimed).filter { meeting -> current.none { it === meeting } },
        untaken = over.filter { it.isUntaken && it.rollKey !in shown }.distinctBy { it.rollKey },
    )
}

/** How it went is asked while the class packs up. */
private val WRAP_UP = Duration.ofMinutes(10)

internal enum class DayStep { Attendance, HowItWent }

/** A class's one next step on the phone. */
internal fun stepOf(
    meeting: ListTodayOutputMeetingsInner,
    now: Instant,
): DayStep? {
    if (meeting.isUntaken) return DayStep.Attendance
    val isEnding = meeting.end?.let { it.minus(WRAP_UP) <= now } ?: false
    return DayStep.HowItWent.takeIf { meeting.classSubjectId != null && meeting.state == ClassState.PLANNED && isEnding }
}
