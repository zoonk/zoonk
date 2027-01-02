package com.zoonk.schools.data

import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.Resource
import com.zoonk.schools.R
import com.zoonk.schools.api.models.OpenRoomInput
import com.zoonk.schools.api.models.OpenTestRoomInput
import com.zoonk.schools.api.models.RoomToAsk
import com.zoonk.schools.api.models.SaveRoomInput
import com.zoonk.schools.api.models.SaveRoomInputAskedInner
import com.zoonk.schools.api.models.SaveRoomInputAskedInnerAnswersInner
import com.zoonk.schools.api.models.SeeClassGoalInput
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.datetime.LocalDate
import kotlinx.serialization.Serializable
import java.io.IOException
import java.util.UUID
import kotlin.time.Duration.Companion.hours

/** What a class is asked: a [skillId] of one of its subjects, or one test it was given. Null ones are the school's pick. */
@Serializable
data class RoomPlace(
    val classId: String,
    val classSubjectId: String? = null,
    val skillId: String? = null,
    val testId: String? = null,
)

/** What a class answered to one question, once the teacher showed the answer. */
class RoomKind(
    private val api: SchoolsClients,
) : WaitingKind<SaveRoomInput>("room", SaveRoomInput.serializer(), R.string.school_room_not_saved) {
    override suspend fun send(
        session: AuthenticatedSession,
        waiting: Waiting<SaveRoomInput>,
    ): Sent<SaveRoomInput> {
        api.ask(session) { teaching.saveRoom(UUID.fromString(waiting.key), waiting.content) }
        return Sent.Saved
    }
}

/** A teacher asking a whole class, with a signal or without one. */
class RoomStore(
    private val api: SchoolsClients,
    private val cache: AppCache,
    private val kept: KeptThings,
    private val waiting: WaitingChanges,
    private val kind: RoomKind,
    private val scope: CoroutineScope,
    /** What day it is at the school of a class, when this phone knows. */
    private val dayOf: (classId: String) -> LocalDate?,
    private val now: () -> Long = System::currentTimeMillis,
) {
    private val rooms =
        cache.keyed<RoomPlace, RoomToAsk>(Audience.SignedIn, setOf(SchoolDomain.Classes)) { session, place -> read(session!!, place) }
    private val writing = Mutex()
    private val mutableRun = MutableStateFlow<Pair<String, RoomRun>?>(null)

    /** The class being asked on this phone, with whose it is. */
    val run: StateFlow<Pair<String, RoomRun>?> = mutableRun.asStateFlow()

    /** Whether something of one run is only on this phone. */
    fun isWaiting(runId: String): Flow<Boolean> = waiting.of(kind).map { all -> all.any { it.place.startsWith(runId) } }

    fun room(place: RoomPlace): Resource<RoomToAsk> = rooms[place]

    private suspend fun read(
        session: AuthenticatedSession,
        place: RoomPlace,
    ): RoomToAsk? =
        if (place.testId != null) {
            api.ask(session) { tasks.openTestRoom(OpenTestRoomInput(place.testId.id())) }.data
        } else {
            val asked = OpenRoomInput(place.classId.id(), classSubjectId = place.classSubjectId?.id(), skillId = place.skillId?.id())
            api.ask(session) { tasks.openRoom(asked) }.data
        }

    /** How far a class is this week with what it does together, right after a round. Null when it has no goal, or no signal. */
    suspend fun goalOf(classId: String): Float? {
        val session = cache.session.current ?: return null
        return try {
            api
                .ask(session) { learning.seeClassGoal(SeeClassGoalInput(classId.id())) }
                .data
                ?.share
                ?.toFloat()
        } catch (_: ApiException) {
            null
        }
    }

    /** What this phone was in the middle of asking there, or had ready for a room with no signal. */
    suspend fun restore(place: RoomPlace) {
        val account = cache.session.current?.accountId ?: return
        try {
            if (mutableRun.value?.first != account) {
                val left = kept.read(runName(account), RoomRun.serializer()).firstOrNull()?.value
                if (left != null && mutableRun.value?.first != account) mutableRun.value = account to left
            }
            val ready = kept.read(readyPrefix(account), RoomToAsk.serializer()).map { it.value }
            ready
                .firstOrNull { it.classId == place.classId && place.classSubjectId in listOf(null, it.classSubjectId) }
                ?.takeIf { place.testId == null && place.skillId == null }
                ?.let { rooms[place].offer(it.askedOn(dayOf(it.classId))) }
        } catch (_: IOException) {
            // The school is asked.
        }
    }

    /** The one going on for [place], when it's recent enough to be the same lesson. */
    fun findOpen(place: RoomPlace): RoomRun? =
        mutableRun.value?.takeIf { it.first == cache.session.current?.accountId }?.second?.takeIf { run ->
            val room = run.room
            val isSame =
                if (place.testId != null) {
                    room.set?.testId == place.testId
                } else {
                    room.set?.testId == null && room.classId == place.classId && place.classSubjectId in listOf(null, room.classSubjectId)
                }
            isSame && now() - run.movedAtMillis < GOES_ON
        }

    fun start(
        room: RoomToAsk,
        usesCards: Boolean,
        teams: List<List<String>>,
    ) = put(RoomRun.start(room, usesCards, now(), teams))

    /** Everything done to the run on screen goes through here, so it's kept as it happens and sent as soon as it can't change. */
    fun change(change: (RoomRun) -> RoomRun) {
        val (account, before) = mutableRun.value ?: return
        val session = cache.session.current?.takeIf { it.accountId == account } ?: return
        val after = change(before)
        if (after == before) return
        put(after.copy(movedAtMillis = now()))
        for (asked in after.asked.filter { it.isShown && before.asked.none { one -> one.questionId == it.questionId && one.isShown } }) {
            waiting.put(kind, session, "${after.id}:${asked.questionId}", after.room.className) { after.toSend(asked) }
        }
    }

    /** Leaves a finished run, so the next opening asks something new. */
    fun close() {
        val (account, _) = mutableRun.value ?: return
        mutableRun.value = null
        onDisk { kept.forget(runName(account)) }
    }

    private fun put(run: RoomRun) {
        val account = cache.session.current?.accountId ?: return
        mutableRun.value = account to run
        onDisk { kept.keep(runName(account), account, RoomRun.serializer(), run.copy(room = run.room.withFirstNames())) }
    }

    private fun RoomRun.toSend(asked: AskedQuestion): SaveRoomInput =
        SaveRoomInput(
            asked =
                listOf(
                    SaveRoomInputAskedInner(
                        answers =
                            asked.answers.values.map {
                                SaveRoomInputAskedInnerAnswersInner(
                                    at = it.at,
                                    choice = it.choice.toLong(),
                                    enrollmentId = it.enrollmentId.id(),
                                    id = it.id.id(),
                                    via =
                                        if (it.isTapped) {
                                            SaveRoomInputAskedInnerAnswersInner.Via.TAP
                                        } else {
                                            SaveRoomInputAskedInnerAnswersInner.Via.CARD
                                        },
                                )
                            },
                        hands =
                            if (usesCards ||
                                isRace
                            ) {
                                null
                            } else {
                                question(asked).let { List(it) { choice -> (asked.hands[choice] ?: 0).toLong() } }
                            },
                        questionId = asked.questionId.id(),
                    ),
                ),
            by = room.seenBy.id(),
            classSubjectId = room.classSubjectId.id(),
            day = room.day,
            roomId = id.id(),
            sealed = set.sealed,
            teams = teams,
        )

    private fun RoomRun.question(asked: AskedQuestion) = find(asked.questionId)?.choices ?: 0

    /** Classes a room with no signal may ask, each with the day it is at its school. Each is read once a day. */
    suspend fun keepReady(places: Map<RoomPlace, LocalDate>) {
        val session = cache.session.current ?: return
        try {
            val ready = kept.read(readyPrefix(session.accountId), RoomToAsk.serializer()).map { it.value }
            for ((place, day) in places) {
                if (ready.any { it.classId == place.classId && it.classSubjectId == place.classSubjectId && it.day == day }) continue
                val room = read(session, place) ?: continue
                if (cache.session.current != session) return
                val name = "${readyPrefix(session.accountId)}${room.classId}:${room.classSubjectId}"
                kept.keep(name, session.accountId, RoomToAsk.serializer(), room.withFirstNames())
            }
        } catch (_: ApiException) {
            // The next opening tries again.
        } catch (_: IOException) {
            // A phone with no room left asks with a signal.
        }
    }

    /** What a class says counts for the day it's asked, and whoever was away when this phone read it may be back. */
    private fun RoomToAsk.askedOn(today: LocalDate?) =
        if (today == null || day == today) this else copy(day = today, students = students.map { it.copy(isAway = false) })

    private fun RoomToAsk.withFirstNames() =
        copy(students = students.map { it.copy(name = it.name.copy(full = it.name.kept, short = it.name.kept)) })

    private fun onDisk(write: suspend () -> Unit) {
        scope.launch {
            writing.withLock {
                try {
                    write()
                } catch (_: IOException) {
                    // It goes on from memory.
                }
            }
        }
    }

    private fun runName(account: String) = "run:$account"

    private fun readyPrefix(account: String) = "ready-room:$account:"

    private fun String.id(): UUID = UUID.fromString(this)

    private companion object {
        val GOES_ON = 1.hours.inWholeMilliseconds
    }
}
