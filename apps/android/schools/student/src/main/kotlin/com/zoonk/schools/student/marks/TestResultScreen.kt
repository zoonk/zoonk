package com.zoonk.schools.student.marks

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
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
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.practice.AnsweredItemSet
import com.zoonk.android.feature.questions.ItemLine
import com.zoonk.android.feature.questions.ItemSupport
import com.zoonk.android.feature.questions.ItemText
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.TrueFalseWords
import com.zoonk.android.feature.questions.WorkedSteps
import com.zoonk.android.feature.questions.savedAnswerText
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.MistakeAnswer
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeOwnTestOutputQuestionsInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.asQuestion
import com.zoonk.schools.navigation.OwnTestPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.TestResultPage
import com.zoonk.schools.student.study.ReadPage
import com.zoonk.schools.ui.DayDetail
import com.zoonk.schools.ui.DayRows
import com.zoonk.android.R as ZoonkR

/** A student's test after its results are out: how many, then each question under the skill it asks, with the right answer and why. */
@Composable
internal fun TestResultScreen(
    page: TestResultPage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    ReadPage(page.title, app.students.testResult(page.assignmentId), onBack = { navigator.back() }) { test ->
        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Readout(pointsOf(test.points, test.outOf))
            test.reply?.let { Text(it, style = MaterialTheme.typography.bodyLarge) }
        }
        if (test.mayTryAgain) {
            Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                Text(
                    stringResource(R.string.school_result_after_last_try),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyLarge,
                )
                OutlinedButton(onClick = { navigator.open(OwnTestPage(page.assignmentId)) }) {
                    Text(stringResource(R.string.school_today_try_again))
                }
            }
        } else {
            test.questions
                .groupBy { it.skill?.id }
                .values
                // Those of no skill come last.
                .sortedBy { it.first().skill == null }
                .forEach { SkillQuestions(it, app.speech) }
        }
    }
}

/** What they got of one skill, then its questions. */
@Composable
private fun SkillQuestions(
    questions: List<SeeOwnTestOutputQuestionsInner>,
    speech: SpeechPlayer,
) {
    val locale = currentLocale()
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        SectionHeader(
            questions.first().skill?.name ?: stringResource(R.string.school_result_other_questions),
            detail = "${formatNumber(questions.sumOf { it.points }, locale)}/${formatNumber(questions.sumOf { it.outOf }, locale)}",
        )
        DayRows(questions) { AnsweredQuestion(it, speech) }
    }
}

private class Went(
    @param:DrawableRes val icon: Int,
    @param:StringRes val words: Int,
)

private fun wentOf(went: SeeOwnTestOutputQuestionsInner.Went) =
    when (went) {
        SeeOwnTestOutputQuestionsInner.Went.RIGHT -> {
            Went(ZoonkR.drawable.ic_check, ZoonkR.string.questions_right)
        }

        SeeOwnTestOutputQuestionsInner.Went.WRONG -> {
            Went(ZoonkR.drawable.ic_close, ZoonkR.string.questions_wrong)
        }

        SeeOwnTestOutputQuestionsInner.Went.PARTLY -> {
            Went(ZoonkR.drawable.ic_contrast, R.string.school_result_partly)
        }

        SeeOwnTestOutputQuestionsInner.Went.DROPPED -> {
            Went(ZoonkR.drawable.ic_remove, R.string.school_result_dropped)
        }

        SeeOwnTestOutputQuestionsInner.Went.WAITING -> {
            Went(ZoonkR.drawable.ic_schedule, R.string.school_result_waiting)
        }

        SeeOwnTestOutputQuestionsInner.Went.BLANK, SeeOwnTestOutputQuestionsInner.Went.UNKNOWN_DEFAULT_OPEN_API -> {
            Went(ZoonkR.drawable.ic_radio_button_unchecked, R.string.school_result_blank)
        }
    }

@Composable
private fun AnsweredQuestion(
    one: SeeOwnTestOutputQuestionsInner,
    speech: SpeechPlayer,
) {
    val isRight = one.went == SeeOwnTestOutputQuestionsInner.Went.RIGHT
    val isWrong = one.went == SeeOwnTestOutputQuestionsInner.Went.WRONG
    var isOpen by rememberSaveable(one.id) { mutableStateOf(isWrong || one.went == SeeOwnTestOutputQuestionsInner.Went.PARTLY) }
    val question = remember(one) { one.asked.asQuestion() }
    val went = wentOf(one.went)
    val words = stringResource(went.words)
    val locale = currentLocale()

    Column {
        ListRow(
            headline = { ItemLine(question.question, maxLines = if (isOpen) Int.MAX_VALUE else 2) },
            headlineStyle = MaterialTheme.typography.bodyLarge,
            onClick = { isOpen = !isOpen },
            expanded = isOpen,
            leading = {
                val color =
                    if (isRight) {
                        MaterialTheme.colorScheme.tertiary
                    } else if (isWrong) {
                        MaterialTheme.colorScheme.error
                    } else {
                        MaterialTheme.colorScheme.onSurfaceVariant
                    }
                MarkIcon(went.icon, Modifier.semantics { contentDescription = words }, tint = color)
            },
            meta =
                if (one.outOf == 1.0) {
                    null
                } else {
                    { DayDetail("${formatNumber(one.points, locale)}/${formatNumber(one.outOf, locale)}") }
                },
        )
        if (isOpen) Why(one, question, isRight, speech)
    }
}

@Composable
private fun Why(
    one: SeeOwnTestOutputQuestionsInner,
    question: Question,
    isRight: Boolean,
    speech: SpeechPlayer,
) {
    val say: @Composable (String) -> String = { savedAnswerText(it, TrueFalseWords.TrueFalse, one.asked.format.value) }
    // A right answer shows once, as the student gave it.
    val yours = one.yours?.takeIf { !isRight }
    val right = if (isRight) one.yours ?: one.right else one.right
    Column(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 16.dp), Arrangement.spacedBy(12.dp)) {
        question.set?.let { AnsweredItemSet(it, speech, playsFor = question.itemId) }
        ItemSupport(question)
        yours?.let { MistakeAnswer(right = false) { ItemLine(say(it)) } }
        right?.let { MistakeAnswer(right = true) { ItemLine(say(it)) } }
        if (one.everyoneGot) {
            Text(
                stringResource(R.string.school_result_everyone),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        WorkedSteps(one.steps)
        one.why?.let { ItemText(it) }
    }
}
