package com.zoonk.schools.classes

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.questions.ItemLine
import com.zoonk.android.feature.questions.TrueFalseWords
import com.zoonk.android.feature.questions.savedAnswerText
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.schools.R
import com.zoonk.schools.api.models.AssignmentKind
import com.zoonk.schools.api.models.SaidAnswer
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.classes.paths.GivenPathSheet
import com.zoonk.schools.classes.paths.PathsPage
import com.zoonk.schools.classes.paths.stopKind
import com.zoonk.schools.data.PathsAsked
import com.zoonk.schools.navigation.ClassDestination
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.ResourcePage
import com.zoonk.schools.ui.ThingHead
import com.zoonk.schools.ui.showPastDay
import kotlinx.datetime.toJavaLocalDate
import kotlinx.serialization.Serializable
import java.time.LocalDate

/** One skill of one student, with its [name] drawn at once. */
@Serializable
internal data class SkillPage(
    val personId: String,
    val skillId: String,
    val name: String,
) : ClassDestination

/** What a student said the last times they were asked about a skill: a dot each, and the same ones in words under them. */
@Composable
internal fun SkillScreen(
    page: SkillPage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val resource = remember(page) { app.paths.skill(page.personId, page.skillId) }
    val state by resource.collectShown()
    // A path of its own for it, or one more thing on the one they're on. Nothing when that one is for it already.
    val give = state.value?.give?.takeIf { it.openGoalId != page.skillId }
    var adding by rememberSaveable { mutableStateOf(false) }
    ResourcePage(
        page.name,
        resource,
        state,
        onBack = { navigator.back() },
        actions = {
            Row(Modifier.padding(end = 8.dp), Arrangement.spacedBy(8.dp)) { SkillCodes(state.value?.codes.orEmpty()) }
        },
        bottomBar =
            give?.let {
                {
                    TaskActionBar {
                        TaskActions { main ->
                            OutlinedButton(
                                {
                                    if (it.openGoalId == null) {
                                        val asked = PathsAsked(it.classId, it.classSubjectId, listOf(page.personId), page.skillId)
                                        navigator.open(PathsPage(asked))
                                    } else {
                                        adding = true
                                    }
                                },
                                main,
                            ) { Text(stringResource(R.string.school_path_put_on)) }
                        }
                    }
                }
            },
    ) { read ->
        PageColumn {
            ThingHead(read.name)
            Dots(read.answers)
            DayRows(read.answers) { AnswerRow(it, read.today.toJavaLocalDate()) }
        }
    }
    if (adding && give?.openGoalId != null) {
        val work by remember(page.personId) { app.paths.work(page.personId) }.collectShown()
        val path = work.value?.paths?.find { it.classSubjectId == give.classSubjectId && !it.isFinished }
        path?.let { GivenPathSheet(it, give.classId, page.personId, app, page.skillId) { adding = false } }
    }
}

@Composable
private fun Dots(answers: List<SaidAnswer>) {
    val right = answers.count { it.isRight }
    Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
        Row(Modifier.clearAndSetSemantics {}, Arrangement.spacedBy(8.dp)) {
            for (answer in answers) AnswerDot(answer.isRight, 28.dp, 3.dp)
        }
        Text(
            stringResource(R.string.school_path_right, right, answers.size),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

/** One answer: full when it was right, and an empty ring when it wasn't. */
@Composable
private fun AnswerDot(
    isRight: Boolean,
    size: Dp,
    line: Dp,
    modifier: Modifier = Modifier,
) {
    val colors = MaterialTheme.colorScheme
    Box(
        modifier.size(size).then(
            if (isRight) {
                Modifier.background(colors.tertiary, CircleShape)
            } else {
                Modifier.border(line, colors.onSurface.copy(alpha = 0.25f), CircleShape)
            },
        ),
    )
}

@Composable
private fun AnswerRow(
    answer: SaidAnswer,
    today: LocalDate,
) {
    val went = stringResource(if (answer.isRight) R.string.school_path_answer_right else R.string.school_path_answer_wrong)
    val said = answer.said?.let { savedAnswerText(it, TrueFalseWords.TrueFalse, answer.format) }
    // A practice goes by its day, since its name is the skill's own.
    val asker = if (answer.kind == AssignmentKind.PRACTICE) stopKind(isPractice = true) else answer.title
    val day = showPastDay(answer.answeredOn.toJavaLocalDate(), today, currentLocale())
    Row(
        Modifier.fillMaxWidth().semantics(mergeDescendants = true) { stateDescription = went }.padding(16.dp),
        Arrangement.spacedBy(14.dp),
    ) {
        AnswerDot(answer.isRight, 12.dp, 2.dp, Modifier.padding(top = 6.dp))
        Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) {
            ItemLine(answer.text, style = MaterialTheme.typography.bodyLarge)
            ItemLine(
                factsLine(said, stringResource(R.string.school_path_work_day, asker, day)),
                Modifier,
                MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant),
            )
        }
    }
}
