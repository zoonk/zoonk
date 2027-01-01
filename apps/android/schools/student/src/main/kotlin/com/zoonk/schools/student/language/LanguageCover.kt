package com.zoonk.schools.student.language

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.audio.ListenButton
import com.zoonk.android.feature.audio.SpokenText
import com.zoonk.android.feature.audio.rememberSpokenAudio
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.ProgressMark
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.languageName
import com.zoonk.android.ui.scaffold.ResourceContent
import com.zoonk.schools.R
import com.zoonk.schools.api.models.CheckLanguageStartOutputQuestion
import com.zoonk.schools.api.models.LanguageLevelTestAnswerInput
import com.zoonk.schools.api.models.SeeMyLanguageInput
import com.zoonk.schools.api.models.SeeMyLanguageOutput
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.LessonPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.CoverGround
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SchoolCover
import kotlinx.coroutines.launch
import java.util.UUID
import com.zoonk.android.R as ZoonkR

@Composable
internal fun LanguageCover(
    classSubjectId: String,
    courseId: String,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
    subjectName: String?,
) {
    val course = remember(classSubjectId, courseId) { SeeMyLanguageInput(UUID.fromString(classSubjectId), UUID.fromString(courseId)) }
    val model = viewModel(key = "$classSubjectId/$courseId") { LanguageModel(app.students, course) }
    VisitOf(model.visit)
    ActOn(model.opened) { navigator.open(LessonPage(it)) }
    ActOn(model.failed) { app.snackbars.show(ZoonkR.string.suggestion_save_failed) }
    val state by model.read.collectShown()
    val scope = rememberCoroutineScope()
    ResourceContent(state, onRetry = { scope.launch { model.read.refresh() } }) { seen ->
        val language = languageName(seen.targetLanguage, currentLocale())
        val question = model.question
        val review = model.review
        when {
            question != null -> Placement(question, model, seen.targetLanguage, app)
            review != null -> Words(language, review, model)
            else -> NextLesson(language, subjectName, seen, model)
        }
    }
}

@Composable
private fun NextLesson(
    language: String,
    subjectName: String?,
    seen: SeeMyLanguageOutput,
    model: LanguageModel,
) {
    val check = seen.check == SeeMyLanguageOutput.Check.START
    val lesson = seen.lesson
    val week = seen.week
    SchoolCover(
        if (check) stringResource(R.string.school_language_where) else lesson?.title ?: stringResource(R.string.school_language_coming),
        PictureKind.Talk,
        line = subjectName,
        picture = lesson?.picture,
        ground = CoverGround.Language,
        chip = {
            if (week.target <= 0) {
                Text(stringResource(R.string.school_today_minutes, week.minutes))
            } else {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    val done = week.minutes >= week.target
                    if (done) {
                        DoneMark()
                    } else {
                        Text(stringResource(R.string.school_language_week_minutes, week.minutes, week.target))
                    }
                    ProgressMark(
                        (week.minutes.toFloat() / week.target).coerceAtMost(1f),
                        contentDescription = if (done) stringResource(ZoonkR.string.player_done) else null,
                    )
                }
            }
        },
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (check) {
                CoverButton(stringResource(R.string.school_language_find), busy = model.busy) { model.check() }
            } else {
                if (lesson != null) {
                    CoverButton(
                        stringResource(if (lesson.review) R.string.school_language_again else R.string.school_study_start),
                        busy = model.busy,
                    ) {
                        if (seen.due > 0) model.words(lesson.id) else model.start(lesson.id)
                    }
                }
                if (seen.due > 0) {
                    OutlinedButton({ model.words(null) }, Modifier.fillMaxWidth(), enabled = !model.busy) {
                        Text(stringResource(R.string.school_language_review))
                    }
                }
                if (seen.check == SeeMyLanguageOutput.Check.OFFER) {
                    OutlinedButton({ model.check() }, Modifier.fillMaxWidth(), enabled = !model.busy) {
                        Text(stringResource(R.string.school_language_know, language))
                    }
                }
            }
        }
    }
}

@Composable
private fun Placement(
    question: CheckLanguageStartOutputQuestion,
    model: LanguageModel,
    language: String,
    app: SchoolsContainer,
) {
    var picks by rememberSaveable(question.id) { mutableStateOf(listOf<Long>()) }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(question.prompt, style = MaterialTheme.typography.titleLarge)
        question.passage?.let { Text(it) }
        question.audio?.let {
            ListenButton(
                rememberSpokenAudio(app.speech, language),
                listOf(SpokenText(null, it)),
                stringResource(ZoonkR.string.player_listen),
            )
        }
        question.options.forEachIndexed { index, option ->
            val number = index.toLong()
            val picked = number in picks
            OutlinedButton(
                onClick = {
                    if (question.multiple) {
                        picks = if (picked) picks - number else picks + number
                    } else {
                        model.check(LanguageLevelTestAnswerInput(answerIndex = number, questionId = question.id))
                    }
                },
                modifier = Modifier.fillMaxWidth().semantics { selected = picked },
                enabled = !model.busy,
                leadingIcon = if (picked) ({ DoneMark() }) else null,
            ) { Text(option) }
        }
        if (question.multiple) {
            CoverButton(stringResource(R.string.school_study_next), enabled = picks.isNotEmpty(), busy = model.busy) {
                model.check(LanguageLevelTestAnswerInput(answerIndices = picks, questionId = question.id))
            }
        }
        TextButton({ model.check(LanguageLevelTestAnswerInput(questionId = question.id, answerIndex = null)) }, enabled = !model.busy) {
            Text(stringResource(R.string.school_language_unsure))
        }
    }
}

@Composable
private fun Words(
    language: String,
    review: WordReview,
    model: LanguageModel,
) {
    SchoolCover(review.word.text, PictureKind.Talk, line = language, ground = CoverGround.Language) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            review.word.choices.forEach { meaning ->
                OutlinedButton(
                    { model.choose(meaning) },
                    Modifier.fillMaxWidth(),
                    enabled = review.result == null && !model.busy,
                    leadingIcon = if (meaning == review.result?.correct) ({ DoneMark() }) else null,
                ) { Text(meaning) }
            }
            review.result?.let { result ->
                val correct = result.correct
                if (correct != null) Text(if (review.choice == correct) stringResource(ZoonkR.string.questions_right) else correct)
                CoverButton(stringResource(R.string.school_study_continue), busy = model.busy, onClick = model::next)
            }
        }
    }
}
