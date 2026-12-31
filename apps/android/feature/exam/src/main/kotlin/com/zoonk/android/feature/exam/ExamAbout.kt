package com.zoonk.android.feature.exam

import android.text.format.DateFormat
import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.goalcontent.linked
import com.zoonk.android.feature.goalcontent.sourceHost
import com.zoonk.android.feature.session.PathStop
import com.zoonk.android.feature.stages.PreparationDetails
import com.zoonk.android.feature.stages.Standing
import com.zoonk.android.feature.stages.formatPlanDate
import com.zoonk.android.feature.stages.leadScore
import com.zoonk.android.feature.stages.scoreText
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LinkText
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.SheetRow
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.format.formatTimeOfDay
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.ExamDay
import com.zoonk.api.models.ExamFormatDay
import com.zoonk.api.models.ExamView
import com.zoonk.api.models.ExamViewScoring
import com.zoonk.api.models.NetCalibration
import com.zoonk.api.models.PathSyllabusSubject
import com.zoonk.api.models.TargetCutoff
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate
import java.time.LocalTime

/** Which of the page's rows have their sheet open, kept above the panes: unfolding moves the rows to another one. */
internal class ExamSheets(
    val format: MutableState<Boolean>,
    val mocks: MutableState<Boolean>,
    val preparation: MutableState<Boolean>,
    val scoring: MutableState<Boolean>,
)

@Composable
internal fun rememberExamSheets(): ExamSheets {
    val format = rememberSaveable { mutableStateOf(false) }
    val mocks = rememberSaveable { mutableStateOf(false) }
    val preparation = rememberSaveable { mutableStateOf(false) }
    val scoring = rememberSaveable { mutableStateOf(false) }
    return remember(format, mocks, preparation, scoring) { ExamSheets(format, mocks, preparation, scoring) }
}

/** Main's `ExamAbout`: how ready the learner is, the exam's days and how it's scored, each a row whose sheet holds the rest. */
@Composable
internal fun ExamAboutRows(
    exam: ExamView,
    preparation: (@Composable () -> Unit)?,
    sheets: ExamSheets,
    mocks: (@Composable () -> Unit)? = null,
) {
    val format = exam.format.takeIf { it.isNotEmpty() && !exam.isLastDays }
    val scoring = exam.scoring.rule != null || exam.cutoff != null || exam.passMarks != null || exam.scoring.noticeScale != null
    val rows =
        buildList<@Composable () -> Unit> {
            preparation?.let(::add)
            mocks?.let(::add)
            format?.let { days -> add { ExamFormatRow(days, exam.days, exam.daysEstimated, sheets.format) } }
            if (scoring) add { ExamScoringRow(exam, sheets.scoring) }
        }
    if (rows.isEmpty()) return

    Column(Modifier.bleed(LIST_ITEM_INSET)) {
        rows.forEachIndexed { index, row ->
            if (index > 0) ListDivider()
            row()
        }
    }
}

/** How ready the learner is, by the number its sheet leads with. */
@Composable
internal fun ExamPreparationRow(
    standing: Standing.Preparation,
    next: PathStop?,
    subjects: List<PathSyllabusSubject>,
    navigator: AppNavigator,
    opened: MutableState<Boolean>,
) {
    val preparation = standing.progress.preparation ?: return
    val lead = leadScore(preparation, subjects)

    fun leave(open: () -> Unit) {
        opened.value = false
        open()
    }
    SheetRow(
        R.drawable.ic_speed,
        stringResource(R.string.plan_your_preparation),
        opened = opened,
        trailing = { Text(lead?.let { scoreText(it) } ?: formatPercent(preparation.value, currentLocale())) },
    ) {
        PreparationDetails(
            standing,
            next,
            onOpenLearn = { leave { navigator.showRoot(AppTab.Learn) } },
            subjects = subjects,
            onOpenSubject = { key -> leave { navigator.open(AppRoute.Subject(key)) } },
        )
    }
}

@Composable
private fun ExamFormatRow(
    format: List<ExamFormatDay>,
    days: List<ExamDay>,
    estimated: Boolean,
    opened: MutableState<Boolean>,
) {
    val title =
        when (format.size) {
            1 -> stringResource(R.string.exam_format_one_day)
            2 -> stringResource(R.string.exam_format_two_days)
            else -> pluralStringResource(R.plurals.exam_format_days, format.size, format.size)
        }
    val questions =
        format
            .flatMap { it.parts }
            .filterNot { it.written }
            .sumOf { it.questions ?: 0L }
            .toInt()

    SheetRow(
        R.drawable.ic_calendar_month,
        title,
        opened = opened,
        trailing = questions.takeIf { it > 0 }?.let { { Text(pluralStringResource(R.plurals.exam_questions, it, it)) } },
    ) {
        Column {
            format.forEachIndexed { index, day ->
                if (index > 0) HorizontalDivider()
                FormatDayRow(day, days, estimated, numbered = format.size > 1)
            }
        }
    }
}

/**
 * Main's day row: its number and date with the time it starts, how long it lasts in words (so the length never
 * reads as the hour it starts) and its questions, then each paper on a line of its own.
 */
@Composable
private fun FormatDayRow(
    day: ExamFormatDay,
    days: List<ExamDay>,
    estimated: Boolean,
    numbered: Boolean,
) {
    val locale = currentLocale()
    val number = stringResource(R.string.exam_format_day, day.day.toInt())
    val dated =
        day.date?.let {
            val text = formatPlanDate(it.toJavaLocalDate(), LocalDate.now(), locale, weekday = !estimated)
            if (estimated) stringResource(R.string.plan_date_estimate, text) else text
        }
    val start =
        days.firstOrNull { it.date == day.date }?.startTime?.let {
            formatTimeOfDay(LocalTime.parse(it), locale, DateFormat.is24HourFormat(LocalContext.current))
        }
    val date =
        when {
            dated != null && start != null -> stringResource(R.string.exam_format_day_time, dated, start)
            dated != null -> dated
            else -> stringResource(R.string.plan_date_to_be_confirmed)
        }
    val title = if (numbered) listOf(number, date).factsLine() else date
    val questions =
        day.parts
            .filterNot { it.written }
            .sumOf { it.questions ?: 0L }
            .toInt()
    val length =
        day.minutes?.takeIf { it > 0 }?.let {
            stringResource(R.string.exam_format_day_length, formatDuration(it * SECONDS_PER_MINUTE, locale))
        }
    val count = questions.takeIf { it > 0 }?.let { pluralStringResource(R.plurals.exam_questions, it, it) }
    val facts = listOfNotNull(length, count)
    val papers = day.parts.map { it.name }.distinct()

    Column(
        Modifier.fillMaxWidth().padding(vertical = 10.dp).semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Text(title, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
        if (facts.isNotEmpty()) {
            Text(facts.factsLine(), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
        }
        papers.forEach { paper ->
            Text(paper, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
private fun ExamScoringRow(
    exam: ExamView,
    opened: MutableState<Boolean>,
) {
    val rule = scoringRule(exam.scoring)
    val scale = exam.scoring.noticeScale
    val passMarks = exam.passMarks
    val cutoff = exam.cutoff
    val locale = currentLocale()

    val rows =
        listOfNotNull<@Composable () -> Unit>(
            rule?.let {
                {
                    ScoringRow(R.drawable.ic_balance, it.first) {
                        Line(it.second)
                        exam.calibration?.let { calibration -> Calibration(calibration) }
                    }
                }
            },
            scale?.let {
                {
                    ScoringRow(
                        R.drawable.ic_speed,
                        it.name?.let { name ->
                            stringResource(R.string.exam_scale_named, name)
                        } ?: stringResource(R.string.exam_scale_own),
                    ) {
                        Line(stringResource(R.string.exam_scale_range, formatNumber(it.min, locale), formatNumber(it.max, locale)))
                        it.passScore?.let { pass -> Line(stringResource(R.string.exam_scale_pass, formatNumber(pass, locale))) }
                    }
                }
            },
            passMarks?.let {
                {
                    ScoringRow(R.drawable.ic_flag, stringResource(R.string.exam_to_pass)) {
                        it.texts.forEach { text -> Line(AnnotatedString(text, SpanStyle(localeList = LocaleList(it.language)))) }
                    }
                }
            },
            cutoff?.let { { CutoffRow(it, exam.targetScore) } },
        )

    SheetRow(R.drawable.ic_balance, stringResource(R.string.exam_scoring_title), opened = opened) {
        Column {
            rows.forEachIndexed { index, row ->
                if (index > 0) HorizontalDivider()
                row()
            }
        }
    }
}

/** The rule's title and what it means for answering, in main's words. */
@Composable
private fun scoringRule(scoring: ExamViewScoring): Pair<String, String>? {
    val locale = currentLocale()
    val penalty = scoring.wrongPenalty
    return when (scoring.rule) {
        ExamViewScoring.Rule.UNKNOWN_DEFAULT_OPEN_API -> {
            null
        }

        ExamViewScoring.Rule.NET -> {
            val title = wrongAnswerCost(penalty)
            // Core's `getBreakEven`: answering pays above this chance of being right.
            title to stringResource(R.string.exam_rule_net, formatPercent(penalty / (1 + penalty), locale))
        }

        ExamViewScoring.Rule.IRT -> {
            stringResource(R.string.exam_rule_irt_title) to stringResource(R.string.exam_rule_irt)
        }

        ExamViewScoring.Rule.RAW -> {
            stringResource(R.string.exam_rule_raw_title) to stringResource(R.string.exam_rule_raw)
        }

        null -> {
            null
        }
    }
}

@Composable
private fun Calibration(calibration: NetCalibration) {
    val sure = calibration.sure
    val unsure = calibration.unsure
    if (sure.answered + unsure.answered == 0L) return

    Text(
        stringResource(
            R.string.exam_calibration,
            pluralStringResource(R.plurals.exam_calibration_right, sure.right.toInt(), sure.right.toInt(), sure.answered.toInt()),
            pluralStringResource(R.plurals.exam_calibration_right, unsure.right.toInt(), unsure.right.toInt(), unsure.answered.toInt()),
        ),
        style = MaterialTheme.typography.bodyMedium,
    )
    when (calibration.advice) {
        NetCalibration.Advice.BLANK_UNSURE -> Line(stringResource(R.string.exam_calibration_blank_unsure))
        NetCalibration.Advice.UNKNOWN_DEFAULT_OPEN_API -> Unit
        NetCalibration.Advice.KEEP_ANSWERING -> Line(stringResource(R.string.exam_calibration_keep_answering))
        null -> Unit
    }
}

@Composable
private fun CutoffRow(
    cutoff: TargetCutoff,
    targetScore: String?,
) {
    val locale = currentLocale()
    val number = { value: Double -> formatNumber(value, locale, maximumFractionDigits = 1) }
    val score = stringResource(R.string.exam_cutoff_score, number(cutoff.score), number(cutoff.maxScore))
    val detail =
        listOf(cutoff.course, cutoff.position, cutoff.institution.takeIf { cutoff.course != null }, cutoff.edition, cutoff.quota)
            .filterNot { it.isNullOrBlank() }
            .factsLine()
    val site = sourceHost(cutoff.source.url)
    val source = stringResource(R.string.exam_cutoff_source, detail, site)

    ScoringRow(R.drawable.ic_target, stringResource(R.string.exam_cutoff_title, score)) {
        LinkText(
            linked(source, site, cutoff.source.url),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
        targetScore?.let { Line(stringResource(R.string.exam_cutoff_goal, it)) }
    }
}

@Composable
private fun ScoringRow(
    @DrawableRes icon: Int,
    title: String,
    content: @Composable () -> Unit,
) {
    ListRow(
        headline = {
            Text(title, style = MaterialTheme.typography.bodyMedium.withTabularFigures(), fontWeight = FontWeight.Medium)
        },
        leading = { MarkIcon(icon) },
        supporting = content,
    )
}

@Composable
private fun Line(text: String) = Line(AnnotatedString(text))

/** A line in another language says so in its span, so TalkBack reads it in that language's voice. */
@Composable
private fun Line(text: AnnotatedString) {
    Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
}

private const val SECONDS_PER_MINUTE = 60L

@Composable
internal fun wrongAnswerCost(penalty: Double): String =
    if (penalty == 1.0) {
        stringResource(R.string.exam_rule_net_cancels)
    } else {
        stringResource(R.string.exam_rule_net_costs, formatPercent(penalty, currentLocale(), maximumFractionDigits = 2))
    }
