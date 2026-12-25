package com.zoonk.schools.app

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.app.openWebPage
import com.zoonk.android.feature.feedback.FeedbackForm
import com.zoonk.android.feature.feedback.FeedbackTarget
import com.zoonk.android.feature.feedback.FeedbackViewModel
import com.zoonk.android.feature.feedback.SendButton
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.schools.R
import com.zoonk.android.R as ZoonkR

/** Main's help page, as a sheet: a message to our team, a way out of a lost phone, and where an account is deleted. */
@Composable
internal fun HelpSheet(
    app: SchoolsContainer,
    email: String,
    leaving: Leaving,
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current
    val language = currentLocale().language
    var asksToLeave by rememberSaveable { mutableStateOf(false) }
    val form =
        viewModel { FeedbackViewModel(app.help, FeedbackTarget(screen = "schoolHelp"), handle = createSavedStateHandle(), topics = true) }
    TitledSheet(
        stringResource(ZoonkR.string.account_menu_help),
        onDismiss,
        footer = { SendButton(form, email, Modifier.fillMaxWidth(), ButtonSize.Large) },
    ) {
        FeedbackForm(form, email)
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            ListRow(
                headline = { Text(stringResource(R.string.school_log_out_everywhere)) },
                onClick = { asksToLeave = true },
                busy = leaving.isLeaving,
                leading = { MarkIcon(ZoonkR.drawable.ic_logout) },
            )
            if (leaving.hasFailed) {
                InlineFailure(
                    stringResource(ZoonkR.string.account_sign_out_failed),
                    Modifier.padding(start = LIST_ITEM_INSET, end = LIST_ITEM_INSET, bottom = 16.dp),
                )
            }
            ListDivider()
            ListRow(
                headline = { Text(stringResource(ZoonkR.string.settings_delete_account)) },
                onClick = { openWebPage(context, "https://www.zoonk.com${if (language == "en") "" else "/$language"}/settings/privacy") },
                leading = { MarkIcon(ZoonkR.drawable.ic_delete) },
                trailing = { MarkIcon(ZoonkR.drawable.ic_open_in_new, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
            )
        }
    }
    if (asksToLeave) {
        val stay = { asksToLeave = false }
        AlertDialog(
            onDismissRequest = stay,
            title = { Text(stringResource(R.string.school_log_out_everywhere_ask)) },
            text = { Text(stringResource(R.string.school_log_out_everywhere_where)) },
            confirmButton = {
                TextButton(
                    onClick = {
                        stay()
                        leaving.sendThenLeave(isEverywhere = true)
                    },
                ) { Text(stringResource(R.string.school_log_out)) }
            },
            dismissButton = { TextButton(stay) { Text(stringResource(R.string.school_cancel)) } },
        )
    }
}
