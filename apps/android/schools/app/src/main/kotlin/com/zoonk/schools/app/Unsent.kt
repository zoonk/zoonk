package com.zoonk.schools.app

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.app.LocalSnackbarHostState
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.schools.R
import com.zoonk.schools.data.WaitingChanges

/** Says, once each, what the school turned down. */
@Composable
internal fun SaysWhatWasRefused(waiting: WaitingChanges) {
    val refused by waiting.refused.collectAsStateWithLifecycle(emptyList())
    val host = LocalSnackbarHostState.current
    val resources = LocalResources.current
    val next = refused.firstOrNull()
    LaunchedEffect(next) {
        if (next != null) {
            host.showSnackbar(resources.getString(waiting.wordsOf(next), next.label))
            waiting.acknowledge(next)
        }
    }
}

/** Logging out with something only this phone has. [labels] are the classes it's about. */
@Composable
internal fun NotSentYet(
    labels: List<String>,
    onStay: () -> Unit,
    onLogOut: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onStay,
        title = { Text(stringResource(R.string.school_unsent_title)) },
        text = { Text(stringResource(R.string.school_unsent, formatList(labels, currentLocale()))) },
        confirmButton = { TextButton(onLogOut) { Text(stringResource(R.string.school_log_out)) } },
        dismissButton = { TextButton(onStay) { Text(stringResource(R.string.school_unsent_stay)) } },
    )
}
