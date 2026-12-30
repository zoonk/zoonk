package com.zoonk.android.feature.exam

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RichTooltip
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.TooltipAnchorPosition
import androidx.compose.material3.TooltipDefaults
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.material3.rememberTooltipState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.feature.stages.noticeDayText
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.SuggestionSaveError
import com.zoonk.android.ui.components.TooltipBox
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.parseLocalizedNumber
import com.zoonk.api.models.ExamMoment
import com.zoonk.api.models.ExamResult
import com.zoonk.api.models.ExamResultInput
import com.zoonk.api.models.ExamView
import com.zoonk.api.models.ExamViewScoring
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate
import java.util.Locale
import kotlin.math.floor

/** Why the dates may change, behind a tap: the page says once that they're estimated. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun ExamDateTag(exam: ExamView) {
    val (label, text) =
        when {
            exam.days.isEmpty() || exam.noticeDay != null || exam.noSitting != null -> return
            exam.namedMonth -> R.string.exam_date_tag_day_not_set to R.string.exam_date_tag_day_not_set_detail
            exam.daysEstimated -> R.string.exam_date_tag_estimated to R.string.exam_date_tag_estimated_detail
            else -> return
        }
    val tooltip = rememberTooltipState(isPersistent = true)
    val scope = rememberCoroutineScope()

    TooltipBox(
        positionProvider = TooltipDefaults.rememberTooltipPositionProvider(TooltipAnchorPosition.Below),
        tooltip = { RichTooltip { Text(stringResource(text)) } },
        state = tooltip,
    ) {
        Text(
            stringResource(label),
            modifier =
                Modifier
                    .minimumInteractiveComponentSize()
                    .clickable(role = Role.Button) { scope.launch { tooltip.show() } },
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall,
            textDecoration = TextDecoration.Underline,
        )
    }
}

/** What to bring, in the items Learn's notice lists too. */
internal val ExamView.dayChecklist: List<ExamMoment.Checklist>
    get() = checklist.map { item -> ExamMoment.Checklist.entries.first { it.value == item.value } }

internal val ExamView.takesResult: Boolean
    get() = stage == ExamView.Stage.EXAM_DAY || stage == ExamView.Stage.AFTER_EXAM

/** Main's notice-day card: a date the notice or the official calendar set, or no sitting in the learner's month. */
@Composable
internal fun NoticeDatesCard(
    exam: ExamView,
    viewModel: ExamViewModel,
) {
    val status = viewModel.date
    val locale = currentLocale()
    val noticeDay = exam.noticeDay
    val noSitting = exam.noSitting
    val pending = status == SaveStatus.Pending

    OutlinedCard(Modifier.fillMaxWidth()) {
        Row(Modifier.padding(16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Icon(
                painterResource(R.drawable.ic_calendar_month),
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (noticeDay != null) {
                    Text(
                        noticeDayText(noticeDay.date.toJavaLocalDate(), noticeDay.estimated, noticeDay.dayNumber?.toInt()),
                        style = MaterialTheme.typography.titleSmall,
                    )
                    OutlinedButton(
                        onClick = { viewModel.useDate(noticeDay.date.toJavaLocalDate()) },
                        busy = pending,
                        leadingIcon = { ButtonIcon(R.drawable.ic_event_available) },
                    ) {
                        Text(
                            if (noticeDay.dayNumber == null) {
                                stringResource(R.string.exam_use_this_date)
                            } else {
                                stringResource(R.string.exam_use_date, formatDate(noticeDay.date.toJavaLocalDate(), locale, DateStyle.Long))
                            },
                        )
                    }
                } else if (noSitting != null) {
                    val month = formatDate(noSitting.month.toJavaLocalDate(), locale, DateStyle.Month)
                    Text(stringResource(R.string.exam_no_sitting_title, month), style = MaterialTheme.typography.titleSmall)
                    Text(
                        stringResource(
                            if (noSitting.closest.size ==
                                1
                            ) {
                                R.string.exam_no_sitting_detail_one
                            } else {
                                R.string.exam_no_sitting_detail_several
                            },
                        ),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        noSitting.closest.forEach { date ->
                            val day = date.toJavaLocalDate()
                            OutlinedButton(onClick = { viewModel.useDate(day) }, enabled = !pending) {
                                Text(stringResource(R.string.exam_use_date, formatDate(day, locale, DateStyle.Long)))
                            }
                        }
                    }
                }
                if (status == SaveStatus.Failed) SuggestionSaveError()
            }
        }
    }
}

/** On the exam day and after it: the official result, on the exam's own scale, and whether they passed. */
@Composable
@Suppress("MainActionInPage") // Saves one section of a page that goes on under it.
internal fun ExamResultSection(
    exam: ExamView,
    viewModel: ExamViewModel,
) {
    val status = viewModel.report
    val locale = currentLocale()
    val scale = exam.resultScale ?: return
    val field = scoreField(scale)
    val saved by viewModel.saved.collectAsStateWithLifecycle()
    // The read after a save may lag it, and a later one may carry a newer result from another device.
    val latest = listOfNotNull(saved, exam.result).maxByOrNull { it.reportedAt }
    // A score saved on another scale can't be said on this one.
    val scored = latest?.takeIf { it.scale == scale }
    val scoreField = rememberSavedAnswer(scored?.score)
    val score = scoreField.text.toString()
    val maxScoreField = rememberSavedAnswer(scored?.maxScore)
    val maxScore = maxScoreField.text.toString()
    var pickedPassed by rememberSaveable { mutableStateOf<Int?>(null) }
    val passed = pickedPassed.let { if (it == null) latest?.passed else PASSED_CHOICES[it].first }
    val parsedScore = parseLocalizedNumber(score, locale)
    val parsedMax = parseLocalizedNumber(maxScore, locale)
    val scoreError = scoreError(score, parsedScore, scale)
    val maxError = maxScore.isNotBlank() && (parsedMax == null || parsedMax <= 0 || parsedMax > MAX_SCORE)
    // An untouched score goes out as it was saved, on whatever scale: a save replaces the whole result.
    val kept = latest?.takeIf { score == savedAnswerText(scored?.score, locale) && maxScore == savedAnswerText(scored?.maxScore, locale) }
    val unchanged = kept != null && passed == kept.passed
    val canSave = !unchanged && (score.isNotBlank() || kept?.score != null || passed != null) && scoreError == null && !maxError

    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                stringResource(R.string.exam_how_did_it_go),
                Modifier.semantics { heading() },
                style = MaterialTheme.typography.titleMedium,
            )
            Text(
                stringResource(R.string.exam_result_detail),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }

        latest?.takeIf { status == SaveStatus.Saved || status == SaveStatus.Idle }?.let { ResultSaved(it.score) }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Top) {
            OutlinedTextField(
                state = scoreField,
                modifier = Modifier.weight(1f),
                label = field,
                supportingText = scoreError?.let { { Text(it) } },
                isError = scoreError != null,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = ImeAction.Done),
                lineLimits = TextFieldLineLimits.SingleLine,
            )
            if (scale == ExamResult.Scale.POINTS) {
                OutlinedTextField(
                    state = maxScoreField,
                    modifier = Modifier.weight(1f),
                    label = stringResource(R.string.exam_out_of),
                    isError = maxError,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = ImeAction.Done),
                    lineLimits = TextFieldLineLimits.SingleLine,
                )
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(stringResource(R.string.exam_did_you_pass), style = MaterialTheme.typography.titleSmall)
            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                PASSED_CHOICES.forEachIndexed { index, (value, label) ->
                    SegmentedButton(
                        selected = passed == value,
                        onClick = { pickedPassed = index },
                        shape = SegmentedButtonDefaults.itemShape(index, PASSED_CHOICES.size),
                    ) { Text(stringResource(label)) }
                }
            }
        }

        if (status == SaveStatus.Failed) SuggestionSaveError()

        Button(
            busy = status == SaveStatus.Pending,
            onClick = {
                viewModel.report(
                    ExamResultInput(
                        score = if (kept == null) parsedScore else kept.score,
                        scale =
                            (if (kept == null) scale.takeIf { parsedScore != null } else kept.scale)
                                ?.let { ExamResultInput.Scale.valueOf(it.name) },
                        maxScore = if (kept == null) parsedMax.takeIf { scale == ExamResult.Scale.POINTS } else kept.maxScore,
                        passed = passed,
                    ),
                )
            },
            enabled = canSave,
        ) { Text(stringResource(R.string.exam_save_result)) }
    }
}

private val PASSED_CHOICES =
    listOf(true to R.string.exam_passed_yes, false to R.string.exam_passed_no, null to R.string.exam_passed_unknown)

/** A field that shows the [saved] number, a later read's too, until the learner edits it. */
@Composable
private fun rememberSavedAnswer(saved: Double?): TextFieldState {
    val locale = currentLocale()
    val text = savedAnswerText(saved, locale)
    val field = rememberTextFieldState(text)
    var shown by rememberSaveable { mutableStateOf(text) }
    LaunchedEffect(text) {
        if (field.text.toString() == shown) field.setTextAndPlaceCursorAtEnd(text)
        shown = text
    }
    return field
}

private fun savedAnswerText(
    saved: Double?,
    locale: Locale,
): String = saved?.let { formatNumber(it, locale, grouping = false) }.orEmpty()

@Composable
private fun ResultSaved(score: Double?) {
    val locale = currentLocale()
    Row(
        modifier = Modifier.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Icon(
            painterResource(R.drawable.ic_check_circle),
            contentDescription = null,
            modifier = Modifier.size(20.dp),
            tint = MaterialTheme.colorScheme.tertiary,
        )
        Text(
            text =
                if (score == null) {
                    stringResource(R.string.exam_result_saved)
                } else {
                    stringResource(R.string.exam_result_saved_score, formatNumber(score, locale))
                },
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

/** Main's `useScale`: the exam's own scale, else IRT or plain points. */
private val ExamView.resultScale: ExamResult.Scale?
    get() =
        when (scoring.scale) {
            ExamViewScoring.Scale.UNKNOWN_DEFAULT_OPEN_API -> null
            ExamViewScoring.Scale.AP -> ExamResult.Scale.AP
            ExamViewScoring.Scale.SAT -> ExamResult.Scale.SAT
            ExamViewScoring.Scale.TOEFL -> ExamResult.Scale.TOEFL
            null -> if (scoring.method == ExamViewScoring.Method.IRT) ExamResult.Scale.IRT else ExamResult.Scale.POINTS
        }

/** Core's `SCALE_RULES` for the exams with their own scale. */
private data class ScaleRule(
    val min: Double,
    val max: Double,
    val step: Double,
)

private val SCALE_RULES =
    mapOf(
        ExamResult.Scale.AP to ScaleRule(min = 1.0, max = 5.0, step = 1.0),
        ExamResult.Scale.SAT to ScaleRule(min = 400.0, max = 1600.0, step = 10.0),
        ExamResult.Scale.TOEFL to ScaleRule(min = 1.0, max = 6.0, step = 0.5),
    )

@Composable
private fun scoreField(scale: ExamResult.Scale): String =
    stringResource(
        when (scale) {
            ExamResult.Scale.AP -> R.string.exam_score_ap
            ExamResult.Scale.SAT -> R.string.exam_score_sat
            ExamResult.Scale.TOEFL -> R.string.exam_score_toefl
            ExamResult.Scale.IRT -> R.string.exam_score_irt
            ExamResult.Scale.UNKNOWN_DEFAULT_OPEN_API, ExamResult.Scale.PERCENT, ExamResult.Scale.POINTS -> R.string.exam_score
        },
    )

/** What the browser's number field refuses on main: no number, or one off the exam's scale. */
@Composable
private fun scoreError(
    text: String,
    score: Double?,
    scale: ExamResult.Scale,
): String? {
    if (text.isBlank()) return null
    val rule = SCALE_RULES[scale]
    val locale = currentLocale()
    return when {
        score == null || score < 0 || score > MAX_SCORE -> {
            stringResource(R.string.exam_score_invalid)
        }

        rule != null && !rule.allows(score) -> {
            stringResource(
                R.string.exam_score_off_scale,
                formatNumber(rule.min, locale),
                formatNumber(rule.max, locale),
                formatNumber(rule.step, locale),
            )
        }

        else -> {
            null
        }
    }
}

/** Core's `isOnExamScale`: in range and a whole number of steps. */
private fun ScaleRule.allows(score: Double): Boolean {
    val steps = score / step
    return score in min..max && steps == floor(steps)
}

private const val MAX_SCORE = 10_000.0
