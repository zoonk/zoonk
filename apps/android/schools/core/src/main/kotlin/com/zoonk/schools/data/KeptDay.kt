package com.zoonk.schools.data

import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.schools.api.models.OpenKeptDayOutput
import com.zoonk.schools.api.models.SeeRollOutput
import kotlinx.datetime.LocalDate
import java.io.IOException
import java.time.Instant
import kotlin.time.Duration.Companion.minutes

/**
 * A teacher's classes of today and tomorrow and who's in each, kept on the phone so they open at once and in a room with no signal.
 * First names only, two days at most, and renewed whenever the app is open.
 */
class KeptDay(
    private val api: suspend (AuthenticatedSession) -> OpenKeptDayOutput?,
    private val kept: KeptThings,
    private val sessions: SchoolSessions,
    private val today: TodayStore,
    /** What else a day of these classes needs with no signal. */
    private val onRenewed: suspend (OpenKeptDayOutput) -> Unit,
    private val now: () -> Long = System::currentTimeMillis,
) {
    private var held: Pair<String, OpenKeptDayOutput>? = null
    private var renewed: Pair<String, Long>? = null

    /** Of whoever is signed in. */
    private val own get() = held?.takeIf { it.first == sessions.current?.accountId }?.second

    /** Today's, by each school's own clock. */
    val rolls: List<SeeRollOutput>
        get() {
            val day = own ?: return emptyList()
            val days = day.today.schools.daysAt(Instant.ofEpochMilli(now()))
            return day.rolls.filter { days[it.schoolId] == it.day }
        }

    /** What day it is at the school of one class. Null for someone this phone keeps no day for. */
    fun dayOf(classId: String): LocalDate? {
        val day = own?.today ?: return null
        val schoolId = day.meetings.firstOrNull { it.classId == classId }?.schoolId ?: day.schools.firstOrNull()?.id
        return day.schools.daysAt(Instant.ofEpochMilli(now()))[schoolId]
    }

    /** What the last opening left, before anything is asked of the school. */
    suspend fun restore() {
        val account = sessions.current?.accountId ?: return
        val day =
            try {
                kept.read(nameOf(account), OpenKeptDayOutput.serializer()).firstOrNull()?.value ?: return
            } catch (_: IOException) {
                return
            }
        if (sessions.current?.accountId == account) show(account, day)
    }

    /** [isChanged] once somebody's attendance was saved, which the one kept doesn't say. */
    suspend fun renew(isChanged: Boolean = false) {
        val session = sessions.current ?: return
        val account = session.accountId
        val person = (sessions.state.value as? SchoolSessionState.SignedIn)?.person
        val works = person?.who?.schools?.any { it.roles.isNotEmpty() } ?: false
        if (!works || (!isChanged && isFresh(account))) return
        try {
            val day = api(session)
            renewed = account to now()
            if (day == null) return kept.forget(nameOf(account))
            // They may have logged out meanwhile, and then nothing of theirs is written again.
            if (sessions.current?.accountId != account) return
            show(account, day)
            kept.keep(nameOf(account), account, OpenKeptDayOutput.serializer(), day)
            if (!isChanged) onRenewed(day)
        } catch (_: ApiException) {
            // It's the one this phone already had.
        } catch (_: IOException) {
            // In memory until the app closes.
        }
    }

    private fun show(
        account: String,
        day: OpenKeptDayOutput,
    ) {
        held = account to day
        today.teacher.offer(day.today)
    }

    private fun isFresh(account: String) = renewed?.let { it.first == account && now() - it.second < FRESH } ?: false

    private fun nameOf(account: String) = "day:$account"

    private companion object {
        val FRESH = 10.minutes.inWholeMilliseconds
    }
}
