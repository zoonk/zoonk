package com.zoonk.android.feature.conversation

import androidx.compose.foundation.layout.Box
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.TrackShown
import com.zoonk.android.feature.livecall.LiveCallFailure
import com.zoonk.android.feature.subscription.LogInAction
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.comesBackLine
import com.zoonk.android.ui.components.hasWayOn
import com.zoonk.android.ui.components.limitLifted
import com.zoonk.android.ui.components.limitWords
import com.zoonk.android.ui.components.needsAccount

internal class CallProblemActions(
    val onClose: () -> Unit,
    val onRetry: () -> Unit,
    val onCreateAccount: () -> Unit,
    val onSubscribe: () -> Unit,
)

/** Main's `CallProblem`: what stopped a call before its result, in the learner's words, with the one way on. */
@Composable
internal fun CallProblem(
    failure: LiveCallFailure,
    limit: Limit.Reached?,
    title: String,
    actions: CallProblemActions,
) {
    when (failure) {
        LiveCallFailure.Limit -> {
            val reached = limit ?: Limit.Reached(LimitTier.Plus, LimitPeriod.Day)
            val lifted = limitLifted(reached)
            val (label, onClick) =
                when {
                    lifted -> R.string.conversation_start to actions.onRetry
                    reached.needsAccount -> R.string.limit_create_account to actions.onCreateAccount
                    reached.hasWayOn -> R.string.subscription_subscribe to actions.onSubscribe
                    else -> R.string.navigation_back to actions.onClose
                }
            // One call site whatever the action, so the message keeps its held title room when the day comes.
            Problem(title, actions.onClose, actions = {
                if (!lifted && reached.hasWayOn && !reached.needsAccount) TrackShown(AnalyticsEvent.SubscriptionGateShown)
                TaskActions { main ->
                    if (!lifted && reached.needsAccount) LogInAction(actions.onCreateAccount)
                    Button(onClick = onClick, modifier = main) { Text(stringResource(label)) }
                }
            }) { CallLimitMessage(reached, actions.onCreateAccount, actions.onSubscribe, inBar = true) }
        }

        LiveCallFailure.Ended -> {
            ProblemWithBack(title, actions.onClose) {
                ProblemMessage(stringResource(R.string.conversation_ended_title), stringResource(R.string.conversation_ended))
            }
        }

        LiveCallFailure.CallsPaused -> {
            ProblemWithBack(title, actions.onClose) {
                ProblemMessage(stringResource(R.string.conversation_paused_title), stringResource(R.string.conversation_paused))
            }
        }

        LiveCallFailure.CallInProgress -> {
            Problem(title, actions.onClose, actions = {
                Button(
                    onClick = actions.onRetry,
                    modifier = Modifier.barAction(),
                ) { Text(stringResource(R.string.conversation_try_again)) }
            }) {
                ProblemMessage(
                    stringResource(R.string.conversation_in_progress_title),
                    stringResource(R.string.conversation_in_progress),
                )
            }
        }

        LiveCallFailure.Connect, LiveCallFailure.Dropped, LiveCallFailure.PlusRequired -> {
            Problem(title, actions.onClose, actions = {
                Button(
                    onClick = actions.onRetry,
                    modifier = Modifier.barAction(),
                ) { Text(stringResource(R.string.conversation_try_again)) }
            }) {
                ProblemMessage(
                    stringResource(R.string.conversation_not_connected_title),
                    stringResource(R.string.conversation_not_connected),
                )
            }
        }
    }
}

/** Never says how much call time a plan has. */
@Composable
internal fun CallLimitMessage(
    limit: Limit.Reached,
    onCreateAccount: () -> Unit,
    onSubscribe: () -> Unit,
    modifier: Modifier = Modifier,
    inBar: Boolean = false,
) {
    if (!inBar) {
        LimitNotice(limit, LimitSubject.Calls, onCreateAccount, onSubscribe, modifier)
        return
    }
    CallOffMessage(callLimitTitle(limit) ?: stringResource(R.string.limit_call_time_back), modifier) {
        comesBackLine(limit)?.let {
            Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
        }
    }
}

/** What ran out, or none once its day has come. */
@Composable
internal fun callLimitTitle(limit: Limit.Reached): String? = limitWords(limit, LimitSubject.Calls).title

@Composable
private fun ProblemMessage(
    title: String,
    text: String,
) {
    CallOffMessage(title) {
        Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
    }
}

@Composable
private fun ProblemWithBack(
    title: String,
    onClose: () -> Unit,
    content: @Composable () -> Unit,
) {
    Problem(title, onClose, actions = {
        Button(onClick = onClose, modifier = Modifier.barAction()) { Text(stringResource(R.string.navigation_back)) }
    }, content = content)
}

@Composable
private fun Problem(
    title: String,
    onClose: () -> Unit,
    actions: @Composable () -> Unit,
    content: @Composable () -> Unit,
) {
    CallFrame(title = { CallTitle(title) }, onClose = onClose, bottomBar = actions, lonePage = true) {
        item(key = "problem") { Box(Modifier.callItem()) { content() } }
    }
}
