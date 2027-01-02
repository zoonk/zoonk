package com.zoonk.schools.room

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.schools.R
import com.zoonk.schools.api.models.RoomToAskStudentsInner
import com.zoonk.schools.data.RoomAnswer
import com.zoonk.schools.data.RoomRun
import com.zoonk.schools.data.RoomStore
import com.zoonk.schools.data.choices
import com.zoonk.schools.ui.CardHolder
import com.zoonk.schools.ui.CardsCamera
import com.zoonk.schools.ui.FaceCells
import com.zoonk.schools.ui.FaceTile
import com.zoonk.schools.ui.FaceTone
import com.zoonk.schools.ui.PersonFace
import java.util.UUID
import kotlin.time.Clock
import com.zoonk.android.R as ZoonkR

private val COLUMN = 640.dp

/** One question at a time: in the teacher's hand first, then the room through the camera, then what the room said. */
@Composable
internal fun RoomPlay(
    run: RoomRun,
    store: RoomStore,
    onClose: () -> Unit,
) {
    // Which question's cards are being read, so the next one starts with its words.
    var readingId by rememberSaveable { mutableStateOf<String?>(null) }
    if (run.usesCards && readingId == run.current.questionId && !run.current.isShown) {
        CardsView(run, store, onBack = { readingId = null })
    } else {
        QuestionView(run, store, onRead = { readingId = run.current.questionId }, onClose)
    }
}

/** What every step of a question shares: whose page it is, how far along they are and the buttons under it. */
@Composable
private fun RoomScaffold(
    run: RoomRun,
    onClose: () -> Unit,
    main: @Composable (Modifier) -> Unit,
    content: @Composable (PaddingValues) -> Unit,
) {
    TaskScaffold(
        onClose = onClose,
        title = { Text(stringResource(R.string.school_class_ask)) },
        actions = { Text(stringResource(R.string.school_room_progress, run.asked.size, run.length), Modifier.padding(end = 12.dp)) },
        bottomBar = { TaskActionBar { TaskActions(content = main) } },
        content = content,
    )
}

@Composable
private fun QuestionView(
    run: RoomRun,
    store: RoomStore,
    onRead: () -> Unit,
    onClose: () -> Unit,
) {
    val asked = run.current
    val here = run.room.students.count { !it.isAway }
    RoomScaffold(
        run,
        onClose,
        main = { main ->
            when {
                asked.isShown -> {
                    if (run.hasNext) {
                        OutlinedButton(onClick = { store.change { it.copy(isOver = true) } }) {
                            Text(stringResource(R.string.school_room_finish))
                        }
                    }
                    Button(onClick = { store.change(RoomRun::next) }, main) {
                        Text(stringResource(if (run.hasNext) R.string.school_room_next else R.string.school_room_finish))
                    }
                }

                run.usesCards -> {
                    Button(onRead, main, leadingIcon = { ButtonIcon(R.drawable.ic_qr_code_scanner) }) {
                        Text(stringResource(R.string.school_room_read_cards))
                    }
                }

                else -> {
                    Button(onClick = { store.change(RoomRun::show) }, main) { Text(stringResource(R.string.school_room_show)) }
                }
            }
        },
    ) { bars ->
        key(asked.questionId) {
            Column(
                Modifier
                    .padding(bars)
                    .verticalScroll(rememberBarScrollState())
                    .centeredColumn(COLUMN)
                    .padding(pagePadding()),
                Arrangement.spacedBy(24.dp),
            ) {
                RoomQuestionView(
                    run.question,
                    isShown = asked.isShown,
                    // Hands nobody counted say nothing.
                    bars = if (asked.isShown && !run.countsTables && asked.answered > 0) asked.bars(run.question) else null,
                    count =
                        if (run.usesCards || run.isRace || asked.isShown) {
                            null
                        } else {
                            { choice ->
                                CountPicker(
                                    stringResource(R.string.school_room_hands_for, letterOf(choice)),
                                    asked.hands[choice],
                                    here,
                                ) { n ->
                                    store.change { it.countHands(choice, n) }
                                }
                            }
                        },
                )
                if (asked.isShown && run.countsTables) TableHands(run) { table, count -> store.change { it.countHands(table, count) } }
                if (asked.isShown && run.isRace) RaceTrack(run.places())
            }
        }
    }
}

/** How many hands, in one tap: every number the room can have is there to press. */
@Composable
internal fun CountPicker(
    label: String,
    count: Int?,
    most: Int,
    onPick: (Int) -> Unit,
) {
    var isOpen by rememberSaveable { mutableStateOf(false) }
    val number = (count ?: 0).toString()
    val action = Modifier.semantics { contentDescription = "$label: $number" }
    if (count == null) {
        OutlinedButton({ isOpen = true }, action, leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_back_hand) }) { Text(number) }
    } else {
        Button({ isOpen = true }, action, leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_back_hand) }) { Text(number) }
    }
    if (!isOpen) return
    TitledSheet(label, onDismiss = { isOpen = false }) {
        FlowRow(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Arrangement.spacedBy(8.dp)) {
            for (number in 0..most) {
                val pick = {
                    onPick(number)
                    isOpen = false
                }
                val size = Modifier.widthIn(min = 56.dp)
                if (number == count) Button(pick, size) { Text("$number") } else OutlinedButton(pick, size) { Text("$number") }
            }
        }
    }
}

/** The room through the phone: whose cards are read, how many, and what they say as a whole. Never who said what. */
@Composable
private fun CardsView(
    run: RoomRun,
    store: RoomStore,
    onBack: () -> Unit,
) {
    val asked = run.current
    val question = run.question
    val here = run.room.students.filter { !it.isAway }
    val holders =
        remember(
            run.room,
        ) { here.filter { it.number != null }.associate { it.number!!.toInt() to CardHolder(it.enrollmentId, it.name.short) } }
    // Opened on one student or, blank, on the whole class.
    var tapping by rememberSaveable { mutableStateOf<String?>(null) }
    val answer = { id: String, choice: Int, isTapped: Boolean ->
        store.change { it.answer(RoomAnswer(UUID.randomUUID().toString(), id, choice, Clock.System.now(), isTapped)) }
    }

    RoomScaffold(
        run,
        onBack,
        main = { main ->
            Button(onClick = { store.change(RoomRun::show) }, main, enabled = asked.answered > 0) {
                Text(stringResource(if (run.isTest) R.string.school_room_save else R.string.school_room_show))
            }
        },
    ) { bars ->
        Column(Modifier.padding(bars).fillMaxSize()) {
            CardsCamera(
                holders,
                read = asked.answers.keys,
                round = asked.questionId,
                onRead = { seen -> seen.filter { it.second < question.choices }.forEach { (id, choice) -> answer(id, choice, false) } },
                Modifier.fillMaxWidth().weight(1f),
            )
            Column(
                Modifier.fillMaxWidth().padding(top = 16.dp),
                Arrangement.spacedBy(12.dp),
            ) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                    Readout(
                        stringResource(R.string.school_attendance_here, asked.answered, here.size),
                        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                        MaterialTheme.typography.displaySmall,
                    )
                    val tap = stringResource(R.string.school_room_tap)
                    IconButton(onClick = { tapping = "" }) {
                        Icon(painterResource(ZoonkR.drawable.ic_group), contentDescription = tap)
                    }
                }
                if (!run.isTest) {
                    val counts = asked.bars(question)
                    Column(Modifier.padding(horizontal = 16.dp), Arrangement.spacedBy(4.dp)) {
                        counts.forEachIndexed { index, count ->
                            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text(letterOf(index), Modifier.widthIn(min = 16.dp), style = MaterialTheme.typography.titleSmall)
                                CountBar(count, counts.max(), isRight = false, Modifier.weight(1f))
                            }
                        }
                    }
                }
            }
            WhoAnswered(here, asked.answers.keys, Modifier.weight(0.6f)) { tapping = it }
        }
    }

    tapping?.let { startId ->
        TapStudents(here, asked.answers.keys, run, startId, onAnswer = { id, choice -> answer(id, choice, true) }) { tapping = null }
    }
}

@Composable
private fun WhoAnswered(
    students: List<RoomToAskStudentsInner>,
    answered: Set<String>,
    modifier: Modifier,
    onPick: (String) -> Unit,
) {
    val label = stringResource(R.string.school_room_who_answered)
    LazyVerticalGrid(
        GridCells.Fixed(7),
        modifier.fillMaxWidth().semantics { contentDescription = label },
        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        items(students, key = { it.enrollmentId }) { student ->
            val done = student.enrollmentId in answered
            val name = if (done) stringResource(R.string.school_room_answered, student.name.full) else student.name.full
            Column(
                Modifier
                    .clickable(role = Role.Button) { onPick(student.enrollmentId) }
                    .clearAndSetSemantics { contentDescription = name },
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                PersonFace(student.personId, student.name.initials, Modifier.alpha(if (done) 1f else 0.3f), size = 36.dp)
                Text(
                    student.name.short,
                    color = if (done) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.labelSmall,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

/**
 * Who has answered, and a tap for whoever has no card, holds a covered one or can't hold it up. It shows that someone answered and never
 * what.
 */
@Composable
private fun TapStudents(
    students: List<RoomToAskStudentsInner>,
    answered: Set<String>,
    run: RoomRun,
    startId: String,
    onAnswer: (enrollmentId: String, choice: Int) -> Unit,
    onClose: () -> Unit,
) {
    var pickedId by rememberSaveable { mutableStateOf(startId) }
    val picked = students.firstOrNull { it.enrollmentId == pickedId }
    val words = run.question.choiceWords()
    TitledSheet(
        stringResource(R.string.school_room_who_answered),
        onDismiss = onClose,
        footer =
            picked?.let { student ->
                {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            student.name.short,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            style = MaterialTheme.typography.titleMedium,
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            words.forEachIndexed { choice, text ->
                                val said = "${letterOf(choice)}, $text"
                                OutlinedButton(
                                    onClick = {
                                        onAnswer(student.enrollmentId, choice)
                                        if (startId.isEmpty()) pickedId = "" else onClose()
                                    },
                                    Modifier.weight(1f).semantics { contentDescription = said },
                                ) { Text(letterOf(choice)) }
                            }
                        }
                    }
                }
            },
    ) {
        LazyVerticalGrid(
            FaceCells(glyphScale()),
            Modifier.heightIn(max = 420.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            items(students, key = { it.enrollmentId }) { student ->
                val hasAnswered = student.enrollmentId in answered
                FaceTile(
                    student.name.initials,
                    student.name.short,
                    student.name.full,
                    note = "",
                    isChecked = hasAnswered,
                    tone =
                        when {
                            student.enrollmentId == pickedId -> FaceTone.Outline
                            else -> FaceTone.Plain
                        },
                    enabled = true,
                    onPress = { pickedId = student.enrollmentId },
                    personId = student.personId,
                    answered = hasAnswered,
                )
            }
        }
    }
}
