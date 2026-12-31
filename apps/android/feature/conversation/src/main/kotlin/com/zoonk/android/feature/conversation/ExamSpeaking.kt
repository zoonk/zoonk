package com.zoonk.android.feature.conversation

import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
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
import com.zoonk.android.feature.player.LessonTitle
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatClock
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.rangeText
import com.zoonk.android.ui.richtext.RichTable
import com.zoonk.android.ui.richtext.SpokenText
import com.zoonk.android.ui.richtext.TableAlign
import com.zoonk.android.ui.richtext.inLanguage
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.ExamSpeakingFeedbackCriteriaInner
import com.zoonk.api.models.ExamSpeakingTask
import com.zoonk.api.models.LanguageConversation
import com.zoonk.api.models.SpeakingCard
import com.zoonk.api.models.SpeakingEstimate
import com.zoonk.api.models.SpeakingTask
import kotlinx.coroutines.delay
import kotlin.math.roundToInt
import kotlin.math.roundToLong

@Composable
fun examTaskTitle(task: ExamSpeakingTask) = examTaskTitle(task.title, task.number, task.taskCount)

@Composable
internal fun examTaskTitle(
    exam: String,
    number: Long,
    count: Long,
) = stringResource(R.string.conversation_exam_task_title, exam, number.toString(), count.toString())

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

    return when (estimate) {
        is SpeakingEstimate.SpeakingEstimateUnknownValue -> {
            ""
        }

        is SpeakingEstimate.SpeakingLetterEstimateValue -> {
            rangeText(estimate.value.high, estimate.value.low)
        }

        is SpeakingEstimate.SpeakingPointsEstimateValue -> {
            stringResource(
                R.string.conversation_band_points,
                rangeText(number(estimate.value.low), number(estimate.value.high)),
                number(estimate.value.max),
            )
        }

        is SpeakingEstimate.SpeakingBandEstimateValue -> {
            stringResource(
                R.string.conversation_band,
                rangeText(number(estimate.value.low), number(estimate.value.high)),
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
    prepStartedAt: Long?,
    onStartPrep: () -> Unit,
    onClose: () -> Unit,
    lastResult: LazyListScope.() -> Unit,
    actions: @Composable () -> Unit,
) {
    val card: @Composable () -> Unit = { SpeakingCardView(task.card, conversation.targetLanguage) }

    CallFrame(
        title = { LessonTitle(examTaskTitle(task)) },
        onClose = onClose,
        bottomBar = actions,
        aside = { card() },
        barUnderAside = true,
    ) { beside ->
        item(key = "header") {
            Text(
                taskActivity(task.task.activity, task.task.name),
                Modifier.callItem().semantics { heading() },
                style = MaterialTheme.typography.headlineMedium,
            )
        }
        item(key = "character") {
            TaskPerson(
                name = conversation.character.name,
                detail = taskRoleNoun(task.task.role),
                isPartner = task.task.role == SpeakingTask.Role.PARTNER,
                minutes = taskMinutes(task.task.minutes.min, task.task.minutes.max),
                modifier = Modifier.callItem(),
            )
        }
        if (task.task.prepMinutes > 0) {
            item(key = "prep") { PrepClock(task, prepStartedAt, onStartPrep, Modifier.callItem()) }
        }
        if (!beside) item(key = "card") { Column(Modifier.callItem()) { card() } }
        lastResult()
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

@Composable
internal fun taskRoleNoun(role: SpeakingTask.Role): String? =
    when (role) {
        SpeakingTask.Role.PARTNER -> stringResource(R.string.conversation_role_partner)
        SpeakingTask.Role.EXAMINER -> stringResource(R.string.conversation_role_examiner)
        SpeakingTask.Role.UNKNOWN_DEFAULT_OPEN_API -> null
    }
