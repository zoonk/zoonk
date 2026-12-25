package com.zoonk.android.feature.activities.reasoning

import android.icu.text.ListFormatter
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.border
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.toSize
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityExplain
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.LocalActivityNote
import com.zoonk.android.feature.activities.PracticeReading
import com.zoonk.android.feature.activities.PracticeTool
import com.zoonk.android.feature.activities.selectionAnswer
import com.zoonk.android.feature.activities.selectionIds
import com.zoonk.android.feature.guide.LocalToolTaps
import com.zoonk.android.feature.maps.BaseMap
import com.zoonk.android.feature.maps.MapBox
import com.zoonk.android.feature.maps.MapFit
import com.zoonk.android.feature.maps.drawBaseMap
import com.zoonk.android.feature.maps.regionAtTap
import com.zoonk.android.ui.components.MenuSelect
import com.zoonk.android.ui.components.Swatch
import com.zoonk.android.ui.components.mapClassTones
import com.zoonk.android.ui.components.writtenFractionDigits
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatAmount
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.util.Locale
import kotlin.math.roundToInt
import androidx.compose.ui.input.key.key as pressedKey
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentMapExplorerValue as MapContent
import com.zoonk.api.models.TutorActivityMapExplorerFieldsTarget as Target

@Serializable
private enum class Position(
    val label: Int,
) {
    @SerialName("topLeft")
    TopLeft(R.string.activities_map_top_left),

    @SerialName("topCenter")
    TopCenter(R.string.activities_map_top_center),

    @SerialName("topRight")
    TopRight(R.string.activities_map_top_right),

    @SerialName("middleLeft")
    MiddleLeft(R.string.activities_map_middle_left),

    @SerialName("center")
    Center(R.string.activities_map_center),

    @SerialName("middleRight")
    MiddleRight(R.string.activities_map_middle_right),

    @SerialName("bottomLeft")
    BottomLeft(R.string.activities_map_bottom_left),

    @SerialName("bottomCenter")
    BottomCenter(R.string.activities_map_bottom_center),

    @SerialName("bottomRight")
    BottomRight(R.string.activities_map_bottom_right),
}

@Serializable
private data class Region(
    val id: String,
    val name: String,
    val position: Position,
    val ordinal: Int?,
)

private val regions by lazy {
    val stream = checkNotNull(Region::class.java.getResourceAsStream("/com/zoonk/api/map-regions.json"))
    val json = Json { ignoreUnknownKeys = true }
    val maps = json.decodeFromString<Map<String, List<Region>>>(stream.bufferedReader().use { it.readText() })
    maps.mapValues { (_, entries) -> entries.associateBy { it.id } }
}

internal val regionPractice =
    PracticeTool(
        solution = { null },
        read = { task, answer ->
            val fields = (task.content as MapContent).value.fields
            fields.target?.let { target ->
                val picked = answer.selectionIds.orEmpty()
                val count = target.count.toInt()
                val choices = regions[fields.baseMapId].orEmpty()
                val valid = picked.size == count && picked.distinct().size == count && choices.keys.containsAll(picked)
                PracticeReading(valid)
            }
        },
    )

private val portuguese =
    mapOf(
        "Central-West" to "Centro-Oeste",
        "Federal District" to "Distrito Federal",
        "North" to "Norte",
        "Northeast" to "Nordeste",
        "South" to "Sul",
        "Southeast" to "Sudeste",
    )

private fun Region.label(locale: Locale): String =
    when {
        id.length == 2 -> {
            Locale
                .Builder()
                .setRegion(id)
                .build()
                .getDisplayCountry(locale)
                .takeUnless { it == id } ?: name
        }

        locale.language == "pt" -> {
            portuguese[name] ?: name
        }

        else -> {
            name
        }
    }

@Composable
private fun regionNames(id: String): Map<String, String> {
    val locale = currentLocale()
    return regions[id].orEmpty().values.associate { region ->
        region.id to (baseMapLabel(region.id)?.let { stringResource(it) } ?: region.label(locale))
    }
}

@Composable
private fun legendColors(target: Target): Map<String, Color> {
    val legend = target.legend.orEmpty()
    val numeric = legend.firstOrNull()?.value != null
    val levels = if (numeric) legend.mapNotNull { it.value }.distinct().sorted() else legend.mapNotNull { it.category }.distinct()
    val tones = mapClassTones(if (numeric) minOf(5, levels.size) else levels.size, categories = !numeric)
    return legend.associate { item ->
        val index = levels.indexOf(item.value ?: item.category)
        item.id to tones[index * tones.size / levels.size]
    }
}

internal val regionExplain =
    ActivityExplain(shows = { (it.content as MapContent).value.fields.target != null }) { checked ->
        val fields = (checked.content as MapContent).value.fields
        fields.target?.let { target ->
            RegionResult(target, checked.answer.selectionIds.orEmpty(), regionNames(fields.baseMapId), legendColors(target))
        }
    }

@Composable
private fun RegionResult(
    target: Target,
    picked: List<String>,
    names: Map<String, String>,
    colors: Map<String, Color>,
) {
    val locale = currentLocale()
    val correct = target.ids
    val style = MaterialTheme.typography.bodyMedium
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (picked.isNotEmpty()) RegionNames(stringResource(R.string.player_your_answer), picked, names, false)
        if (picked.toSet() != correct.toSet()) RegionNames(stringResource(R.string.player_correction_right), correct, names, true)
        target.legend.orEmpty().forEach { item ->
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Swatch(colors.getValue(item.id))
                Text(names[item.id] ?: item.id, Modifier.weight(1f), style = style)
                val value =
                    item.value?.let {
                        formatAmount(it, locale, target.unit, maximumFractionDigits = writtenFractionDigits(it))
                    }
                Text(value ?: item.category.orEmpty(), style = style)
            }
        }
    }
}

@Composable
internal fun RegionPractice(
    props: ActivityProps,
    id: String,
    target: Target,
    map: BaseMap,
) {
    val locale = currentLocale()
    val names = regionNames(id)
    val picked = props.answer.selectionIds.orEmpty()
    val count = target.count.toInt()
    val correct = target.ids
    val colors = legendColors(target)

    fun change(ids: List<String>) = props.onAnswerChange(ids.takeIf { it.isNotEmpty() }?.let(::selectionAnswer))
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            RegionMap(map, names.keys, picked, correct, props, colors) { tapped ->
                change(if (tapped in picked) picked - tapped else picked.take(count - 1) + tapped)
            }
        }
        if (!props.preview && !props.showsDebrief) {
            val entries = regions[id].orEmpty()
            val labels = if (props.isChecked) names else entries.mapValues { stringResource(it.value.position.label) }
            val choices =
                entries.mapValues { (key, region) ->
                    val label = labels.getValue(key)
                    if (props.isChecked || region.ordinal == null) label else "$label (${formatNumber(region.ordinal.toDouble(), locale)})"
                }
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                repeat(count) { index ->
                    val current = picked.getOrNull(index)
                    val yours = stringResource(R.string.player_your_answer)
                    val slot = formatNumber(index + 1.0, locale)
                    val label = if (count == 1) yours else "$yours $slot/${formatNumber(count.toDouble(), locale)}"
                    MenuSelect(
                        label = label,
                        showLabel = false,
                        options = listOf("") + choices.keys.filter { it == current || it !in picked },
                        value = current.orEmpty(),
                        optionLabel = { choices[it] ?: label },
                        optionDescription = { key ->
                            choices[key]?.let { if (props.isChecked) it else "$it, ${names.getValue(key)}" }
                                ?: label
                        },
                        valueLabel = if (count == 1) labels[current] else null,
                        enabled = !props.isChecked && !props.isLocked && index <= picked.size,
                        onPick = { next ->
                            val ids = picked.toMutableList()
                            if (index < ids.size) ids.removeAt(index)
                            if (next.isNotEmpty()) ids.add(index, next)
                            change(ids)
                        },
                    )
                }
            }
        }
        if (props.showsDebrief) RegionResult(target, picked, names, colors)
        LocalActivityNote.current()
    }
}

@Composable
private fun RegionNames(
    label: String,
    ids: List<String>,
    names: Map<String, String>,
    correct: Boolean,
) {
    val style = MaterialTheme.typography.bodyMedium
    val color = if (correct) MaterialTheme.colorScheme.onTertiaryContainer else MaterialTheme.colorScheme.onSurfaceVariant
    val text = ListFormatter.getInstance(currentLocale()).format(ids.map { names[it] ?: it })
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(label, color = color, style = style)
        Text(text, fontWeight = FontWeight.Medium, style = style)
    }
}

@Composable
private fun RegionMap(
    map: BaseMap,
    ids: Set<String>,
    picked: List<String>,
    correct: List<String>,
    props: ActivityProps,
    legend: Map<String, Color>,
    tap: (String) -> Unit,
) {
    val crop = MapBox(0.0, 0.0, map.drawing.width, map.drawing.height)
    val checked = props.isChecked
    val colors = MaterialTheme.colorScheme
    val accent = MaterialTheme.zoonk.vizAccent
    val wrong = MaterialTheme.zoonk.destructive
    val taps = LocalToolTaps.current
    // Clear enough in dark to tell one region from the next.
    val land = colors.onSurface.copy(alpha = if (colors.surface.luminance() < 0.5f) 0.25f else 0.15f)
    val marked = if (checked) picked + correct else picked + listOfNotNull(taps?.wrong)
    val height =
        when {
            props.preview -> 440.dp
            props.showsDebrief && legend.isNotEmpty() -> 224.dp
            else -> 288.dp
        }
    val pick =
        if (props.isLocked) {
            Modifier
        } else {
            Modifier.pointerInput(map, picked) {
                detectTapGestures { at -> map.regionAtTap(MapFit(crop, size.toSize()), at, ids, this)?.let(tap) }
            }
        }
    val prompt = (props.content as MapContent).value.prompt
    Box(Modifier.heightIn(max = height).aspectRatio((crop.width / crop.height).toFloat())) {
        Canvas(Modifier.matchParentSize().semantics { contentDescription = prompt }.then(pick)) {
            drawBaseMap(map, MapFit(crop, size), fill = { region ->
                when {
                    region.id !in ids -> colors.surfaceContainerHigh
                    region.id == taps?.wrong -> wrong.copy(alpha = 0.2f)
                    !checked && region.id in picked -> accent
                    checked && region.id in legend -> legend[region.id]
                    checked && region.id in correct -> colors.tertiary.copy(alpha = 0.4f)
                    checked && region.id in picked -> wrong.copy(alpha = 0.2f)
                    else -> land
                }
            }, borderColor = colors.surface, insetColor = colors.outlineVariant) { zoom ->
                val dash = 2.dp.toPx() / zoom
                map.regions.filter { it.id in marked }.forEach { region ->
                    val color =
                        if (!checked) {
                            if (region.id == taps?.wrong) wrong else accent
                        } else if (region.id in correct) {
                            colors.tertiary
                        } else {
                            wrong
                        }
                    val effect = if (region.id in picked) null else PathEffect.dashPathEffect(floatArrayOf(2 * dash, dash))
                    drawPath(region.path, color, style = Stroke(dash, join = StrokeJoin.Round, pathEffect = effect))
                }
            }
        }
        if (taps != null && !props.isLocked) {
            RegionKeys(map, crop, taps.names.filterKeys { it in ids && it !in picked }, taps.wrong, tap, Modifier.matchParentSize())
        }
    }
}

/** Each region a turn can be answered with, over its shape, for a screen reader and a keyboard; a touch goes to the map under them. */
@Composable
private fun RegionKeys(
    map: BaseMap,
    crop: MapBox,
    names: Map<String, String>,
    wrong: String?,
    tap: (String) -> Unit,
    modifier: Modifier,
) {
    // The smallest is on top, so exploring by touch finds a country inside its neighbor's box.
    val regions = remember(map, names) { map.regions.filter { it.id in names }.sortedByDescending { it.box.width * it.box.height } }
    val struck = stringResource(R.string.questions_wrong)

    Layout(
        content = {
            regions.forEach { region ->
                key(region.id) {
                    var isFocused by remember { mutableStateOf(false) }
                    val ring = if (isFocused) MaterialTheme.colorScheme.primary else Color.Transparent
                    Box(
                        Modifier
                            .border(2.dp, ring, RoundedCornerShape(ZoonkRadius.sm))
                            .onFocusChanged { isFocused = it.isFocused }
                            .onKeyEvent { event ->
                                val isPress = event.pressedKey == Key.Enter || event.pressedKey == Key.Spacebar
                                if (isPress && event.type == KeyEventType.KeyUp) tap(region.id)
                                isPress
                            }.focusable()
                            .semantics {
                                role = Role.Button
                                contentDescription = names.getValue(region.id)
                                if (region.id == wrong) stateDescription = struck
                                onClick {
                                    tap(region.id)
                                    true
                                }
                            },
                    )
                }
            }
        },
        modifier = modifier,
    ) { measurables, constraints ->
        val fit = MapFit(crop, Size(constraints.maxWidth.toFloat(), constraints.maxHeight.toFloat()))
        val boxes = regions.map { fit.toFrame(it.box) }
        val least = LEAST_KEY.roundToPx()
        val placed =
            measurables.zip(boxes) { key, box ->
                key.measure(Constraints.fixed(maxOf(box.width.roundToInt(), least), maxOf(box.height.roundToInt(), least)))
            }
        layout(constraints.maxWidth, constraints.maxHeight) {
            placed.zip(boxes).forEach { (key, box) ->
                key.place(
                    (box.x + (box.width - key.width) / 2).roundToInt(),
                    (box.y + (box.height - key.height) / 2).roundToInt(),
                )
            }
        }
    }
}

private val LEAST_KEY = 24.dp
