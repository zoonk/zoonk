package com.zoonk.schools.data

import com.zoonk.android.data.LoadState
import com.zoonk.schools.api.models.OpenMyDayOutput
import java.io.IOException

/** A student's day as the school last said it, so it opens at once, and a test they began opens again with no signal. */
class KeptOwnDay(
    private val kept: KeptThings,
    private val sessions: SchoolSessions,
    private val today: TodayStore,
) {
    private var held: OpenMyDayOutput? = null

    /** What the last opening left, before anything is asked of the school. */
    suspend fun restore() {
        val account = sessions.current?.accountId ?: return
        val day =
            try {
                kept.read(nameOf(account), OpenMyDayOutput.serializer()).firstOrNull()?.value ?: return
            } catch (_: IOException) {
                return
            }
        if (sessions.current?.accountId != account) return
        held = day
        today.student.offer(day)
    }

    /** Keeps each one the school says, until it's cancelled. */
    suspend fun follow() {
        today.student.state.collect { shown ->
            val day = (shown as? LoadState.Loaded)?.value?.takeIf { it != held } ?: return@collect
            val account = sessions.current?.accountId ?: return@collect
            held = day
            try {
                kept.keep(nameOf(account), account, OpenMyDayOutput.serializer(), day)
            } catch (_: IOException) {
                // In memory until the app closes.
            }
        }
    }

    private fun nameOf(account: String) = "own-day:$account"
}
