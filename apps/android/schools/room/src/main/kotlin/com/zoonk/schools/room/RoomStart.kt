package com.zoonk.schools.room

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.questions.ItemLine
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.SelectionChips
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.schools.R
import com.zoonk.schools.api.models.RoomQuestion
import com.zoonk.schools.api.models.RoomToAsk
import com.zoonk.schools.data.lastTeams
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.RoadStop
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.SubjectPicture
import com.zoonk.schools.ui.SubjectRow
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberOpenSchoolPage

private val COLUMN = 640.dp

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
                SubjectRow(
                    room.subjects.map { subject ->
                        RoadStop(
                            subject.id,
                            subject.name.readName(language, room.languages),
                            art = { SubjectPicture(subject.key, it, room.languages) },
                        ) {
                            onSubject(subject.id)
                        }
                    },
                    room.classSubjectId,
                )
            }
            if (set == null) {
                NothingToAsk(room)
                return@Column
            }
            val skill = room.skills.firstOrNull { it.id == set.skillId }
            var preview by rememberSaveable(set.skillId) { mutableStateOf(false) }
            SchoolCover(set.title, if (isTest) PictureKind.Test else PictureKind.AskClass, picture = skill?.picture) {
                TextButton({ preview = true }) { Text(stringResource(R.string.school_room_preview)) }
            }
            if (preview) {
                TitledSheet(set.title, onDismiss = { preview = false }) {
                    Questions(set.questions)
                }
            }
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
            if (!isTest) {
                if (room.skills.size > 1) {
                    Doors {
                        for (one in room.skills) {
                            Door(one.name, PictureKind.Practice, picture = one.picture, picked = one.id == set.skillId) { onSkill(one.id) }
                        }
                    }
                }
                LessonsToShow(room)
            }
        }
    }
}

/** A class with no question yet: a lesson to show whole, or what it's at, each a tap from having a lesson and its questions written. */
@Composable
private fun NothingToAsk(room: RoomToAsk) {
    val openSchoolPage = rememberOpenSchoolPage()
    SchoolCover(stringResource(R.string.school_room_nothing), PictureKind.Plan, line = stringResource(R.string.school_room_appear)) {
        CoverButton(stringResource(R.string.school_room_plans)) {
            openSchoolPage("classes/${room.classId}/plan?subject=${room.classSubjectId}")
        }
    }
    LessonsToShow(room)
    Doors {
        for (topic in room.topics) {
            Door(topic.title, PictureKind.Lesson, picture = topic.picture) {
                openSchoolPage("library/${topic.id}/plan?class=${room.classSubjectId}")
            }
        }
    }
}

@Composable
private fun LessonsToShow(room: RoomToAsk) {
    if (room.lessons.isEmpty()) return
    val openSchoolPage = rememberOpenSchoolPage()
    SectionHeader(stringResource(R.string.school_room_show_lesson))
    Doors {
        for (lesson in room.lessons) {
            Door(lesson.title, PictureKind.Wall, picture = lesson.picture) {
                openSchoolPage("classes/${room.classId}/show/${lesson.id}?asking=1&subject=${room.classSubjectId}")
            }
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
