package com.zoonk.android.feature.conversation

import android.icu.text.ListFormatter
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.zoonk.android.R
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatClock
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.richtext.RichTable
import com.zoonk.android.ui.richtext.SpokenText
import com.zoonk.android.ui.richtext.TableAlign
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.ExamSpeakingFeedbackCriteriaInner
import com.zoonk.api.models.ExamSpeakingTask
import com.zoonk.api.models.LanguageConversation
import com.zoonk.api.models.SpeakingCard
import com.zoonk.api.models.SpeakingEstimate
import com.zoonk.api.models.SpeakingTask
import kotlinx.coroutines.delay
import java.util.Locale
import kotlin.math.roundToInt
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

/** Always marked as the AI. */
@Composable
fun taskRoleLabel(partner: Boolean) =
    stringResource(if (partner) R.string.conversation_role_partner_label else R.string.conversation_role_examiner_label)

@Composable
internal fun taskRoleNoun(partner: Boolean) =
    stringResource(if (partner) R.string.conversation_role_partner else R.string.conversation_role_examiner)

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

@Composable
fun examTaskTitle(task: ExamSpeakingTask) =
    stringResource(R.string.conversation_exam_task_title, task.title, task.number.toString(), task.taskCount.toString())

@Composable
internal fun standingText(
    standing: ExamSpeakingFeedbackCriteriaInner.Standing,
    level: ExamSpeakingTask.Level,
): String? {
    if (level == ExamSpeakingTask.Level.UNKNOWN_DEFAULT_OPEN_API) return null
    val label =
        when (standing) {
            ExamSpeakingFeedbackCriteriaInner.Standing.UNKNOWN_DEFAULT_OPEN_API -> return null
            ExamSpeakingFeedbackCriteriaInner.Standing.AT -> R.string.conversation_at_level
            ExamSpeakingFeedbackCriteriaInner.Standing.NEAR -> R.string.conversation_near_level
            ExamSpeakingFeedbackCriteriaInner.Standing.BELOW -> R.string.conversation_below_level
        }
    return stringResource(label, level.value)
}

/** Main's `useEstimateText`: Goethe's letters best first, else the range of the scale or of the task's points. */
@Composable
internal fun estimateText(estimate: SpeakingEstimate): String {
    val locale = currentLocale()

    fun number(value: Double) = formatNumber((value * 100).roundToInt() / 100.0, locale)

    fun span(
        first: String,
        last: String,
    ) = if (first == last) first else "$first–$last"

    return when (estimate) {
        is SpeakingEstimate.SpeakingEstimateUnknownValue -> {
            ""
        }

        is SpeakingEstimate.SpeakingLetterEstimateValue -> {
            span(estimate.value.high, estimate.value.low)
        }

        is SpeakingEstimate.SpeakingPointsEstimateValue -> {
            stringResource(
                R.string.conversation_band_points,
                span(number(estimate.value.low), number(estimate.value.high)),
                number(estimate.value.max),
            )
        }

        is SpeakingEstimate.SpeakingBandEstimateValue -> {
            stringResource(
                R.string.conversation_band,
                span(number(estimate.value.low), number(estimate.value.high)),
                number(estimate.value.max),
            )
        }
    }
}

/** The card a task is done from, in the exam's language; [compact] keeps it short beside a call. */
@Composable
internal fun SpeakingCardView(
    card: SpeakingCard,
    language: String,
    modifier: Modifier = Modifier,
    compact: Boolean = false,
) {
    val label = stringResource(R.string.conversation_your_card)
    OutlinedCard(modifier.fillMaxWidth().semantics { contentDescription = label }) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                card.instructions.forEach { Text(inLanguage(it, language), style = MaterialTheme.typography.titleSmall) }
            }
            card.photos.forEach { photo ->
                AsyncImage(
                    model = photo.url,
                    contentDescription = photo.alt,
                    modifier =
                        Modifier
                            .fillMaxWidth()
                            .then(if (compact) Modifier.heightIn(max = 160.dp) else Modifier),
                    contentScale = ContentScale.Crop,
                )
            }
            card.text?.let { text ->
                val scroll = rememberScrollState()
                Column(
                    Modifier
                        .then(if (compact) Modifier.heightIn(max = 220.dp).verticalScroll(scroll).focusable() else Modifier),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(inLanguage(text.title, language), Modifier.semantics { heading() }, style = MaterialTheme.typography.titleSmall)
                    text.body.split(Regex("\n\\s*\n")).forEach { paragraph ->
                        Text(inLanguage(paragraph, language), style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }
            card.table?.let { table ->
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(inLanguage(table.title, language), style = MaterialTheme.typography.titleSmall)
                    RichTable(
                        align = table.columns.map { TableAlign.Start },
                        header = table.columns.map { SpokenText(inLanguage(it, language)) },
                        rows = table.rows.map { row -> row.map { SpokenText(inLanguage(it, language)) } },
                    )
                }
            }
            if (card.prompts.isNotEmpty()) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    card.prompts.forEach { prompt ->
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("•", style = MaterialTheme.typography.bodyMedium)
                            Text(inLanguage(prompt, language), style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
            }
        }
    }
}

/**
 * Main's `ExamTaskIntro`: the task, its card (beside it where there's room), who stands in for the
 * examiner, and the preparation clock, kept on the device per card so it survives leaving.
 */
@Composable
internal fun ExamTaskIntro(
    conversation: LanguageConversation,
    task: ExamSpeakingTask,
    start: CallIntroStart,
    prepStartedAt: Long?,
    onStartPrep: () -> Unit,
    onClose: () -> Unit,
    actions: @Composable () -> Unit,
) {
    val partner = task.task.role == SpeakingTask.Role.PARTNER
    val name = conversation.character.name
    val card: @Composable () -> Unit = { SpeakingCardView(task.card, conversation.targetLanguage) }

    CallFrame(
        title = { CallTitle(examTaskTitle(task)) },
        onClose = onClose,
        bottomBar = actions,
        aside = {
            card()
            CallIntroNote(start)
        },
        barUnderAside = true,
    ) { beside ->
        item(key = "header") {
            Column(Modifier.callItem(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Eyebrow(taskMinutes(task.task.minutes.min, task.task.minutes.max))
                Text(
                    taskActivity(task.task.activity, task.task.name),
                    Modifier.semantics {
                        heading()
                    },
                    style = MaterialTheme.typography.headlineMedium,
                )
                Text(task.card.summary, style = MaterialTheme.typography.bodyLarge)
            }
        }
        item(key = "character") { CharacterRow(name, taskRoleNoun(partner), Modifier.callItem()) }
        if (task.task.prepMinutes > 0) {
            item(key = "prep") { PrepClock(task, prepStartedAt, onStartPrep, Modifier.callItem()) }
        }
        if (!beside) {
            item(key = "card") { Column(Modifier.callItem()) { card() } }
            item(key = "notice") { CallIntroNote(start, Modifier.callItem()) }
        }
    }
}

@Composable
private fun PrepClock(
    task: ExamSpeakingTask,
    startedAt: Long?,
    onStart: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val locale = currentLocale()
    val prep = task.task.prepMinutes
    val line = stringResource(R.string.conversation_prep, formatDuration((prep * 60).roundToLong(), locale))

    Row(modifier, horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(stringResource(R.string.conversation_preparation), style = MaterialTheme.typography.titleSmall)
            if (startedAt == null) {
                Text(line, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
            } else {
                PrepTimeLeft(startedAt + (prep * MS_PER_MINUTE).roundToLong())
            }
        }
        if (startedAt == null) {
            OutlinedButton(onClick = onStart) { Text(stringResource(R.string.conversation_start_preparing)) }
        } else {
            TextButton(onClick = onStart) { Text(stringResource(R.string.conversation_prep_again)) }
        }
    }
}

@Composable
private fun PrepTimeLeft(deadline: Long) {
    var now by remember(deadline) { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(deadline) {
        while (now < deadline) {
            delay(TICK_MS)
            now = System.currentTimeMillis()
        }
    }
    val left = (deadline - now).coerceAtLeast(0)
    if (left == 0L) {
        Text(
            stringResource(R.string.conversation_prep_over),
            Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            style = MaterialTheme.typography.bodyMedium,
        )
    } else {
        Text(formatClock(left), style = MaterialTheme.typography.headlineSmall.withTabularFigures())
    }
}

private const val MS_PER_MINUTE = 60_000.0
private const val TICK_MS = 500L
