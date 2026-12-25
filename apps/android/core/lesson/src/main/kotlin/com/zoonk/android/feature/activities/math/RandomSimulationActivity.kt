package com.zoonk.android.feature.activities.math

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityAnnouncement
import com.zoonk.android.feature.activities.ActivityBadge
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityCanvasHeader
import com.zoonk.android.feature.activities.ActivityCanvasLabel
import com.zoonk.android.feature.activities.ActivityChecked
import com.zoonk.android.feature.activities.ActivityExplain
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityPlot
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityReadout
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.ActivitySlider
import com.zoonk.android.feature.activities.SnapRange
import com.zoonk.android.feature.activities.choiceId
import com.zoonk.android.feature.activities.hashSeed
import com.zoonk.android.feature.activities.measureLine
import com.zoonk.android.feature.activities.rememberWork
import com.zoonk.android.ui.components.LinearScale
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.niceTicks
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatAmount
import com.zoonk.android.ui.format.pluralQuantity
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.ApiJson
import com.zoonk.api.models.PlayableLibraryStepActivityContentRandomSimulation
import com.zoonk.api.models.PlayableLibraryStepActivityContentRandomSimulationFields
import com.zoonk.api.models.PlayableLibraryStepActivityContentRandomSimulationFieldsChance
import com.zoonk.api.models.PlayableLibraryStepActivityContentRandomSimulationFieldsSampling
import kotlin.math.abs
import kotlin.math.roundToInt
import com.zoonk.api.models.ActivityCheck.ActivityCheckChoiceValue as ChoiceCheckValue
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentRandomSimulationValue as RandomSimulationContent
import com.zoonk.api.models.PlayableLibraryStepActivityContentRandomSimulationFields.PlayableLibraryStepActivityContentRandomSimulationFieldsChanceValue as ChanceMode
import com.zoonk.api.models.PlayableLibraryStepActivityContentRandomSimulationFields.PlayableLibraryStepActivityContentRandomSimulationFieldsSamplingValue as SamplingMode
import com.zoonk.api.models.PlayableLibraryStepActivityContentRandomSimulationFieldsChanceModel.PlayableLibraryStepActivityContentRandomSimulationFieldsChanceModelSharedBirthdayValue as SharedBirthdayModel
import com.zoonk.api.models.PlayableLibraryStepActivityContentRandomSimulationFieldsSamplingPopulation.PlayableLibraryStepActivityContentRandomSimulationFieldsSamplingPopulationProportionValue as ProportionPopulation

val randomSimulationRenderer =
    ActivityRenderer(
        badge = {
            if ((it as RandomSimulationContent).value.fields is ChanceMode) {
                ActivityBadge(R.string.activities_math_badge_predict_first, R.drawable.ic_casino)
            } else {
                null
            }
        },
        canvas = { RandomSimulationActivity(it) },
        explain = ActivityExplain({ (it.content as RandomSimulationContent).value.fields is SamplingMode }) { RandomSimulationExplain(it) },
    )

/** Main's simulations: the first run is seeded by the lesson so everyone sees the same one; "Run again" draws anew. */
@Composable
private fun RandomSimulationActivity(props: ActivityProps) {
    val content = (props.content as RandomSimulationContent).value
    val seedText =
        remember(content.fields) {
            seedText(ApiJson.encodeToJsonElement(PlayableLibraryStepActivityContentRandomSimulationFields.serializer(), content.fields))
        }
    when (val fields = content.fields) {
        is ChanceMode -> ChanceSimulation(content, fields.value, seedText, props)
        is SamplingMode -> SamplingSimulation(fields.value, seedText, props)
        else -> return
    }
}

/** Fills a run in over about a second; Compose skips it when animations are off. */
@Composable
private fun revealCount(
    key: Long,
    total: Int,
    instant: Boolean = false,
): Int {
    val shown = remember(key) { Animatable(if (instant) total.toFloat() else 0f) }
    LaunchedEffect(key, total) { shown.animateTo(total.toFloat(), tween(REVEAL_MS, easing = LinearEasing)) }
    return shown.value.roundToInt()
}

@Composable
private fun ChanceSimulation(
    content: PlayableLibraryStepActivityContentRandomSimulation,
    fields: PlayableLibraryStepActivityContentRandomSimulationFieldsChance,
    seedText: String,
    props: ActivityProps,
) {
    val locale = currentLocale()
    var runIndex by rememberWork("runIndex") { mutableIntStateOf(0) }
    val running = props.phase != ActivityPhase.Answering
    val seed = hashSeed(seedText) + runIndex
    val runs = fields.runs.toInt()
    val outcomes = remember(seed) { runSimulation(fields.model, runs, seed) }
    val revealed = revealCount(if (running) seed else -1, if (running) outcomes.size else 0)
    val shown = outcomes.take(revealed)
    val hits = shown.map { isHit(fields.model, it) }
    val share = if (hits.isEmpty()) 0.0 else hits.count { it }.toDouble() / hits.size
    val done = running && shown.size == outcomes.size
    val guess =
        (content.check as? ChoiceCheckValue)
            ?.value
            ?.options
            ?.find { it.id == props.answer.choiceId }
            ?.`value`
    val percent = { value: Double ->
        formatAmount(
            value * PERCENT,
            locale,
            "%",
            maximumFractionDigits =
                if (value * PERCENT <
                    SMALL_PERCENT
                ) {
                    1
                } else {
                    0
                },
        )
    }
    val runsLabel = stringResource(R.string.activities_math_chance_runs, formatAmount(fields.runs.toDouble(), locale), fields.trialLabel)
    val guessLabel = guess?.let { stringResource(R.string.activities_math_chance_your_guess, percent(it)) }
    val isChoice = content.check is ChoiceCheckValue && !props.isExploring
    val description =
        if (running) {
            stringResource(
                R.string.activities_math_chance_description,
                runsLabel,
                fields.hitLabel,
                percent(share),
            )
        } else {
            runsLabel
        }

    ActivityCanvas(description = description) {
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(runsLabel, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
            Row {
                ActivityCanvasLabel(fields.hitLabel, Modifier.weight(1f).alignByBaseline().padding(end = 12.dp))
                // As wide as the widest share, so the run filling it in never rewraps the label beside it.
                Box(Modifier.alignByBaseline().clearAndSetSemantics {}, contentAlignment = Alignment.CenterEnd) {
                    ActivityReadout(percent(1.0), Modifier.reservesRoom())
                    ActivityReadout(if (shown.isEmpty()) "–" else percent(share), color = MaterialTheme.zoonk.vizHighlight)
                }
            }
            if (isChoice) {
                Text(
                    guessLabel ?: stringResource(R.string.activities_math_chance_your_guess, "–"),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
        // The run's chart and result have their room before the check, so the question under the board stays put.
        Box {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Box(if (running) Modifier else Modifier.reservesRoom()) {
                    if (fields.model is SharedBirthdayModel) {
                        RunningShareChart(hits, runs, guess, guessLabel.orEmpty(), isGuessRight = props.isCorrect == true)
                    } else {
                        OutcomeHistogram(outcomes, shown) { isHit(fields.model, it) }
                    }
                }
                RunRow(enabled = done, onRunAgain = { runIndex += 1 }, modifier = if (done) Modifier else Modifier.reservesRoom()) {
                    Text(
                        stringResource(R.string.activities_math_chance_exact, percent(hitProbability(fields.model))),
                        it,
                        style = MaterialTheme.typography.bodyMedium.withTabularFigures(),
                    )
                }
            }
            // What the run found, once it's in; an explored simulation plays its first run as the screen opens.
            ActivityAnnouncement(if (done && (runIndex > 0 || !props.isExploring)) description else "")
            if (!running && props.answer == null) {
                Box(Modifier.matchParentSize(), contentAlignment = Alignment.Center) {
                    Text(
                        stringResource(R.string.activities_math_chance_pick_first),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                        textAlign = TextAlign.Center,
                    )
                }
            }
        }
    }
}

/** Main's `flex-wrap` row: what the runs came to, then "Run again", which moves under it when the text needs the room. */
@Composable
private fun RunRow(
    enabled: Boolean,
    onRunAgain: () -> Unit,
    modifier: Modifier = Modifier,
    text: @Composable (Modifier) -> Unit,
) {
    FlowRow(
        modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalArrangement = Arrangement.spacedBy(8.dp),
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        text(Modifier.padding(end = 12.dp))
        OutlinedButton(onClick = onRunAgain, enabled = enabled) {
            Icon(painterResource(R.drawable.ic_play_arrow), contentDescription = null, modifier = Modifier.size(ButtonDefaults.IconSize))
            Text(stringResource(R.string.activities_math_run_again), Modifier.padding(start = ButtonDefaults.IconSpacing))
        }
    }
}

@Composable
private fun OutcomeHistogram(
    all: List<Int>,
    shown: List<Int>,
    isHit: (Int) -> Boolean,
) {
    val locale = currentLocale()
    val counts = outcomeCounts(all)
    val first = counts.firstOrNull()?.first ?: 0
    val last = counts.lastOrNull()?.first ?: 1
    val binary = last - first == 1
    val bars = outcomeCounts(shown).filter { it.second > 0 }
    val hitTicks = counts.filter { isHit(it.first) }.map { it.first }
    val ticks = if (binary) listOf(first, last) else (listOf(first, last) + hitTicks.takeIf { it.size == 1 }.orEmpty()).distinct()
    val yes = stringResource(R.string.activities_math_chance_yes)
    val no = stringResource(R.string.activities_math_chance_no)
    val highlight = MaterialTheme.zoonk.vizHighlight
    val muted = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = MISS_ALPHA)

    ActivityPlot(
        xDomain = first - HALF..last + HALF,
        yDomain = 0.0..maxOf(counts.maxOfOrNull { it.second } ?: 1, 1).toDouble(),
        yTicks = emptyList(),
        xTicks = ticks.map { it.toDouble() },
        formatY = { "" },
        formatX = { value ->
            when {
                !binary -> formatAmount(value, locale)
                isHit(value.toInt()) -> yes
                else -> no
            }
        },
        area = CHART_AREA,
    ) {
        val width = maxOf(abs(at(1.0, 0.0).x - at(0.0, 0.0).x), 1f) * (1 - BAR_GAP)
        bars.forEach { (outcome, count) -> bar(outcome.toDouble(), count.toDouble(), width, if (isHit(outcome)) highlight else muted) }
    }
}

@Composable
private fun RunningShareChart(
    hits: List<Boolean>,
    runs: Int,
    guess: Double?,
    guessLabel: String,
    isGuessRight: Boolean,
) {
    val locale = currentLocale()
    val accent = MaterialTheme.zoonk.vizAccent
    val tone = if (isGuessRight) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.error
    ActivityPlot(
        xDomain = 0.0..runs.toDouble(),
        yDomain = 0.0..1.0,
        yTicks = listOf(0.0, HALF, 1.0),
        xTicks = listOf(0.0, runs.toDouble()),
        formatY = { formatAmount(it * PERCENT, locale, "%", maximumFractionDigits = 0) },
        formatX = { formatAmount(it, locale) },
        area = CHART_AREA,
    ) {
        guess?.let {
            line(listOf(0.0 to it, runs.toDouble() to it), tone, width = 2.dp, dash = GUESS_DASH)
            label(guessLabel, runs.toDouble(), it, tone, lift = GUESS_LIFT, end = true)
        }
        line(runningShare(hits, LINE_POINTS), accent)
    }
}

@Composable
private fun SamplingSimulation(
    fields: PlayableLibraryStepActivityContentRandomSimulationFieldsSampling,
    seedText: String,
    props: ActivityProps,
) {
    val locale = currentLocale()
    val sizes = fields.sampleSizes.map { it.toInt() }
    var sizeIndex by rememberWork("sizeIndex", valid = { it in sizes.indices }) { mutableIntStateOf(sizes.size - 1) }
    var runIndex by rememberWork("runIndex") { mutableIntStateOf(0) }
    val smallest = sizes.firstOrNull() ?: 1
    val size = sizes.getOrNull(sizeIndex) ?: smallest
    val runs = fields.runs.toInt()
    val population = fields.population
    val domain = samplingDomain(population, smallest)
    val truth = truthOf(population)
    val seedFor = { forSize: Int -> hashSeed("$seedText:$forSize") + runIndex }
    val results = remember(seedFor(size)) { simulateSamples(population, runs, seedFor(size), size) }
    val baseline = remember(seedFor(smallest)) { simulateSamples(population, runs, seedFor(smallest), smallest) }
    val openingSeed = remember { seedFor(size) }
    val revealed = revealCount(seedFor(size), runs, instant = seedFor(size) == openingSeed)
    val shown = results.take(revealed)
    val done = shown.size == results.size
    val (from, to) = middleRange(results)
    val margin = (to - from) / 2
    val digits = valueDigits(margin, population)
    val isShare = population is ProportionPopulation
    val formatResult = { value: Double ->
        if (isShare) {
            formatAmount(value * PERCENT, locale, "%", maximumFractionDigits = digits)
        } else {
            formatAmount(value, locale, fields.unit, maximumFractionDigits = digits)
        }
    }
    val formatSize = { value: Int -> formatAmount(value.toDouble(), locale) }
    val comparison = if (size == smallest) null else histogram(baseline, domain)
    val maxCount = (histogram(results, domain).map { it.count } + comparison.orEmpty().map { it.count } + 1).max()
    val marginShown = marginText(margin, isShare, fields.unit)
    val summary =
        stringResource(
            R.string.activities_math_sampling_summary,
            formatAmount(fields.runs.toDouble(), locale),
            formatSize(size),
            fields.populationLabel,
            formatResult(truth),
            formatResult(from),
            formatResult(to),
        )

    ActivityCanvas(description = summary) {
        ActivityCanvasHeader(
            readout = {
                ActivityReadout(
                    marginShown,
                    Modifier.clearAndSetSemantics {},
                    color = if (done) MaterialTheme.zoonk.vizAccent else MaterialTheme.colorScheme.onSurfaceVariant,
                )
            },
        ) {
            Text(
                stringResource(R.string.activities_math_sampling_within, formatAmount(MIDDLE_PERCENT, locale, "%")),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
            ActivityCanvasLabel(fields.populationLabel)
        }
        SamplingChart(
            bins = histogram(shown, domain),
            comparison = comparison,
            domain = domain,
            maxCount = maxCount,
            range = from to to,
            rangeLabel = stringResource(R.string.activities_math_sampling_range, formatResult(from), formatResult(to)),
            truth = truth,
            truthLabel = stringResource(R.string.activities_math_sampling_truth, formatResult(truth)),
            format = formatResult,
        )
        if (comparison != null) SizeLegend(formatSize(smallest), formatSize(size))
        ActivitySlider(
            label = fields.sizeLabel ?: stringResource(R.string.activities_math_sampling_size),
            range = SnapRange(0.0, (sizes.size - 1).toDouble(), 1.0),
            value = sizeIndex.toDouble(),
            valueLabel = formatSize(size),
            valueText = stringResource(R.string.activities_math_sampling_slider_value, formatSize(size), marginShown),
            onValueChange = { sizeIndex = it.toInt() },
            disabled = props.isLocked,
        ) { SizeStops(sizes.map(formatSize), sizeIndex) }
        RunRow(enabled = done, onRunAgain = { runIndex += 1 }) {
            Text(
                if (done) {
                    stringResource(R.string.activities_math_sampling_done, formatAmount(fields.runs.toDouble(), locale), formatSize(size))
                } else {
                    stringResource(
                        R.string.activities_math_sampling_running,
                        formatAmount(shown.size.toDouble(), locale),
                        formatAmount(fields.runs.toDouble(), locale),
                    )
                },
                it.semantics { if (done) liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium.withTabularFigures(),
            )
        }
    }
}

/** The margin the math expects at each sample size, beside the ones the runs gave. */
@Composable
private fun RandomSimulationExplain(checked: ActivityChecked) {
    val fields = ((checked.content as RandomSimulationContent).value.fields as? SamplingMode)?.value ?: return
    val locale = currentLocale()
    val sizes = fields.sampleSizes.map { it.toInt() }
    val isShare = fields.population is ProportionPopulation
    val formatSize = { size: Int -> formatAmount(size.toDouble(), locale) }
    val smallest = sizes.firstOrNull() ?: 1
    val size = sizes.getOrNull(sizeIndex) ?: smallest
    val runs = fields.runs.toInt()
    val population = fields.population
    val domain = samplingDomain(population, smallest)
    val truth = truthOf(population)
    val seedFor = { forSize: Int -> hashSeed("$seedText:$forSize") + runIndex }
    val results = remember(seedFor(size)) { simulateSamples(population, runs, seedFor(size), size) }
    val baseline = remember(seedFor(smallest)) { simulateSamples(population, runs, seedFor(smallest), smallest) }
    val openingSeed = remember { seedFor(size) }
    val revealed = revealCount(seedFor(size), runs, instant = seedFor(size) == openingSeed)
    val shown = results.take(revealed)
    val done = shown.size == results.size
    val (from, to) = middleRange(results)
    val margin = (to - from) / 2
    val digits = valueDigits(margin, population)
    val isShare = population is ProportionPopulation
    val formatResult = { value: Double ->
        if (isShare) {
            formatAmount(value * PERCENT, locale, "%", maximumFractionDigits = digits)
        } else {
            formatAmount(value, locale, fields.unit, maximumFractionDigits = digits)
        }
    }
    val formatSize = { value: Int -> formatAmount(value.toDouble(), locale) }
    val comparison = if (size == smallest) null else histogram(baseline, domain)
    val maxCount = (histogram(results, domain).map { it.count } + comparison.orEmpty().map { it.count } + 1).max()
    val marginShown = marginText(margin, isShare, fields.unit)
    val summary =
        stringResource(
            R.string.activities_math_sampling_summary,
            formatAmount(fields.runs.toDouble(), locale),
            formatSize(size),
            fields.populationLabel,
            formatResult(truth),
            formatResult(from),
            formatResult(to),
        )

    ActivityCanvas(description = summary) {
        ActivityCanvasHeader(
            readout = {
                ActivityReadout(
                    marginShown,
                    Modifier.clearAndSetSemantics {},
                    color = if (done) MaterialTheme.zoonk.vizAccent else MaterialTheme.colorScheme.onSurfaceVariant,
                )
            },
        ) {
            Text(
                stringResource(R.string.activities_math_sampling_within, formatAmount(MIDDLE_PERCENT, locale, "%")),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
            ActivityCanvasLabel(fields.populationLabel)
        }
        SamplingChart(
            bins = histogram(shown, domain),
            comparison = comparison,
            domain = domain,
            maxCount = maxCount,
            range = from to to,
            rangeLabel = stringResource(R.string.activities_math_sampling_range, formatResult(from), formatResult(to)),
            truth = truth,
            truthLabel = stringResource(R.string.activities_math_sampling_truth, formatResult(truth)),
            format = formatResult,
        )
        if (comparison != null) SizeLegend(formatSize(smallest), formatSize(size))
        ActivitySlider(
            label = fields.sizeLabel ?: stringResource(R.string.activities_math_sampling_size),
            range = SnapRange(0.0, (sizes.size - 1).toDouble(), 1.0),
            value = sizeIndex.toDouble(),
            valueLabel = formatSize(size),
            valueText = stringResource(R.string.activities_math_sampling_slider_value, formatSize(size), marginShown),
            onValueChange = { sizeIndex = it.toInt() },
            disabled = props.isLocked,
        ) { SizeStops(sizes.map(formatSize), sizeIndex) }
        RunRow(enabled = done, onRunAgain = { runIndex += 1 }) {
            Text(
                if (done) {
                    stringResource(R.string.activities_math_sampling_done, formatAmount(fields.runs.toDouble(), locale), formatSize(size))
                } else {
                    stringResource(
                        R.string.activities_math_sampling_running,
                        formatAmount(shown.size.toDouble(), locale),
                        formatAmount(fields.runs.toDouble(), locale),
                    )
                },
                it.semantics { if (done) liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium.withTabularFigures(),
            )
        }
    }
}

/** The margin the math expects at each sample size, beside the ones the runs gave. */
@Composable
private fun RandomSimulationExplain(checked: ActivityChecked) {
    val fields = ((checked.content as RandomSimulationContent).value.fields as? SamplingMode)?.value ?: return
    val locale = currentLocale()
    ExpectedSpread(
        fields,
        fields.sampleSizes.map { it.toInt() },
        isShare = fields.population is ProportionPopulation,
        formatSize = { formatAmount(it.toDouble(), locale) },
    )
}

@Composable
private fun marginText(
    margin: Double,
    isShare: Boolean,
    unit: String?,
): String {
    val locale = currentLocale()
    if (!isShare) return stringResource(R.string.activities_math_sampling_margin, formatAmount(margin, locale, unit))
    val points = (margin * PERCENT * TENTHS).roundToInt() / TENTHS.toDouble()
    val formatted = formatAmount(points, locale)
    val quantity =
        pluralQuantity(points, locale)
            ?: return stringResource(R.string.activities_math_sampling_margin_points_decimal, formatted)
    return pluralStringResource(R.plurals.activities_math_sampling_margin_points, quantity, formatted)
}

@Composable
private fun SamplingChart(
    bins: List<HistogramBin>,
    comparison: List<HistogramBin>?,
    domain: ClosedFloatingPointRange<Double>,
    maxCount: Int,
    range: Pair<Double, Double>,
    rangeLabel: String,
    truth: Double,
    truthLabel: String,
    format: (Double) -> String,
) {
    val density = LocalDensity.current
    val measurer = rememberTextMeasurer()
    val tickStyle = MaterialTheme.typography.labelSmall.withTabularFigures()
    val markStyle = tickStyle.copy(fontWeight = FontWeight.SemiBold)
    val labelHeight = measurer.measure("0", markStyle).size.height
    val gap = with(density) { LABEL_GAP.toPx() }
    val top = labelHeight + gap * 2
    val axis = top + with(density) { SAMPLING_AREA.toPx() }
    val bracket = axis + labelHeight + gap * 2 + with(density) { BRACKET_TICK.toPx() }
    val height = bracket + gap + labelHeight + with(density) { CHART_BOTTOM.toPx() }
    val ink = MaterialTheme.colorScheme.onSurface
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val axisColor = MaterialTheme.zoonk.vizGrid
    val accent = MaterialTheme.zoonk.vizAccent

    BoxWithConstraints(Modifier.fillMaxWidth().height(with(density) { height.toDp() }).clearAndSetSemantics {}) {
        val side = with(density) { CHART_SIDE.toPx() }
        val x = LinearScale(domain, side to constraints.maxWidth - side)
        val y = LinearScale(0.0..maxCount.toDouble(), axis to top)

        Canvas(Modifier.matchParentSize()) {
            val barGap = BAR_SPACE.toPx()
            val drawBars = { list: List<HistogramBin>, color: Color ->
                list.filter { it.count > 0 }.forEach { bin ->
                    val width = maxOf(x.toPixel(bin.to) - x.toPixel(bin.from) - barGap, 1f)
                    val barTop = y.toPixel(bin.count.toDouble())
                    drawRoundRect(
                        color,
                        Offset(x.toPixel(bin.from) + barGap / 2, barTop),
                        Size(width, axis - barTop),
                        CornerRadius(minOf(BAR_RADIUS.toPx(), width / 2)),
                    )
                }
            }
            comparison?.let { drawBars(it, muted.copy(alpha = MISS_ALPHA)) }
            drawBars(bins, accent)

            val truthX = x.toPixel(truth)
            val dash = TRUTH_DASH.toPx()
            drawLine(
                ink,
                Offset(truthX, axis),
                Offset(truthX, top),
                LINE_WIDTH.toPx(),
                pathEffect =
                    PathEffect.dashPathEffect(
                        floatArrayOf(
                            dash,
                            dash * 3 / 4,
                        ),
                    ),
            )
            val truthText = measurer.measureLine(truthLabel, markStyle.copy(color = ink), size.width)
            drawText(
                truthText,
                topLeft =
                    Offset(
                        (truthX - truthText.size.width / 2).coerceIn(0f, size.width - truthText.size.width),
                        top - gap - truthText.size.height,
                    ),
            )

            drawLine(axisColor, Offset(x.range.first, axis), Offset(x.range.second, axis), LINE_WIDTH.toPx())
            val (from, to) = x.toPixel(range.first) to x.toPixel(range.second)
            val middle = (from + to) / 2
            niceTicks(domain, AXIS_TICKS).filter { abs(x.toPixel(it) - middle) >= LABEL_CLEARANCE.toPx() }.forEach { tick ->
                val label = measurer.measureLine(format(tick), tickStyle.copy(color = muted), size.width)
                drawText(label, topLeft = Offset(x.toPixel(tick) - label.size.width / 2, axis + gap))
            }
            val tick = BRACKET_TICK.toPx()
            val bracketPath =
                Path().apply {
                    moveTo(from, bracket - tick)
                    lineTo(from, bracket)
                    lineTo(to, bracket)
                    lineTo(to, bracket - tick)
                }
            drawPath(bracketPath, accent, style = Stroke(LINE_WIDTH.toPx()))
            val rangeText = measurer.measureLine(rangeLabel, markStyle.copy(color = accent), size.width)
            drawText(
                rangeText,
                topLeft =
                    Offset(
                        (middle - rangeText.size.width / 2).coerceIn(0f, size.width - rangeText.size.width),
                        bracket + gap,
                    ),
            )
        }
    }
}

@Composable
private fun SizeLegend(
    smallest: String,
    current: String,
) {
    val style = MaterialTheme.typography.labelSmall.withTabularFigures()
    FlowRow(
        Modifier.clearAndSetSemantics {
        },
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        LegendItem(
            smallest,
            MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = MISS_ALPHA),
            MaterialTheme.colorScheme.onSurfaceVariant,
            style,
        )
        LegendItem(current, MaterialTheme.zoonk.vizAccent, MaterialTheme.colorScheme.onSurface, style.copy(fontWeight = FontWeight.Medium))
    }
}

@Composable
private fun LegendItem(
    label: String,
    swatch: Color,
    color: Color,
    style: TextStyle,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        Surface(Modifier.size(10.dp), shape = RoundedCornerShape(2.dp), color = swatch) {}
        Text(label, color = color, style = style)
    }
}

@Composable
private fun SizeStops(
    labels: List<String>,
    index: Int,
) {
    val style = MaterialTheme.typography.labelSmall.withTabularFigures()
    Layout(
        content = {
            labels.forEachIndexed { position, label ->
                Text(
                    label,
                    color = if (position == index) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                    style = if (position == index) style.copy(fontWeight = FontWeight.Medium) else style,
                    maxLines = 1,
                )
            }
        },
        modifier = Modifier.fillMaxWidth(),
    ) { measurables, constraints ->
        val placeables = measurables.map { it.measure(constraints.copy(minWidth = 0)) }
        val width = constraints.maxWidth
        val last = maxOf(placeables.size - 1, 1)
        layout(width, placeables.maxOfOrNull { it.height } ?: 0) {
            placeables.forEachIndexed { position, placeable ->
                val x =
                    when (position) {
                        0 -> 0
                        placeables.size - 1 -> width - placeable.width
                        else -> width * position / last - placeable.width / 2
                    }
                placeable.placeRelative(x, 0)
            }
        }
    }
}

@Composable
private fun ExpectedSpread(
    fields: PlayableLibraryStepActivityContentRandomSimulationFieldsSampling,
    sizes: List<Int>,
    isShare: Boolean,
    formatSize: (Int) -> String,
) {
    val locale = currentLocale()
    val smallest = sizes.firstOrNull() ?: 1
    val largest = sizes.lastOrNull() ?: smallest
    val error = { size: Int -> standardError(fields.population, size) }
    val style = MaterialTheme.typography.bodyMedium.withTabularFigures()

    Surface(
        shape = RoundedCornerShape(ZoonkRadius.xl),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(stringResource(R.string.activities_math_sampling_math), style = style.copy(fontWeight = FontWeight.Medium))
            sizes.forEach { size ->
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(formatSize(size), Modifier.weight(1f), color = MaterialTheme.colorScheme.onSurfaceVariant, style = style)
                    Text(marginText(error(size) * MIDDLE_95, isShare, fields.unit), style = style.copy(fontWeight = FontWeight.Medium))
                }
            }
            Text(
                stringResource(
                    R.string.activities_math_sampling_shrinks,
                    formatSize(smallest),
                    formatSize(largest),
                    formatAmount(error(largest) / error(smallest) * PERCENT, locale, "%", maximumFractionDigits = 1),
                ),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = style,
            )
        }
    }
}

@Composable
private fun marginText(
    margin: Double,
    isShare: Boolean,
    unit: String?,
): String {
    val locale = currentLocale()
    if (!isShare) return stringResource(R.string.activities_math_sampling_margin, formatAmount(margin, locale, unit))
    val points = (margin * PERCENT * TENTHS).roundToInt() / TENTHS.toDouble()
    val formatted = formatAmount(points, locale)
    val quantity =
        pluralQuantity(points, locale)
            ?: return stringResource(R.string.activities_math_sampling_margin_points_decimal, formatted)
    return pluralStringResource(R.plurals.activities_math_sampling_margin_points, quantity, formatted)
}

@Composable
private fun SamplingChart(
    bins: List<HistogramBin>,
    comparison: List<HistogramBin>?,
    domain: ClosedFloatingPointRange<Double>,
    maxCount: Int,
    range: Pair<Double, Double>,
    rangeLabel: String,
    truth: Double,
    truthLabel: String,
    format: (Double) -> String,
) {
    val density = LocalDensity.current
    val measurer = rememberTextMeasurer()
    val tickStyle = MaterialTheme.typography.labelSmall.withTabularFigures()
    val markStyle = tickStyle.copy(fontWeight = FontWeight.SemiBold)
    val labelHeight = measurer.measure("0", markStyle).size.height
    val gap = with(density) { LABEL_GAP.toPx() }
    val top = labelHeight + gap * 2
    val axis = top + with(density) { SAMPLING_AREA.toPx() }
    val bracket = axis + labelHeight + gap * 2 + with(density) { BRACKET_TICK.toPx() }
    val height = bracket + gap + labelHeight + with(density) { CHART_BOTTOM.toPx() }
    val ink = MaterialTheme.colorScheme.onSurface
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val axisColor = MaterialTheme.zoonk.vizGrid
    val accent = MaterialTheme.zoonk.vizAccent

    BoxWithConstraints(Modifier.fillMaxWidth().height(with(density) { height.toDp() }).clearAndSetSemantics {}) {
        val side = with(density) { CHART_SIDE.toPx() }
        val x = LinearScale(domain, side to constraints.maxWidth - side)
        val y = LinearScale(0.0..maxCount.toDouble(), axis to top)

        Canvas(Modifier.matchParentSize()) {
            val barGap = BAR_SPACE.toPx()
            val drawBars = { list: List<HistogramBin>, color: Color ->
                list.filter { it.count > 0 }.forEach { bin ->
                    val width = maxOf(x.toPixel(bin.to) - x.toPixel(bin.from) - barGap, 1f)
                    val barTop = y.toPixel(bin.count.toDouble())
                    drawRoundRect(
                        color,
                        Offset(x.toPixel(bin.from) + barGap / 2, barTop),
                        Size(width, axis - barTop),
                        CornerRadius(minOf(BAR_RADIUS.toPx(), width / 2)),
                    )
                }
            }
            comparison?.let { drawBars(it, muted.copy(alpha = MISS_ALPHA)) }
            drawBars(bins, accent)

            val truthX = x.toPixel(truth)
            val dash = TRUTH_DASH.toPx()
            drawLine(
                ink,
                Offset(truthX, axis),
                Offset(truthX, top),
                LINE_WIDTH.toPx(),
                pathEffect =
                    PathEffect.dashPathEffect(
                        floatArrayOf(
                            dash,
                            dash * 3 / 4,
                        ),
                    ),
            )
            val truthText = measurer.measureLine(truthLabel, markStyle.copy(color = ink), size.width)
            drawText(
                truthText,
                topLeft =
                    Offset(
                        (truthX - truthText.size.width / 2).coerceIn(0f, size.width - truthText.size.width),
                        top - gap - truthText.size.height,
                    ),
            )

            drawLine(axisColor, Offset(x.range.first, axis), Offset(x.range.second, axis), LINE_WIDTH.toPx())
            val (from, to) = x.toPixel(range.first) to x.toPixel(range.second)
            val middle = (from + to) / 2
            niceTicks(domain, AXIS_TICKS).filter { abs(x.toPixel(it) - middle) >= LABEL_CLEARANCE.toPx() }.forEach { tick ->
                val label = measurer.measureLine(format(tick), tickStyle.copy(color = muted), size.width)
                drawText(label, topLeft = Offset(x.toPixel(tick) - label.size.width / 2, axis + gap))
            }
            val tick = BRACKET_TICK.toPx()
            val bracketPath =
                Path().apply {
                    moveTo(from, bracket - tick)
                    lineTo(from, bracket)
                    lineTo(to, bracket)
                    lineTo(to, bracket - tick)
                }
            drawPath(bracketPath, accent, style = Stroke(LINE_WIDTH.toPx()))
            val rangeText = measurer.measureLine(rangeLabel, markStyle.copy(color = accent), size.width)
            drawText(
                rangeText,
                topLeft =
                    Offset(
                        (middle - rangeText.size.width / 2).coerceIn(0f, size.width - rangeText.size.width),
                        bracket + gap,
                    ),
            )
        }
    }
}

@Composable
private fun SizeLegend(
    smallest: String,
    current: String,
) {
    val style = MaterialTheme.typography.labelSmall.withTabularFigures()
    FlowRow(
        Modifier.clearAndSetSemantics {
        },
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        LegendItem(
            smallest,
            MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = MISS_ALPHA),
            MaterialTheme.colorScheme.onSurfaceVariant,
            style,
        )
        LegendItem(current, MaterialTheme.zoonk.vizAccent, MaterialTheme.colorScheme.onSurface, style.copy(fontWeight = FontWeight.Medium))
    }
}

@Composable
private fun LegendItem(
    label: String,
    swatch: Color,
    color: Color,
    style: TextStyle,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        Surface(Modifier.size(10.dp), shape = RoundedCornerShape(2.dp), color = swatch) {}
        Text(label, color = color, style = style)
    }
}

@Composable
private fun SizeStops(
    labels: List<String>,
    index: Int,
) {
    val style = MaterialTheme.typography.labelSmall.withTabularFigures()
    Layout(
        content = {
            labels.forEachIndexed { position, label ->
                Text(
                    label,
                    color = if (position == index) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                    style = if (position == index) style.copy(fontWeight = FontWeight.Medium) else style,
                    maxLines = 1,
                )
            }
        },
        modifier = Modifier.fillMaxWidth(),
    ) { measurables, constraints ->
        val placeables = measurables.map { it.measure(constraints.copy(minWidth = 0)) }
        val width = constraints.maxWidth
        val last = maxOf(placeables.size - 1, 1)
        layout(width, placeables.maxOfOrNull { it.height } ?: 0) {
            placeables.forEachIndexed { position, placeable ->
                val x =
                    when (position) {
                        0 -> 0
                        placeables.size - 1 -> width - placeable.width
                        else -> width * position / last - placeable.width / 2
                    }
                placeable.placeRelative(x, 0)
            }
        }
    }
}

private const val PERCENT = 100
private const val SMALL_PERCENT = 10
private const val TENTHS = 10
private const val REVEAL_MS = 1200
private const val HALF = 0.5
private const val BAR_GAP = 0.18f
private const val MISS_ALPHA = 0.3f
private const val LINE_POINTS = 120
private const val AXIS_TICKS = 4
private const val MIDDLE_95 = 1.96
private const val MIDDLE_PERCENT = 95.0
private val CHART_AREA = 112.dp
private val GUESS_DASH = 5.dp
private val GUESS_LIFT = 10.dp
private val SAMPLING_AREA = 100.dp
private val LABEL_GAP = 4.dp
private val BRACKET_TICK = 4.dp
private val CHART_BOTTOM = 4.dp
private val CHART_SIDE = 10.dp
private val BAR_SPACE = 1.dp
private val BAR_RADIUS = 2.dp
private val TRUTH_DASH = 4.dp
private val LINE_WIDTH = 1.5.dp
private val LABEL_CLEARANCE = 44.dp
