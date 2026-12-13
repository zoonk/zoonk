package com.zoonk.android.feature.activities.music

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityBadge
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityCanvasLabel
import com.zoonk.android.feature.activities.ActivityChecked
import com.zoonk.android.feature.activities.ActivityExplain
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.player.model.ActivityStepContent
import com.zoonk.android.feature.player.steps.StepWayOut
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.theme.ProvideLayoutDirection
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.PlayableLibraryStepActivityContentKeyboardFretboardFields
import com.zoonk.api.models.ActivityCheck.ActivityCheckChoiceValue as ChoiceCheck
import com.zoonk.api.models.ActivityCheck.ActivityCheckInteractionValue as InteractionCheckValue
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentKeyboardFretboardValue as KeyboardFretboardContent

val keyboardFretboardRenderer =
    ActivityRenderer(
        badge = { content ->
            if (fields(content).byEar == true) {
                ActivityBadge(R.string.activities_music_badge_ear_training, R.drawable.ic_hearing)
            } else {
                ActivityBadge(R.string.activities_music_badge_play_it, R.drawable.ic_piano)
            }
        },
        canvas = { KeyboardFretboardActivity(it) },
        explain =
            ActivityExplain({ checked ->
                val content = (checked.content as KeyboardFretboardContent).value
                !checked.isCorrect &&
                    PlayableLibraryStepActivityContentKeyboardFretboardFields.Instruments.PIANO !in content.fields.instruments &&
                    (content.check is InteractionCheckValue || content.fields.byEar == true)
            }) { KeyboardFretboardExplain(it) },
    )

private fun fields(content: ActivityStepContent) = (content as KeyboardFretboardContent).value.fields

/** What both boards read from the step: the answer, graded by pitch class; with a choice check the instrument is free to explore. */
private class Board(
    props: ActivityProps,
    val target: NoteTarget,
) {
    private val fields = fields(props.content)
    val start = fields.start?.let(NoteTarget::of)
    val byEar = fields.byEar == true
    val showsGuitar = PlayableLibraryStepActivityContentKeyboardFretboardFields.Instruments.GUITAR in fields.instruments
    val showsPiano = PlayableLibraryStepActivityContentKeyboardFretboardFields.Instruments.PIANO in fields.instruments
    val isInteraction = (props.content as KeyboardFretboardContent).value.check is InteractionCheckValue
    private val isChoice = (props.content as KeyboardFretboardContent).value.check is ChoiceCheck

    /** A sound asked by ear brings its play button and its help, which stay, held, through the check. */
    val asksByEar = byEar && props.phase != ActivityPhase.Explore

    /** A sound named by ear is heard, not played: its keys wait for the explore. */
    val showsKeyboard = props.phase == ActivityPhase.Explore || !byEar || !isChoice

    /** A target found by ear shows once answered, even when the question only asked to name it. */
    private val revealsTarget = !props.isExploring && (isInteraction || byEar)
    val showsAnswer = props.isChecked && revealsTarget
    val phase = props.phase

    fun checkedPitches(played: List<Int>): List<Int> = if (showsPiano && revealsTarget) expected else played

    /** Main's `keyboardHeading`: the board names what's on it, the target, the start, or the learner's own notes. */
    fun heading(
        shown: List<Int>,
        isAnswering: Boolean,
    ): NoteTarget? {
        if (byEar && isAnswering) return null
        if (!(isAnswering && isInteraction) && shown.toSet() == target.pitches.toSet()) return target
        return start?.takeIf { shown.toSet() == it.pitches.toSet() }
    }

    val spell = KeyboardFretboard.spelling(listOf(target, start))
    val expected = KeyboardFretboard.expectedPitches(props.expected, target.pitches)
    val initialPitches = KeyboardFretboard.initialPitches(props.answer, isInteraction, byEar, start, target, props.isExploring)
    val playsTarget = byEar && !props.cantListen
}

@Composable
private fun KeyboardFretboardActivity(props: ActivityProps) {
    val board = Board(props, NoteTarget.of(fields(props.content).target) ?: return)
    val audio = rememberMusicAudio()
    val labels = rememberMusicLabels()

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        ActivityCanvas {
            if (board.showsPiano) PianoBoard(props, board, audio, labels) else GuitarOnlyBoard(props, board, audio, labels)
            MusicSoundNote(audio)
        }
        ListenWayOut(board, props, audio.isUnavailable)
    }
}

@Composable
private fun PianoBoard(
    props: ActivityProps,
    board: Board,
    audio: MusicAudio,
    labels: MusicLabels,
) {
    var pressed by rememberSaveable { mutableStateOf(board.initialPitches) }
    val shown = if (board.showsAnswer) board.checkedPitches(pressed) else pressed
    val marks =
        if (board.showsAnswer) {
            KeyboardFretboard.checkedMarks(shown, if (board.isInteraction) pressed else shown)
        } else {
            KeyboardFretboard.answeringMarks(pressed, board.start?.pitches.orEmpty())
        }

    fun press(midi: Int) {
        val pitch = midi % MusicNotes.OCTAVE
        val next = KeyboardFretboard.toggle(pressed, pitch)
        pressed = next

        if (pitch in next) audio.play(listOf(MusicSound(0.0, midi)), MusicInstrument.Piano) else audio.stop()
        if (board.isInteraction) props.onAnswerChange(next.takeIf { it.isNotEmpty() }?.let { notesAnswer(KeyboardFretboard.notes(it)) })
    }

    KeyboardFretboardHeader(
        board = board,
        played = pressed,
        labels = labels,
        onPlayTarget = { audio.play(KeyboardFretboard.targetSound(board.target), MusicInstrument.Piano) }.takeIf { board.playsTarget },
        onHear =
            {
                audio.play(
                    MusicSound.together(shown.map { KeyboardFretboard.KEYBOARD_FROM + it }, gap = KeyboardFretboard.CHORD_GAP),
                    MusicInstrument.Piano,
                )
            }.takeIf { board.showsKeyboard },
    )

    if (!board.showsKeyboard) {
        SoundName(board, props, audio.isUnavailable, labels)
        return
    }

    PianoKeyboard(
        label = pianoLabel(props.isChecked, pressed.map(board.spell), labels),
        marks = marks,
        nameOf = { labels.display(board.spell(it)) },
        spokenNameOf = { labels.spoken(board.spell(it)) },
        isPressed = { it % MusicNotes.OCTAVE in pressed },
        onPress = if (props.isChecked) null else ::press,
        enabled = !props.isLocked,
    )

    ByEarHelp(board, props, audio.isUnavailable, labels, HelpLine.SoundAsText)
    if (board.showsGuitar) GuitarMirror(shown, board.spell, isChecked = board.showsAnswer, labels = labels)
    ByEarHelp(board, props, audio.isUnavailable, labels, HelpLine.Instruction)
}

@Composable
private fun pianoLabel(
    isChecked: Boolean,
    notes: List<String>,
    labels: MusicLabels,
): String {
    if (!isChecked) return stringResource(R.string.activities_music_piano_keys)

    val from = labels.spoken(MusicNotes.pitchClassName(KeyboardFretboard.KEYBOARD_FROM))
    val to = labels.spoken(MusicNotes.pitchClassName(KeyboardFretboard.KEYBOARD_TO))

    return if (notes.isEmpty()) {
        stringResource(R.string.activities_music_piano_nothing_pressed, from, to)
    } else {
        stringResource(R.string.activities_music_piano_pressed, from, to, labels.spokenList(notes))
    }
}

@Composable
private fun GuitarOnlyBoard(
    props: ActivityProps,
    board: Board,
    audio: MusicAudio,
    labels: MusicLabels,
) {
    var voicing by rememberSaveable { mutableStateOf(KeyboardFretboard.voicing(board.initialPitches) ?: Guitar.unplayed) }
    var firstFret by rememberSaveable { mutableIntStateOf(KeyboardFretboard.fretWindowStart(voicing)) }
    val played = KeyboardFretboard.pitches(voicing)

    fun markOf(string: Int): NoteMarkKind {
        val fret = voicing[string]
        if (!board.showsAnswer || !board.isInteraction || fret == null) return NoteMarkKind.New
        return if (Guitar.noteMidi(string, fret) % MusicNotes.OCTAVE in board.expected) NoteMarkKind.Correct else NoteMarkKind.Wrong
    }

    fun change(
        string: Int,
        fret: Int?,
    ) {
        val next = voicing.mapIndexed { index, current -> if (index == string) fret else current }
        voicing = next

        if (fret != null) audio.play(listOf(MusicSound(0.0, Guitar.noteMidi(string, fret))), MusicInstrument.Guitar)
        if (board.isInteraction) {
            val midis = KeyboardFretboard.midis(next)
            props.onAnswerChange(midis.takeIf { it.isNotEmpty() }?.let { notesAnswer(it.map(MusicNotes::midiToNote)) })
        }
    }

    KeyboardFretboardHeader(
        board = board,
        played = played,
        labels = labels,
        onPlayTarget = { audio.play(KeyboardFretboard.targetSound(board.target), MusicInstrument.Guitar) }.takeIf { board.playsTarget },
        onHear = {
            audio.play(MusicSound.together(KeyboardFretboard.midis(voicing), gap = KeyboardFretboard.STRUM_GAP), MusicInstrument.Guitar)
        },
    )

    val strings = stringResource(R.string.activities_music_guitar_strings)
    GuitarFretboard(
        firstFret = firstFret,
        voicing = voicing,
        labels = labels,
        markOf = ::markOf,
        nameOf = { labels.display(board.spell(it)) },
        modifier =
            Modifier.semantics {
                contentDescription = strings
                isTraversalGroup = true
            },
        onChange = ::change,
        enabled = !props.isLocked && !props.isChecked,
    )

    ByEarHelp(board, props, audio.isUnavailable, labels, HelpLine.SoundAsText)
    FretWindow(firstFret, enabled = !props.isLocked && !props.isChecked) { firstFret = it }
    ByEarHelp(board, props, audio.isUnavailable, labels, HelpLine.Instruction)
}

/** Main's `KeyboardFretboardExplain`: a hand shape that plays the answer, for a neck that keeps the learner's own notes on it. */
@Composable
private fun KeyboardFretboardExplain(checked: ActivityChecked) {
    val target = NoteTarget.of(fields(checked.content).target) ?: return
    val start = fields(checked.content).start?.let(NoteTarget::of)
    GuitarMirror(
        KeyboardFretboard.expectedPitches(checked.expected, target.pitches),
        KeyboardFretboard.spelling(listOf(target, start)),
        isChecked = true,
        labels = rememberMusicLabels(),
        caption = stringResource(R.string.activities_music_answer_on_guitar),
        divided = false,
    )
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

/** Found by ear, the target isn't named until it's answered. */
@Composable
private fun KeyboardFretboardHeader(
    board: Board,
    played: List<Int>,
    labels: MusicLabels,
    onPlayTarget: (() -> Unit)?,
    onHear: (() -> Unit)?,
) {
    val checked = board.phase == ActivityPhase.Checked
    val answer = board.checkedPitches(played)
    val shown = if (checked) answer else played

    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (onHear != null) {
            Box {
                if (board.phase != ActivityPhase.Explore) {
                    NoteReadout(board.heading(played, isAnswering = true), played.map(board.spell), labels, visible = !checked)
                }
                NoteReadout(
                    board.heading(answer, isAnswering = false),
                    answer.map(board.spell),
                    labels,
                    visible = board.phase != ActivityPhase.Answering,
                )
            }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            onPlayTarget?.takeIf { board.asksByEar }?.let { MusicSoundButton(stringResource(R.string.activities_music_play_sound), it) }
            onHear?.let {
                MusicSoundButton(
                    stringResource(
                        if (board.asksByEar) R.string.activities_music_hear_your_notes else R.string.activities_music_play_sound,
                    ),
                    it,
                    enabled = shown.isNotEmpty() && !(board.asksByEar && checked),
                )
            }
        }
    }
}

@Composable
private fun NoteReadout(
    heading: NoteTarget?,
    notes: List<String>,
    labels: MusicLabels,
    visible: Boolean,
) {
    val title =
        when (heading) {
            null -> stringResource(R.string.activities_music_your_notes)
            is NoteTarget.Chord -> labels.chord(heading.root, heading.quality)
            is NoteTarget.Notes -> pluralStringResource(R.plurals.activities_music_note_count, heading.notes.size, heading.notes.size)
        }
    val noNotes = stringResource(R.string.activities_music_no_notes)
    val spoken = if (notes.isEmpty()) noNotes else stringResource(R.string.activities_music_on_the_keys, labels.spokenList(notes))

    Column(if (visible) Modifier else Modifier.reservesRoom(), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(title, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold))
        Text(
            if (notes.isEmpty()) noNotes else labels.displayList(notes),
            Modifier.semantics {
                contentDescription = spoken
                liveRegion = LiveRegionMode.Polite
            },
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

private enum class HelpLine { SoundAsText, Instruction }

/**
 * What helps a learner answer by ear: the sound's notes as text for one who can't listen (at once when the sound can't play),
 * or how to answer. It leaves at the check and keeps its room, so nothing under it moves.
 */
@Composable
private fun ByEarHelp(
    board: Board,
    props: ActivityProps,
    isSoundUnavailable: Boolean,
    labels: MusicLabels,
    part: HelpLine,
    modifier: Modifier = Modifier,
) {
    if (!board.asksByEar) return
    val readsSound = props.cantListen || isSoundUnavailable
    val held = modifier.then(if (props.isChecked) Modifier.reservesRoom() else Modifier)

    when {
        part == HelpLine.SoundAsText && readsSound -> {
            val spoken = stringResource(R.string.activities_music_sound_notes, labels.spokenList(board.target.spelling))
            Text(
                stringResource(R.string.activities_music_sound_notes, labels.displayList(board.target.spelling)),
                held.semantics {
                    contentDescription = spoken
                    liveRegion = LiveRegionMode.Polite
                },
                style = MaterialTheme.typography.bodyMedium,
            )
        }

        part == HelpLine.Instruction && !readsSound -> {
            Text(
                stringResource(R.string.activities_music_play_then_pick),
                held,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }

        else -> {}
    }
}

/** Main's `KeyboardSoundName`: a sound named by ear gets its name at the check, in the room its help had. */
@Composable
private fun SoundName(
    board: Board,
    props: ActivityProps,
    isSoundUnavailable: Boolean,
    labels: MusicLabels,
) {
    val name =
        when (val target = board.target) {
            is NoteTarget.Chord -> labels.chord(target.root, target.quality)
            is NoteTarget.Notes -> pluralStringResource(R.plurals.activities_music_note_count, target.notes.size, target.notes.size)
        }
    Box(contentAlignment = Alignment.CenterStart) {
        ByEarHelp(board, props, isSoundUnavailable, labels, HelpLine.SoundAsText)
        ByEarHelp(board, props, isSoundUnavailable, labels, HelpLine.Instruction)
        Text(
            name,
            if (props.isChecked) Modifier else Modifier.reservesRoom(),
            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
        )
    }
}

/** Main's "I can't listen now", under the board: it stays through the check, off, so nothing moves. */
@Composable
private fun ListenWayOut(
    board: Board,
    props: ActivityProps,
    isSoundUnavailable: Boolean,
) {
    if (!board.asksByEar) return

    if (props.cantListen || !isSoundUnavailable) {
        StepWayOut(
            if (props.cantListen) R.drawable.ic_hearing else R.drawable.ic_hearing_disabled,
            stringResource(if (props.cantListen) R.string.activities_music_can_listen_now else R.string.activities_music_cant_listen_now),
            enabled = !props.isLocked && !props.isChecked,
        ) { props.onCantListenChange(!props.cantListen) }
    }
}

@Composable
private fun GuitarMirror(
    pitches: List<Int>,
    spell: (Int) -> String,
    isChecked: Boolean,
    labels: MusicLabels,
    caption: String? = null,
    divided: Boolean = true,
) {
    if (pitches.isEmpty()) return

    val voicing = KeyboardFretboard.voicing(pitches)

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (divided) HorizontalDivider(Modifier.padding(bottom = 4.dp))
        if (caption != null) {
            ActivityCanvasLabel(caption)
        } else {
            val chord = MusicNotes.nameChord(pitches) != null
            Box {
                ActivityCanvasLabel(
                    stringResource(R.string.activities_music_same_notes_guitar),
                    if (chord) Modifier.reservesRoom() else Modifier,
                )
                ActivityCanvasLabel(
                    stringResource(R.string.activities_music_same_chord_guitar),
                    if (chord) Modifier else Modifier.reservesRoom(),
                )
            }
        }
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
                labels = labels,
                markOf = { if (isChecked) NoteMarkKind.Correct else NoteMarkKind.New },
                nameOf = { labels.display(spell(it)) },
            )
        }
    }
}
