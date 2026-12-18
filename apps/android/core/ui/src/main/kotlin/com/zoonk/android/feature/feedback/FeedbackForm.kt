package com.zoonk.android.feature.feedback

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.material3.DropdownMenuItem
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
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.contentType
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
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.FilterChips
import com.zoonk.android.ui.components.FilterTab
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LocalButtonSize
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.android.ui.components.ObserveEdits
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.bleed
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

@Composable
fun FeedbackForm(
    form: FeedbackViewModel,
    accountEmail: String?,
    description: String? = null,
) {
    val isSending = form.status == FeedbackStatus.Sending
    form.messageField.ObserveEdits { form.edited() }
    form.emailField.ObserveEdits { form.edited() }

    val topic = form.topic
    val messageLabel = stringResource(R.string.feedback_message)

    Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        description?.let {
            Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        }
        topic?.let { picked -> FeedbackTopics(picked, onPick = form::pickTopic) }

        OutlinedTextField(
            state = form.messageField,
            maxLength = MAX_FEEDBACK_MESSAGE_LENGTH,
            modifier =
                Modifier
                    .fillMaxWidth()
                    .then(if (topic != null) Modifier.semantics { contentDescription = messageLabel } else Modifier),
            lineLimits = TextFieldLineLimits.MultiLine(minHeightInLines = 4, maxHeightInLines = 4),
            minHeight = 128.dp,
            label = messageLabel.takeIf { topic == null },
            placeholder = { Text(stringResource(topic.placeholder)) },
            supportingText =
                form.target.contentId?.let {
                    {
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(painterResource(R.drawable.ic_attach_file), contentDescription = null, modifier = Modifier.size(16.dp))
                            Text(stringResource(R.string.feedback_screen_attached))
                        }
                    }
                },
            readOnly = isSending,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
        )

        if (form.status == FeedbackStatus.Failed) {
            Text(
                stringResource(R.string.feedback_failed),
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium,
            )
        } else if (topic != null) {
            SentConfirmation(visible = form.status == FeedbackStatus.Sent)
        }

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
        wrap = true,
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
    modifier: Modifier,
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
private fun SentConfirmation(visible: Boolean) {
    val color = MaterialTheme.colorScheme.onTertiaryContainer
    Row(
        modifier = if (visible) Modifier.semantics { liveRegion = LiveRegionMode.Polite } else Modifier.clearAndSetSemantics {}.alpha(0f),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Icon(painterResource(R.drawable.ic_check), contentDescription = null, modifier = Modifier.size(20.dp), tint = color)
        Text(stringResource(R.string.feedback_sent), color = color, style = MaterialTheme.typography.bodyMedium)
    }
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
            val email = accountEmail(app)
            TitledSheet(
                title = stringResource(if (isReport) R.string.feedback_report_problem else R.string.feedback_send_feedback),
                onDismiss = { opening = null },
                footer = { SendButton(form, email, Modifier.fillMaxWidth(), ButtonSize.Large) },
            ) {
                FeedbackForm(form, email, description = if (isReport) null else stringResource(R.string.feedback_help_description))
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
fun ReportProblemMenu(
    report: FeedbackSheet,
    items: @Composable (close: () -> Unit) -> Unit = {},
) {
    var isOpen by rememberSaveable { mutableStateOf(false) }

    Box {
        MoreButton(onClick = { isOpen = true }, contentDescription = stringResource(R.string.feedback_more))
        DropdownMenu(expanded = isOpen, onDismissRequest = { isOpen = false }) {
            ReportProblemItem(report) { isOpen = false }
            items { isOpen = false }
        }
    }
}
