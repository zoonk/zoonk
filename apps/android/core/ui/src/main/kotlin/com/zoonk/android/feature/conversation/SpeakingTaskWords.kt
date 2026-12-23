package com.zoonk.android.feature.conversation

import android.icu.text.ListFormatter
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.withStyle
import com.zoonk.android.R
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.api.models.SpeakingPaperTask
import java.util.Locale
import kotlin.math.roundToLong

/** The exam's way of saying how long a task lasts; a range keeps its own words. */
@Composable
fun taskMinutes(
    min: Double,
    max: Double,
): String =
    if (min == max) {
        formatDuration((max * 60).roundToLong(), currentLocale())
    } else {
        stringResource(R.string.conversation_minutes_range, formatNumber(min, currentLocale()), formatNumber(max, currentLocale()))
    }

/** Always marked as the AI; null for a role newer than the build. */
@Composable
fun taskRoleLabel(role: SpeakingPaperTask.Role): String? =
    when (role) {
        SpeakingPaperTask.Role.PARTNER -> stringResource(R.string.conversation_role_partner_label)
        SpeakingPaperTask.Role.EXAMINER -> stringResource(R.string.conversation_role_examiner_label)
        SpeakingPaperTask.Role.UNKNOWN_DEFAULT_OPEN_API -> null
    }

/** Main's `useCriterionGloss`: the criterion in the learner's words, its official name otherwise. */
@Composable
fun criterionGloss(
    key: String,
    name: String,
): String = CRITERION_GLOSSES[key]?.let { stringResource(it) } ?: name

private val CRITERION_GLOSSES =
    mapOf(
        "accuracy" to R.string.conversation_criterion_accuracy,
        "coherence" to R.string.conversation_criterion_coherence,
        "discourse" to R.string.conversation_criterion_discourse,
        "fluency" to R.string.conversation_criterion_fluency,
        "global" to R.string.conversation_criterion_overall,
        "grammar" to R.string.conversation_criterion_grammar,
        "grammarVocabulary" to R.string.conversation_criterion_grammar_vocabulary,
        "holistic" to R.string.conversation_criterion_overall,
        "interaction" to R.string.conversation_criterion_interaction,
        "interviewer" to R.string.conversation_criterion_interviewer,
        "language" to R.string.conversation_criterion_language,
        "languageUse" to R.string.conversation_criterion_language_use,
        "lexis" to R.string.conversation_criterion_vocabulary,
        "pronunciation" to R.string.conversation_criterion_pronunciation,
        "questions" to R.string.conversation_criterion_questions,
        "range" to R.string.conversation_criterion_range,
        "taskCompletion" to R.string.conversation_criterion_task,
        "vocabulary" to R.string.conversation_criterion_vocabulary,
    )

/** Main's `useTaskActivity`: what the task asks, in the learner's words; its official name otherwise. */
@Composable
fun taskActivity(
    activity: String,
    name: String,
): String = TASK_ACTIVITIES[activity]?.let { stringResource(it) } ?: name

private val TASK_ACTIVITIES =
    mapOf(
        "argueView" to R.string.conversation_activity_argue_view,
        "collaborative" to R.string.conversation_activity_collaborative,
        "conversation" to R.string.conversation_activity_conversation,
        "debate" to R.string.conversation_activity_debate,
        "describePhoto" to R.string.conversation_activity_describe_photo,
        "describePhotoAndTalk" to R.string.conversation_activity_describe_photo_and_talk,
        "discussion" to R.string.conversation_activity_discussion,
        "exchangeInformation" to R.string.conversation_activity_exchange_information,
        "headlines" to R.string.conversation_activity_headlines,
        "imaginePhoto" to R.string.conversation_activity_imagine_photo,
        "interview" to R.string.conversation_activity_interview,
        "interviewOnTalk" to R.string.conversation_activity_interview_on_talk,
        "interviewOnTopic" to R.string.conversation_activity_interview_on_topic,
        "introduceYourself" to R.string.conversation_activity_introduce_yourself,
        "makeRequests" to R.string.conversation_activity_make_requests,
        "monologue" to R.string.conversation_activity_monologue,
        "monologueAndDiscussion" to R.string.conversation_activity_monologue_and_discussion,
        "negotiate" to R.string.conversation_activity_negotiate,
        "planTogether" to R.string.conversation_activity_plan_together,
        "pointOfView" to R.string.conversation_activity_point_of_view,
        "presentDocument" to R.string.conversation_activity_present_document,
        "presentTopic" to R.string.conversation_activity_present_topic,
        "questionsAboutYou" to R.string.conversation_activity_questions_about_you,
        "rolePlay" to R.string.conversation_activity_role_play,
        "shortPresentation" to R.string.conversation_activity_short_presentation,
        "surveyOpinion" to R.string.conversation_activity_survey_opinion,
        "talk" to R.string.conversation_activity_talk,
        "talkAboutTopic" to R.string.conversation_activity_talk_about_topic,
        "talkAboutYourself" to R.string.conversation_activity_talk_about_yourself,
        "talkWithExaminer" to R.string.conversation_activity_talk_with_examiner,
        "weighProposals" to R.string.conversation_activity_weigh_proposals,
    )

/** "A, B and C" in the reader's language. */
fun spokenList(
    items: List<String>,
    locale: Locale,
): String = ListFormatter.getInstance(locale).format(items)

/** Words in the language the learner studies, so TalkBack reads them in that language. */
fun inLanguage(
    text: String,
    language: String,
) = buildAnnotatedString { withStyle(SpanStyle(localeList = LocaleList(language))) { append(text) } }
