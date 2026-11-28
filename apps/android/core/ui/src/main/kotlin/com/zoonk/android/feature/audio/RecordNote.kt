package com.zoonk.android.feature.audio

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.scaffold.barNoteTextAlign
import kotlinx.coroutines.delay

/**
 * Main's `RecordNote` for [model]'s take, the bar's note right over its Record. This is where the take's screen composes it, so it
 * also stands for the take's visit there. A limit shows here with its way on when [navigator] is given; without it, the screen's
 * column shows it ([VoiceAnswerLimit]). A microphone the learner turned off says how to turn it on, and Record stays to try again.
 */
@Composable
fun recordNote(
    model: VoiceAnswerModel,
    navigator: AppNavigator? = null,
): (@Composable () -> Unit)? {
    VisitOf(model.visit)
    val status by model.recorder.state.collectAsStateWithLifecycle()
    if (model.microphoneOff) return { MicrophoneOffNote(stringResource(R.string.audio_microphone_blocked)) }
    return recordNote(status, model.checking, model.issue.value, navigator)
}

@Composable
fun MicrophoneOffNote(text: String) {
    val context = LocalContext.current
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = text,
            modifier = Modifier.weight(1f),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = barNoteTextAlign(),
            style = MaterialTheme.typography.bodyMedium,
        )
        TextButton(onClick = { context.openMicrophoneSettings() }, size = ButtonSize.Small, edge = ButtonEdge.End) {
            Text(stringResource(R.string.audio_open_settings))
        }
    }
}

/**
 * Main's `RecordNote`, the one line over a screen's Record in its bottom bar, read out by the bar's note as it changes: how to start, that it's listening, what went wrong,
 * or that the check is slow. Nothing while a take is checked in good time: Record or Check shows busy for that.
 */
@Composable
fun recordNote(
    status: VoiceRecorder.Status,
    checking: Boolean,
    issue: VoiceIssue?,
    navigator: AppNavigator? = null,
): (@Composable () -> Unit)? {
    val check = checkNote(checking, failed = status == VoiceRecorder.Status.Idle && issue == VoiceIssue.Failed)
    return when {
        status == VoiceRecorder.Status.Acquiring -> ({ RecordingHint(R.string.today_step_being_written) })
        status is VoiceRecorder.Status.Recording -> ({ RecordingHint(R.string.audio_listening) })
        checking || issue == VoiceIssue.Failed -> check
        issue == VoiceIssue.NoSpeech -> ({ NoteLine(stringResource(R.string.audio_no_speech), wrong = true) })
        issue == VoiceIssue.Unavailable -> ({ NoteLine(stringResource(R.string.audio_microphone_unavailable), wrong = true) })
        issue == VoiceIssue.Refused -> ({ NoteLine(stringResource(R.string.audio_microphone_ask_again)) })
        issue is VoiceIssue.Limited -> navigator?.let { ({ LimitNote(issue, it) }) }
        else -> ({ NoteLine(stringResource(R.string.audio_say_it)) })
    }
}

/**
 * Main's lesson check line in the bar's note, for any answer the server checks: a [failed] check, or one still [checking] past
 * the lesson's slow bound. Nothing before then.
 */
@Composable
fun checkNote(
    checking: Boolean,
    failed: Boolean,
): (@Composable () -> Unit)? {
    val slow by produceState(false, checking) {
        value = false
        if (checking) {
            delay(SLOW_CHECK_MS)
            value = true
        }
    }
    return when {
        failed -> ({ NoteLine(stringResource(R.string.audio_check_failed), wrong = true) })
        checking && slow -> ({ NoteLine(stringResource(R.string.audio_checking_slow)) })
        else -> null
    }
}

/** TalkBack reading it would speak into the take, so it stays out of what TalkBack reads, as main's `aria-hidden` line does. */
@Composable
private fun RecordingHint(
    @StringRes line: Int,
) {
    Text(stringResource(line), Modifier.clearAndSetSemantics {}, color = MaterialTheme.colorScheme.onSurfaceVariant)
}

@Composable
private fun NoteLine(
    text: String,
    wrong: Boolean = false,
) {
    Text(
        text = text,
        color = if (wrong) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

@Composable
private fun LimitNote(
    issue: VoiceIssue.Limited,
    navigator: AppNavigator,
) {
    LimitNotice(
        issue.limit,
        LimitSubject.Help,
        onCreateAccount = { navigator.open(AppRoute.Login) },
        onSubscribe = { navigator.open(AppRoute.Subscription) },
    )
}

/** Main's `CHECK_BOUNDS.slowMs`. */
private const val SLOW_CHECK_MS = 15_000L
