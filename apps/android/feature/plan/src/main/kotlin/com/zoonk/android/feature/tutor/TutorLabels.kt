package com.zoonk.android.feature.tutor

import android.content.res.Configuration
import android.content.res.Resources
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.limitWords
import java.util.Locale

val LocalTutorResources = staticCompositionLocalOf<Resources?> { null }

@Composable
fun lessonTutorResources(language: String): Resources {
    val context = LocalContext.current
    val configuration = LocalConfiguration.current
    return remember(context, configuration, language) {
        val localized = Configuration(configuration).apply { setLocale(Locale.forLanguageTag(language)) }
        context.createConfigurationContext(localized).resources
    }
}

@Composable
internal fun askLabel(
    scope: TutorScope,
    identity: TutorIdentity,
): String =
    identity.askText(
        when (scope) {
            is TutorScope.Chapter -> {
                R.string.tutor_ask_chapter
            }

            is TutorScope.Mock -> {
                R.string.tutor_ask_mock
            }

            is TutorScope.Plan -> {
                R.string.tutor_ask_plan
            }

            is TutorScope.Subject -> {
                if (scope.module) R.string.tutor_ask_module else R.string.tutor_ask_subject
            }

            is TutorScope.Answer -> {
                R.string.tutor_ask_answer
            }

            is TutorScope.Item -> {
                if (scope.answered) R.string.tutor_ask_answer else R.string.tutor_ask_question
            }

            is TutorScope.Lesson, is TutorScope.Step -> {
                R.string.tutor_ask_screen
            }

            is TutorScope.Call -> {
                when (scope.kind) {
                    is TutorScope.Call.Kind.Practice -> R.string.tutor_ask_call
                    is TutorScope.Call.Kind.SpeakingMock -> R.string.tutor_ask_speaking_mock
                    is TutorScope.Call.Kind.ExamTask -> R.string.tutor_ask_task
                }
            }
        },
        LocalTutorResources.current ?: LocalResources.current,
    )

@Composable
internal fun descriptionLabel(scope: TutorScope): String =
    stringResource(
        when (scope) {
            is TutorScope.Answer -> {
                R.string.tutor_description_answer
            }

            is TutorScope.Step -> {
                R.string.tutor_description_step
            }

            is TutorScope.Chapter -> {
                R.string.tutor_description_chapter
            }

            is TutorScope.Lesson -> {
                R.string.tutor_description_lesson
            }

            is TutorScope.Mock -> {
                R.string.tutor_description_mock
            }

            is TutorScope.Plan -> {
                R.string.tutor_description_plan
            }

            is TutorScope.Subject -> {
                if (scope.module) R.string.tutor_description_module else R.string.tutor_description_subject
            }

            is TutorScope.Item -> {
                R.string.tutor_description_item
            }

            is TutorScope.Call -> {
                when (scope.kind) {
                    is TutorScope.Call.Kind.Practice -> R.string.tutor_description_call
                    is TutorScope.Call.Kind.SpeakingMock -> R.string.tutor_description_speaking_mock
                    is TutorScope.Call.Kind.ExamTask -> R.string.tutor_description_task
                }
            }
        },
    )

/**
 * What a question in [scope]'s conversation is about; a subject's questions name a module as its page does, and a call's
 * name the result they're asked from.
 */
@Composable
internal fun aboutLabel(
    about: TutorTurn.About,
    scope: TutorScope,
): String {
    val module = (scope as? TutorScope.Subject)?.module == true
    return stringResource(
        when (about) {
            TutorTurn.About.Answer -> {
                R.string.tutor_about_answer
            }

            TutorTurn.About.Call -> {
                when ((scope as? TutorScope.Call)?.kind) {
                    is TutorScope.Call.Kind.SpeakingMock -> R.string.tutor_about_speaking_mock
                    is TutorScope.Call.Kind.ExamTask -> R.string.tutor_about_task
                    is TutorScope.Call.Kind.Practice, null -> R.string.tutor_about_call
                }
            }

            TutorTurn.About.Chapter -> {
                R.string.tutor_about_chapter
            }

            TutorTurn.About.Lesson -> {
                R.string.tutor_about_lesson
            }

            TutorTurn.About.Mock -> {
                R.string.tutor_about_mock
            }

            TutorTurn.About.Plan -> {
                R.string.tutor_about_plan
            }

            TutorTurn.About.Step -> {
                R.string.tutor_about_step
            }

            TutorTurn.About.Subject -> {
                if (module) R.string.tutor_about_module else R.string.tutor_about_subject
            }

            TutorTurn.About.Item -> {
                R.string.tutor_about_question
            }
        },
    )
}

@Composable
internal fun failureMessage(failure: TutorFailure?): String =
    when (failure) {
        is TutorFailure.Refused -> limitWords(failure.limit, LimitSubject.Messages).run { title ?: line.orEmpty() }
        TutorFailure.SignedOut -> stringResource(R.string.tutor_error_session)
        TutorFailure.PlusRequired -> stringResource(R.string.tutor_error_subscription)
        TutorFailure.Gone -> stringResource(R.string.tutor_error_gone)
        TutorFailure.Invalid -> stringResource(R.string.tutor_error_invalid)
        TutorFailure.Failed, TutorFailure.Unanswered, null -> stringResource(R.string.tutor_error_failed)
    }
