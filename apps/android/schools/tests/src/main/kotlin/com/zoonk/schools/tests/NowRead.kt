package com.zoonk.schools.tests

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.schools.R
import com.zoonk.schools.paper.BubbleState
import com.zoonk.schools.paper.GrayImage
import com.zoonk.schools.ui.PersonFace
import com.zoonk.schools.ui.SchoolPerson
import com.zoonk.schools.ui.StudentFaces
import com.zoonk.schools.ui.ThingHead

private const val LETTERS = "ABCDEF"

/** What the sheet in front of the camera said, or what a person has to say about it. */
@Composable
internal fun NowRead(
    book: PileBook,
    asked: Asked?,
    model: PileViewModel,
    /** The camera is on and nothing else is being read. */
    isWaiting: Boolean,
    read: PileCount,
) {
    val student = asked?.let { book.findStudent(it) }
    val stranger = model.stranger
    val shown = model.shown
    when {
        asked != null -> {
            when {
                student == null -> {
                    AskOwner(asked.read.nameStrip, read.unread, model)
                }

                asked.isBlank -> {
                    AskBlank(student, model)
                }

                else -> {
                    asked.settled.doubts
                        .firstOrNull()
                        ?.let { AskRow(it, student.name.short, model) }
                }
            }
        }

        stranger != null -> {
            Heading(stranger.words())
        }

        shown != null -> {
            Shown(shown)
        }

        isWaiting -> {
            Heading(stringResource(if (read.count > 0) R.string.school_tests_next else R.string.school_tests_first))
        }
    }
}

@Composable
private fun Heading(
    text: String,
    modifier: Modifier = Modifier,
) = Text(text, modifier, style = MaterialTheme.typography.titleMedium)

@Composable
private fun Quiet(
    text: String,
    modifier: Modifier = Modifier,
) = Text(
    text,
    modifier,
    MaterialTheme.colorScheme.onSurfaceVariant,
    style = MaterialTheme.typography.bodyMedium,
)

/** A piece of paper this phone just cut out, which never leaves it. */
@Composable
private fun Paper(
    picture: GrayImage,
    label: String,
) {
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    Image(
        remember(picture) { picture.toBitmap().asImageBitmap() },
        label,
        Modifier
            .fillMaxWidth()
            .height(80.dp)
            .clip(shape)
            .background(Color.White)
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape),
        contentScale = ContentScale.Fit,
    )
}

/** One row nobody could be sure of: the piece of paper, and what it says. */
@Composable
private fun AskRow(
    doubt: Doubt,
    name: String,
    model: PileViewModel,
) {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            Heading(stringResource(R.string.school_tests_which, doubt.number), Modifier.weight(1f))
            Quiet(name, Modifier.widthIn(max = 120.dp))
        }
        doubt.piece?.let { Paper(it, stringResource(R.string.school_tests_row)) }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                LETTERS.take(doubt.bubbles.size).forEachIndexed { choice, letter ->
                    val mark =
                        when (doubt.bubbles[choice].state) {
                            BubbleState.Filled -> R.string.school_tests_marked
                            BubbleState.Empty -> R.string.school_tests_not_marked
                            BubbleState.Doubtful -> R.string.school_tests_light
                        }
                    val spoken = stringResource(mark)
                    OutlinedButton(
                        onClick = { model.onRow(doubt.number, choice) },
                        Modifier.widthIn(min = 52.dp).semantics { stateDescription = spoken },
                    ) { Text(letter.toString()) }
                }
            }
            OutlinedButton(onClick = { model.onRow(doubt.number, null) }, Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.school_tests_blank))
            }
        }
        TextButton(onClick = model::onForget, edge = ButtonEdge.Start) { Text(stringResource(R.string.school_tests_again)) }
    }
}

/** A sheet printed with no name on it, or a name the class doesn't have anymore. */
@Composable
private fun AskOwner(
    nameStrip: GrayImage?,
    students: List<Owner>,
    model: PileViewModel,
) {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        nameStrip?.let { Paper(it, stringResource(R.string.school_tests_top)) }
        ThingHead(stringResource(R.string.school_tests_whose))
        StudentFaces(students.map { SchoolPerson(it.personId, it.name.full, it.name.short) }) {
            model.onOwner(students.first { owner -> owner.personId == it.id }.enrollmentId)
        }
        TextButton(onClick = model::onForget, edge = ButtonEdge.Start) { Text(stringResource(R.string.school_tests_skip)) }
    }
}

/** Nothing is marked on it. Someone who wasn't there gets no zero for that. */
@Composable
private fun AskBlank(
    student: Owner,
    model: PileViewModel,
) {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Column(
            Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            PersonFace(student.personId, student.name.initials, size = 96.dp)
            Text(stringResource(R.string.school_attendance_was_here, student.name.full), style = MaterialTheme.typography.headlineMedium)
            Quiet(stringResource(R.string.school_tests_nothing_marked))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = model::onLeaveOut, Modifier.weight(1f)) { Text(stringResource(R.string.school_tests_was_away)) }
            OutlinedButton(onClick = model::onBlank, Modifier.weight(1f)) { Text(stringResource(R.string.school_tests_left_blank)) }
        }
    }
}

/** Whose test was just read, and how it went. */
@Composable
private fun Shown(read: ShownRead) {
    val isWhole = read.pagesRead == read.pagesOf
    val note =
        factsLine(
            if (read.isAgain) stringResource(R.string.school_tests_already) else null,
            if (isWhole) null else stringResource(R.string.school_tests_page, read.pagesRead, read.pagesOf),
            if (isWhole && read.waiting > 0) {
                pluralStringResource(R.plurals.school_tests_to_check, read.waiting, read.waiting)
            } else {
                null
            },
        )
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(16.dp), Alignment.CenterVertically) {
        PersonFace(read.student.personId, read.student.name.initials)
        Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
            Text(read.student.name.full, style = MaterialTheme.typography.titleMedium)
            read.score?.let { (got, of) ->
                Readout(stringResource(R.string.school_tests_score, got, of), style = MaterialTheme.typography.bodyMedium)
            }
            if (note.isNotEmpty()) Quiet(note)
        }
        if (isWhole) DoneMark()
    }
}

@Composable
private fun Stranger.words(): String =
    when (this) {
        is Stranger.OtherTest -> stringResource(R.string.school_tests_other, title, className)
        Stranger.NotInClass -> stringResource(R.string.school_tests_not_in_class)
        Stranger.UnknownTest -> stringResource(R.string.school_tests_unknown)
    }
