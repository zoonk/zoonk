package com.zoonk.android.feature.activities.music

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.BarResult
import com.zoonk.android.feature.activities.ToolResult
import com.zoonk.android.feature.player.steps.StepMenuOption
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.components.reservesRoom

private const val PIANO_SHOW_GAP = 0.45
private const val GUITAR_SHOW_GAP = 0.3

/** Each note by itself, then all of them at once, so the learner hears what the sound is made of. */
private fun shownSound(midis: List<Int>): List<MusicSound> {
    val whole = midis.size * PIANO_SHOW_GAP + KeyboardFretboard.CHORD_GAP
    return MusicSound.together(midis, gap = PIANO_SHOW_GAP) +
        MusicSound.together(midis, gap = KeyboardFretboard.CHORD_GAP).map { it.copy(at = it.at + whole) }
}

/** Main's `ShownPiano`: a sound to hear while its keys light one by one, to watch, to answer about or to explain. */
@Composable
internal fun ShownPiano(
    props: ActivityProps,
    sound: KeyboardSound,
    audio: MusicAudio,
    labels: MusicLabels,
) {
    val shown = if (props.preview) sound.start ?: sound.target else sound.target
    val pitches = shown.pitches
    val isTune = shown.isMelody(null)
    val sounds =
        remember(shown) {
            if (isTune) {
                KeyboardFretboard.targetSound(shown, sound.byEar)
            } else {
                shownSound(pitches.map { KeyboardFretboard.KEYBOARD_FROM + it })
            }
        }
    val heard = rememberHeardNotes(sounds)
    val lit =
        when {
            heard.isPlaying -> pitches.take(heard.count)
            props.preview && !heard.isDone -> emptyList()
            else -> pitches
        }

    ActivityCanvas {
        PianoKeyboard(
            label = pianoLabel(pitches.map(sound.spell), labels),
            marks = lit.associate { KeyboardFretboard.KEYBOARD_FROM + it to NoteMarkKind.Heard },
            nameOf = { labels.display(sound.spell(it)) },
            spokenNameOf = { labels.spoken(sound.spell(it)) },
            isPressed = null,
            onPress = null,
        )
        MusicSoundNote(audio)
    }
    ShownSound(props, sound, heard, pitches, labels) {
        audio.playNew(sounds, MusicInstrument.Piano)
        heard.start()
    }
}

/** The strings of a shape one after another, each showing as it sounds. */
@Composable
internal fun ShownGuitar(
    props: ActivityProps,
    sound: KeyboardSound,
    audio: MusicAudio,
    labels: MusicLabels,
) {
    val shown = if (props.preview) sound.start ?: sound.target else sound.target
    val pitches = shown.pitches
    val isTune = shown.isMelody(null)
    val shape = remember(shown) { if (isTune) null else KeyboardFretboard.voicing(pitches, shown.writtenNote) } ?: Guitar.unplayed
    val sounds =
        remember(shown) {
            if (isTune) {
                KeyboardFretboard.targetSound(shown, sound.byEar)
            } else {
                MusicSound.together(KeyboardFretboard.midis(shape), gap = GUITAR_SHOW_GAP)
            }
        }
    val heard = rememberHeardNotes(sounds)
    val now =
        when {
            isTune -> {
                // Two notes of a tune can share a string, so at rest only a lone one can show.
                val alone = sounds.singleOrNull()?.takeUnless { props.preview }
                KeyboardFretboard.fretOf((sounds.getOrNull(heard.count - 1) ?: alone)?.midi)
            }

            heard.isPlaying -> {
                val lit = shape.indices.filter { shape[it] != null }.take(heard.count)
                shape.mapIndexed { string, fret -> if (string in lit || fret == null) fret else 0 }
            }

            else -> {
                shape
            }
        }

    ActivityCanvas {
        GuitarFretboard(
            firstFret = KeyboardFretboard.fretWindowStart(shape),
            voicing = now,
            labels = labels,
            markOf = { NoteMarkKind.Heard },
            spell = sound.spell,
        )
        MusicSoundNote(audio)
    }
    ShownSound(props, sound, heard, pitches, labels) {
        audio.playNew(sounds, MusicInstrument.Guitar)
        heard.start()
    }
}

/** What a shown sound is, once it was heard to its end, and where to hear it. */
@Composable
private fun ShownSound(
    props: ActivityProps,
    sound: KeyboardSound,
    heard: HeardNotes,
    pitches: List<Int>,
    labels: MusicLabels,
    listen: () -> Unit,
) {
    when {
        props.isExploring -> {
            MusicSoundButton(stringResource(R.string.activities_music_play_sound), listen)
        }

        props.preview && heard.isDone -> {
            val name = sound.nameOf(pitches, labels)
            val notes = sound.listNotes(pitches, labels)
            BarResult(
                ToolResult(
                    name?.replaceFirstChar { it.uppercase() },
                    notes?.takeIf { it != name }?.let(::AnnotatedString),
                    FeedbackTone.Neutral,
                    replay = listen,
                    isReplaying = heard.isPlaying,
                ),
            )
        }

        props.preview -> {
            ListenAction(busy = heard.isPlaying, onPress = listen)
        }

        props.phase == ActivityPhase.Answering -> {
            ListenAgain(listen)
        }
    }
}

/** A sound named by ear from choices needs no instrument to play, only the sound. */
@Composable
internal fun ByEarChoice(
    props: ActivityProps,
    sound: KeyboardSound,
    instrument: MusicInstrument,
    audio: MusicAudio,
    labels: MusicLabels,
) {
    var hasHeard by rememberSaveable { mutableStateOf(false) }
    val listen = {
        hasHeard = true
        audio.playNew(KeyboardFretboard.targetSound(sound.target, sound.byEar), instrument)
    }
    SoundAsText(props, sound, audio, labels)
    MusicSoundNote(audio)
    if (props.isChecked || props.cantListen || audio.isUnavailable) return
    // Where tapping an option isn't the whole answer, Check needs the bar once the sound was heard.
    if (hasHeard && !props.checksOnTouch) ListenAgain(listen) else ListenAction(onPress = listen)
}

/** The notes a by-ear sound plays, as text for a learner who can't listen, and at once when the sound can't load. */
@Composable
internal fun SoundAsText(
    props: ActivityProps,
    sound: KeyboardSound,
    audio: MusicAudio,
    labels: MusicLabels,
) {
    if (!sound.byEar || props.isExploring) return
    if (!props.isLocked && !props.isChecked && (props.cantListen || !audio.isUnavailable)) {
        StepMenuOption(
            if (props.cantListen) R.drawable.ic_hearing else R.drawable.ic_hearing_disabled,
            stringResource(if (props.cantListen) R.string.activities_music_can_listen_now else R.string.activities_music_cant_listen_now),
        ) { props.onCantListenChange(!props.cantListen) }
    }
    if (!props.cantListen && !audio.isUnavailable) return
    val spoken = stringResource(R.string.activities_music_sound_notes, labels.spokenList(sound.target.spelling))
    Text(
        stringResource(R.string.activities_music_sound_notes, labels.displayList(sound.target.spelling)),
        (if (props.isChecked) Modifier.reservesRoom() else Modifier).semantics {
            contentDescription = spoken
            liveRegion = LiveRegionMode.Polite
        },
        style = MaterialTheme.typography.bodyMedium,
    )
}
