package com.zoonk.android.feature.audio

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.focusMoveTarget
import com.zoonk.android.ui.components.rememberPressFocus

/**
 * A line said where nobody could listen: their voice plays right after [line], as often as they like, and never leaves the device.
 * Nothing says whether it was right, since only their own ear judged it.
 */
@Composable
fun HearYourself(
    model: VoiceAnswerModel,
    speech: SpeechPlayer?,
    /** The recording of the line, when it has one. */
    line: String?,
) {
    val status by model.recorder.state.collectAsStateWithLifecycle()
    val isRecording = status is VoiceRecorder.Status.Recording || status == VoiceRecorder.Status.Acquiring
    val focus = rememberPressFocus(isRecording)
    val sayAgain = rememberRecordTap(model.recorder, onRefused = model::refused, record = model::sayAgain)

    if (isRecording) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            SpeakCue(model.recorder, checking = false, prompt = null)
            RecordButton(
                status,
                onStart = sayAgain,
                onStop = {
                    focus.press()
                    model.recorder.stop()
                },
                modifier = Modifier.focusMoveTarget(focus.requester),
            )
        }
        return
    }

    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        val take = model.unheardTake.value
        if (take != null && speech != null) TakePlayback(speech, take, Modifier.weight(1f), playsOnce = true, line = line)
        val label = stringResource(R.string.audio_say_again)
        OutlinedIconButton(
            onClick = {
                focus.press()
                sayAgain()
            },
            modifier = Modifier.size(48.dp).focusMoveTarget(focus.requester).semantics { contentDescription = label },
            shape = CircleShape,
        ) {
            Icon(painterResource(R.drawable.ic_mic), contentDescription = null, modifier = Modifier.size(buttonIconSize()))
        }
    }
}
