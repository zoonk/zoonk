package com.zoonk.schools.data

import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.Resource
import com.zoonk.api.ApiJson
import com.zoonk.schools.R
import com.zoonk.schools.api.models.RollMark
import com.zoonk.schools.api.models.SeeRollInput
import com.zoonk.schools.api.models.SeeRollOutput
import com.zoonk.schools.api.models.SeeRollOutputCodesInner
import com.zoonk.schools.api.models.TakeAttendanceInput
import com.zoonk.schools.api.models.TakeAttendanceInputSeen
import com.zoonk.schools.api.models.TakeAttendanceOutput
import com.zoonk.schools.api.models.TakeAttendanceOutputUnseenInner
import kotlinx.coroutines.flow.Flow
import kotlinx.datetime.LocalDate
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import java.util.UUID
import kotlin.time.Clock

/** One class's attendance. Null [day] and [slot] are today's and the one that comes next, which the school picks. */
data class RollPlace(
    val classId: String,
    val day: LocalDate?,
    val slot: Long?,
)

/** A class's attendance on its way to the school. */
@Serializable
data class RollOnPhone(
    val input: TakeAttendanceInput,
    val codes: List<SeeRollOutputCodesInner>,
    val languages: List<String>,
    /** Each student the screen showed, by enrollment. */
    val names: Map<String, String>,
    val here: Int,
    val of: Int,
    /** What someone else saved meanwhile, when it says something different about a student. */
    val theirs: Theirs? = null,
    /** Saved without them, since they weren't on this screen or somebody is looking for them. */
    val unseen: List<TakeAttendanceOutputUnseenInner> = emptyList(),
) {
    @Serializable
    data class Theirs(
        val marks: List<RollMark>,
        val revision: Long,
        val takenBy: String?,
    )

    fun isOf(
        classId: String,
        day: LocalDate,
        slot: Long,
    ) = input.classId.toString() == classId && input.day == day && input.slot == slot
}

interface AttendanceApi {
    suspend fun roll(
        session: AuthenticatedSession,
        place: RollPlace,
    ): SeeRollOutput

    suspend fun take(
        session: AuthenticatedSession,
        key: String,
        input: TakeAttendanceInput,
    ): TakeAttendanceOutput
}

/** Saves a class's attendance whenever it gets there. [onSaved] puts what the school now has on the screens drawn from before. */
class RollKind(
    private val api: AttendanceApi,
    private val onSaved: (TakeAttendanceInput, TakeAttendanceOutput) -> Unit,
) : WaitingKind<RollOnPhone>("roll", RollOnPhone.serializer(), R.string.school_attendance_not_saved) {
    override fun isReady(content: RollOnPhone) = content.theirs == null && content.unseen.isEmpty()

    override suspend fun send(
        session: AuthenticatedSession,
        waiting: Waiting<RollOnPhone>,
    ): Sent<RollOnPhone> {
        val roll = waiting.content
        val saved =
            try {
                api.take(session, waiting.key, roll.input)
            } catch (e: ApiException) {
                return Sent.Asks(roll.copy(theirs = e.theirs ?: throw e))
            }
        onSaved(roll.input, saved)
        if (saved.unseen.isEmpty()) return Sent.Saved
        val seen = roll.input.seen.copy(marks = saved.marks, revision = saved.revision)
        val input = roll.input.copy(earlier = emptyList(), marks = saved.marks, seen = seen)
        return Sent.Asks(roll.copy(input = input, unseen = saved.unseen))
    }

    /** Somebody else changed the same class first, and said something else about somebody. */
    private val ApiException.theirs: RollOnPhone.Theirs?
        get() {
            val now = (details as? JsonObject)?.get("now")?.takeIf { reason == "changed" } ?: return null
            val roll = ApiJson.decodeFromJsonElement(SeeRollOutput.serializer(), now)
            return RollOnPhone.Theirs(roll.marks, roll.revision, roll.takenBy)
        }
}

/** Everyone who isn't simply here. */
val SeeRollOutput.marks: List<RollMark>
    get() = students.mapNotNull { student -> student.code?.let { RollMark(code = it, enrollmentId = student.enrollmentId.toUuid()) } }

private fun String.toUuid(): UUID = UUID.fromString(this)

class AttendanceStore(
    api: AttendanceApi,
    private val cache: AppCache,
    private val today: TodayStore,
    private val waiting: WaitingChanges,
    private val kind: RollKind,
    /** Today's classes as this phone kept them, for a room with no signal. */
    private val keptRolls: () -> List<SeeRollOutput>,
) {
    private val rolls =
        cache.keyed<RollPlace, SeeRollOutput>(Audience.SignedIn, setOf(SchoolDomain.Attendance)) { session, place ->
            api.roll(session!!, place)
        }

    /** What this phone still has to send, of whoever is signed in. */
    val onPhone: Flow<List<Waiting<RollOnPhone>>> = waiting.of(kind)

    fun roll(place: RollPlace): Resource<SeeRollOutput> = rolls[place].also { roll -> keptRoll(place)?.let(roll::offer) }

    private fun keptRoll(place: RollPlace) =
        keptRolls().firstOrNull {
            it.classId == place.classId && (place.day == null || it.day == place.day) && (place.slot == null || it.slot?.slot == place.slot)
        }

    /**
     * Says who isn't there: [marks] by enrollment, everybody else on the screen being here. The phone keeps it first and then sends
     * it. [seen] is what the screen was drawn from.
     */
    fun take(
        roll: SeeRollOutput,
        seen: TakeAttendanceInputSeen,
        marks: Map<String, String>,
        here: Int,
    ) {
        val slot = roll.slot ?: return
        val session = cache.session.current ?: return
        val input =
            TakeAttendanceInput(
                by = roll.seenBy.toUuid(),
                classId = roll.classId.toUuid(),
                classSubjectId = slot.classSubjectId?.toUuid(),
                day = roll.day,
                marks = marks.toMarks(),
                seen = seen,
                slot = slot.slot,
                takenAt = Clock.System.now(),
            )
        waiting.put(kind, session, "${roll.classId}:${roll.day}:${slot.slot}", roll.className) { before ->
            RollOnPhone(
                // One of this phone's own saves may have got there with nobody hearing so.
                input.copy(
                    earlier =
                        before
                            ?.let {
                                it.content.input.earlier
                                    .orEmpty() + it.key.toUuid()
                            }.orEmpty(),
                ),
                roll.codes,
                roll.languages,
                roll.students.associate { it.enrollmentId to it.name.short },
                here,
                roll.students.size,
            )
        }
    }

    /** What its person says to a question of ours, on top of what's saved now. */
    fun answer(
        asked: Waiting<RollOnPhone>,
        marks: Map<String, String>,
    ) {
        val session = cache.session.current?.takeIf { it.accountId == asked.accountId } ?: return
        waiting.put(kind, session, asked.place, asked.label) {
            val roll = asked.content
            val seen = roll.input.seen
            roll.copy(
                input =
                    roll.input.copy(
                        earlier = emptyList(),
                        marks = marks.toMarks(),
                        seen =
                            seen.copy(
                                marks = roll.theirs?.marks ?: seen.marks,
                                revision = roll.theirs?.revision ?: seen.revision,
                                students = seen.students + roll.unseen.map { it.enrollmentId.toUuid() },
                            ),
                    ),
                theirs = null,
                unseen = emptyList(),
            )
        }
    }

    private fun Map<String, String>.toMarks() = map { (id, code) -> RollMark(code = code, enrollmentId = id.toUuid()) }

    /** Puts what the school just saved on what was read before, with nothing asked again. */
    fun settle(
        input: TakeAttendanceInput,
        saved: TakeAttendanceOutput,
    ) {
        val classId = input.classId.toString()
        val codes = saved.marks.associate { it.enrollmentId.toString() to it.code }
        rolls.update({ it.classId == classId }) { roll ->
            val isThis = roll.day == input.day && roll.slot?.slot == input.slot
            if (roll.day != input.day) return@update roll
            val slots = roll.slots.map { if (it.slot == input.slot) it.copy(isTaken = true) else it }
            if (!isThis) return@update roll.copy(slots = slots)
            roll.copy(
                revision = saved.revision,
                slot = roll.slot?.copy(isTaken = true),
                slots = slots,
                students = roll.students.map { it.copy(code = codes[it.enrollmentId]) },
            )
        }
        today.settle(classId, input.day, input.slot, here = saved.here, of = saved.of)
        cache.invalidate(setOf(SchoolDomain.Classes))
    }
}

class LiveAttendanceApi(
    private val api: SchoolsClients,
) : AttendanceApi {
    override suspend fun roll(
        session: AuthenticatedSession,
        place: RollPlace,
    ): SeeRollOutput = api.ask(session) { attendance.seeRoll(SeeRollInput(place.classId.toUuid(), place.day, place.slot)) }.data

    override suspend fun take(
        session: AuthenticatedSession,
        key: String,
        input: TakeAttendanceInput,
    ): TakeAttendanceOutput = api.ask(session) { attendance.takeAttendance(key.toUuid(), input) }.data
}
