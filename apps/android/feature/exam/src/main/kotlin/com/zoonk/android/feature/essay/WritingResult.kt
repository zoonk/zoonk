package com.zoonk.android.feature.essay

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.writing.MinimumLegend
import com.zoonk.android.feature.writing.PointsReadout
import com.zoonk.android.feature.writing.RangeMeter
import com.zoonk.android.feature.writing.deductionRange
import com.zoonk.android.feature.writing.formatPoints
import com.zoonk.android.feature.writing.minimumLine
import com.zoonk.android.feature.writing.minimumShare
import com.zoonk.android.feature.writing.pointsRange
import com.zoonk.android.ui.components.AnswerDiffKind
import com.zoonk.android.ui.components.AnswerDiffPart
import com.zoonk.android.ui.components.AnswerDiffText
import com.zoonk.android.ui.components.DisclosureRow
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.MeterPart
import com.zoonk.android.ui.components.MeterParts
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TagBesideOrUnder
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.diffCorrection
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.components.stepHeading
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.scaffold.ResultPages
import com.zoonk.android.ui.scaffold.spreadShows
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.WritingItemOutput
import com.zoonk.api.models.WritingPromptOutput
import com.zoonk.api.models.WritingRangeOutput
import com.zoonk.api.models.WritingResultOutputLevelsCriteriaInner
import com.zoonk.api.models.WritingResultOutputLevelsCriteriaInner.Level
import com.zoonk.api.models.WritingZeroKind

@Composable
internal fun WritingResultView(
    grade: WritingGrade,
    prompt: WritingPromptOutput,
    text: String,
    context: String?,
    question: String?,
    onAnswers: (() -> Unit)?,
    pagePadding: PaddingValues? = null,
    reopened: Boolean = false,
    firstDraft: WritingGrade? = null,
    eyebrow: String? = null,
    note: (@Composable () -> Unit)? = null,
) {
    val step = remember(grade, text) { grade.nextStep(text) }
    val onlyCorrections = step == NextStep.Corrections
    val corrections = remember(grade.errors) { grade.errors.map { diffCorrection(it.quote, it.correction) } }
    val score: @Composable () -> Unit = {
        if (eyebrow != null || note != null) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                eyebrow?.let { SectionHeader(it) }
                note?.invoke()
            }
        }
        val points = grade.points
        if (points != null) {
            PointsHeader(points, grade, prompt, firstDraft)
        } else if (grade.zeroReason != null) {
            Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                ScoreHeading(firstDraft) { PointsReadout(0.0, 0.0, max = null, decimals = 0) }
                ZeroRule(grade.zeroReason, grade.zeroQuote)
            }
        }
        if (!grade.zeroed && !grade.onlyItems) WritingProgress(grade)
    }
    val hasCriteria = !grade.turnedBack && grade.criteria.isNotEmpty()
    val split = pagePadding != null && spreadShows()
    val hasScore = grade.points != null || grade.zeroReason != null
    val hasResult = hasScore || hasCriteria
    val criteria: @Composable () -> Unit = {
        if (hasCriteria) WritingCriteria(grade, step as? NextStep.Criterion)
    }
    val fixes: @Composable () -> Unit = {
        if (corrections.isNotEmpty()) WritingCorrections(grade, corrections, headingFirst = onlyCorrections && !hasScore)
    }
    val first = if (onlyCorrections) fixes else criteria
    val second = if (onlyCorrections) criteria else fixes
    val next: @Composable () -> Unit = {
        Column(verticalArrangement = Arrangement.spacedBy(40.dp)) {
            if (!split) score()
            if (!split || hasResult) WritingNextStep(step, prompt.lines?.toInt(), headingFirst = !hasScore)
            if (!split) first()
            second()
            ClosingRows(grade, prompt, context, question, text, corrections, onAnswers, reopened)
        }
    }
    if (pagePadding == null) {
        next()
    } else {
        ResultPages(
            modifier = Modifier.padding(pagePadding),
            withMoment = false,
            columnModifier = Modifier.taskColumn(),
            done = {
                if (split) {
                    score()
                    first()
                    if (!hasResult) WritingNextStep(step, prompt.lines?.toInt(), headingFirst = true)
                }
            },
            next = { next() },
        )
    }
}

@Composable
private fun ScoreHeading(
    firstDraft: WritingGrade?,
    readout: @Composable () -> Unit,
) {
    val first = firstDraft?.points
    if (first != null || firstDraft?.zeroReason != null) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(32.dp), verticalArrangement = Arrangement.spacedBy(24.dp)) {
            Column(
                Modifier.semantics(mergeDescendants = true) {},
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Eyebrow(stringResource(R.string.essay_first_draft))
                PointsReadout(first?.total?.low ?: 0.0, first?.total?.high ?: 0.0, first?.max, decimals = first?.decimals ?: 0)
            }
            Column(
                Modifier.semantics(mergeDescendants = true) { heading() }.stepHeading(),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Eyebrow(stringResource(R.string.essay_after_feedback))
                readout()
            }
        }
        return
    }

    Column(
        Modifier.semantics(mergeDescendants = true) { heading() }.stepHeading(),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        readout()
        Text(
            stringResource(R.string.essay_estimated_score),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

@Composable
private fun ZeroRule(
    reason: String,
    quote: String?,
) {
    Text(reason, style = MaterialTheme.typography.bodyLarge)
    quote?.let { QuotedLine(it) }
}

/** The total as a range on the question's scale, then what it's made of, so the parts never contradict it. */
@Composable
private fun PointsHeader(
    points: WritingPoints,
    grade: WritingGrade,
    prompt: WritingPromptOutput,
    firstDraft: WritingGrade?,
) {
    val part = prompt.partMinimum
    val partMax = part?.max
    val percent = part?.minimum?.unit?.value == "percent"
    val share = part?.let { minimumShare(percent, it.minimum.value, it.max) }

    val sameScale = partMax == points.max
    val decimals = points.decimals

    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        ScoreHeading(firstDraft) { PointsReadout(points.total.low, points.total.high, points.max, decimals = decimals) }
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            RangeMeter(points.total.low, points.total.high, points.max, minimumShare = share.takeIf { sameScale })
            if (part != null) {
                val label = factsLine(prompt.part, minimumLine(part.minimum.value, percent, partMax))
                if (sameScale) {
                    MinimumLegend(label)
                } else {
                    Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        val zero = grade.zeroReason
        if (zero != null) {
            ZeroRule(zero, grade.zeroQuote)
        } else if (points.deduction.high > 0) {
            Column {
                PartRow(
                    stringResource(R.string.essay_content),
                    value = pointsRange(points.content.low, points.content.high, decimals),
                )
                HorizontalDivider()
                PartRow(
                    stringResource(R.string.essay_language_errors),
                    value = deductionRange(points.deduction.low, points.deduction.high),
                )
            }
        }
    }
}

@Composable
private fun PartRow(
    name: String,
    value: String,
) {
    TagBesideOrUnder(
        modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp).semantics(mergeDescendants = true) {},
        content = { Text(name, style = MaterialTheme.typography.bodyMedium) },
        tag = { Text(value, style = MaterialTheme.zoonkType.data) },
    )
}

/** What a rewrite changed, by criterion: only after a second version, and never a zeroed one's, which no criterion explains. */
@Composable
private fun WritingProgress(grade: WritingGrade) {
    val fixed = grade.progress?.fixed.orEmpty()
    val persists = grade.progress?.persists.orEmpty()
    if (fixed.isEmpty() && persists.isEmpty()) return

    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        if (fixed.isNotEmpty()) {
            val label = stringResource(R.string.essay_improved)
            val line = factsLine(label, fixed.joinToString(", ") { grade.criterionName(it) })
            val success = MaterialTheme.colorScheme.onTertiaryContainer
            Text(
                buildAnnotatedString {
                    append(line)
                    addStyle(SpanStyle(color = success), 0, label.length)
                },
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        if (persists.isNotEmpty()) {
            Text(
                stringResource(R.string.essay_still_to_work_on, persists.joinToString(", ") { grade.criterionName(it) }),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

/**
 * The one thing to work on, the same card for every rubric's result; it's the step's heading when
 * no total leads. Every criterion complete and every line read: no chip says there's a next step.
 */
@Composable
private fun WritingNextStep(
    step: NextStep,
    lines: Int?,
    headingFirst: Boolean,
) {
    val heading = if (headingFirst) Modifier.stepHeading() else Modifier
    val (title, text) =
        when (step) {
            NextStep.Corrections -> {
                return
            }

            NextStep.Done -> {
                stringResource(R.string.essay_nothing_left) to stringResource(R.string.essay_full_marks)
            }

            NextStep.Limit -> {
                if (lines != null) {
                    pluralStringResource(R.plurals.essay_limit_title, lines, lines) to stringResource(R.string.essay_limit_text, lines)
                } else {
                    stringResource(R.string.essay_limit_title_any) to stringResource(R.string.essay_limit_text_any)
                }
            }

            NextStep.Short -> {
                stringResource(R.string.essay_short_title) to stringResource(R.string.essay_short_text)
            }

            is NextStep.Zero -> {
                zeroTitle(step.zeroKind)?.let { it to step.text }
                    ?: (stringResource(R.string.essay_zero_title) to step.text.ifEmpty { stringResource(R.string.essay_zero_text) })
            }

            is NextStep.Criterion -> {
                (step.title ?: stringResource(R.string.essay_what_to_rewrite)) to step.text
            }
        }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (step != NextStep.Done) Eyebrow(stringResource(R.string.essay_next_step))
            StepTitle(title, heading)
        }
        if (step == NextStep.Done) {
            Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
            return
        }
        (step as? NextStep.Criterion)?.quote?.let { QuotedLine(it, highlight = true) }
        if (text.isNotEmpty()) Text(text, style = MaterialTheme.typography.bodyLarge)
        when (step) {
            is NextStep.Criterion -> Example(step.example)
            is NextStep.Zero -> if (zeroTitle(step.zeroKind) != null) Example(step.example)
            else -> Unit
        }
    }
}

private val EXAMPLE_SEPARATOR = Regex("\\s*[,:，、：]\\s*")

@Composable
private fun Example(example: String?) {
    if (example.isNullOrBlank()) return
    val label = stringResource(R.string.essay_for_example, "").split(EXAMPLE_SEPARATOR, limit = 2).first().trim()
    val trimmed = example.trim()
    val parts = trimmed.split(EXAMPLE_SEPARATOR, limit = 2)
    val body = parts.getOrNull(1)?.takeIf { it.isNotBlank() && parts.first().equals(label, ignoreCase = true) } ?: trimmed
    Text(
        stringResource(R.string.essay_for_example, body),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
    )
}

@Composable
private fun zeroTitle(kind: WritingZeroKind?): String? =
    when (kind) {
        WritingZeroKind.UNKNOWN_DEFAULT_OPEN_API -> {
            null
        }

        WritingZeroKind.BLANK -> {
            stringResource(R.string.essay_zero_blank_title)
        }

        WritingZeroKind.OFF_TOPIC -> {
            stringResource(R.string.essay_zero_title)
        }

        WritingZeroKind.WRONG_FORM -> {
            stringResource(R.string.essay_zero_wrong_form_title)
        }

        WritingZeroKind.TOO_FEW_LINES -> {
            stringResource(R.string.essay_zero_too_few_lines_title)
        }

        WritingZeroKind.COPIED_SUPPORT -> {
            stringResource(R.string.essay_zero_copied_support_title)
        }

        WritingZeroKind.IDENTIFICATION -> {
            stringResource(R.string.essay_zero_identification_title)
        }

        null -> {
            null
        }
    }

@Composable
private fun QuotedLine(
    text: String,
    highlight: Boolean = false,
) {
    Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        val rule = if (highlight) MaterialTheme.zoonk.warning else MaterialTheme.colorScheme.outlineVariant
        VerticalDivider(Modifier.fillMaxHeight(), thickness = 2.dp, color = rule)
        Text(
            text,
            fontStyle = FontStyle.Italic,
            style = MaterialTheme.typography.bodyMedium,
            color = if (highlight) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun levelName(level: Level): String {
    return stringResource(
        when (level) {
            Level.UNKNOWN_DEFAULT_OPEN_API -> return ""
            Level.COMPLETE -> R.string.essay_level_complete
            Level.STRONG -> R.string.essay_level_strong
            Level.PARTIAL -> R.string.essay_level_partial
            Level.MISSING -> R.string.essay_level_missing
        },
    )
}

private val Level.cells: Int
    get() =
        when (this) {
            Level.UNKNOWN_DEFAULT_OPEN_API -> 0
            Level.COMPLETE -> 4
            Level.STRONG -> 3
            Level.PARTIAL -> 2
            Level.MISSING -> 0
        }

private data class Score(
    val range: WritingRangeOutput,
    val max: Double,
    val decimals: Int,
)

@Composable
private fun WritingCriteria(
    grade: WritingGrade,
    focus: NextStep.Criterion?,
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionHeader(stringResource(R.string.essay_grading_criteria))
        val scores =
            grade.criteria.map { criterion ->
                grade.points?.let { points ->
                    points.rows.firstOrNull { it.id == criterion.id }?.let {
                        Score(it.range ?: WritingRangeOutput(it.earned, it.earned), it.max, it.decimals?.toInt() ?: points.decimals)
                    }
                }
            }
        val width = scoreWidth(scores)
        val longNames = grade.criteria.any { it.name.length > LONG_NAME }
        grade.criteria.forEachIndexed { index, criterion ->
            if (index > 0) HorizontalDivider()
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (!grade.onlyItems) ScoredName(criterion.name, criterion.level, scores[index], width, longNames)
                val focused = criterion.id == focus?.id
                if (criterion.comment.isNotBlank() && !(focused && criterion.comment == focus.text)) {
                    Text(criterion.comment, style = MaterialTheme.typography.bodyMedium)
                }
                criterion.limit?.let {
                    Text(
                        it,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
                if (!focused && criterion.level != Level.COMPLETE) {
                    criterion.quote?.let { QuotedLine(it) }
                    Example(criterion.example)
                }
            }
            criterion.items?.takeIf { it.isNotEmpty() }?.let { CriterionItems(it) }
        }
    }
}

@Composable
private fun CriterionItems(items: List<WritingItemOutput>) {
    val scores =
        items.map { item ->
            item.points?.takeIf { it.max > 0 }?.let {
                Score(WritingRangeOutput(it.earned, it.earned), it.max, it.decimals.toInt())
            }
        }
    val width = scoreWidth(scores)
    val longNames = items.any { it.met != null && it.description.length > LONG_NAME }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        items.forEachIndexed { index, item ->
            val level = Level.valueOf(item.level.name)
            val complete = level == Level.COMPLETE
            if (item.met == null && item.next == null) {
                MarkedLine(item.description, levelName(level), muted = !complete, score = scores[index]) {
                    StatusMark(if (complete) MarkStatus.Done else MarkStatus.Open)
                }
            } else {
                if (index > 0) HorizontalDivider(Modifier.padding(vertical = 6.dp))
                ScoredName(item.description, level, scores[index], width, longNames)
                item.met?.let {
                    MarkedLine(it, stringResource(R.string.essay_your_answer), muted = false) {
                        if (item.next ==
                            null
                        ) {
                            DoneMark()
                        } else {
                            Box(Modifier.size(12.dp).border(2.dp, MaterialTheme.colorScheme.tertiary, CircleShape))
                        }
                    }
                }
                item.next?.let {
                    MarkedLine(it, stringResource(R.string.essay_for_full_marks), muted = true) {
                        Icon(
                            painterResource(R.drawable.ic_arrow_upward),
                            null,
                            Modifier.size(16.dp),
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun MarkedLine(
    text: String,
    label: String,
    muted: Boolean,
    score: Score? = null,
    mark: @Composable () -> Unit,
) {
    Row(Modifier.semantics(mergeDescendants = true) {}, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Box(
            Modifier
                .size(
                    with(LocalDensity.current) {
                        MaterialTheme.typography.bodyMedium.lineHeight
                            .toDp()
                    },
                ).clearAndSetSemantics { contentDescription = label },
            contentAlignment = Alignment.Center,
        ) { mark() }
        Text(
            text,
            Modifier.weight(1f),
            style = MaterialTheme.typography.bodyMedium,
            color = if (muted) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
        )
        if (score != null) Text(score.label(), style = MaterialTheme.zoonkType.data)
    }
}

@Composable
private fun Score.label() =
    stringResource(R.string.essay_score_of, pointsRange(range.low, range.high, decimals), formatPoints(max, currentLocale()))

@Composable
private fun scoreWidth(scores: List<Score?>): Dp {
    val measure = rememberTextMeasurer()
    val style = MaterialTheme.zoonkType.data
    val labels = scores.filterNotNull().map { it.label() }
    val levels = if (labels.size < scores.size) Level.entries.map { levelName(it) } else emptyList()
    val levelStyle = MaterialTheme.typography.bodySmall
    val width =
        maxOf(
            labels.maxOfOrNull { measure.measure(it, style).size.width } ?: 0,
            levels.maxOfOrNull { measure.measure(it, levelStyle).size.width } ?: 0,
        )
    return with(LocalDensity.current) { width.toDp() }
}

@Composable
private fun ScoredName(
    name: String,
    level: Level,
    score: Score?,
    width: Dp,
    longNames: Boolean,
) {
    BoxWithConstraints(Modifier.fillMaxWidth().semantics(mergeDescendants = true) { heading() }) {
        val stack = (longNames && maxWidth < 600.dp) || maxWidth < width + 212.dp || LocalDensity.current.fontScale > 1.3f
        val value: @Composable () -> Unit = {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                if (score != null) {
                    val ink = MaterialTheme.colorScheme.onSurface
                    val low = if (score.max > 0) (score.range.low / score.max).toFloat().coerceIn(0f, 1f) else 0f
                    val high = if (score.max > 0) (score.range.high / score.max).toFloat().coerceIn(low, 1f) else 0f
                    MeterParts(
                        listOfNotNull(
                            MeterPart(MeterPart.Fill.Solid(ink), low).takeIf { low > 0f },
                            MeterPart(MeterPart.Fill.Solid(ink.copy(alpha = 0.3f)), high - low).takeIf { high > low },
                            MeterPart(MeterPart.Fill.Track, 1f - high).takeIf { high < 1f },
                        ),
                        Modifier.width(64.dp),
                    )
                    Text(
                        score.label(),
                        Modifier.width(width),
                        textAlign = if (stack) TextAlign.Start else TextAlign.End,
                        style = MaterialTheme.zoonkType.data,
                    )
                } else {
                    Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                        repeat(4) { index ->
                            val color =
                                if (index <
                                    level.cells
                                ) {
                                    MaterialTheme.colorScheme.tertiary
                                } else {
                                    MaterialTheme.colorScheme.surfaceContainerHighest
                                }
                            Box(Modifier.size(8.dp).clip(RoundedCornerShape(2.dp)).background(color))
                        }
                    }
                    Text(
                        levelName(level),
                        Modifier.width(width),
                        textAlign = if (stack) TextAlign.Start else TextAlign.End,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
        }
        if (stack) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(name, style = MaterialTheme.typography.titleSmall)
                value()
            }
        } else {
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                Text(name, Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
                value()
            }
        }
    }
}

private const val LONG_NAME = 32

@Composable
private fun WritingCorrections(
    grade: WritingGrade,
    corrections: List<List<AnswerDiffPart>>,
    headingFirst: Boolean,
) {
    Column {
        SectionHeader(
            stringResource(R.string.essay_corrections),
            if (headingFirst) Modifier.stepHeading() else Modifier,
            detail = corrections.size.toString(),
        )
        grade.errors.forEachIndexed { index, error ->
            if (index > 0) HorizontalDivider()
            val description = stringResource(R.string.essay_correction, error.quote, error.correction)
            val row = Modifier.fillMaxWidth().padding(vertical = 12.dp).semantics(mergeDescendants = true) {}
            val words: @Composable (Modifier) -> Unit = { modifier ->
                AnswerDiffText(
                    corrections[index],
                    modifier.clearAndSetSemantics { contentDescription = description },
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
            val kind: @Composable (Modifier) -> Unit = { modifier ->
                if (error.kind.isNotBlank()) {
                    Text(
                        error.kind,
                        modifier,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
            if (LocalDensity.current.fontScale > 1.3f) {
                Column(row, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    words(Modifier)
                    kind(Modifier)
                }
            } else {
                BoxWithConstraints(row) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                        words(Modifier.weight(1f))
                        kind(Modifier.sizeIn(maxWidth = this@BoxWithConstraints.maxWidth * 0.4f))
                    }
                }
            }
        }
    }
}

@Composable
private fun ClosingRows(
    grade: WritingGrade,
    prompt: WritingPromptOutput,
    context: String?,
    question: String?,
    text: String,
    corrections: List<List<AnswerDiffPart>>,
    onAnswers: (() -> Unit)?,
    reopened: Boolean,
) {
    var showQuestion by rememberSaveable { mutableStateOf(false) }
    var showText by rememberSaveable { mutableStateOf(false) }
    val lines = prompt.lines?.toInt()
    val used =
        grade.estimatedLines ?: remember(text, prompt.charactersPerLine) { estimateWritingLines(text, prompt.charactersPerLine.toInt()) }
    val count =
        if (lines == null) {
            pluralStringResource(R.plurals.essay_about_lines, used, used)
        } else {
            pluralStringResource(R.plurals.essay_lines_used, lines, used, lines)
        }
    Column(Modifier.bleed(LIST_ITEM_INSET)) {
        HorizontalDivider(Modifier.padding(horizontal = LIST_ITEM_INSET))
        if (question != null) {
            DisclosureRow(stringResource(R.string.essay_question), showQuestion, { showQuestion = it }, leading = null) {
                Column(verticalArrangement = Arrangement.spacedBy(16.dp)) { WritingQuestionBody(context, question) }
            }
            HorizontalDivider(Modifier.padding(horizontal = LIST_ITEM_INSET))
        }
        DisclosureRow(
            stringResource(R.string.essay_your_text),
            showText,
            { showText = it },
            leading = null,
            meta = { Text(count, style = MaterialTheme.zoonkType.data) },
        ) {
            WritingMarkedText(grade, lines, text, corrections)
        }
        if (onAnswers != null) {
            HorizontalDivider(Modifier.padding(horizontal = LIST_ITEM_INSET))
            ListRow(
                headline = { Text(stringResource(R.string.goalcontent_written_answers)) },
                supporting = if (reopened) null else listRowDescription(stringResource(R.string.essay_answers_hint)),
                onClick = onAnswers,
            )
        }
    }
}

private fun wrongWords(
    quote: String,
    parts: List<AnswerDiffPart>,
): List<IntRange> {
    val words = mutableListOf<IntRange>()
    var from = 0
    for (part in parts) {
        if (part.kind == AnswerDiffKind.Right) continue
        for (word in part.text.split(WHITESPACE).filter(String::isNotEmpty)) {
            val start = quote.indexOf(word, from)
            if (start < 0) return listOf(quote.indices)
            from = start + word.length
            if (part.kind == AnswerDiffKind.Wrong) words += start until from
        }
    }
    return words.ifEmpty { listOf(quote.indices) }
}

private val WHITESPACE = Regex("\\s+")

@Composable
private fun WritingMarkedText(
    grade: WritingGrade,
    lines: Int?,
    text: String,
    corrections: List<List<AnswerDiffPart>>,
) {
    val stepStyle = SpanStyle(textDecoration = TextDecoration.Underline, color = MaterialTheme.zoonk.warningText)
    val ignoredStyle = SpanStyle(textDecoration = TextDecoration.LineThrough, color = MaterialTheme.colorScheme.onSurfaceVariant)
    val limit = grade.ignoredFrom?.coerceIn(0, text.length) ?: text.length
    val errors =
        remember(grade, text) {
            grade.errors
                .flatMapIndexed { index, error ->
                    val start = error.start.toInt()
                    wrongWords(error.quote, corrections[index]).map { start + it.first until start + it.last + 1 }
                }.filter { it.first >= 0 && it.last < text.length && !it.isEmpty() }
        }
    val marked =
        remember(grade, text, stepStyle, ignoredStyle) {
            buildAnnotatedString {
                append(text)
                grade.nextStep?.quote?.takeIf { it.isNotEmpty() }?.let { quote ->
                    val start = text.indexOf(quote)
                    if (start >= 0) addStyle(stepStyle, start, start + quote.length)
                }
                errors.forEach { addStyle(SpanStyle(textDecoration = TextDecoration.Underline), it.first, it.last + 1) }
                if (limit < text.length) addStyle(ignoredStyle, limit, text.length)
            }
        }
    val errorMark = stringResource(R.string.essay_error_mark)
    val spoken =
        remember(text, errors, errorMark, limit) {
            StringBuilder(text.substring(0, limit))
                .apply {
                    errors
                        .map { it.last + 1 }
                        .distinct()
                        .sortedDescending()
                        .filter { it <= limit }
                        .forEach { insert(it, errorMark) }
                }.toString()
        }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (limit > 0) {
            Text(
                marked.subSequence(0, limit),
                Modifier.clearAndSetSemantics { contentDescription = spoken },
                style = MaterialTheme.typography.bodyLarge,
            )
        }
        if (limit < text.length) {
            Text(
                if (lines != null) stringResource(R.string.essay_past_line, lines) else stringResource(R.string.essay_past_limit),
                color = MaterialTheme.zoonk.warningText,
                style = MaterialTheme.zoonkType.data,
            )
            Text(marked.subSequence(limit, text.length), style = MaterialTheme.typography.bodyLarge)
        }
    }
}
