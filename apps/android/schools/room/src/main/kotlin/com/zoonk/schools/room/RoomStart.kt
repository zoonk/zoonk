package com.zoonk.schools.room

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.questions.ItemLine
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.SelectionChips
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.schools.R
import com.zoonk.schools.api.models.RoomQuestion
import com.zoonk.schools.api.models.RoomToAsk
import com.zoonk.schools.data.lastTeams
import com.zoonk.schools.ui.DayRow
import com.zoonk.schools.ui.DaySection
import com.zoonk.schools.ui.OutsideMark
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberOpenSchoolPage
import com.zoonk.android.R as ZoonkR

private val COLUMN = 640.dp
private const val SHOWN = 5

/** What a teacher is about to ask and how the class answers. One press starts it. */
@Composable
internal fun RoomStart(
    room: RoomToAsk,
    onSubject: (String?) -> Unit,
    onSkill: (String?) -> Unit,
    /** With who sits at each table of a race, or nobody when it isn't one. */
    onStart: (usesCards: Boolean, teams: List<List<String>>) -> Unit,
    onClose: () -> Unit,
) {
    val set = room.set
    val isTest = set?.testId != null
    var usesCards by rememberSaveable { mutableStateOf(room.offersCards) }
    var isRace by rememberSaveable { mutableStateOf(false) }
    var teams by rememberSaveable { mutableStateOf(room.lastTeams()) }

    TaskScaffold(
        onClose = onClose,
        title = { Text(room.className) },
        bottomBar =
            if (set == null) {
                null
            } else {
                {
                    TaskActionBar {
                        TaskActions { main ->
                            Button(onClick = { onStart(usesCards && room.offersCards, if (isRace) teams else emptyList()) }, main) {
                                Text(stringResource(R.string.school_room_start))
                            }
                        }
                    }
                }
            },
    ) { bars ->
        Column(
            Modifier
                .padding(bars)
                .verticalScroll(rememberBarScrollState())
                .centeredColumn(COLUMN)
                .padding(pagePadding()),
            Arrangement.spacedBy(24.dp),
        ) {
            if (!isTest && room.subjects.size > 1) {
                val language = currentLocale().language
                Picks(
                    R.string.school_class_subjects,
                    room.subjects.map { it.id to it.name.readName(language, room.languages) },
                    room.classSubjectId,
                    onSubject,
                )
            }
            if (!isTest && room.skills.size > 1) {
                Picks(R.string.school_room_skills, room.skills.map { it.id to it.name }, set?.skillId, onSkill)
            }
            if (set == null) {
                NothingToAsk(room)
                return@Column
            }
            PageTitleRow(set.title)
            if (!isRace) Questions(if (isTest) set.questions else set.questions.take(SHOWN))
            if (!isTest) {
                SelectionChips {
                    Way(R.string.school_room_questions, !isRace) { isRace = false }
                    Way(R.string.school_room_race, isRace) { isRace = true }
                }
            }
            if (isRace) PickTeams(room.students.filter { !it.isAway }, teams) { teams = it }
            if (room.offersCards && !isTest) {
                SelectionChips {
                    Way(R.string.school_room_cards, usesCards) { usesCards = true }
                    Way(R.string.school_room_hands, !usesCards) { usesCards = false }
                }
            }
            if (usesCards) HoldCard()
            if (!isTest) LessonsToShow(room)
        }
    }
}

/** A class with no question yet: a lesson to show whole, or what it's at, each a tap from having a lesson and its questions written. */
@Composable
private fun NothingToAsk(room: RoomToAsk) {
    val openSchoolPage = rememberOpenSchoolPage()
    if (room.lessons.isEmpty() && room.topics.isEmpty()) {
        Text(
            stringResource(R.string.school_room_nothing),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyLarge,
        )
        Button({ openSchoolPage("classes/${room.classId}/plan") }, trailingIcon = { ButtonIcon(ZoonkR.drawable.ic_open_in_new) }) {
            Text(stringResource(R.string.school_room_plans))
        }
    }
    LessonsToShow(room)
    DaySection(stringResource(R.string.school_room_create), room.topics) { topic ->
        ListRow(
            headline = { Text(topic.title) },
            onClick = { openSchoolPage("library/${topic.id}/plan?class=${room.classSubjectId}") },
            trailing = { OutsideMark() },
        )
    }
}

/** Any lesson the class is at can go on its board, one screen at a time, which is the web's own page. */
@Composable
private fun LessonsToShow(room: RoomToAsk) {
    val openSchoolPage = rememberOpenSchoolPage()
    DaySection(stringResource(R.string.school_room_show_lesson), room.lessons) { lesson ->
        DayRow(
            lesson.title,
            ZoonkR.drawable.ic_tv,
            inBrowser = true,
            onOpen = { openSchoolPage("classes/${room.classId}/show/${lesson.id}?asking=1&subject=${room.classSubjectId}") },
        )
    }
}

@Composable
private fun Picks(
    @StringRes label: Int,
    all: List<Pair<String, String>>,
    pickedId: String?,
    onPick: (String) -> Unit,
) {
    val words = stringResource(label)
    Box(Modifier.semantics { contentDescription = words }) {
        SelectionChips {
            all.forEach { (id, name) -> SelectionChip(name, id == pickedId, { onPick(id) }, role = Role.RadioButton) }
        }
    }
}

@Composable
private fun Way(
    @StringRes words: Int,
    selected: Boolean,
    onPick: () -> Unit,
) = SelectionChip(stringResource(words), selected, onPick, role = Role.RadioButton)

@Composable
private fun Questions(questions: List<RoomQuestion>) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        questions.forEachIndexed { index, question ->
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    "${index + 1}",
                    Modifier.widthIn(min = 12.dp),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyLarge,
                )
                ItemLine(question.question, Modifier.weight(1f), MaterialTheme.typography.bodyLarge)
            }
        }
    }
}
