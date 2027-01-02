package com.zoonk.android.feature.feedback

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.SessionState
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.android.ui.components.TitledSheet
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
            when (target.reportType) {
                FeedbackSubmissionContext.ReportType.SAVE_FAILURE -> stringResource(R.string.feedback_save_failure_message)
                FeedbackSubmissionContext.ReportType.BIRTH_YEAR -> stringResource(R.string.feedback_birth_year_message)
                null -> ""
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
