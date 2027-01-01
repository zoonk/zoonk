package com.zoonk.schools.today

import com.zoonk.schools.api.models.ClassState
import com.zoonk.schools.api.models.ListTodayOutput
import com.zoonk.schools.api.models.ListTodayOutputMeetingsInner
import com.zoonk.schools.api.models.ListTodayOutputMeetingsInnerRollTaken
import com.zoonk.schools.data.RollOnPhone
import com.zoonk.schools.data.Waiting
import java.time.Duration
import java.time.Instant
import kotlin.time.toJavaInstant

/** The next class shows this long before it starts, since the room fills up first. */
private val EARLY = Duration.ofMinutes(10)

/** Which class the clock is at, as the web's `pickNow` says it. */
class DayNow(
    private val meetings: List<ListTodayOutputMeetingsInner>,
    /** On now, or next when nothing is. Two at once when two schools gave the same hour. */
    val current: List<ListTodayOutputMeetingsInner>,
    val unsaid: List<ListTodayOutputMeetingsInner>,
    /** Over, and nobody said who was there. */
    val untaken: List<ListTodayOutputMeetingsInner>,
) {
    fun meetingForNote(key: String?): ListTodayOutputMeetingsInner? =
        key?.let { meetings.firstOrNull { meeting -> meeting.meetingKey == it } }
}

val ListTodayOutputMeetingsInner.meetingKey get() = "$classId:$classSubjectId:$day:$sessionSlot"

val ListTodayOutputMeetingsInner.start: Instant? get() = startsAt?.toJavaInstant()
val ListTodayOutputMeetingsInner.end: Instant? get() = endsAt?.toJavaInstant()
val ListTodayOutputMeetingsInner.isUntaken get() = roll != null && roll?.taken == null

/** One roll for the whole day is asked for once, however many of its classes went by. */
private val ListTodayOutputMeetingsInner.rollKey get() = classId to roll?.slot

fun overlaps(
    one: ListTodayOutputMeetingsInner,
    other: ListTodayOutputMeetingsInner,
): Boolean {
    val (start, end) = (one.start ?: return false) to (one.end ?: return false)
    return start < (other.end ?: return false) && (other.start ?: return false) < end
}

/** Its room is filling up, or it has no time to wait for. */
fun ListTodayOutputMeetingsInner.hasBegun(now: Instant): Boolean = start?.let { it.minus(EARLY) <= now } ?: true

/** A class nobody gave a time comes after the ones that have one, and may be on all day. */
fun pickNow(
    meetings: List<ListTodayOutputMeetingsInner>,
    now: Instant,
): DayNow {
    val (timed, untimed) = meetings.partition { it.start != null }
    val (over, ahead) = timed.partition { it.end?.isAfter(now) == false || it.finished }
    val (started, coming) = ahead.filter { it.hasBegun(now) }.partition { it.start!! <= now }
    val left = untimed.filterNot { it.finished }
    val first =
        started.firstOrNull { it.isUntaken || coming.isEmpty() } ?: coming.firstOrNull() ?: ahead.firstOrNull()
            ?: left.firstOrNull { it.isUntaken } ?: left.firstOrNull()
    val current = first?.let { listOf(it) + ahead.filter { other -> other !== it && overlaps(other, it) } }.orEmpty()
    val shown = current.map { it.rollKey }.toSet()
    return DayNow(
        meetings = meetings,
        current = current,
        unsaid =
            (over + started).filter {
                it !in current && it.classSubjectId != null && it.state == ClassState.PLANNED && it.plans.isNotEmpty() && !it.isUntaken
            },
        untaken = over.filter { it.isUntaken && it.rollKey !in shown }.distinctBy { it.rollKey },
    )
}

/** How it went is asked while the class packs up. */
private val WRAP_UP = Duration.ofMinutes(10)

private val ListTodayOutputMeetingsInner.finished get() = state != ClassState.PLANNED && !isUntaken

enum class DayStep { Ready, Attendance, HowItWent, Start }

/** A class's one next step on the phone. */
fun stepOf(
    meeting: ListTodayOutputMeetingsInner,
    now: Instant,
): DayStep {
    if (!meeting.hasBegun(now)) return DayStep.Ready
    if (meeting.isUntaken) return DayStep.Attendance
    val isEnding = meeting.end?.let { it.minus(WRAP_UP) <= now } ?: false
    return if (meeting.classSubjectId != null && meeting.state == ClassState.PLANNED && isEnding) DayStep.HowItWent else DayStep.Start
}

fun ListTodayOutput.withOwn(onPhone: List<Waiting<RollOnPhone>>): ListTodayOutput {
    if (onPhone.isEmpty()) return this
    val own =
        meetings.map { meeting ->
            val roll = meeting.roll ?: return@map meeting
            val mine = onPhone.firstOrNull { it.content.isOf(meeting.classId, meeting.day, roll.slot) }?.content ?: return@map meeting
            meeting.copy(roll = roll.copy(taken = ListTodayOutputMeetingsInnerRollTaken(mine.here.toLong(), mine.of.toLong())))
        }
    return copy(meetings = own)
}
