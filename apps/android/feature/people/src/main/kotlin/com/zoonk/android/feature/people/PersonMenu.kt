package com.zoonk.android.feature.people

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.core.graphics.get
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.Visit
import com.zoonk.android.data.value
import com.zoonk.android.feature.brands.MenuItem
import com.zoonk.android.navigation.AppLink
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.ChoiceRow
import com.zoonk.android.ui.components.ChoiceRows
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.shareLink
import com.zoonk.api.models.ReportInput
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.launch
import java.util.UUID

/** Whom, or what of theirs, a menu shares and reports. */
internal data class PersonTarget(
    val username: String,
    val name: String,
    val projectId: UUID? = null,
) {
    val path get() = "/@$username" + projectId?.let { "/projects/$it" }.orEmpty()
}

private enum class PersonMenuOpens { Report, Block }

@Composable
internal fun PersonMenu(
    target: PersonTarget,
    canBlock: Boolean,
    ties: PersonTiesViewModel?,
    app: AppContainer,
) {
    val context = LocalContext.current
    val language = currentLocale().language
    var isOpen by remember { mutableStateOf(false) }
    var opened by rememberSaveable { mutableStateOf<PersonMenuOpens?>(null) }

    Box {
        MoreButton(onClick = { isOpen = true }, contentDescription = stringResource(R.string.brands_more_options))
        DropdownMenu(expanded = isOpen, onDismissRequest = { isOpen = false }) {
            MenuItem(R.string.people_share, R.drawable.ic_share) {
                isOpen = false
                context.shareLink(AppLink.webUrl(target.path, language), target.name)
            }
            HorizontalDivider()
            MenuItem(R.string.people_report, R.drawable.ic_flag) {
                isOpen = false
                opened = PersonMenuOpens.Report
            }
            if (canBlock && ties != null) {
                MenuItem(R.string.people_block, R.drawable.ic_block) {
                    isOpen = false
                    opened = PersonMenuOpens.Block
                }
            }
        }
    }

    when (opened) {
        PersonMenuOpens.Report -> {
            ReportSheet(target, app) { opened = null }
        }

        PersonMenuOpens.Block -> {
            ties?.let { BlockDialog(target.name, it) { opened = null } }
        }

        null -> {}
    }
}

/** Once it's saved the page itself says who was blocked, so the question goes with the page under it. */
@Composable
private fun BlockDialog(
    name: String,
    ties: PersonTiesViewModel,
    onDismiss: () -> Unit,
) = AlertDialog(
    onDismissRequest = { if (!ties.isBlocking) onDismiss() },
    title = { Text(stringResource(R.string.people_block_question, name)) },
    text = { Text(stringResource(R.string.people_block_description)) },
    confirmButton = { TextButton(onClick = ties::block, busy = ties.isBlocking) { Text(stringResource(R.string.people_block)) } },
    dismissButton = { TextButton(onClick = onDismiss, enabled = !ties.isBlocking) { Text(stringResource(R.string.people_cancel)) } },
)

class ReportViewModel(
    private val people: PeopleStore,
    private val page: ReportedPage,
) : ViewModel() {
    val visit = Visit()

    val sent = visit.outcome<Unit>()

    private val notSent = visit.outcome<Unit>()

    val failed get() = notSent.value != null

    var isSending by mutableStateOf(false)
        private set

    fun send(
        reason: ReportInput.Reason,
        words: String,
    ) {
        if (isSending) return
        isSending = true
        notSent.clear()
        val started = visit.number
        viewModelScope.launch {
            val isSent = people.report(page, ReportInput(reason, words))
            isSending = false
            if (isSent) sent.send(started, Unit) else notSent.send(started, Unit)
        }
    }
}

@Composable
private fun ReportSheet(
    target: PersonTarget,
    app: AppContainer,
    onDismiss: () -> Unit,
) {
    val report =
        viewModel(key = "report-${target.path}") { ReportViewModel(app.people, ReportedPage(target.username, target.projectId)) }
    var reason by rememberSaveable { mutableStateOf<ReportInput.Reason?>(null) }
    val words = rememberTextFieldState()
    val isOther = reason == ReportInput.Reason.OTHER
    VisitOf(report.visit)
    ActOn(report.sent) {
        onDismiss()
        app.snackbars.show(R.string.people_report_thanks)
    }

    TitledSheet(
        stringResource(R.string.people_report_title, target.name),
        onDismiss = { if (!report.isSending) onDismiss() },
        footer = {
            SheetFooter(failure = stringResource(R.string.people_save_failed).takeIf { report.failed }) {
                Button(
                    onClick = { reason?.let { report.send(it, if (isOther) words.text.trim().toString() else "") } },
                    modifier = Modifier.fillMaxWidth(),
                    enabled = reason != null && (!isOther || words.text.isNotBlank()),
                    busy = report.isSending,
                    size = ButtonSize.Large,
                ) { Text(stringResource(R.string.people_report)) }
            }
        },
    ) {
        ChoiceRows(REASONS.keys.toList(), selected = { it == reason }) {
            ChoiceRow(stringResource(REASONS.getValue(it)), selected = it == reason, onSelect = { reason = it })
        }
        if (isOther) {
            val label = stringResource(R.string.people_report_words)
            OutlinedTextField(
                state = words,
                modifier = Modifier.fillMaxWidth().semantics { contentDescription = label },
                placeholder = { Text(label) },
                maxLength = REPORT_WORDS,
                lineLimits = TextFieldLineLimits.MultiLine(minHeightInLines = 3),
            )
        }
    }
}

/** A sheet's one action under what scrolls, with why it didn't go through over it. */
@Composable
internal fun SheetFooter(
    failure: String?,
    action: @Composable () -> Unit,
) = Column(Modifier.padding(top = 12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
    failure?.let { InlineFailure(it) }
    action()
}

private val REASONS =
    linkedMapOf(
        ReportInput.Reason.IMPERSONATION to R.string.people_report_impersonation,
        ReportInput.Reason.OFFENSIVE to R.string.people_report_offensive,
        ReportInput.Reason.SPAM to R.string.people_report_spam,
        ReportInput.Reason.OTHER to R.string.people_report_other,
    )

private const val REPORT_WORDS = 1_000
