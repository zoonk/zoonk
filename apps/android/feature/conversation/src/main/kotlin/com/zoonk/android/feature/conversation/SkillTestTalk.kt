package com.zoonk.android.feature.conversation

import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.FilledTonalIconToggleButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.keepScreenOn
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.recode
import com.zoonk.android.feature.audio.MicrophoneOffNote
import com.zoonk.android.feature.livecall.CallSoFar
import com.zoonk.android.feature.livecall.LiveCall
import com.zoonk.android.feature.livecall.LiveCallClient
import com.zoonk.android.feature.livecall.LiveCallFailure
import com.zoonk.android.feature.livecall.LiveCallPhase
import com.zoonk.android.feature.livecall.LiveCallState
import com.zoonk.android.feature.livecall.LiveCallTask
import com.zoonk.android.feature.livecall.LiveConversationCalls
import com.zoonk.android.feature.questions.QuestionTitle
import com.zoonk.android.feature.skilltest.SkillTestCall
import com.zoonk.android.feature.skilltest.SkillTestCallScreen
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ICON_BUTTON_SHAPE
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.scaffold.TaskExitConfirmation
import com.zoonk.api.models.LanguageConversation
import com.zoonk.api.models.LanguageConversationIntro
import com.zoonk.api.models.LanguageConversationTurn
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import java.util.UUID

/** Nothing is checked while they talk: a test's call is graded whole, once it's handed in. */
private class SkillTestCalls(
    calls: LiveCallClient,
) : LiveCallClient by calls {
    override suspend fun checkObjectives(
        connectionId: UUID,
        turns: List<LanguageConversationTurn>,
    ) = null
}

/** The call of a language's test. Nothing of it is saved from here: our server hears it for itself. */
internal class SkillTestTalkViewModel(
    private val newCall: (LiveCallTask, CallSoFar) -> LiveCall,
    private val scope: CoroutineScope,
) : ViewModel() {
    var call by mutableStateOf<LiveCall?>(null)
        private set

    /** It ended, and nothing is left on the line: the sitting can hand it in. */
    var hasEnded by mutableStateOf(false)
        private set

    val permission = CallPermission()

    /** Once the microphone was allowed. A call that dropped goes on from where it was. */
    fun start(conversation: LanguageConversation) {
        val task = conversation.callTask ?: return
        val left = call
        left?.leave()
        hasEnded = false
        viewModelScope.launch {
            left?.settle()
            if (call !== left) return@launch
            val next = newCall(task, left?.soFar ?: CallSoFar())
            call = next
            next.start(microphone = true)
            next.state.first { it.phase == LiveCallPhase.Ended }
            if (call !== next) return@launch
            next.release()
            hasEnded = true
        }
    }

    /** A first call still ringing goes back to its intro; any other ends, on what was said. */
    fun end() {
        val current = call ?: return
        if (ringsFirst(current.state.value.phase, current.continuing)) {
            current.leave()
            call = null
        } else {
            current.hangUp()
        }
    }

    /** Another app over this one stops the call where it was, to go on with once they're back. */
    fun leave() {
        val current = call ?: return
        if (current.state.value.isOpen) current.leave()
    }

    /** What was handed in had no words in it, so the next call is a new one. */
    fun reset() {
        call = null
        hasEnded = false
    }

    override fun onCleared() {
        call?.leave()
    }
}

/**
 * The talk of a language's test (main's `SkillTestTalkScreen`): who's calling and what about, then the call alone, with no
 * transcript, no phrases and nothing to type in. It's heard out once it started, even past the sitting's own time.
 */
@Composable
fun SkillTestTalk(
    test: SkillTestCall,
    app: AppContainer,
) {
    val conversation = test.conversation
    val model =
        viewModel(key = "skill-test-call:${conversation.id}") {
            SkillTestTalkViewModel(
                newCall = { task, soFar ->
                    LiveCall(
                        task,
                        SkillTestCalls(LiveConversationCalls(conversation.id, app.api, app.cache)),
                        app.callTransports,
                        app.scope,
                        app.analytics,
                        soFar = soFar,
                    )
                },
                scope = app.scope,
            )
        }
    val activity = LocalActivity.current
    LifecycleEventEffect(Lifecycle.Event.ON_STOP) { if (activity?.isChangingConfigurations != true) model.leave() }
    if (model.hasEnded) {
        LaunchedEffect(Unit) {
            model.reset()
            test.onEnded(true)
        }
    }

    val intro = remember(conversation) { conversation.recode<LanguageConversation, LanguageConversationIntro>() }
    val launcher =
        rememberCallLauncher(model.permission, intro) {
            test.onStart()
            model.start(conversation)
        }
    val call = model.call
    val state = call?.state?.collectAsStateWithLifecycle()?.value
    val isFailed = state?.phase == LiveCallPhase.Failed
    if (isFailed) LaunchedEffect(call) { test.onStopped() }

    when {
        call == null || state == null -> Intro(test, launcher)
        isFailed -> Stopped(test, call, state, launcher) { model.reset() }
        else -> Live(test, state, call, model::end)
    }
}

@Composable
private fun Caller(
    conversation: LanguageConversation,
    isTalking: Boolean = false,
) {
    val character = conversation.character
    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        CharacterAvatar(character.name, talking = isTalking, side = 112.dp)
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(character.name, style = MaterialTheme.typography.titleLarge)
            Text(character.role, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        }
    }
}

@Composable
private fun Intro(
    test: SkillTestCall,
    launcher: CallLauncher,
) = test.frame(
    SkillTestCallScreen(
        note =
            if (test.isSilent && !launcher.micBlocked) {
                {
                    Text(
                        "${stringResource(R.string.skilltest_not_heard_title)}. ${stringResource(R.string.skilltest_not_heard)}",
                        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                        color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            } else {
                null
            },
        bar = {
            if (launcher.micBlocked) MicrophoneOffNote(stringResource(R.string.skilltest_microphone_off))
            TaskActions { width ->
                Button(onClick = launcher.start, modifier = width) {
                    Text(stringResource(R.string.conversation_call, test.conversation.character.name))
                }
            }
        },
        character = { Caller(test.conversation) },
    ) { QuestionTitle(test.conversation.situation, graded = false) },
)

/** With less than this left, ending is what the call does next anyway. */
private const val NEARLY_OVER_SECONDS = 10

@Composable
private fun Live(
    test: SkillTestCall,
    state: LiveCallState,
    call: LiveCall,
    onEnd: () -> Unit,
) {
    val left = (test.conversation.talkSeconds - state.elapsedSeconds).coerceAtLeast(0)
    val asks =
        if (!state.isOpen || ringsFirst(state.phase, call.continuing) || left <= NEARLY_OVER_SECONDS) {
            null
        } else {
            TaskExitConfirmation(
                title = stringResource(R.string.skilltest_end_title),
                description = stringResource(R.string.skilltest_end),
                confirm = stringResource(R.string.conversation_end),
                cancel = stringResource(R.string.conversation_keep_talking),
            )
        }
    var isAsking by rememberSaveable { mutableStateOf(false) }

    test.frame(
        SkillTestCallScreen(
            secondsLeft = left.takeIf { state.answered },
            leaving = SkillTestCallScreen.Leaving(onEnd, asks),
            bar = { LiveBar(test.conversation, state, onMute = call::toggleMute) { if (asks == null) onEnd() else isAsking = true } },
            character = { Box(Modifier.keepScreenOn()) { Caller(test.conversation, isTalking = state.characterTalking) } },
        ) { QuestionTitle(test.conversation.situation, graded = false) },
    )
    if (isAsking && asks != null) {
        AlertDialog(
            onDismissRequest = { isAsking = false },
            title = { Text(asks.title) },
            text = { Text(asks.description) },
            confirmButton = {
                TextButton(
                    onClick = {
                        isAsking = false
                        onEnd()
                    },
                ) { Text(asks.confirm) }
            },
            dismissButton = { TextButton(onClick = { isAsking = false }) { Text(asks.cancel) } },
        )
    }
}

@Composable
private fun LiveBar(
    conversation: LanguageConversation,
    state: LiveCallState,
    onMute: () -> Unit,
    onEnd: () -> Unit,
) = Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
    Column(Modifier.weight(1f)) { CallTurn(state, conversation.character.name, parts = emptyList()) }
    val isRinging = state.phase == LiveCallPhase.Connecting && !state.reconnecting
    val isLive = state.phase == LiveCallPhase.Live
    // Both hold their room from the first ring to the end, so the words beside them wrap alike and nothing on the page moves.
    FilledTonalIconToggleButton(
        checked = state.muted,
        onCheckedChange = { onMute() },
        modifier = Modifier.size(CONTROL_SIZE).then(if (isLive) Modifier else Modifier.reservesRoom()),
        enabled = isLive,
        shape = ICON_BUTTON_SHAPE,
        colors = muteColors(),
    ) {
        Icon(
            painterResource(if (state.muted) R.drawable.ic_mic_off else R.drawable.ic_mic),
            contentDescription = stringResource(R.string.conversation_mute),
        )
    }
    OutlinedButton(
        onClick = onEnd,
        modifier = if (state.isOpen) Modifier else Modifier.reservesRoom(),
        enabled = state.isOpen,
        leadingIcon = { ButtonIcon(R.drawable.ic_call_end) },
    ) {
        Text(stringResource(if (isRinging) R.string.conversation_cancel else R.string.conversation_end))
    }
}

@Composable
private fun Stopped(
    test: SkillTestCall,
    call: LiveCall,
    state: LiveCallState,
    launcher: CallLauncher,
    onLeft: () -> Unit,
) {
    val hasSpoken = call.hasCallToSave
    val (title, text) =
        when (state.failure) {
            LiveCallFailure.CallInProgress -> {
                R.string.conversation_in_progress_title to R.string.conversation_in_progress
            }

            LiveCallFailure.CallsPaused -> {
                R.string.conversation_paused_title to R.string.skilltest_leave_stopped
            }

            LiveCallFailure.Ended, LiveCallFailure.Limit -> {
                R.string.skilltest_call_over_title to R.string.skilltest_call_over
            }

            LiveCallFailure.Dropped -> {
                R.string.conversation_dropped_title to R.string.skilltest_call_dropped
            }

            else -> {
                (if (hasSpoken) R.string.conversation_dropped_title else R.string.conversation_not_connected_title) to
                    R.string.skilltest_call_dropped
            }
        }
    val isOver = state.failure == LiveCallFailure.Ended || state.failure == LiveCallFailure.Limit
    val finish = {
        onLeft()
        test.onEnded(hasSpoken)
    }
    test.frame(
        SkillTestCallScreen(
            bar = {
                if (launcher.micBlocked) MicrophoneOffNote(stringResource(R.string.skilltest_microphone_off))
                TaskActions { width ->
                    if (isOver) {
                        Button(onClick = finish, modifier = width) { Text(stringResource(R.string.skilltest_continue)) }
                    } else {
                        if (hasSpoken) OutlinedButton(onClick = finish) { Text(stringResource(R.string.skilltest_finish_here)) }
                        Button(onClick = launcher.start, modifier = width) { Text(stringResource(R.string.conversation_call_again)) }
                    }
                }
            },
        ) {
            CallOffMessage(stringResource(title)) {
                Text(stringResource(text), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
            }
        },
    )
}
