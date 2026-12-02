package com.zoonk.android.feature.feedback

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.SessionState
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.FilterChips
import com.zoonk.android.ui.components.FilterTab
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LocalButtonSize
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.android.ui.components.ObserveEdits
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.fitTo
import com.zoonk.android.ui.components.rememberExpandedBottomSheetState
import com.zoonk.api.models.FeedbackSubmissionContext
import kotlinx.coroutines.flow.first
import java.util.UUID

/** The signed-in account's email, which a reply goes to; null for a guest or a visitor, who type one. */
@Composable
fun accountEmail(app: AppContainer): String? {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    return (session as? SessionState.SignedIn)
        ?.takeUnless { it.isGuest }
        ?.account
        ?.user
        ?.email
}

/** Main's message to the team: the message, an email for the reply when there's no account, and Send unless a bottom bar holds it. */
@Composable
fun FeedbackForm(
    app: AppContainer,
    form: FeedbackViewModel,
    modifier: Modifier = Modifier,
    withSend: Boolean = true,
) {
    val accountEmail = accountEmail(app)
    val isSending = form.status == FeedbackStatus.Sending
    form.messageField.ObserveEdits { form.edited() }
    form.emailField.ObserveEdits { form.edited() }

    val topic = form.topic
    val messageLabel = stringResource(R.string.feedback_message)

    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        topic?.let { picked -> FeedbackTopics(picked, onPick = { form.topic = it }) }

        OutlinedTextField(
            state = form.messageField,
            inputTransformation = InputTransformation.fitTo(MAX_FEEDBACK_MESSAGE_LENGTH),
            modifier =
                Modifier
                    .fillMaxWidth()
                    .heightIn(min = 128.dp)
                    .then(if (topic != null) Modifier.semantics { contentDescription = messageLabel } else Modifier),
            label = messageLabel.takeIf { topic == null },
            placeholder = { Text(stringResource(topic.placeholder)) },
            supportingText = form.target.contentId?.let { { Text(stringResource(R.string.feedback_screen_attached)) } },
            readOnly = isSending,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
        )

        if (accountEmail == null) {
            val send = { form.send(accountEmail) }
            OutlinedTextField(
                state = form.emailField,
                modifier = Modifier.fillMaxWidth().semantics { contentType = ContentType.EmailAddress },
                label =
                    stringResource(
                        if (form.target.reportType ==
                            FeedbackSubmissionContext.ReportType.SAVE_FAILURE
                        ) {
                            R.string.feedback_email_optional
                        } else {
                            R.string.feedback_email
                        },
                    ),
                placeholder = { Text(stringResource(R.string.account_email_placeholder)) },
                lineLimits = TextFieldLineLimits.SingleLine,
                readOnly = isSending,
                keyboardOptions =
                    KeyboardOptions(
                        keyboardType = KeyboardType.Email,
                        autoCorrectEnabled = false,
                        imeAction = ImeAction.Send,
                    ),
                onKeyboardAction = { send() },
            )
        }

        when (form.status) {
            FeedbackStatus.Sent -> {
                Line(stringResource(R.string.feedback_sent), MaterialTheme.colorScheme.onSurfaceVariant)
            }

            FeedbackStatus.Failed -> {
                Line(stringResource(R.string.feedback_failed), MaterialTheme.colorScheme.error)
            }

            FeedbackStatus.Idle, FeedbackStatus.Sending -> {}
        }

        if (withSend) SendButton(form, accountEmail, Modifier.align(Alignment.End), ButtonSize.Small)
    }
}

/** Main's Question, Problem and Idea, picked in ink: what the message is about, which its placeholder follows. */
@Composable
private fun FeedbackTopics(
    picked: FeedbackSubmissionContext.Topic,
    onPick: (FeedbackSubmissionContext.Topic) -> Unit,
) {
    val tabs =
        FeedbackSubmissionContext.Topic.entries.map { topic ->
            FilterTab(
                key = topic.value,
                label = stringResource(topic.label),
                count = 0,
                selected = topic == picked,
                leading = { Icon(painterResource(topic.icon), contentDescription = null, Modifier.size(16.dp)) },
            )
        }

    FilterChips(
        tabs = tabs,
        label = stringResource(R.string.feedback_topics),
        onSelect = { key ->
            FeedbackSubmissionContext.Topic.entries
                .firstOrNull { it.value == key }
                ?.let(onPick)
        },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
    )
}

private val FeedbackSubmissionContext.Topic.label
    get() =
        when (this) {
            FeedbackSubmissionContext.Topic.QUESTION -> R.string.feedback_topic_question
            FeedbackSubmissionContext.Topic.PROBLEM -> R.string.feedback_topic_problem
            FeedbackSubmissionContext.Topic.IDEA -> R.string.feedback_topic_idea
        }

private val FeedbackSubmissionContext.Topic.icon
    get() =
        when (this) {
            FeedbackSubmissionContext.Topic.QUESTION -> R.drawable.ic_chat_bubble
            FeedbackSubmissionContext.Topic.PROBLEM -> R.drawable.ic_bug_report
            FeedbackSubmissionContext.Topic.IDEA -> R.drawable.ic_lightbulb
        }

private val FeedbackSubmissionContext.Topic?.placeholder
    get() =
        when (this) {
            null, FeedbackSubmissionContext.Topic.QUESTION -> R.string.feedback_message_placeholder
            FeedbackSubmissionContext.Topic.PROBLEM -> R.string.feedback_placeholder_problem
            FeedbackSubmissionContext.Topic.IDEA -> R.string.feedback_placeholder_idea
        }

@Composable
fun SendButton(
    form: FeedbackViewModel,
    accountEmail: String?,
    modifier: Modifier = Modifier,
    size: ButtonSize = LocalButtonSize.current,
) {
    Button(
        busy = form.status == FeedbackStatus.Sending,
        onClick = { form.send(accountEmail) },
        modifier = modifier,
        enabled = form.canSend(accountEmail),
        size = size,
    ) { Text(stringResource(R.string.feedback_send)) }
}

@Composable
private fun Line(
    text: String,
    color: Color,
) {
    Text(
        text = text,
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = color,
        style = MaterialTheme.typography.bodyMedium,
    )
}

/** Main's feedback dialog as a sheet: [open] shows it, and a sent message closes it with thanks. */
@Stable
class FeedbackSheet internal constructor(
    private val show: () -> Unit,
) {
    fun open() = show()
}

/** "Report a problem" for a screen's overflow menu (main's item on every AI content page), attaching [target]. */
@Composable
fun rememberReportProblem(
    app: AppContainer,
    target: FeedbackTarget,
): FeedbackSheet = rememberFeedbackSheet(app, target, app.feedback, isReport = true)

@Composable
fun rememberSaveFailureReport(
    app: AppContainer,
    screen: String,
): FeedbackSheet = rememberReportProblem(app, FeedbackTarget(screen, reportType = FeedbackSubmissionContext.ReportType.SAVE_FAILURE))

@Composable
fun rememberSendFeedback(
    app: AppContainer,
    screen: String,
    sender: FeedbackSender = app.feedback,
): FeedbackSheet = rememberFeedbackSheet(app, FeedbackTarget(screen), sender, isReport = false)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun rememberFeedbackSheet(
    app: AppContainer,
    target: FeedbackTarget,
    sender: FeedbackSender,
    isReport: Boolean,
): FeedbackSheet {
    // Each opening is a new message, as main's dialog is, and a slow send closes only its own.
    var opening by rememberSaveable { mutableStateOf<String?>(null) }

    opening?.let { id ->
        val initialMessage =
            if (target.reportType ==
                FeedbackSubmissionContext.ReportType.SAVE_FAILURE
            ) {
                stringResource(R.string.feedback_save_failure_message)
            } else {
                ""
            }
        val form = viewModel(key = "feedback:$id") { FeedbackViewModel(sender, target, initialMessage, createSavedStateHandle()) }

        LaunchedEffect(form) {
            snapshotFlow { form.status }.first { it == FeedbackStatus.Sent }
            if (opening == id) opening = null
            app.snackbars.show(R.string.feedback_thanks)
        }

        if (form.status != FeedbackStatus.Sent) {
            ModalBottomSheet(
                onDismissRequest = { opening = null },
                sheetState = rememberExpandedBottomSheetState(),
            ) {
                Column(
                    modifier =
                        Modifier
                            .verticalScroll(rememberScrollState())
                            .padding(horizontal = 24.dp)
                            .padding(bottom = 24.dp)
                            .navigationBarsPadding(),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = stringResource(if (isReport) R.string.feedback_report_problem else R.string.feedback_send_feedback),
                            modifier = Modifier.semantics { heading() },
                            style = MaterialTheme.typography.titleLarge,
                        )
                        if (!isReport) {
                            Text(
                                text = stringResource(R.string.feedback_help_description),
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                style = MaterialTheme.typography.bodyMedium,
                            )
                        }
                    }
                    FeedbackForm(app, form)
                }
            }
        }
    }

    return remember { FeedbackSheet { opening = UUID.randomUUID().toString() } }
}

/** The menu item that opens [report]; [onClick] closes the menu it's in. */
@Composable
fun ReportProblemItem(
    report: FeedbackSheet,
    onClick: () -> Unit,
) {
    DropdownMenuItem(
        text = { Text(stringResource(R.string.feedback_report_problem)) },
        leadingIcon = { Icon(painterResource(R.drawable.ic_flag), contentDescription = null) },
        onClick = {
            onClick()
            report.open()
        },
    )
}

/** A "More" button with only Report a problem, in the top app bar of a screen without a menu of its own. */
@Composable
fun ReportProblemMenu(
    app: AppContainer,
    target: FeedbackTarget,
) = ReportProblemMenu(rememberReportProblem(app, target))

/**
 * [ReportProblemMenu] for a [report] remembered above a layout the window size changes, so resizing
 * while writing keeps the sheet open with its draft.
 */
@Composable
fun ReportProblemMenu(report: FeedbackSheet) {
    var isOpen by rememberSaveable { mutableStateOf(false) }

    Box {
        MoreButton(onClick = { isOpen = true }, contentDescription = stringResource(R.string.feedback_more))
        DropdownMenu(expanded = isOpen, onDismissRequest = { isOpen = false }) {
            ReportProblemItem(report) { isOpen = false }
        }
    }
}
