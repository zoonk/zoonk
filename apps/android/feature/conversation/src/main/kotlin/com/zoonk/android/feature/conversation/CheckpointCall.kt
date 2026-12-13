package com.zoonk.android.feature.conversation

import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.session.StudyBlockSkipAction
import com.zoonk.android.feature.session.studyBlockSkip
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.api.models.CallPreparation
import com.zoonk.api.models.LanguageCheckpointCall
import com.zoonk.api.models.LanguageCheckpointCallIntro
import com.zoonk.api.models.LanguageCheckpointCallPreparing
import com.zoonk.api.models.LanguageConversationIntro
import kotlinx.coroutines.launch
import java.util.UUID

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
    val model =
        viewModel(key = "checkpoint-call:$blockId") {
            CallPageModel(CallPreparation(kind = CallPreparation.Kind.CHECKPOINT, blockId = blockId), app.conversations)
        }
    val exits =
        remember(navigator) {
            object : ConversationExits {
                override fun close() = navigator.closeTask()

                override fun open(route: AppRoute) = navigator.open(route)
            }
        }

    val skip =
        studyBlockSkip(app, navigator, modelKey = "checkpoint-call-block-skip") { it.blockId == blockId }
    CheckpointCallContent(
        model = model,
        exits = exits,
        conversation = { id, startWith, intro -> ConversationEntry(id, app, exits, ask, startWith, expected = intro) },
        blockSkip = skip,
        otherwise = otherwise,
    )
}

@Composable
internal fun CheckpointCallContent(
    model: CallPageModel,
    exits: ConversationExits,
    conversation: @Composable (id: UUID, startWith: Boolean?, expected: LanguageConversationIntro?) -> Unit,
    otherwise: @Composable () -> Unit,
    blockSkip: StudyBlockSkipAction = StudyBlockSkipAction(),
) {
    CallVisit(model.visit)
    model.opened?.let { opened ->
        conversation(opened.conversationId, opened.startWith, opened.expected)
        return
    }

    val load by requireNotNull(model.checkpoint).collectShown()
    val scope = rememberCoroutineScope()
    when (val state = load) {
        LoadState.Idle, LoadState.Loading -> {
            TaskScaffold(onClose = exits::close, title = { CallTitle(stringResource(R.string.conversation_unit_challenge)) }) { padding ->
                PageLoading(Modifier.padding(padding))
            }
        }

        is LoadState.Failed -> {
            TaskScaffold(onClose = exits::close, title = { CallTitle(stringResource(R.string.conversation_unit_challenge)) }) { padding ->
                LoadFailedMessage(onRetry = { scope.launch { model.checkpoint.refresh() } }, modifier = Modifier.padding(padding))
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
                    conversation(call.value.conversationId, null, null)
                }

                is LanguageCheckpointCall.LanguageCheckpointCallIntroValue -> {
                    CheckpointIntro(call.value, model, exits, blockSkip)
                }

                is LanguageCheckpointCall.LanguageCheckpointCallPreparingValue -> {
                    CheckpointPreparing(call.value, model, exits, blockSkip)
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
    model: CallPageModel,
    exits: ConversationExits,
    blockSkip: StudyBlockSkipAction,
) {
    val launcher = rememberCallLauncher(model.permission, call.intro) { microphone, _ -> model.call(microphone, call.intro) }
    CallIntro(
        conversation = call.intro,
        actions = {
            CallAccess(null, model.refusal, exits, CallLock.Challenge) {
                val name = call.intro.character.name
                CallStartActions(
                    launcher,
                    name,
                    starting = model.busy,
                    failed = model.refusal == CallStart.Failed,
                    label = stringResource(R.string.conversation_call, name),
                )
            }
        },
        onClose = exits::close,
        blockSkip = blockSkip.copy(busy = blockSkip.busy || model.busy),
    )
}

@Composable
private fun CheckpointPreparing(
    call: LanguageCheckpointCallPreparing,
    model: CallPageModel,
    exits: ConversationExits,
    blockSkip: StudyBlockSkipAction,
) {
    PreparingCall(
        model = model,
        title = call.unitTitle,
        topics = call.topics.orEmpty(),
        exits = exits,
        blockSkip = blockSkip,
        type = CallLock.Challenge,
    )
}
