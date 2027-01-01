package com.zoonk.schools.room

import androidx.activity.compose.BackHandler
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
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.questions.ItemLine
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.MenuSelect
import com.zoonk.android.ui.components.OutlinedButton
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
import com.zoonk.schools.data.CHECK_LENGTH
import com.zoonk.schools.data.lastTeams
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.CoverGround
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.RoadStop
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.SubjectPicture
import com.zoonk.schools.ui.SubjectRow
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberOpenSchoolPage

private enum class StartSheet { Questions, Others, Lessons, Cards }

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

    BackHandler(enabled = isRace) { isRace = false }
    val start = stringResource(R.string.school_room_start)
    TaskScaffold(
        onClose = onClose,
        title = { Text(stringResource(R.string.school_class_ask)) },
        bottomBar =
            if (isRace) {
                {
                    TaskActionBar {
                        TaskActions { main ->
                            OutlinedButton({ isRace = false }) { Text(stringResource(R.string.school_room_back)) }
                            Button({ onStart(usesCards, teams) }, main) { Text(start) }
                        }
                    }
                }
            } else {
                null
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
            if (isRace) {
                PickTeams(room.students.filter { !it.isAway }, teams) { teams = it }
                return@Column
            }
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
            var sheet by rememberSaveable { mutableStateOf<StartSheet?>(null) }
            val questions = if (isTest) set.questions else set.questions.take(CHECK_LENGTH)
            val count = pluralStringResource(R.plurals.school_room_questions, questions.size, questions.size)
            val cards = stringResource(R.string.school_room_cards)
            val others = stringResource(R.string.school_room_others)
            val show = stringResource(R.string.school_room_show_lesson)
            SchoolCover(
                set.title,
                PictureKind.AskClass,
                chip = {
                    TextButton({ sheet = StartSheet.Questions }, edge = ButtonEdge.Start) { Text(count) }
                },
                fields =
                    if (room.offersCards && !isTest) {
                        {
                            MenuSelect(
                                label = stringResource(R.string.school_room_how),
                                options = listOf(true, false),
                                value = usesCards,
                                optionLabel = { if (it) cards else stringResource(R.string.school_room_hands) },
                                onPick = { usesCards = it },
                            )
                        }
                    } else {
                        null
                    },
            ) { CoverButton(start) { onStart(usesCards && room.offersCards, emptyList()) } }
            Doors {
                if (!isTest) {
                    Door(stringResource(R.string.school_room_race), PictureKind.Goal) { isRace = true }
                    if (room.skills.size > 1) Door(others, PictureKind.Unknown) { sheet = StartSheet.Others }
                }
                if (room.lessons.isNotEmpty()) Door(show, PictureKind.Wall) { sheet = StartSheet.Lessons }
                if (usesCards) Door(cards, PictureKind.Papers) { sheet = StartSheet.Cards }
            }
            val close = { sheet = null }
            when (sheet ?: return@Column) {
                StartSheet.Questions -> {
                    TitledSheet(count, onDismiss = close) { Questions(questions) }
                }

                StartSheet.Cards -> {
                    TitledSheet(cards, onDismiss = close) { HoldCard() }
                }

                StartSheet.Lessons -> {
                    TitledSheet(show, onDismiss = close) { LessonsToShow(room) }
                }

                StartSheet.Others -> {
                    TitledSheet(others, onDismiss = close) {
                        Doors {
                            for (one in room.skills) {
                                Door(one.name, PictureKind.AskClass, picture = one.picture, picked = one.id == set.skillId) {
                                    close()
                                    onSkill(one.id)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun NothingToAsk(room: RoomToAsk) {
    if (room.lessons.isNotEmpty()) {
        LessonsToShow(room)
        return
    }
    val openSchoolPage = rememberOpenSchoolPage()
    val topic = room.topic
    if (topic == null) {
        SchoolCover(stringResource(R.string.school_room_nothing), PictureKind.Plan, line = stringResource(R.string.school_room_appear)) {
            CoverButton(stringResource(R.string.school_room_plans), inBrowser = true) {
                openSchoolPage("classes/${room.classId}/plan?subject=${room.classSubjectId}")
            }
        }
    } else {
        SchoolCover(
            topic.title,
            PictureKind.Lesson,
            line = stringResource(R.string.school_room_once_planned),
            picture = topic.picture,
            ground = CoverGround.Unwritten,
        ) {
            CoverButton(stringResource(R.string.school_room_make_plan), inBrowser = true) {
                openSchoolPage("library/${topic.id}/plan?class=${room.classSubjectId}")
            }
        }
    }
}

@Composable
private fun LessonsToShow(room: RoomToAsk) {
    val openSchoolPage = rememberOpenSchoolPage()
    Doors {
        for (lesson in room.lessons) {
            Door(lesson.title, PictureKind.Wall, picture = lesson.picture, inBrowser = true) {
                openSchoolPage("classes/${room.classId}/show/${lesson.id}?asking=1&subject=${room.classSubjectId}")
            }
        }
    }
}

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
