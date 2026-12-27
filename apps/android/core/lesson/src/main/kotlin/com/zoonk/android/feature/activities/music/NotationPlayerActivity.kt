package com.zoonk.android.feature.activities.music

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityCanvasLabel
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.PracticeTool
import com.zoonk.android.feature.activities.ShownResult
import com.zoonk.android.feature.activities.SkipShown
import com.zoonk.android.ui.format.joinSentences
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentNotationPlayerValue as NotationPlayerContent

val notationPlayerRenderer =
    ActivityRenderer(
        practice = PracticeTool(),
        canvas = { NotationPlayerActivity(it) },
    )

/**
 * Main's notation player: a tune written down, its notes lit as they sound. The learner hears it through once and then answers with
 * it in front of them, hearing it again from the bar.
 */
@Composable
private fun NotationPlayerActivity(props: ActivityProps) {
    val fields = (props.content as NotationPlayerContent).value.fields
    val tune = remember(fields.notation) { AbcTune.parse(fields.notation) }
    val audio = rememberMusicAudio()
    val playback = rememberNotationPlayback(audio)
    val labels = rememberMusicLabels()
    var hasPlayed by rememberSaveable(props.preview) { mutableStateOf(false) }
    val title = tune.title ?: stringResource(R.string.activities_music_melody)
    val play = { playback.play(tune, fields.tempo.toInt()) }
    val outline =
        tune.outline
            .mapIndexed { index, notes ->
                stringResource(
                    R.string.activities_music_bar_notes,
                    index + 1,
                    notes.joinToString(", ") { labels.spoken(it.name) },
                )
            }.joinSentences()

    ActivityCanvas {
        if (!props.preview) ActivityCanvasLabel(listOfNotNull(title, tune.composer).joinToString(" · "))
        NotationStaff(
            tune,
            showsTab = fields.view.value == "tab",
            Modifier.semantics { contentDescription = outline },
            playing = { playback.playing },
        )
        if (props.isExploring) {
            MusicSoundButton(
                stringResource(if (playback.isPlaying) R.string.activities_music_stop else R.string.activities_music_play_melody),
                onClick = { if (playback.isPlaying) playback.stop() else play() },
                enabled = tune.hasMusic,
            )
        }
        MusicSoundNote(audio)
    }
    when {
        props.preview && (hasPlayed || props.shown?.isDone == true) && !playback.isPlaying -> {
            ShownResult(props.shown, title, tune.composer?.let(::AnnotatedString), replay = play)
        }

        props.preview && tune.hasMusic -> {
            ListenAction(busy = playback.isPlaying) {
                hasPlayed = true
                play()
            }
        }

        props.preview -> {
            props.shown?.let { SkipShown(it) }
        }

        props.phase == ActivityPhase.Answering -> {
            ListenAgain(play)
        }
    }
}
