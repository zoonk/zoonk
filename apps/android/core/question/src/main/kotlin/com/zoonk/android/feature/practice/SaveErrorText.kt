package com.zoonk.android.feature.practice

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import com.zoonk.android.R
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.focusOnShow
import com.zoonk.android.ui.components.statusLink
import com.zoonk.android.ui.format.spaceAfterSentence

/**
 * [onRetry] sends the same answer again: the only way to resend an "I don't know" or a time-up answer. [firstFailureMessage] is
 * null when the title over it already says so.
 */
@Composable
fun SaveErrorText(
    failures: Int,
    onRetry: (() -> Unit)? = null,
    /** Null where nobody takes reports. */
    onReport: (() -> Unit)?,
    firstFailureMessage: String? = stringResource(R.string.player_not_saved),
    onReconnect: (() -> Unit)? = onRetry,
    retryLabel: String = stringResource(R.string.practice_try_again),
    liveRegion: LiveRegionMode = LiveRegionMode.Polite,
    textStyle: TextStyle = MaterialTheme.typography.bodyMedium,
) {
    val offline = rememberOffline(onReconnect)
    val message =
        when {
            offline -> stringResource(R.string.generation_connection_lost)
            failures > 1 -> stringResource(R.string.practice_save_error_repeat)
            else -> firstFailureMessage
        } ?: return
    Column {
        Text(
            text =
                buildAnnotatedString {
                    append(message)
                    if (onRetry != null) {
                        append(spaceAfterSentence(message))
                        append(statusLink(retryLabel, onRetry))
                    }
                },
            modifier =
                (if (onRetry != null) Modifier.focusOnShow(failures) else Modifier)
                    .semantics { this.liveRegion = liveRegion },
            color = MaterialTheme.colorScheme.error,
            style = textStyle,
        )
        if (!offline && failures > 1 && onReport != null) {
            TextButton(
                onClick = onReport,
                edge = ButtonEdge.Start,
                leadingIcon = { ButtonIcon(R.drawable.ic_flag) },
            ) {
                Text(stringResource(R.string.feedback_report_problem))
            }
        }
    }
}
