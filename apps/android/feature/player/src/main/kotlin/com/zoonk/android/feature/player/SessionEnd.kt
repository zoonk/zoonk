package com.zoonk.android.feature.player

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import com.zoonk.android.R
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import java.util.UUID

enum class SessionStep { Continue, Stop }

@Immutable
data class SessionMove(
    val pending: SessionStep? = null,
    val failed: SessionStep? = null,
    val busy: Boolean = false,
)

@Stable
class SessionMover(
    private val steps: SessionSteps?,
    private val scope: CoroutineScope,
) {
    private var pending by mutableStateOf<SessionStep?>(null)

    /** Leaving ends the visit, and with it the wait on its request: the screen shown next starts free. */
    val visit = Visit(onEnd = { pending = null })
    val route = visit.outcome<AppRoute>()
    private val failure = visit.outcome<SessionStep>()

    val move: SessionMove get() = SessionMove(pending, failure.value, pending != null || route.value != null)

    fun continueSession(sessionId: UUID) {
        val session = steps ?: return
        continueWith { session.continueSession(sessionId) }
    }

    fun continueWith(start: suspend () -> MutationResult<AppRoute>) = move(SessionStep.Continue, start)

    fun stop(sessionId: UUID) {
        val session = steps ?: return
        move(SessionStep.Stop) { session.stop(sessionId) }
    }

    private fun move(
        step: SessionStep,
        write: suspend () -> MutationResult<AppRoute>,
    ) {
        if (move.busy) return
        val started = visit.number
        pending = step
        failure.clear()
        scope.launch {
            try {
                when (val result = write()) {
                    is MutationResult.Done -> route.send(started, result.value)
                    is MutationResult.Failed -> failure.send(started, step)
                    MutationResult.Obsolete -> Unit
                }
            } finally {
                if (started == visit.number) pending = null
            }
        }
    }
}

@Composable
fun SessionMoveEffects(
    mover: SessionMover?,
    onLeave: (AppRoute) -> Unit,
) {
    if (mover == null) return
    VisitOf(mover.visit)
    ActOn(mover.route, onLeave)
}

fun AppNavigator.leaveTaskFor(route: AppRoute) {
    closeTask()
    if (route == AppRoute.Today) showRoot(AppTab.Today) else open(route)
}

@Composable
fun SessionMoveFailure(failed: SessionStep) {
    Text(
        stringResource(if (failed == SessionStep.Stop) R.string.player_stop_failed else R.string.player_next_step_failed),
        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodyMedium,
    )
}
