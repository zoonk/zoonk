package com.zoonk.android.feature.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ContentWritingWait
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.catalog.toUuidOrNull
import com.zoonk.android.feature.session.StudyBlockSkipAction
import com.zoonk.android.feature.session.studyBlockSkip
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.WritingWait
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.api.models.LanguageCheckpointCall
import com.zoonk.api.models.LanguageCheckpointCallIntro
import com.zoonk.api.models.LanguageCheckpointCallPreparing
import kotlinx.coroutines.launch
import java.util.UUID

/** The call a checkpoint opened, with the microphone answer from its Start; null when it opens on its own intro. */
data class OpenedCall(
    val conversationId: UUID,
    val startWith: Boolean?,
)

/** A language checkpoint's start, from the learner's tap. */
class CheckpointCallModel(
    private val blockId: UUID,
    private val store: ConversationStore,
) : ViewModel() {
    enum class Start { Idle, Starting, Failed, PlusRequired }

    val visit =
        Visit {
            writing.clear()
            start = Start.Idle
        }

    val call = store.checkpointCall(blockId)

    var start by mutableStateOf(Start.Idle)
        private set

    var opened by mutableStateOf<OpenedCall?>(null)
        private set

    val writing = store.writingWaits.create(GenerationKind.ConversationCall, viewModelScope)

    /**
     * [microphone] is the learner's answer on the intro's Start; a call being prepared opens on its
     * own intro. The intro shows only once the call is written, so a run answering its Start means
     * it isn't any more: the checkpoint is read again, which then offers to get it ready.
     */
    fun start(microphone: Boolean?) = start(microphone, visit.number)

    private fun start(
        microphone: Boolean?,
        asked: Int,
    ) {
        start = Start.Starting
        viewModelScope.launch {
            val started = store.startCheckpoint(blockId)
            if (asked != visit.number) return@launch
            val generationId = (started as? CheckpointStart.Writing)?.generationId?.takeIf { microphone == null }
            val answer = writing.answered(generationId) { start(microphone, asked) }
            start =
                when {
                    answer == ContentWritingWait.Answer.Waiting -> {
                        Start.Idle
                    }

                    answer == ContentWritingWait.Answer.Failed || started == CheckpointStart.Failed -> {
                        Start.Failed
                    }

                    started is CheckpointStart.Started -> {
                        opened = OpenedCall(started.conversationId, microphone)
                        Start.Idle
                    }

                    started == CheckpointStart.PlusRequired -> {
                        Start.PlusRequired
                    }

                    else -> {
                        call.refresh()
                        Start.Idle
                    }
                }
        }
    }
}

/**
 * `/checkpoint/{blockId}` on a language goal (main's checkpoint page): the unit's challenge is a
 * call, whose result ends its bar with [ask]. [otherwise] is the checkpoint's own screen when it
 * isn't a call (the duel, or Plus's challenge without one).
 */
@Composable
fun LanguageCheckpointCall(
    route: AppRoute.Checkpoint,
    app: AppContainer,
    navigator: AppNavigator,
    ask: @Composable (TutorScope.Call) -> Unit,
    otherwise: @Composable () -> Unit,
) {
    val blockId = remember(route.blockId) { runCatching { UUID.fromString(route.blockId) }.getOrNull() }
    if (blockId == null) {
        otherwise()
        return
    }
    val model = viewModel(key = "checkpoint-call:$blockId") { CheckpointCallModel(blockId, app.conversations) }
    val exits =
        remember(navigator) {
            object : ConversationExits {
                override fun close() = navigator.closeTask()

                override fun open(route: AppRoute) = navigator.open(route)
            }
        }

    val skip =
        studyBlockSkip(
            app,
            navigator,
            route.sessionId?.toUuidOrNull(),
            modelKey = "checkpoint-call-block-skip",
            select = { it.id == blockId },
        )
    CheckpointCallContent(
        model = model,
        exits = exits,
        onToday = {
            navigator.closeTask()
            navigator.showRoot(AppTab.Today)
        },
        conversation = { id, startWith -> ConversationEntry(id, app, exits, ask, startWith) },
        blockSkip = skip,
        otherwise = otherwise,
    )
}

@Composable
internal fun CheckpointCallContent(
    model: CheckpointCallModel,
    exits: ConversationExits,
    onToday: () -> Unit,
    conversation: @Composable (id: UUID, startWith: Boolean?) -> Unit,
    otherwise: @Composable () -> Unit,
    blockSkip: StudyBlockSkipAction = StudyBlockSkipAction(),
) {
    VisitOf(model.visit)
    model.opened?.let { opened ->
        conversation(opened.conversationId, opened.startWith)
        return
    }

    val load by model.call.collectShown()
    val scope = rememberCoroutineScope()
    when (val state = load) {
        LoadState.Idle, LoadState.Loading -> {
            TaskScaffold(onClose = exits::close, title = { CallTitle(stringResource(R.string.conversation_unit_challenge)) }) { padding ->
                PageLoading(Modifier.padding(padding))
            }
        }

        is LoadState.Failed -> {
            TaskScaffold(onClose = exits::close, title = { CallTitle(stringResource(R.string.conversation_unit_challenge)) }) { padding ->
                LoadFailedMessage(onRetry = { scope.launch { model.call.refresh() } }, modifier = Modifier.padding(padding))
            }
        }

        LoadState.Empty -> {
            otherwise()
        }

        is LoadState.Loaded -> {
            when (val call = state.value) {
                is LanguageCheckpointCall.LanguageCheckpointCallUnknownValue -> {
                    otherwise()
                }

                is LanguageCheckpointCall.LanguageCheckpointCallReadyValue -> {
                    conversation(call.value.conversationId, null)
                }

                is LanguageCheckpointCall.LanguageCheckpointCallIntroValue -> {
                    CheckpointIntro(call.value, model, exits, onToday, blockSkip)
                }

                is LanguageCheckpointCall.LanguageCheckpointCallPreparingValue -> {
                    CheckpointPreparing(call.value, model, exits, blockSkip)
                }

                // Main sends the learner to Today, where the blocks before this one are.
                is LanguageCheckpointCall.LanguageCheckpointCallEarlierFirstValue -> {
                    LaunchedEffect(Unit) { onToday() }
                }

                is LanguageCheckpointCall.LanguageCheckpointCallNotLanguageValue,
                is LanguageCheckpointCall.LanguageCheckpointCallPlusRequiredValue,
                -> {
                    otherwise()
                }
            }
        }
    }
}

@Composable
private fun CheckpointIntro(
    call: LanguageCheckpointCallIntro,
    model: CheckpointCallModel,
    exits: ConversationExits,
    onToday: () -> Unit,
    blockSkip: StudyBlockSkipAction,
) {
    val launcher = rememberCallLauncher { microphone, _ -> model.start(microphone) }
    val start =
        when (model.start) {
            CheckpointCallModel.Start.Idle -> CallIntroStart.Idle
            CheckpointCallModel.Start.Starting -> CallIntroStart.Starting
            CheckpointCallModel.Start.Failed -> CallIntroStart.Failed
            CheckpointCallModel.Start.PlusRequired -> CallIntroStart.PlusRequired
        }

    CallIntro(
        conversation = call.intro,
        start = start,
        launcher = launcher,
        onSubscribe = { exits.open(AppRoute.Subscription) },
        onClose = exits::close,
        blockSkip = blockSkip.copy(busy = blockSkip.busy || start == CallIntroStart.Starting),
    )
}

/** Main's `CheckpointCallPreparing`: the call is written for the learner's speaking level first, on their tap. */
@Composable
private fun CheckpointPreparing(
    call: LanguageCheckpointCallPreparing,
    model: CheckpointCallModel,
    exits: ConversationExits,
    blockSkip: StudyBlockSkipAction,
) {
    val title = checkpointCallTitle(call.challenge)
    val writing by model.writing.generationId.collectAsStateWithLifecycle()

    if (writing != null) {
        CallFrame(title = { CallTitle(title) }, onClose = exits::close, lonePage = true, blockSkip = blockSkip) {
            item(key = "wait") {
                WritingWait(model.writing, hint = null, modifier = Modifier.callItem()) {
                    Text(
                        stringResource(R.string.conversation_getting_ready),
                        Modifier.semantics { heading() },
                        style = MaterialTheme.typography.titleLarge,
                    )
                    Text(
                        stringResource(R.string.conversation_opens_here),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            }
        }
        return
    }

    CallFrame(
        title = { CallTitle(title) },
        onClose = exits::close,
        blockSkip = blockSkip.copy(busy = blockSkip.busy || model.start == CheckpointCallModel.Start.Starting),
        bottomBar = {
            StartCallButton(
                starting = model.start == CheckpointCallModel.Start.Starting,
                onClick = { model.start(microphone = null) },
                modifier = Modifier.barAction(),
                label = stringResource(R.string.conversation_get_ready),
            )
        },
        lonePage = true,
    ) {
        item(key = "header") {
            Column(Modifier.callItem(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(call.unitTitle, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineMedium)
                Text(
                    stringResource(R.string.conversation_get_ready_description),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyLarge,
                )
                if (model.start == CheckpointCallModel.Start.Failed || model.start == CheckpointCallModel.Start.PlusRequired) {
                    Text(
                        stringResource(R.string.conversation_start_failed),
                        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                        color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            }
        }
    }
}
