package com.zoonk.schools.app

import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import com.zoonk.android.data.AuthenticatedSession
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.time.Duration.Companion.seconds

/** On a line that carries nothing, whoever has the phone next would find the app still open. */
private val MOST_WAIT = 3.seconds

/** Logging out sends what waits first, and says what can't be, which stays here for whoever did it. */
@Stable
internal class Leaving(
    private val app: SchoolsContainer,
    private val session: AuthenticatedSession,
    private val scope: CoroutineScope,
    asked: MutableState<List<String>>,
) {
    /** The classes whose work is only on this phone, while somebody is being asked. */
    var unsent by asked
        private set

    fun sendThenLeave() {
        if (waiting().isEmpty()) return leave()
        scope.launch {
            withTimeoutOrNull(MOST_WAIT) { app.waiting.sendAll() }
            unsent = waiting()
            if (unsent.isEmpty()) leave()
        }
    }

    fun leave() {
        unsent = emptyList()
        app.sessions.signOut(session)
    }

    fun stay() {
        unsent = emptyList()
    }

    private fun waiting() =
        app.waiting
            .leftBy(session.accountId)
            .map { it.label }
            .distinct()
}

@Composable
internal fun rememberLeaving(
    app: SchoolsContainer,
    session: AuthenticatedSession,
): Leaving {
    val scope = rememberCoroutineScope()
    // The question stays while the phone turns or changes its colors.
    val asked = rememberSaveable(session.localId) { mutableStateOf(emptyList<String>()) }
    return remember(app, session, asked) { Leaving(app, session, scope, asked) }
}
