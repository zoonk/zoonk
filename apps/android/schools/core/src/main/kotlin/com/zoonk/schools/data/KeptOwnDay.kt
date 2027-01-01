package com.zoonk.schools.data

import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.hasContent
import com.zoonk.schools.api.models.OpenMyDayOutput
import com.zoonk.schools.api.models.SeeTalkOutput
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.serialization.KSerializer
import java.io.IOException

/**
 * A student's day as the school last said it, so it opens at once, and a test they began opens again with no signal. With it, the
 * free lines somebody can call: they're needed most by whoever has no signal and never opened that page before.
 */
class KeptOwnDay(
    kept: KeptThings,
    sessions: SchoolSessions,
    today: TodayStore,
    private val talk: Resource<SeeTalkOutput>,
) {
    private val day = KeptRead("own-day", OpenMyDayOutput.serializer(), today.student, kept, sessions) { it }

    // Who's there and who's coming changes by the minute.
    private val lines =
        KeptRead("own-lines", SeeTalkOutput.serializer(), talk, kept, sessions) {
            it.copy(asked = null, helper = null, helpers = emptyList(), isAnybodyThere = false)
        }

    /** What the last opening left, before anything is asked of the school. */
    suspend fun restore() {
        day.restore()
        lines.restore()
    }

    /** Keeps each one the school says, until it's cancelled. */
    suspend fun follow() =
        coroutineScope {
            launch { lines.follow() }
            day.follow(onKept = { if (!talk.state.value.hasContent) talk.load() })
        }
}

/** One read's last answer, sealed on the phone for its own person. */
private class KeptRead<T : Any>(
    private val name: String,
    private val serializer: KSerializer<T>,
    private val read: Resource<T>,
    private val kept: KeptThings,
    private val sessions: SchoolSessions,
    private val toKeep: (T) -> T,
) {
    private var held: T? = null

    suspend fun restore() {
        val account = sessions.current?.accountId ?: return
        val left =
            try {
                kept.read(nameOf(account), serializer).firstOrNull()?.value ?: return
            } catch (_: IOException) {
                return
            }
        if (sessions.current?.accountId != account) return
        held = left
        read.offer(left)
    }

    suspend fun follow(onKept: suspend () -> Unit = {}) {
        read.state.collect { shown ->
            val said = (shown as? LoadState.Loaded)?.value?.let(toKeep)
            val account = sessions.current?.accountId
            if (said == null || account == null) {
                // Whoever comes next, the same child too, has nothing kept: leaving took it away.
                held = null
                return@collect
            }
            if (said == held) return@collect
            held = said
            try {
                kept.keep(nameOf(account), account, serializer, said)
            } catch (_: IOException) {
                // In memory until the app closes.
            }
            onKept()
        }
    }

    private fun nameOf(account: String) = "$name:$account"
}
