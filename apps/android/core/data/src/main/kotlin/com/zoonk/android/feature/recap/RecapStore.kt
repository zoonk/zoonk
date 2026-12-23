package com.zoonk.android.feature.recap

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.api.models.WeeklyRecap
import kotlinx.datetime.LocalDate
import java.util.UUID

fun interface RecapApi {
    /** The week that holds [day], in the device's [timeZone], with [goalId]'s finished stages. */
    suspend fun weeklyRecap(
        session: AuthenticatedSession,
        goalId: UUID,
        day: LocalDate,
        timeZone: String,
    ): WeeklyRecap
}

class RecapStore(
    api: RecapApi,
    cache: AppCache,
    timeZone: () -> String,
) {
    /** By goal, whose finished stages it holds, and a day of the week. */
    val weeklyRecap =
        cache.keyed<Pair<UUID, LocalDate>, WeeklyRecap>(
            Audience.SignedIn,
            setOf(DataDomain.UserProgress, DataDomain.Goals),
        ) { session, (goalId, day) ->
            session?.let { api.weeklyRecap(it, goalId, day, timeZone()) }
        }
}
