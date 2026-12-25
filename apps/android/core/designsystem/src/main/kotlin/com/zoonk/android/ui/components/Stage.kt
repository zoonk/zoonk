package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.AlignmentLine
import androidx.compose.ui.layout.HorizontalAlignmentLine
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.Measured
import androidx.compose.ui.layout.VerticalAlignmentLine
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.layoutId
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import androidx.window.core.layout.WindowSizeClass
import com.zoonk.android.ui.scaffold.PageFold
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.isOnBookPage
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.pageFold
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.android.ui.scaffold.windowAdaptiveInfo
import com.zoonk.android.ui.theme.chip
import com.zoonk.android.ui.theme.zoonkType
import kotlin.math.min

enum class StageAlign { Center, Start }

private val LocalStageAlign = compositionLocalOf { StageAlign.Center }
private val LocalStageShort = compositionLocalOf { false }
private val LocalStageWide = compositionLocalOf { false }
private val LocalStageCrowded = compositionLocalOf { false }

/** On an open book the object and the title have a page each, so neither keeps room for the other. */
private val LocalStageOnBook = compositionLocalOf { false }

/** Where [StageUnderTitle] starts, right under the title. */
private val TitleEnd = HorizontalAlignmentLine(::min)

@Composable
@ReadOnlyComposable
fun stageIsShort(): Boolean = LocalStageShort.current

/** Main's `lg` stage: a tablet's window, wide and tall, draws the title, readouts and objects larger. */
@Composable
@ReadOnlyComposable
fun stageIsWide(): Boolean = LocalStageWide.current

/** An object's size on the stage: smaller on a short one, larger on a wide one. */
@Composable
fun stageSize(
    short: Dp,
    phone: Dp,
    wide: Dp,
): Dp =
    when {
        stageIsShort() -> short
        stageIsWide() -> wide
        else -> phone
    }

/**
 * A stage readout's figure, as main's `--readout-size`: smaller where three readouts share a phone's row, larger on a wide
 * stage.
 */
@Composable
fun stageFigure(): TextStyle {
    val figure = MaterialTheme.typography.displaySmall
    return when {
        stageIsWide() -> figure.copy(fontSize = 56.sp, lineHeight = 60.sp)
        LocalStageCrowded.current -> figure.copy(fontSize = 36.sp, lineHeight = 40.sp)
        else -> figure.copy(fontSize = 44.sp, lineHeight = 48.sp)
    }
}

@Composable
fun Stage(
    modifier: Modifier = Modifier,
    align: StageAlign = StageAlign.Center,
    content: @Composable ColumnScope.() -> Unit,
) {
    val window = windowAdaptiveInfo().windowSizeClass
    val tablet =
        window.isWidthAtLeastBreakpoint(WindowSizeClass.WIDTH_DP_MEDIUM_LOWER_BOUND) &&
            window.isHeightAtLeastBreakpoint(WindowSizeClass.HEIGHT_DP_MEDIUM_LOWER_BOUND) &&
            !isOnBookPage()
    var span by remember { mutableStateOf<PageSpan?>(null) }
    val center = align == StageAlign.Center
    val stage = modifier.fillMaxSize().onPageSpan { span = it }
    BoxWithConstraints(if (center) stage.layoutStage() else stage) {
        val short = maxHeight < SHORT_STAGE
        val room = maxHeight
        val fold = pageFold(maxWidth, span)
        CompositionLocalProvider(
            LocalStageAlign provides align,
            LocalStageShort provides short,
            LocalStageWide provides (tablet && !short),
        ) {
            if (fold != null) {
                CompositionLocalProvider(LocalStageOnBook provides center) { BookStage(fold, room, center, content) }
                return@CompositionLocalProvider
            }
            val margin = if (center) 24.dp else pageMargin()
            val bottom = if (short) 16.dp else 64.dp
            Column(
                Modifier
                    .fillMaxSize()
                    .layoutPageMargin(margin)
                    .verticalScroll(rememberBarScrollState())
                    .heightIn(min = room)
                    .padding(horizontal = margin)
                    .padding(
                        top =
                            if (center) {
                                0.dp
                            } else if (short) {
                                8.dp
                            } else {
                                (room * START_SHARE).coerceIn(32.dp, 144.dp)
                            },
                    ).padding(bottom = bottom),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = if (center) Arrangement.Center else Arrangement.Top,
            ) {
                // The room under the title is kept on every screen, so a screen with more under it doesn't lift the title.
                val foot = if (center && !short) STAGE_FOOT else 0.dp
                Column(
                    Modifier.widthIn(max = STAGE_WIDTH).fillMaxWidth().holdsTitle(room - bottom, foot),
                    horizontalAlignment = if (center) Alignment.CenterHorizontally else Alignment.Start,
                ) {
                    content()
                    Spacer(Modifier.height(foot))
                }
            }
        }
    }
}

/** The stage's pieces, from their start edge, in a page that scrolls itself: a finished goal's Today. */
@Composable
fun PageStage(
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    CompositionLocalProvider(LocalStageAlign provides StageAlign.Start) { Column(modifier, content = content) }
}

/**
 * The stage on an open book, as the shared foldables rule lays a story out: its [StageObject] centered on the page
 * before the fold, and its title, lines and readouts on the page after it, as wide as on a phone.
 */
@Composable
private fun BookStage(
    fold: PageFold,
    room: Dp,
    center: Boolean,
    content: @Composable ColumnScope.() -> Unit,
) {
    Layout(
        content = { BookPageScope.content() },
        modifier =
            Modifier
                .fillMaxSize()
                .layoutPageMargin(BOOK_MARGIN)
                .verticalScroll(rememberBarScrollState())
                .heightIn(min = room),
    ) { measurables, constraints ->
        val margin = BOOK_MARGIN.roundToPx()
        val before = fold.start.roundToPx()
        val after = fold.end.roundToPx()
        val pageWidth = { page: Int -> (page - margin * 2).coerceIn(0, STAGE_WIDTH.roundToPx()) }
        val shown = measurables.indexOfFirst { it.layoutId == STAGE_OBJECT }
        val thing = measurables.getOrNull(shown)?.measure(Constraints(maxWidth = pageWidth(before)))
        val words =
            measurables.filterIndexed { index, _ -> index != shown }.map {
                it.measure(
                    Constraints(
                        maxWidth =
                            pageWidth(constraints.maxWidth - after),
                    ),
                )
            }
        // A title over what changes ([StageUnderTitle]) is level with the object, and the rest runs on under it.
        val titled = words.takeWhile { it[TitleEnd] == AlignmentLine.Unspecified }.sumOf { it.height }
        val top =
            if (center) {
                ((constraints.minHeight - titled) / 2).coerceAtLeast(0)
            } else {
                (room * START_SHARE).coerceIn(32.dp, 144.dp).roundToPx()
            }
        val height = maxOf(constraints.minHeight, thing?.height ?: 0, top + words.sumOf { it.height })
        layout(constraints.maxWidth, height) {
            thing?.placeRelative((before - thing.width) / 2, ((constraints.minHeight - thing.height) / 2).coerceAtLeast(0))
            var y = top
            words.forEach {
                it.placeRelative(after + margin, y)
                y += it.height
            }
        }
    }
}

/** A book's stage places its pieces itself, so a piece's own column alignment and weight don't apply there. */
private object BookPageScope : ColumnScope {
    override fun Modifier.weight(
        weight: Float,
        fill: Boolean,
    ): Modifier = this

    override fun Modifier.align(alignment: Alignment.Horizontal): Modifier = this

    override fun Modifier.alignBy(alignmentLine: VerticalAlignmentLine): Modifier = this

    override fun Modifier.alignBy(alignmentLineBlock: (Measured) -> Int): Modifier = this
}

@Composable
fun StageObject(
    burst: Boolean = false,
    content: @Composable () -> Unit,
) {
    val start = LocalStageAlign.current == StageAlign.Start
    val short = stageIsShort()
    val onBook = LocalStageOnBook.current
    val height: Dp? =
        when {
            short || onBook -> null
            start -> if (stageIsWide()) 192.dp else 160.dp
            else -> if (stageIsWide()) 320.dp else 256.dp
        }
    Box(
        Modifier
            .layoutId(STAGE_OBJECT)
            .fillMaxWidth()
            .then(if (height != null) Modifier.heightIn(min = height) else Modifier.padding(top = if (onBook) 0.dp else 8.dp))
            .padding(bottom = if (start || short || onBook) 0.dp else 8.dp)
            .then(if (burst) Modifier.stageBurst() else Modifier),
        contentAlignment = if (start) Alignment.Center else Alignment.BottomCenter,
    ) { content() }
}

@Composable
fun StageTitle(
    text: String,
    modifier: Modifier = Modifier,
    readOnShow: Boolean = true,
    underTitle: Boolean = false,
) {
    val center = LocalStageAlign.current == StageAlign.Center
    val wide = stageIsWide()
    WholeWordsText(
        text,
        modifier =
            (if (readOnShow) modifier.focusReadingTitle() else modifier)
                .padding(
                    top =
                        when {
                            LocalStageOnBook.current -> 0.dp
                            stageIsShort() || !center -> 12.dp
                            wide -> 40.dp
                            else -> 24.dp
                        },
                ).fillMaxWidth()
                .semantics {
                    heading()
                    liveRegion = LiveRegionMode.Polite
                },
        // Under a page's own title (a finished goal's Today) it's a block's title, a size under the page's, as main's is.
        style =
            when {
                underTitle -> MaterialTheme.typography.titleLarge
                wide -> MaterialTheme.typography.headlineMedium.copy(fontSize = 48.sp, lineHeight = 52.8.sp, letterSpacing = (-0.03).em)
                else -> MaterialTheme.typography.headlineMedium
            },
        textAlign = if (center) TextAlign.Center else TextAlign.Start,
    )
}

@Composable
fun StageKicker(
    chip: String?,
    detail: String?,
) {
    Row(
        Modifier.padding(top = 12.dp).fillMaxWidth().heightIn(min = 24.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        chip?.let { StageChip(it) }
        Spacer(Modifier.weight(1f))
        detail?.let {
            Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.data)
        }
    }
}

@Composable
fun StageChip(text: String) {
    Surface(
        shape = MaterialTheme.shapes.chip,
        color = MaterialTheme.colorScheme.surface,
        border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Text(
            text,
            Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.labelMedium,
        )
    }
}

@Composable
fun StageLabel(
    modifier: Modifier = Modifier,
    content: @Composable RowScope.() -> Unit,
) {
    val center = LocalStageAlign.current == StageAlign.Center
    Row(
        modifier.padding(top = 12.dp).fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(6.dp, if (center) Alignment.CenterHorizontally else Alignment.Start),
        verticalAlignment = Alignment.CenterVertically,
        content = content,
    )
}

@Composable
fun StageText(
    text: String,
    modifier: Modifier = Modifier,
) {
    val center = LocalStageAlign.current == StageAlign.Center
    ReadingText(
        text,
        modifier.padding(top = 12.dp).fillMaxWidth(),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyLarge.copy(textAlign = if (center) TextAlign.Center else TextAlign.Start),
    )
}

/** Main's `UnderTitle`: what's under a title that changes while it shows, which leaves the title where it is ([holdsTitle]). */
@Composable
fun StageUnderTitle(content: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier.fillMaxWidth().layout { measurable, constraints ->
            val words = measurable.measure(constraints)
            layout(words.width, words.height, mapOf(TitleEnd to 0)) { words.placeRelative(0, 0) }
        },
        horizontalAlignment = if (LocalStageAlign.current == StageAlign.Center) Alignment.CenterHorizontally else Alignment.Start,
        content = content,
    )
}

/**
 * Centers a stage in [room] as if only its [foot] were under the title, whatever [StageUnderTitle] holds: that runs on down
 * the screen and scrolls, so the title never moves.
 */
private fun Modifier.holdsTitle(
    room: Dp,
    foot: Dp,
): Modifier =
    layout { measurable, constraints ->
        val stage = measurable.measure(constraints)
        val titleEnd = stage[TitleEnd]
        val end = stage.height - foot.roundToPx()
        // A short stage keeps no room under the title, so what's there counts as it is.
        val holds = titleEnd != AlignmentLine.Unspecified && foot > 0.dp
        val resting = if (holds) titleEnd + foot.roundToPx() else stage.height
        val top = ((room.roundToPx() - resting) / 2).coerceAtLeast(0)
        val fits = end <= resting || top + end <= room.roundToPx()
        layout(stage.width, if (fits) resting else top + end) { stage.placeRelative(0, if (fits) 0 else top) }
    }

/** A story screen's row of [readouts]: three on a phone share it at a smaller figure, as main's do. */
@Composable
fun StageReadouts(
    readouts: Int,
    content: @Composable () -> Unit,
) {
    val center = LocalStageAlign.current == StageAlign.Center
    val wide = stageIsWide()
    val crowded = !wide && readouts > 2
    CompositionLocalProvider(LocalStageCrowded provides crowded) {
        FlowRow(
            Modifier.padding(top = if (stageIsShort()) 16.dp else 32.dp).fillMaxWidth(),
            horizontalArrangement =
                Arrangement.spacedBy(
                    when {
                        wide -> 56.dp
                        crowded -> 24.dp
                        else -> 40.dp
                    },
                    if (center) Alignment.CenterHorizontally else Alignment.Start,
                ),
            verticalArrangement = Arrangement.spacedBy(16.dp),
            itemVerticalAlignment = Alignment.Top,
        ) { content() }
    }
}

/**
 * A figure over the words that say what it counts. Each primary figure stands in a line as tall as a number drawn in [stageFigure],
 * so a row of marks or a badge beside a number keeps its words level with the number's.
 */
@Composable
fun StageReadout(
    label: String,
    compact: Boolean = false,
    content: @Composable () -> Unit,
) {
    val wide = stageIsWide()
    Column(
        Modifier.semantics(mergeDescendants = true) {},
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(if (compact) 4.dp else 6.dp),
    ) {
        if (compact) {
            content()
        } else {
            Box(Modifier.heightIn(min = maxOf(if (wide) 56.dp else 44.dp, figureLine())), contentAlignment = Alignment.Center) { content() }
        }
        Text(
            label,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = if (wide) MaterialTheme.typography.bodyMedium else MaterialTheme.typography.bodySmall,
            textAlign = TextAlign.Center,
        )
    }
}

@Composable
private fun figureLine(): Dp {
    val style = stageFigure()
    val measurer = rememberTextMeasurer(cacheSize = 1)
    val density = LocalDensity.current
    return remember(style, density) {
        with(density) {
            measurer
                .measure("0", style)
                .size.height
                .toDp()
        }
    }
}

private val SHORT_STAGE = 560.dp
private val STAGE_FOOT = 100.dp
private val STAGE_WIDTH = 480.dp
private val BOOK_MARGIN = 24.dp
private const val STAGE_OBJECT = "stage-object"
private const val START_SHARE = 0.14f
