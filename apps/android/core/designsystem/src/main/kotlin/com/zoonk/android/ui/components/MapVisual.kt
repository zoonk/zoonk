package com.zoonk.android.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.collapse
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.expand
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.toSize
import com.zoonk.android.R
import com.zoonk.android.feature.maps.BaseMap
import com.zoonk.android.feature.maps.LocalBaseMaps
import com.zoonk.android.feature.maps.MAP_MAX_ASPECT
import com.zoonk.android.feature.maps.MapBox
import com.zoonk.android.feature.maps.MapFit
import com.zoonk.android.feature.maps.drawBaseMap
import com.zoonk.android.feature.maps.fitViewport
import com.zoonk.android.feature.maps.regionAtTap
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatAmount
import com.zoonk.android.ui.theme.LocalMoreContrast
import com.zoonk.android.ui.theme.isLargeText
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import java.text.Collator
import java.util.Locale

/** What the learner picked on a map: one region, or one class in the legend. */
internal sealed interface MapPick {
    data class Region(
        val id: String,
    ) : MapPick

    data class Class(
        val index: Int,
    ) : MapPick

    companion object {
        val Saver: Saver<MapPick?, String> =
            Saver(
                save = { pick ->
                    when (pick) {
                        is Region -> "r${pick.id}"
                        is Class -> "c${pick.index}"
                        null -> ""
                    }
                },
                restore = { saved ->
                    when (saved.firstOrNull()) {
                        'r' -> Region(saved.drop(1))
                        'c' -> saved.drop(1).toIntOrNull()?.let(::Class)
                        else -> null
                    }
                },
            )
    }
}

/** A listed region with the class it falls in. */
internal class MapEntry(
    val region: LessonVisual.Map.Region,
    val classIndex: Int,
)

internal fun LessonVisual.Map.entries(): Map<String, MapEntry> =
    classes
        .flatMapIndexed { index, mapClass -> mapClass.regions.map { it.id to MapEntry(it, index) } }
        .toMap()

/** Main's `mapCrop`: the listed regions with a margin, no closer than the drawing's detail allows. */
internal fun mapCrop(
    map: BaseMap,
    visual: LessonVisual.Map,
): MapBox {
    val listed =
        visual.classes
            .flatMap { it.regions }
            .map { it.id }
            .toSet()
    return fitViewport(
        map.drawing.width,
        map.drawing.height,
        map.drawing.maxZoom,
        map.regions.filter { it.id in listed }.flatMap { it.box.corners },
        maxAspect = MAP_MAX_ASPECT,
        minAspect = 0.0,
        spread = REGION_MARGIN,
    )
}

/** Each class's color, lowest range first: lightness steps for ranges, spread so neighbors stay apart; series colors for categories. */
@Composable
internal fun mapClassTones(visual: LessonVisual.Map): List<Color> =
    mapClassTones(visual.classes.size, visual.scale == LessonVisual.Map.Scale.Categories)

@Composable
fun mapClassTones(
    count: Int,
    categories: Boolean,
): List<Color> {
    val viz = MaterialTheme.zoonk
    if (categories) {
        val series = listOf(viz.vizAccent, viz.vizSecondary, viz.vizHighlight, viz.vizSeries4, viz.vizSeries5, viz.vizSeries6)
        return List(count) { series[it % series.size] }
    }
    val steps = listOf(viz.vizStep1, viz.vizStep2, viz.vizStep3, viz.vizStep4, viz.vizStep5)
    val picked = RANGE_STEPS[count] ?: steps.indices.toList()
    return List(count) { steps[picked.getOrElse(it) { steps.lastIndex }] }
}

/**
 * A thematic map: each listed region filled by the range or category it falls in, cropped to them,
 * with a legend that is also the control. In a question ([compact]) a map about as tall as it is
 * wide keeps its legend beside it, so the question stays in view. A drawing that couldn't load
 * shows every class with its regions instead, and the next screen to show it asks again.
 */
@Composable
internal fun MapVisual(
    visual: LessonVisual.Map,
    compact: Boolean,
    modifier: Modifier,
) {
    val maps = LocalBaseMaps.current
    val map = remember(maps, visual.baseMapId) { maps?.drawn(visual.baseMapId) }

    if (map == null) {
        if (maps != null) LaunchedEffect(visual.baseMapId) { maps.prepare(listOf(visual.baseMapId)) }
        ChartCard(visual.title, modifier) {
            MapAsList(visual)
            MapDataNote(visual)
        }
        return
    }

    var pick by rememberSaveable(visual, stateSaver = MapPick.Saver) { mutableStateOf(null) }
    var enlarged by rememberSaveable(visual) { mutableStateOf(false) }
    val figure = remember(map, visual) { MapFigure(map, visual, mapCrop(map, visual)) }

    MapFigureCard(figure, compact, pick, { pick = it }, onEnlarge = { enlarged = true }, modifier)
    if (enlarged) MapEnlarged(figure, pick, { pick = it }, onDismiss = { enlarged = false })
}

@Composable
internal fun MapFigureCard(
    figure: MapFigure,
    compact: Boolean,
    pick: MapPick?,
    onPick: (MapPick?) -> Unit,
    onEnlarge: () -> Unit,
    modifier: Modifier = Modifier,
) {
    ChartCard(figure.visual.title, modifier, action = { EnlargeButton(onEnlarge) }) {
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val aspect = figure.crop.height / figure.crop.width
            val large = isLargeText()
            val beside = compact && !large && aspect >= BESIDE_MIN_ASPECT && maxWidth >= BESIDE_MIN_WIDTH
            val columns = if (large || maxWidth < TWO_COLUMNS_FROM) 1 else 2
            val legendRoom = maxWidth * BESIDE_LEGEND_SHARE

            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (beside) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                        MapDrawing(figure, pick, onPick, Modifier.weight(1f))
                        // The legend takes the room its labels need, up to half the card, and the map the rest.
                        MapLegend(
                            figure,
                            pick,
                            onPick,
                            columns = 1,
                            Modifier.widthIn(max = legendRoom).width(IntrinsicSize.Max),
                            describeRegions = true,
                        )
                    }
                } else {
                    MapDrawing(figure, pick, onPick, Modifier.fillMaxWidth())
                    MapLegend(figure, pick, onPick, columns, describeRegions = true)
                }
                if (pick is MapPick.Region) MapReadout(figure, pick, columns)
            }
        }
        MapDataNote(figure.visual)
    }
}

@Composable
private fun MapDataNote(visual: LessonVisual.Map) {
    val hasValues = visual.classes.any { mapClass -> mapClass.regions.any { it.value != null } }
    if (visual.source != null || visual.fileId != null || hasValues) {
        DataNote(
            visual.source,
            url = visual.sourceUrl,
            fileId = visual.fileId,
            fileName = visual.fileName,
        )
    }
}

/** A map visual laid on its drawing: what every part of the figure reads. */
internal class MapFigure(
    val map: BaseMap,
    val visual: LessonVisual.Map,
    val crop: MapBox,
) {
    val entries = visual.entries()
    val listed = entries.keys
}

@Composable
private fun EnlargeButton(onClick: () -> Unit) {
    IconButton(onClick = onClick) {
        Icon(
            painterResource(R.drawable.ic_open_in_full),
            contentDescription = stringResource(R.string.visual_map_enlarge),
            modifier = Modifier.size(20.dp),
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

/** The map at its crop's shape; a tap picks a region, or clears the one picked. The page's scroll always wins. */
@Composable
private fun MapDrawing(
    figure: MapFigure,
    pick: MapPick?,
    onPick: (MapPick?) -> Unit,
    modifier: Modifier,
) {
    val density = LocalDensity.current
    val colors = mapShapeColors(figure.visual)
    Canvas(
        modifier
            .aspectRatio((figure.crop.width / figure.crop.height).toFloat())
            .clearAndSetSemantics {}
            .pointerInput(figure, pick) {
                detectTapGestures { tap ->
                    val fit = MapFit(figure.crop, size.toSize())
                    onPick(tapped(figure.map.regionAtTap(fit, tap, figure.listed, density), pick))
                }
            },
    ) { drawMapShapes(figure, pick, MapFit(figure.crop, size), colors) }
}

internal fun tapped(
    id: String?,
    pick: MapPick?,
): MapPick? = id?.takeUnless { pick == MapPick.Region(it) }?.let(MapPick::Region)

/** Colors captured in composition for drawing the shapes. */
internal class MapShapeColors(
    val tones: List<Color>,
    val muted: Color,
    val border: Color,
    val outline: Color,
)

@Composable
internal fun mapShapeColors(visual: LessonVisual.Map) =
    MapShapeColors(
        tones = mapClassTones(visual),
        muted = MaterialTheme.colorScheme.surfaceVariant,
        // Borders are thin gaps in the card's color, or lines in the text's with more contrast.
        border = if (LocalMoreContrast.current) MaterialTheme.colorScheme.onSurface else cardColor,
        outline = MaterialTheme.colorScheme.onSurface,
    )

/**
 * Main's `MapVisualShapes`: a listed region in its class's tone (muted while another class is picked
 * in the legend), every other region muted, and the picked region outlined in the text's color.
 */
internal fun DrawScope.drawMapShapes(
    figure: MapFigure,
    pick: MapPick?,
    fit: MapFit,
    colors: MapShapeColors,
) {
    val selected = (pick as? MapPick.Region)?.let { picked -> figure.map.regions.find { it.id == picked.id } }
    drawBaseMap(
        figure.map,
        fit,
        fill = { region ->
            val entry = figure.entries[region.id]
            when {
                entry == null -> colors.muted
                pick is MapPick.Class && pick.index != entry.classIndex -> colors.muted
                else -> colors.tones.getOrElse(entry.classIndex) { colors.muted }
            }
        },
        borderColor = colors.border,
        over = { zoom ->
            selected?.let { drawPath(it.path, colors.outline, style = Stroke(SELECTED_OUTLINE.toPx() / zoom, join = StrokeJoin.Round)) }
        },
    )
}

/**
 * The legend, lowest range first, each entry also the control: it shows that class alone on the map
 * with its regions spoken inline and drawn in the enlarged view; pressing again shows every class.
 */
@Composable
internal fun MapLegend(
    figure: MapFigure,
    pick: MapPick?,
    onPick: (MapPick?) -> Unit,
    columns: Int,
    modifier: Modifier = Modifier,
    describeRegions: Boolean = false,
) {
    val tones = mapClassTones(figure.visual)
    val picked = (pick as? MapPick.Class)?.index
    val open = stringResource(R.string.disclosure_expanded)
    val closed = stringResource(R.string.disclosure_collapsed)

    Column(modifier, verticalArrangement = Arrangement.spacedBy(2.dp)) {
        figure.visual.classes.withIndex().chunked(columns).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { (index, mapClass) ->
                    val isPicked = picked == index
                    val isDimmed = picked != null && !isPicked
                    val regions =
                        if (describeRegions && isPicked) {
                            sortedEntries(figure.entries.values.filter { it.classIndex == index }, currentLocale())
                                .map {
                                    if (it.region.value == null) it.region.name else "${it.region.name}, ${regionValue(figure.visual, it)}"
                                }.joinToString("; ")
                        } else {
                            null
                        }
                    val toggle = { onPick(if (isPicked) null else MapPick.Class(index)) }
                    Row(
                        Modifier
                            .weight(1f)
                            .heightIn(min = 48.dp)
                            .clip(LEGEND_SHAPE)
                            .then(
                                if (isPicked) {
                                    Modifier
                                        .background(MaterialTheme.colorScheme.surfaceVariant, LEGEND_SHAPE)
                                        .border(1.dp, MaterialTheme.colorScheme.outlineVariant, LEGEND_SHAPE)
                                } else {
                                    Modifier
                                },
                            ).toggleable(isPicked, role = Role.Button) { toggle() }
                            .semantics {
                                if (regions != null) contentDescription = "${mapClass.label}. $regions"
                                stateDescription = if (isPicked) open else closed
                                val act = {
                                    toggle()
                                    true
                                }
                                if (isPicked) collapse(action = act) else expand(action = act)
                            }.padding(horizontal = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Swatch(tones[index], Modifier.alpha(if (isDimmed) DIMMED_SWATCH else 1f))
                        Text(
                            mapClass.label,
                            color = if (isDimmed) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = if (isPicked) FontWeight.Medium else null,
                        )
                    }
                }
                repeat(columns - row.size) { Box(Modifier.weight(1f)) }
            }
        }
    }
}

/** Under the legend: the tapped region's value, or the regions of the class picked in the legend. */
@Composable
internal fun MapReadout(
    figure: MapFigure,
    pick: MapPick?,
    columns: Int,
) {
    val region = (pick as? MapPick.Region)?.let { figure.entries[it.id] }
    val picked = (pick as? MapPick.Class)?.index?.takeIf { it in figure.visual.classes.indices }

    Box(Modifier.semantics { liveRegion = LiveRegionMode.Polite }) {
        when {
            region != null -> {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    HorizontalDivider()
                    Row(
                        Modifier.semantics(mergeDescendants = true) {},
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Swatch(mapClassTones(figure.visual)[region.classIndex])
                        Text(region.region.name, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                        Text(regionValue(figure.visual, region), style = MaterialTheme.typography.bodyMedium.withTabularFigures())
                    }
                }
            }

            picked != null -> {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    HorizontalDivider()
                    MapClassRegions(figure.visual, figure.entries.values.filter { it.classIndex == picked }, columns)
                }
            }
        }
    }
}

/** A region's value with its unit, or, on a map without numbers, its class's label. */
@Composable
private fun regionValue(
    visual: LessonVisual.Map,
    entry: MapEntry,
): String {
    val value = entry.region.value ?: return visual.classes[entry.classIndex].label
    return formatAmount(value, currentLocale(), visual.unit, maximumFractionDigits = writtenFractionDigits(value))
}

/** The decimals a value was written with, up to three, so a value just past a range's limit never rounds onto it. */
fun writtenFractionDigits(value: Double): Int =
    if (value.isFinite()) {
        java.math
            .BigDecimal(value.toString())
            .stripTrailingZeros()
            .scale()
            .coerceIn(0, 3)
    } else {
        0
    }

/** One class's regions by name, each with its value, row by row in two columns while they fit. */
@Composable
private fun MapClassRegions(
    visual: LessonVisual.Map,
    entries: List<MapEntry>,
    columns: Int,
) {
    val locale = currentLocale()
    val sorted = remember(entries, locale) { sortedEntries(entries, locale) }

    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        sorted.chunked(columns).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(24.dp)) {
                row.forEach { entry ->
                    Row(
                        Modifier.weight(1f).semantics(mergeDescendants = true) {},
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Text(entry.region.name, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                        entry.region.value?.let {
                            Text(
                                formatAmount(it, locale, visual.unit, maximumFractionDigits = writtenFractionDigits(it)),
                                style = MaterialTheme.typography.bodyMedium.withTabularFigures(),
                            )
                        }
                    }
                }
                repeat(columns - row.size) { Box(Modifier.weight(1f)) }
            }
        }
    }
}

internal fun sortedEntries(
    entries: List<MapEntry>,
    locale: Locale,
): List<MapEntry> {
    val collator = Collator.getInstance(locale)
    return entries.sortedWith { a, b ->
        collator.compare(a.region.name, b.region.name).takeIf { it != 0 }
            ?: a.region.id.compareTo(b.region.id)
    }
}

/** When the drawing can't load: every class with its regions, so the map's data still reads. */
@Composable
internal fun MapAsList(visual: LessonVisual.Map) {
    val tones = mapClassTones(visual)
    val entries = remember(visual) { visual.entries().values.toList() }

    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val columns = if (isLargeText() || maxWidth < TWO_COLUMNS_FROM) 1 else 2
        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            visual.classes.forEachIndexed { index, mapClass ->
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(
                        Modifier.semantics(mergeDescendants = true) { heading() },
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Swatch(tones[index])
                        Text(mapClass.label, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                    }
                    MapClassRegions(visual, entries.filter { it.classIndex == index }, columns)
                }
            }
        }
    }
}

@Composable
fun Swatch(
    color: Color,
    modifier: Modifier = Modifier,
) {
    Box(
        modifier
            .size(14.dp)
            .clip(SWATCH_SHAPE)
            .background(color)
            .border(1.dp, MaterialTheme.colorScheme.onSurface.copy(alpha = SWATCH_RING), SWATCH_SHAPE),
    )
}

/** The ramp's steps for each count of ranges, spread so neighbors stay apart. */
private val RANGE_STEPS =
    mapOf(
        1 to listOf(2),
        2 to listOf(1, 3),
        3 to listOf(0, 2, 4),
        4 to listOf(0, 1, 3, 4),
        5 to listOf(0, 1, 2, 3, 4),
    )

/** Room left around the listed regions, as a share of their span. */
private const val REGION_MARGIN = 0.08

/** Questions put the legend beside the map only when the map is about as tall as it is wide. */
private const val BESIDE_MIN_ASPECT = 0.85
private const val BESIDE_LEGEND_SHARE = 0.5f
private val BESIDE_MIN_WIDTH = 304.dp
private val TWO_COLUMNS_FROM = 288.dp

private const val DIMMED_SWATCH = 0.35f
private const val SWATCH_RING = 0.1f
private val SWATCH_SHAPE = RoundedCornerShape(4.dp)
private val LEGEND_SHAPE = RoundedCornerShape(8.dp)
private val SELECTED_OUTLINE = 2.dp
