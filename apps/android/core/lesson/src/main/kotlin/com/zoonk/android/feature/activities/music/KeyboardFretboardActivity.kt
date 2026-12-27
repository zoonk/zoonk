package com.zoonk.android.feature.activities.music

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityCanvasLabel
import com.zoonk.android.feature.activities.ActivityChecked
import com.zoonk.android.feature.activities.ActivityExplain
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.BarAction
import com.zoonk.android.feature.activities.BarResult
import com.zoonk.android.feature.activities.LocalShowsHand
import com.zoonk.android.feature.activities.PracticeTool
import com.zoonk.android.feature.activities.ToolResult
import com.zoonk.android.feature.activities.rememberWork
import com.zoonk.android.feature.player.drawing.ToolHand
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.ActivityStepContent
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.theme.ProvideLayoutDirection
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.PlayableLibraryStepActivityContentKeyboardFretboardFields
import kotlinx.coroutines.delay
import com.zoonk.api.models.ActivityCheck.ActivityCheckInteractionValue as InteractionCheckValue
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentKeyboardFretboardValue as KeyboardFretboardContent

private typealias Instruments = PlayableLibraryStepActivityContentKeyboardFretboardFields.Instruments
internal typealias KeyboardFields = PlayableLibraryStepActivityContentKeyboardFretboardFields

val keyboardFretboardRenderer =
    ActivityRenderer(
        practice = PracticeTool(isRight = { content, answer -> isPlayedRight(fields(content), answer) }, saysMiss = true),
        canvas = { KeyboardFretboardActivity(it) },
        explain =
            ActivityExplain({ checked ->
                val content = (checked.content as KeyboardFretboardContent).value
                !checked.isCorrect &&
                    NoteTarget.of(content.fields.target)?.isMelody(content.fields.start?.let(NoteTarget::of)) == false &&
                    Instruments.PIANO !in content.fields.instruments &&
                    (content.check is InteractionCheckValue || content.fields.byEar == true)
            }) { KeyboardFretboardExplain(it) },
    )

private fun fields(content: ActivityStepContent) = (content as KeyboardFretboardContent).value.fields

/** Core's `gradeNotes`: a tune in its order, anything else by the notes it's made of. */
private fun isPlayedRight(
    fields: KeyboardFields,
    answer: ActivityAnswer,
): Boolean {
    val target = NoteTarget.of(fields.target) ?: return true
    val played = answer.notes?.map { MusicNotes.pitchClass(it) ?: return false } ?: return false
    return if (target.isMelody(fields.start?.let(NoteTarget::of))) {
        played == target.pitches
    } else {
        played.toSet() == target.pitches.toSet()
    }
}

/** Main's keyboard and fretboard: one instrument at a time, which is the piano where the fields name both. */
@Composable
private fun KeyboardFretboardActivity(props: ActivityProps) {
    val content = (props.content as KeyboardFretboardContent).value
    val sound = KeyboardSound(content.fields, NoteTarget.of(content.fields.target) ?: return)
    val audio = rememberMusicAudio()
    val labels = rememberMusicLabels()
    val isPlayed = content.check is InteractionCheckValue
    val isPiano = Instruments.PIANO in content.fields.instruments

    when {
        props.preview || props.isExploring || !(isPlayed || sound.byEar) -> {
            val shown = if (props.preview) sound.start ?: sound.target else sound.target
            if (isPiano) ShownPiano(shown, props, sound, audio, labels) else ShownGuitar(shown, props, sound, audio, labels)
        }

        !isPlayed -> {
            ByEarChoice(props, sound, if (isPiano) MusicInstrument.Piano else MusicInstrument.Guitar, audio, labels)
        }

        isPiano -> {
            PianoBoard(props, sound, audio, labels)
        }

        else -> {
            GuitarBoard(props, sound, audio, labels)
        }
    }
}

/** What the step asks for: the sound to make, and the one it starts from. */
internal class KeyboardSound(
    fields: KeyboardFields,
    val target: NoteTarget,
) {
    val start = fields.start?.let(NoteTarget::of)
    val isTune = target.isMelody(start)
    val byEar = fields.byEar == true
    val spell = KeyboardFretboard.spelling(listOf(target, start))

    /** The notes of [shown] one after another, or null for a chord, which each instrument builds its own way. */
    fun tuneOf(shown: NoteTarget): List<MusicSound>? = if (shown.isMelody(null)) KeyboardFretboard.targetSound(shown, byEar) else null

    /** What a set of notes is called: its chord, or its notes where it makes none. */
    fun nameOf(
        pitches: List<Int>,
        labels: MusicLabels,
    ): String? = MusicNotes.nameChord(pitches)?.let { (root, quality) -> labels.chord(root, quality) } ?: listNotes(pitches, labels)

    fun listNotes(
        pitches: List<Int>,
        labels: MusicLabels,
    ): String? = labels.displayList(pitches.map(spell)).takeIf { it.isNotEmpty() }
}

/**
 * Playing on either instrument: the learner's notes sound, and once they've rung they're checked. By ear, the sound to find comes
 * first, and then stays beside the button that plays their own notes. [name] is what their notes made, over what to change in them.
 */
@Composable
private fun PlayedNotes(
    props: ActivityProps,
    sound: KeyboardSound,
    playing: PlayingState,
    instrument: MusicInstrument,
    audio: MusicAudio,
    sounds: List<MusicSound>,
    answer: () -> ActivityAnswer?,
    name: String?,
) {
    val readAnswer by rememberUpdatedState(answer)
    val onComplete by rememberUpdatedState(props.onComplete)
    val rings by rememberUpdatedState(sounds)
    LaunchedEffect(playing.isSounding) {
        if (!playing.isSounding) return@LaunchedEffect
        delay(soundMillis(rings))
        playing.isSounding = false
        readAnswer()?.let { onComplete(it) }
    }
    if (props.isChecked) return

    val listens = sound.byEar && !props.cantListen && !audio.isUnavailable
    val listen = {
        playing.hasHeard = true
        audio.playNew(KeyboardFretboard.targetSound(sound.target, sound.byEar), instrument)
    }
    if (listens && !playing.hasHeard) {
        ListenAction(onPress = listen)
        return
    }
    if (listens) ListenAgain(listen)
    BarAction(
        stringResource(R.string.activities_music_play_it),
        {
            playing.isSounding = true
            audio.playNew(sounds, instrument)
        },
        plays = true,
        busy = playing.isSounding,
        enabled = answer() != null,
    )
    val hint =
        (props.content as KeyboardFretboardContent)
            .value.practice
            ?.hints
            ?.lastOrNull()
            ?.text
    BarResult(if (props.missed) ToolResult(name?.replaceFirstChar { it.uppercase() }, hint?.let(::AnnotatedString)) else null)
}

@Stable
private class PlayingState(
    hasHeard: Boolean,
    isSounding: Boolean,
) {
    var hasHeard by mutableStateOf(hasHeard)
    var isSounding by mutableStateOf(isSounding)

    companion object {
        val Saver =
            listSaver<PlayingState, Boolean>(save = { listOf(it.hasHeard, it.isSounding) }, restore = { PlayingState(it[0], it[1]) })
    }
}

@Composable
private fun rememberPlaying(props: ActivityProps): PlayingState =
    rememberSaveable(saver = PlayingState.Saver) { PlayingState(hasHeard = props.answer != null, isSounding = false) }

internal fun MusicAudio.playNew(
    sounds: List<MusicSound>,
    instrument: MusicInstrument,
) {
    stop()
    play(sounds, instrument)
}

/** One octave to play on. Its sound is judged when the learner plays it, not while they look for it. */
@Composable
private fun PianoBoard(
    props: ActivityProps,
    sound: KeyboardSound,
    audio: MusicAudio,
    labels: MusicLabels,
) {
    val target = sound.target.pitches
    val start = sound.start?.pitches.orEmpty()
    val playing = rememberPlaying(props)
    var slots by rememberWork("notes") {
        val pitches = KeyboardFretboard.initialPitches(props.answer, sound.start, sound.target)
        mutableStateOf(if (sound.isTune) KeyboardFretboard.tuneSlots(target.size, pitches) else pitches)
    }
    val pressed = slots.filterNotNull()
    val midis = pressed.map { KeyboardFretboard.KEYBOARD_FROM + it }
    val isMarked = props.missed || props.isChecked

    fun answerOf(notes: List<Int?>): ActivityAnswer? =
        notes.filterNotNull().takeIf { it.isNotEmpty() && it.size == notes.size }?.let { notesAnswer(KeyboardFretboard.notes(it)) }

    fun update(next: List<Int?>) {
        slots = next
        props.onAnswerChange(answerOf(next))
    }

    fun press(midi: Int) {
        val pitch = midi % MusicNotes.OCTAVE
        if (sound.isTune || pitch !in pressed) audio.play(listOf(MusicSound(0.0, midi)), MusicInstrument.Piano) else audio.stop()
        update(if (sound.isTune) KeyboardFretboard.fillSlot(slots, pitch) else KeyboardFretboard.pressPitch(pitch, pressed, start, target))
    }

    ActivityCanvas {
        if (sound.isTune) {
            TuneSlots(slots, target, isMarked, sound, labels, enabled = !props.isLocked && !props.isChecked && !playing.isSounding) {
                update(KeyboardFretboard.emptySlot(slots, it))
            }
        }
        Box {
            PianoKeyboard(
                label = pianoLabel(pressed.map(sound.spell), labels),
                marks =
                    when {
                        sound.isTune -> {
                            emptyMap()
                        }

                        props.isChecked -> {
                            KeyboardFretboard.checkedMarks(
                                KeyboardFretboard.expectedPitches(props.expected, target),
                                pressed,
                            )
                        }

                        else -> {
                            KeyboardFretboard.answeringMarks(pressed, start, target, props.missed)
                        }
                    },
                nameOf = { labels.display(sound.spell(it)) },
                spokenNameOf = { labels.spoken(sound.spell(it)) },
                isPressed = if (sound.isTune) null else { midi -> midi % MusicNotes.OCTAVE in pressed },
                onPress = if (props.isChecked) null else ({ press(it) }),
                enabled = !props.isLocked && !playing.isSounding,
            )
            // Over the white keys, going to two others, so none stands out.
            if (LocalShowsHand.current && (!sound.byEar || playing.hasHeard)) {
                BoxWithConstraints(Modifier.matchParentSize()) {
                    val key = maxWidth / WHITE_KEYS
                    ToolHand(
                        Modifier.offset(x = key / 2, y = maxHeight * HAND_DOWN),
                        DpOffset(key * 3, 0.dp) to DpOffset(key * 5, 0.dp),
                        isChoice = true,
                    )
                }
            }
        }
        SoundAsText(props, sound, audio, labels)
        MusicSoundNote(audio)
    }
    PlayedNotes(
        props,
        sound,
        playing,
        MusicInstrument.Piano,
        audio,
        if (sound.isTune) KeyboardFretboard.melody(midis) else MusicSound.together(midis, gap = KeyboardFretboard.CHORD_GAP),
        answer = { answerOf(slots) },
        name = if (sound.isTune) null else sound.nameOf(pressed, labels),
    )
}

private const val WHITE_KEYS = 7
private const val HAND_DOWN = 0.52f

@Composable
private fun TuneSlots(
    slots: List<Int?>,
    target: List<Int>,
    isMarked: Boolean,
    sound: KeyboardSound,
    labels: MusicLabels,
    enabled: Boolean,
    onRemove: (Int) -> Unit,
) = NoteSlots(
    slots,
    enabled,
    resultOf = { index ->
        // A note is the tune's in any octave.
        val isRight = slots[index]?.rem(MusicNotes.OCTAVE) == target.getOrNull(index)
        if (isMarked) (if (isRight) AnswerResult.Right else AnswerResult.Wrong) else null
    },
    nameOf = { labels.display(sound.spell(it)) },
    spokenNameOf = { labels.spoken(sound.spell(it)) },
    onRemove = onRemove,
)

@Composable
internal fun pianoLabel(
    notes: List<String>,
    labels: MusicLabels,
): String {
    val from = labels.spoken(MusicNotes.pitchClassName(KeyboardFretboard.KEYBOARD_FROM))
    val to = labels.spoken(MusicNotes.pitchClassName(KeyboardFretboard.KEYBOARD_TO))

    return if (notes.isEmpty()) {
        stringResource(R.string.activities_music_piano_nothing_pressed, from, to)
    } else {
        stringResource(R.string.activities_music_piano_pressed, from, to, labels.spokenList(notes))
    }
}

/** The neck to play on. Its sound is judged when the learner plays it, not while they look for it. */
@Composable
private fun GuitarBoard(
    props: ActivityProps,
    sound: KeyboardSound,
    audio: MusicAudio,
    labels: MusicLabels,
) {
    val target = sound.target.pitches
    val saved = props.answer.notes.orEmpty()
    val playing = rememberPlaying(props)
    var slots by rememberWork("melody") {
        mutableStateOf(
            if (sound.isTune) KeyboardFretboard.tuneSlots(target.size, saved.mapNotNull(MusicNotes::noteToMidi)) else emptyList(),
        )
    }
    var voicing by rememberWork("voicing", valid = { it.size == Guitar.unplayed.size }) {
        val pitches = KeyboardFretboard.initialPitches(props.answer, sound.start, sound.target)
        val shape = KeyboardFretboard.voicing(pitches, saved.firstOrNull() ?: sound.start?.writtenNote)
        mutableStateOf(if (sound.isTune) Guitar.unplayed else shape ?: Guitar.loose)
    }
    // The neck opens where the sound can be played, so its other frets are rarely needed.
    val neededFret =
        remember(sound.target) {
            val highest = KeyboardFretboard.targetSound(sound.target).maxOfOrNull { it.midi }
            val shape = if (sound.isTune) KeyboardFretboard.fretOf(highest) else KeyboardFretboard.voicing(target, sound.target.writtenNote)
            KeyboardFretboard.fretWindowStart(shape)
        }
    var firstFret by rememberSaveable { mutableIntStateOf(neededFret) }
    val midis = if (sound.isTune) slots.filterNotNull() else KeyboardFretboard.midis(voicing)
    val isMarked = props.missed || props.isChecked
    val right = if (props.isChecked) KeyboardFretboard.expectedPitches(props.expected, target) else target
    val isOpen = !props.isLocked && !props.isChecked && !playing.isSounding

    fun answerOf(
        notes: List<Int>,
        isWhole: Boolean,
    ): ActivityAnswer? = notes.takeIf { it.isNotEmpty() && isWhole }?.let { notesAnswer(it.map(MusicNotes::midiToNote)) }

    fun updateSlots(next: List<Int?>) {
        slots = next
        props.onAnswerChange(answerOf(next.filterNotNull(), isWhole = null !in next))
    }

    fun press(
        string: Int,
        fret: Int?,
    ) {
        if (fret != null) audio.play(listOf(MusicSound(0.0, Guitar.noteMidi(string, fret))), MusicInstrument.Guitar)
        if (sound.isTune) {
            if (fret == null) return
            voicing = Guitar.unplayed.mapIndexed { index, _ -> fret.takeIf { index == string } }
            updateSlots(KeyboardFretboard.fillSlot(slots, Guitar.noteMidi(string, fret)))
            return
        }
        val next = voicing.mapIndexed { index, current -> if (index == string) fret else current }
        voicing = next
        props.onAnswerChange(answerOf(KeyboardFretboard.midis(next), isWhole = true))
    }

    // What a string shows once it was played: a try marks only what doesn't belong.
    fun markOf(string: Int): NoteMarkKind {
        val fret = voicing[string]
        if (sound.isTune || !isMarked || fret == null) return NoteMarkKind.New
        if (Guitar.noteMidi(string, fret) % MusicNotes.OCTAVE !in right) return NoteMarkKind.Wrong
        return if (props.isChecked) NoteMarkKind.Correct else NoteMarkKind.New
    }

    val strings = stringResource(R.string.activities_music_guitar_strings)
    ActivityCanvas {
        if (sound.isTune) {
            TuneSlots(slots, target, isMarked, sound, labels, enabled = isOpen) { updateSlots(KeyboardFretboard.emptySlot(slots, it)) }
        }
        Box {
            GuitarFretboard(
                firstFret = firstFret,
                voicing = voicing,
                labels = labels,
                markOf = { markOf(it) },
                spell = sound.spell,
                modifier =
                    Modifier.semantics {
                        contentDescription = strings
                        isTraversalGroup = true
                    },
                onChange = { string, fret -> press(string, fret) },
                isMelody = sound.isTune,
                enabled = isOpen,
            )
            // Over the first fret, going to two others, so no place stands out.
            if (LocalShowsHand.current && (!sound.byEar || playing.hasHeard)) {
                BoxWithConstraints(Modifier.matchParentSize()) {
                    val fret = maxWidth / HAND_FRETS
                    ToolHand(Modifier.offset(x = fret * 2, y = 28.dp), DpOffset(fret, 96.dp) to DpOffset(fret * 2, 192.dp), isChoice = true)
                }
            }
        }
        // For a sound past the first frets, the only one that needs the rest of the neck.
        if (neededFret > 1) FretWindow(firstFret, enabled = isOpen) { firstFret = it }
        SoundAsText(props, sound, audio, labels)
        MusicSoundNote(audio)
    }
    PlayedNotes(
        props,
        sound,
        playing,
        MusicInstrument.Guitar,
        audio,
        if (sound.isTune) KeyboardFretboard.melody(midis) else MusicSound.together(midis, gap = KeyboardFretboard.STRUM_GAP),
        answer = { answerOf(midis, isWhole = !sound.isTune || midis.size == slots.size) },
        name = if (sound.isTune) null else sound.nameOf(KeyboardFretboard.pitches(voicing), labels),
    )
}

private const val HAND_FRETS = 6

/** Main's `KeyboardFretboardExplain`: a hand shape that plays the answer, for a neck that keeps the learner's own notes on it. */
@Composable
private fun KeyboardFretboardExplain(checked: ActivityChecked) {
    val sound = KeyboardSound(fields(checked.content), NoteTarget.of(fields(checked.content).target) ?: return)
    val voicing = KeyboardFretboard.voicing(KeyboardFretboard.expectedPitches(checked.expected, sound.target.pitches))
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        ActivityCanvasLabel(stringResource(R.string.activities_music_answer_on_guitar))
        if (voicing == null) {
            Text(
                stringResource(R.string.activities_music_no_hand_shape),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        } else {
            GuitarFretboard(
                firstFret = KeyboardFretboard.fretWindowStart(voicing),
                voicing = voicing,
                labels = rememberMusicLabels(),
                markOf = { NoteMarkKind.Correct },
                spell = sound.spell,
            )
        }
    }
}

@Composable
private fun FretWindow(
    firstFret: Int,
    enabled: Boolean,
    onMove: (Int) -> Unit,
) {
    // The frets run left to right in every language, so the arrows do too.
    ProvideLayoutDirection(LayoutDirection.Ltr) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            val lower = stringResource(R.string.activities_music_lower_frets)
            val higher = stringResource(R.string.activities_music_higher_frets)

            OutlinedIconButton(onClick = { onMove(firstFret - 1) }, enabled = enabled && firstFret > 1) {
                Icon(painterResource(R.drawable.ic_chevron_left), contentDescription = lower)
            }
            Text(
                stringResource(R.string.activities_music_frets, firstFret, firstFret + Guitar.FRETBOARD_SPAN - 1),
                Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium.withTabularFigures(),
            )
            OutlinedIconButton(onClick = { onMove(firstFret + 1) }, enabled = enabled && firstFret < Guitar.HIGHEST_WINDOW) {
                Icon(painterResource(R.drawable.ic_chevron_right), contentDescription = higher)
            }
        }
    }
}
