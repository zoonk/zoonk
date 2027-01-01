package com.zoonk.schools.family

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.app.LocalSnackbarHostState
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.SnackbarHost
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TextButton
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeMessageOutput
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.LinkedMessage
import com.zoonk.schools.ui.DidNotLoad
import com.zoonk.schools.ui.ShownSchool
import com.zoonk.schools.ui.StepPage
import com.zoonk.schools.ui.writtenIn
import kotlinx.coroutines.launch
import java.util.UUID
import com.zoonk.android.R as ZoonkR

/** What a link opened stays open while the phone turns, and "Stop" on it can be taken back. */
class LinkedMessageViewModel(
    val linked: LinkedMessage,
) : ViewModel() {
    var isStopped by mutableStateOf(false)
        private set
    var isStopping by mutableStateOf(false)
        private set
    var hasFailed by mutableStateOf(false)
        private set

    private var isOpened = false

    /** It's in front of them now, which the school sees. */
    fun opened() {
        if (isOpened) return
        isOpened = true
        viewModelScope.launch { linked.opened() }
    }

    fun stop(stops: Boolean) {
        if (isStopping) return
        isStopping = true
        hasFailed = false
        viewModelScope.launch {
            if (linked.stop(stops, UUID.randomUUID())) isStopped = stops else hasFailed = true
            isStopping = false
        }
    }
}

/**
 * The one message a link opens, with no code. [onSeeMore] goes past it, to a child's report when the message is about one, and
 * [onEnded] is for a link that no longer opens it. [onNeedsCode] needs no link at all.
 */
@Composable
fun LinkedMessageScreen(
    app: SchoolsContainer,
    link: String,
    onClose: () -> Unit,
    onSeeMore: (message: SeeMessageOutput, childId: UUID?) -> Unit,
    onEnded: () -> Unit,
    onNeedsCode: () -> Unit,
) {
    val model = viewModel { LinkedMessageViewModel(app.openLink(link)) }
    val linked = model.linked
    val state by linked.message.collectShown()
    val scope = rememberCoroutineScope()
    // Android's own way back closes it too, or the link would stay open behind the app somebody left.
    BackHandler(onBack = onClose)

    if (linked.hasEnded) {
        LaunchedEffect(linked) { onEnded() }
        PageLoading()
        return
    }
    if (state == LoadState.Failed(ApiError.NotFound)) {
        GoneMessage(onClose, onNeedsCode)
        return
    }
    val message = state.value
    Box(Modifier.fillMaxSize()) {
        StepPage(
            title = null,
            onBack = onClose,
            width = FAMILY_WIDTH,
            gap = 16.dp,
            school =
                message?.school?.let {
                    ShownSchool(it.name, it.color, it.crestUrl)
                },
        ) {
            when {
                message != null -> OpenedMessage(app, model, message, onSeeMore = { onSeeMore(message, it) })
                state is LoadState.Failed -> DidNotLoad(onRetry = { scope.launch { linked.message.refresh() } })
                else -> PageLoading(Modifier.padding(vertical = 48.dp))
            }
        }
        // Nobody signed in, so the app's own frame, which says these elsewhere, isn't here.
        SnackbarHost(LocalSnackbarHostState.current, Modifier.align(Alignment.BottomCenter).navigationBarsPadding())
    }
}

@Composable
private fun OpenedMessage(
    app: SchoolsContainer,
    model: LinkedMessageViewModel,
    message: SeeMessageOutput,
    onSeeMore: (childId: UUID?) -> Unit,
) {
    val messages = model.linked.messages
    val answers = answerModel(messages, message.id)
    VisitOf(answers.visit)
    LaunchedEffect(model) { model.opened() }
    LaunchedEffect(model.isStopped) {
        if (!model.isStopped) return@LaunchedEffect
        val result = app.snackbars.showForResult(R.string.school_family_stopped, ZoonkR.string.plan_undo)
        if (result == SnackbarResult.ActionPerformed) model.stop(false)
    }

    QuestionView(message, messages, answers, app.sound, onOpenReport = onSeeMore)
    HorizontalDivider()
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        val words = MaterialTheme.typography.titleSmall.writtenIn(message.language)
        TextButton(onClick = { onSeeMore(null) }, edge = ButtonEdge.Start) { Text(message.ours.allChildren, style = words) }
        TextButton(onClick = { model.stop(true) }, enabled = !model.isStopped && !model.isStopping, edge = ButtonEdge.Start) {
            Text(message.ours.stop, color = MaterialTheme.colorScheme.onSurfaceVariant, style = words)
        }
        if (model.hasFailed) InlineFailure(stringResource(R.string.school_messages_failed))
    }
}

/** It was taken back, or nobody sent it: the way in that needs no link is one tap away. */
@Composable
private fun GoneMessage(
    onClose: () -> Unit,
    onNeedsCode: () -> Unit,
) = StepPage(
    title = stringResource(R.string.school_family_message_gone),
    onBack = onClose,
    bar = {
        TaskActions { main -> Button(onClick = onNeedsCode, modifier = main) { Text(stringResource(R.string.school_enter_send_code)) } }
    },
) {}
