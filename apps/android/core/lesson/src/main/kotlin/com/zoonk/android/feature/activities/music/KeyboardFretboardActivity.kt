package com.zoonk.android.feature.activities.music

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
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
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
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
import com.zoonk.android.feature.activities.rememberWork
import com.zoonk.android.feature.guide.LocalToolTaps
import com.zoonk.android.feature.player.model.ActivityStepContent
import com.zoonk.android.feature.player.steps.StepMenuOption
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.theme.ProvideLayoutDirection
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.TutorActivityKeyboardFretboardFields
import com.zoonk.api.models.ActivityCheck.ActivityCheckChoiceValue as ChoiceCheck
import com.zoonk.api.models.ActivityCheck.ActivityCheckInteractionValue as InteractionCheckValue
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentKeyboardFretboardValue as KeyboardFretboardContent

val keyboardFretboardRenderer =
    ActivityRenderer(
        badge = { content ->
            if (fields(content).byEar == true) ActivityBadge(R.string.activities_music_badge_ear_training, R.drawable.ic_hearing) else null
        },
        canvas = { KeyboardFretboardActivity(it) },
        explain =
            ActivityExplain({ checked ->
                val content = (checked.content as KeyboardFretboardContent).value
                !checked.isCorrect &&
                    NoteTarget.of(content.fields.target)?.isMelody(content.fields.start?.let(NoteTarget::of)) == false &&
                    TutorActivityKeyboardFretboardFields.Instruments.PIANO !in content.fields.instruments &&
                    (content.check is InteractionCheckValue || content.fields.byEar == true)
            }) { KeyboardFretboardExplain(it) },
    )

private fun fields(content: ActivityStepContent) = (content as KeyboardFretboardContent).value.fields

/** What both boards read from the step: the answer, graded by pitch class; with a choice check the instrument is free to explore. */
private class Board(
    props: ActivityProps,
    val target: NoteTarget,
) {
    private val content = (props.content as KeyboardFretboardContent).value
    private val fields = content.fields
    val isLocked = props.isLocked
    val start = fields.start?.let(NoteTarget::of)
    val isMelody = target.isMelody(start)
    val byEar = fields.byEar == true
    val showsGuitar = TutorActivityKeyboardFretboardFields.Instruments.GUITAR in fields.instruments
    val showsPiano = TutorActivityKeyboardFretboardFields.Instruments.PIANO in fields.instruments
    val isInteraction = content.check is InteractionCheckValue
    val asksByEar = !props.preview && byEar && !props.isExploring
    val isByEarChoice = asksByEar && content.check is ChoiceCheck

    val isMelodyAnswer = isInteraction && isMelody && !props.isExploring
    private val revealsTarget = !props.isExploring && !isMelodyAnswer && (isInteraction || byEar)
    val showsAnswer = props.isChecked && revealsTarget
    val phase = props.phase

    fun checkedPitches(played: List<Int>): List<Int> = if (showsPiano && revealsTarget) expected else played

    /** Main's `keyboardHeading`: the board names what's on it, the target, the start, or the learner's own notes. */
    fun heading(
        shown: List<Int>,
        isAnswering: Boolean,
    ): NoteTarget? {
        if (isMelodyAnswer || (byEar && isAnswering)) return null
        if (!(isAnswering && isInteraction) && shown == expected) return target
        return start?.takeIf { shown == it.pitches }
    }

    val spell = KeyboardFretboard.spelling(listOf(target, start))
    val expected = KeyboardFretboard.expectedPitches(props.expected, target.pitches)
    val initialPitches =
        if (props.preview) {
            start?.pitches.orEmpty()
        } else {
            KeyboardFretboard.initialPitches(
                props.answer,
                isInteraction,
                byEar,
                start,
                target,
                props.isExploring,
            )
        }
    val playsTarget = !props.preview && byEar && !props.cantListen
}

@Composable
private fun KeyboardFretboardActivity(props: ActivityProps) {
    val board = Board(props, NoteTarget.of(fields(props.content).target) ?: return)
    val audio = rememberMusicAudio()
    val labels = rememberMusicLabels()

    ActivityCanvas {
        when {
            board.isByEarChoice -> ByEarChoiceBoard(props, board, audio, labels)
            board.showsPiano -> PianoBoard(props, board, audio, labels)
            else -> GuitarOnlyBoard(props, board, audio, labels)
        }
        MusicSoundNote(audio)
    }
    if (board.asksByEar && !props.isLocked && !props.isChecked && (props.cantListen || !audio.isUnavailable)) {
        StepMenuOption(
            if (props.cantListen) R.drawable.ic_hearing else R.drawable.ic_hearing_disabled,
            stringResource(if (props.cantListen) R.string.activities_music_can_listen_now else R.string.activities_music_cant_listen_now),
        ) { props.onCantListenChange(!props.cantListen) }
    }
}

private fun MusicAudio.playTarget(
    board: Board,
    instrument: MusicInstrument,
) {
    stop()
    play(KeyboardFretboard.targetSound(board.target, board.byEar), instrument)
}

private fun MusicAudio.playMelody(
    midis: List<Int>,
    instrument: MusicInstrument,
) {
    stop()
    play(KeyboardFretboard.melody(midis), instrument)
}

@Composable
private fun ByEarChoiceBoard(
    props: ActivityProps,
    board: Board,
    audio: MusicAudio,
    labels: MusicLabels,
) {
    val name =
        when (val target = board.target) {
            is NoteTarget.Chord -> labels.chord(target.root, target.quality)
            is NoteTarget.Notes -> pluralStringResource(R.plurals.activities_music_note_count, target.notes.size, target.notes.size)
        }
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        if (board.playsTarget) {
            val instrument = if (board.showsPiano) MusicInstrument.Piano else MusicInstrument.Guitar
            MusicSoundButton(stringResource(R.string.activities_music_play_sound), { audio.playTarget(board, instrument) })
        }
        Box(contentAlignment = Alignment.CenterStart) {
            SoundAsText(board, props, audio.isUnavailable, labels)
            Text(
                name,
                if (props.isChecked) Modifier else Modifier.reservesRoom(),
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
            )
        }
    }
}

@Composable
private fun PianoBoard(
    props: ActivityProps,
    board: Board,
    audio: MusicAudio,
    labels: MusicLabels,
) {
    var pressed by rememberWork("pressed") { mutableStateOf(board.initialPitches) }
    val shown = if (board.showsAnswer) board.checkedPitches(pressed) else pressed
    val marks =
        if (board.showsAnswer) {
            KeyboardFretboard.checkedMarks(shown, if (board.isInteraction) pressed else shown)
        } else {
            KeyboardFretboard.answeringMarks(pressed, board.start?.pitches.orEmpty())
        }
    val wrong = LocalToolTaps.current?.wrong?.toIntOrNull()
    val shownMarks = if (wrong == null) marks else marks + (KeyboardFretboard.KEYBOARD_FROM + wrong to NoteMarkKind.Wrong)

    fun update(next: List<Int>) {
        pressed = next
        if (board.isMelody) audio.stop()
        if (board.isInteraction) props.onAnswerChange(next.takeIf { it.isNotEmpty() }?.let { notesAnswer(KeyboardFretboard.notes(it)) })
    }

    fun press(midi: Int) {
        if (board.isMelody && pressed.size >= KeyboardFretboard.MAXIMUM_NOTES) return
        val pitch = midi % MusicNotes.OCTAVE
        val next = if (board.isMelody) pressed + pitch else KeyboardFretboard.toggle(pressed, pitch)
        update(next)
        // A guide's turn sounds the keys that are down itself, once it knows whether the press fits.
        if (props.preview) return
        if (pitch in next) audio.play(listOf(MusicSound(0.0, midi)), MusicInstrument.Piano) else audio.stop()
    }

    if (!props.preview) {
        KeyboardFretboardHeader(
            board = board,
            played = pressed,
            onUndo = { update(pressed.dropLast(1)) },
            labels = labels,
            onPlayTarget = { audio.playTarget(board, MusicInstrument.Piano) }.takeIf { board.playsTarget },
            onHear =
                {
                    val midis = shown.map { KeyboardFretboard.KEYBOARD_FROM + it }
                    when {
                        !board.isMelody -> {
                            audio.play(MusicSound.together(midis, gap = KeyboardFretboard.CHORD_GAP), MusicInstrument.Piano)
                        }

                        board.showsAnswer || (props.isExploring && shown == board.target.pitches) -> {
                            audio.playTarget(
                                board,
                                MusicInstrument.Piano,
                            )
                        }

                        else -> {
                            audio.playMelody(midis, MusicInstrument.Piano)
                        }
                    }
                },
        )
    }

    PianoKeyboard(
        label = pianoLabel(props.isChecked, pressed.map(board.spell), labels),
        marks = shownMarks,
        nameOf = { labels.display(board.spell(it)) },
        spokenNameOf = { labels.spoken(board.spell(it)) },
        isPressed = if (board.isMelody) null else { midi -> midi % MusicNotes.OCTAVE in pressed },
        onPress = if (props.isChecked) null else ::press,
        enabled = !props.isLocked,
    )

    SoundAsText(board, props, audio.isUnavailable, labels)
    if (board.showsGuitar) {
        GuitarMirror(
            if (board.isMelody) shown.takeLast(1) else shown,
            board.spell,
            kindOf = { pitch -> marks[KeyboardFretboard.KEYBOARD_FROM + pitch] ?: NoteMarkKind.New },
            labels = labels,
        )
    }

    if (!props.preview && !board.byEar && KeyboardFretboard.changesOneHalfStep(board.start?.pitches.orEmpty(), board.target.pitches)) {
        Text(
            stringResource(R.string.activities_music_half_step),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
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

private fun lastFret(midis: List<Int>): GuitarVoicing {
    val last = midis.lastOrNull() ?: return Guitar.unplayed
    return KeyboardFretboard.voicing(listOf(last % MusicNotes.OCTAVE), MusicNotes.midiToNote(last)) ?: Guitar.unplayed
}

@Composable
private fun GuitarOnlyBoard(
    props: ActivityProps,
    board: Board,
    audio: MusicAudio,
    labels: MusicLabels,
) {
    val source = if (props.isExploring) board.target else board.start ?: board.target
    val written = (source as? NoteTarget.Notes)?.notes?.takeIf { board.initialPitches.isNotEmpty() }
    val notes = props.answer.notes ?: written
    var melody by rememberWork("melody") {
        mutableStateOf(
            notes?.mapNotNull { MusicNotes.noteToMidi(it) }
                ?: board.initialPitches.map { KeyboardFretboard.KEYBOARD_FROM + it },
        )
    }
    var voicing by rememberWork("voicing", valid = { it.size == Guitar.unplayed.size }) {
        mutableStateOf(
            if (board.isMelody && props.answer.notes != null) {
                lastFret(melody)
            } else {
                KeyboardFretboard.voicing(board.initialPitches, notes?.firstOrNull())
                    ?: if (board.isMelody) lastFret(melody) else Guitar.unplayed
            },
        )
    }
    var firstFret by rememberWork("firstFret") { mutableIntStateOf(KeyboardFretboard.fretWindowStart(voicing)) }
    val played = if (board.isMelody) melody.map { it % MusicNotes.OCTAVE } else KeyboardFretboard.pitches(voicing)

    fun update(next: List<Int>) {
        audio.stop()
        melody = next
        if (board.isInteraction) props.onAnswerChange(next.takeIf { it.isNotEmpty() }?.let { notesAnswer(it.map(MusicNotes::midiToNote)) })
    }

    fun markOf(string: Int): NoteMarkKind {
        val fret = voicing[string]
        if (!board.showsAnswer || !board.isInteraction || fret == null) return NoteMarkKind.New
        return if (Guitar.noteMidi(string, fret) % MusicNotes.OCTAVE in board.expected) NoteMarkKind.Correct else NoteMarkKind.Wrong
    }

    fun change(
        string: Int,
        fret: Int?,
    ) {
        if (board.isMelody) {
            if (fret == null || melody.size >= KeyboardFretboard.MAXIMUM_NOTES) return
            val midi = Guitar.noteMidi(string, fret)
            voicing = Guitar.unplayed.mapIndexed { index, _ -> fret.takeIf { index == string } }
            update(melody + midi)
            audio.play(listOf(MusicSound(0.0, midi)), MusicInstrument.Guitar)
            return
        }
        val next = voicing.mapIndexed { index, current -> if (index == string) fret else current }
        voicing = next

        if (fret != null) audio.play(listOf(MusicSound(0.0, Guitar.noteMidi(string, fret))), MusicInstrument.Guitar)
        if (board.isInteraction) {
            val midis = KeyboardFretboard.midis(next)
            props.onAnswerChange(midis.takeIf { it.isNotEmpty() }?.let { notesAnswer(it.map(MusicNotes::midiToNote)) })
        }
    }

    if (!props.preview) {
        KeyboardFretboardHeader(
            board = board,
            played = played,
            labels = labels,
            onPlayTarget = { audio.playTarget(board, MusicInstrument.Guitar) }.takeIf { board.playsTarget },
            onUndo = {
                val next = melody.dropLast(1)
                voicing = lastFret(next)
                firstFret = KeyboardFretboard.fretWindowStart(voicing)
                update(next)
            },
            onHear = {
                when {
                    !board.isMelody -> {
                        audio.play(
                            MusicSound.together(KeyboardFretboard.midis(voicing), gap = KeyboardFretboard.STRUM_GAP),
                            MusicInstrument.Guitar,
                        )
                    }

                    board.showsAnswer || (props.isExploring && played == board.target.pitches) -> {
                        audio.playTarget(
                            board,
                            MusicInstrument.Guitar,
                        )
                    }

                    else -> {
                        audio.playMelody(melody, MusicInstrument.Guitar)
                    }
                }
            },
        )
    }

    val strings = stringResource(R.string.activities_music_guitar_strings)
    GuitarFretboard(
        firstFret = firstFret,
        voicing = voicing,
        labels = labels,
        markOf = ::markOf,
        spell = board.spell,
        modifier =
            Modifier.semantics {
                contentDescription = strings
                isTraversalGroup = true
            },
        onChange = ::change,
        isMelody = board.isMelody,
        enabled = !props.isLocked && !props.isChecked,
    )

    SoundAsText(board, props, audio.isUnavailable, labels)
    FretWindow(firstFret, enabled = !props.isLocked && !props.isChecked) { firstFret = it }
}

/** Main's `KeyboardFretboardExplain`: a hand shape that plays the answer, for a neck that keeps the learner's own notes on it. */
@Composable
private fun KeyboardFretboardExplain(checked: ActivityChecked) {
    val target = NoteTarget.of(fields(checked.content).target) ?: return
    val start = fields(checked.content).start?.let(NoteTarget::of)
    GuitarMirror(
        KeyboardFretboard.expectedPitches(checked.expected, target.pitches),
        KeyboardFretboard.spelling(listOf(target, start)),
        kindOf = { NoteMarkKind.Correct },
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
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun KeyboardFretboardHeader(
    board: Board,
    played: List<Int>,
    labels: MusicLabels,
    onPlayTarget: (() -> Unit)?,
    onHear: () -> Unit,
    onUndo: () -> Unit,
) {
    val checked = board.phase == ActivityPhase.Checked
    val answer = board.checkedPitches(played)
    val shown = if (checked) answer else played

    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Box {
            if (board.phase != ActivityPhase.Explore) {
                NoteReadout(board.heading(played, isAnswering = true), played.map(board.spell), labels, visible = !checked)
            }
            NoteReadout(
                board.heading(answer, isAnswering = false),
                answer.map(board.spell),
                labels,
                visible = board.phase != ActivityPhase.Answering,
                correction = board.expected.takeIf { checked && board.isMelodyAnswer },
            )
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            onPlayTarget?.takeIf { board.asksByEar }?.let { MusicSoundButton(stringResource(R.string.activities_music_play_sound), it) }
            MusicSoundButton(
                stringResource(
                    if (board.asksByEar) R.string.activities_music_hear_your_notes else R.string.activities_music_play_sound,
                ),
                onHear,
                enabled = shown.isNotEmpty() && !(board.asksByEar && checked && !board.isMelody),
            )
            if (board.isMelody) {
                OutlinedIconButton(
                    onClick = onUndo,
                    enabled = played.isNotEmpty() && !board.isLocked,
                    modifier = Modifier.fillMaxRowHeight().then(if (checked) Modifier.reservesRoom() else Modifier),
                ) {
                    Icon(painterResource(R.drawable.ic_undo), contentDescription = stringResource(R.string.activities_sorting_undo))
                }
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
    correction: List<Int>? = null,
) {
    val title =
        when (heading) {
            null -> stringResource(R.string.activities_music_your_notes)
            is NoteTarget.Chord -> labels.chord(heading.root, heading.quality)
            is NoteTarget.Notes -> pluralStringResource(R.plurals.activities_music_note_count, heading.notes.size, heading.notes.size)
        }
    val noNotes = stringResource(R.string.activities_music_no_notes)
    val spoken = if (notes.isEmpty()) noNotes else stringResource(R.string.activities_music_on_the_keys, labels.spokenList(notes))

    val wrong = SpanStyle(color = MaterialTheme.colorScheme.error, textDecoration = TextDecoration.Underline)
    val line =
        buildAnnotatedString {
            if (notes.isEmpty()) append(noNotes)
            notes.forEachIndexed { index, note ->
                if (index > 0) append(", ")
                val name = labels.display(note)
                if (correction != null && correction.getOrNull(index) != MusicNotes.pitchClass(note)) {
                    withStyle(wrong) { append(name) }
                } else {
                    append(name)
                }
            }
        }

    Column(if (visible) Modifier else Modifier.reservesRoom(), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(title, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold))
        Text(
            line,
            Modifier.semantics {
                contentDescription = spoken
                liveRegion = LiveRegionMode.Polite
            },
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

@Composable
private fun SoundAsText(
    board: Board,
    props: ActivityProps,
    isSoundUnavailable: Boolean,
    labels: MusicLabels,
) {
    if (!board.asksByEar || !(props.cantListen || isSoundUnavailable)) return
    val spoken = stringResource(R.string.activities_music_sound_notes, labels.spokenList(board.target.spelling))
    val modifier = if (props.isChecked) Modifier.reservesRoom() else Modifier
    Text(
        stringResource(R.string.activities_music_sound_notes, labels.displayList(board.target.spelling)),
        modifier.semantics {
            contentDescription = spoken
            liveRegion = LiveRegionMode.Polite
        },
        style = MaterialTheme.typography.bodyMedium,
    )
}

@Composable
private fun GuitarMirror(
    pitches: List<Int>,
    spell: (Int) -> String,
    kindOf: (Int) -> NoteMarkKind,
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
                markOf = { string ->
                    voicing[string]?.let { kindOf(Guitar.noteMidi(string, it) % MusicNotes.OCTAVE) } ?: NoteMarkKind.New
                },
                spell = spell,
            )
        }
    }
}
