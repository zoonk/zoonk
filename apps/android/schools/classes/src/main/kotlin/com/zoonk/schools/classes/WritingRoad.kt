package com.zoonk.schools.classes

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.DeviceFontFamilyName
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.MutationResult
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.Switch
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeWritingRoadOutput
import com.zoonk.schools.api.models.SeeWritingRoadOutputChecksInner
import com.zoonk.schools.api.models.SeeWritingRoadOutputStagesInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.ui.StagePhoto
import com.zoonk.schools.ui.readName
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate

/** What a phone has room for at a finger's width. */
private const val MOST_CHECKS = 6
private const val MIDDLE = 0.5f

/** A hand's own shapes, on every Android. */
private val HANDWRITING = FontFamily(Font(DeviceFontFamilyName("casual")))

/** Each check of how a child writes as a dot on the stages, the first one first. A press opens its page. */
@Composable
internal fun WritingRoad(
    road: SeeWritingRoadOutput,
    app: SchoolsContainer,
) {
    val checks = road.checks.takeLast(MOST_CHECKS)
    val rows = road.stages.asReversed()
    var openId by rememberSaveable { mutableStateOf<String?>(null) }
    val open = checks.firstOrNull { it.workId.toString() == openId } ?: checks.lastOrNull() ?: return
    val rowHeight = 44.dp * glyphScale()

    Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
        Column {
            rows.forEach { stage -> Box(Modifier.height(rowHeight), Alignment.CenterStart) { StageSample(stage) } }
        }
        Box(Modifier.weight(1f).height(rowHeight * rows.size)) {
            Stages(checks, rows)
            Row(Modifier.fillMaxSize()) {
                checks.forEach { check ->
                    val row = rows.placeOf(check)
                    val day = formatDate(check.day.toJavaLocalDate(), currentLocale(), DateStyle.Day, road.today.toJavaLocalDate())
                    Box(Modifier.weight(1f).fillMaxHeight(), Alignment.TopCenter) {
                        CheckDot(
                            isOpen = check == open,
                            label = "$day, ${rows[row].shownName()}",
                            onOpen = { openId = check.workId.toString() },
                            modifier = Modifier.offset(y = rowHeight * row).height(rowHeight),
                        )
                    }
                }
            }
        }
    }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(
            formatDate(open.day.toJavaLocalDate(), currentLocale(), DateStyle.Day, road.today.toJavaLocalDate()),
            style = MaterialTheme.typography.titleSmall,
        )
        open.photo?.let { StagePhoto(app.workFileUrl(it.workId.toString(), it.name)) }
        if (road.mayShow && open == checks.last()) FamilySwitch(road, open, app)
    }
}

private fun List<SeeWritingRoadOutputStagesInner>.placeOf(check: SeeWritingRoadOutputChecksInner): Int =
    indexOfFirst { it.key == check.stageKey }.coerceAtLeast(0)

@Composable
private fun SeeWritingRoadOutputStagesInner.shownName(): String = name.readName(currentLocale().language, emptyList())

/** A word as a child at this stage writes it, or the stage's name where nobody published one. */
@Composable
private fun StageSample(stage: SeeWritingRoadOutputStagesInner) {
    val sample = stage.sample
    Text(
        sample ?: stage.shownName(),
        Modifier.clearAndSetSemantics {},
        maxLines = 1,
        style = MaterialTheme.typography.bodyLarge.let { if (sample == null) it else it.copy(fontFamily = HANDWRITING) },
    )
}

/** A line for each stage and the road across them. */
@Composable
private fun Stages(
    checks: List<SeeWritingRoadOutputChecksInner>,
    rows: List<SeeWritingRoadOutputStagesInner>,
) {
    val line = MaterialTheme.colorScheme.outlineVariant
    val road = MaterialTheme.colorScheme.tertiary
    val isRtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    Canvas(Modifier.fillMaxSize()) {
        val rowHeight = size.height / rows.size
        val dashes = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 4.dp.toPx()))
        rows.indices.forEach { index ->
            val y = (index + MIDDLE) * rowHeight
            drawLine(line, Offset(0f, y), Offset(size.width, y), 1.dp.toPx(), pathEffect = dashes)
        }
        val points =
            checks.mapIndexed { index, check ->
                val x = (index + MIDDLE) * size.width / checks.size
                Offset(if (isRtl) size.width - x else x, (rows.placeOf(check) + MIDDLE) * rowHeight)
            }
        points.zipWithNext().forEach { (from, to) -> drawLine(road, from, to, 2.dp.toPx()) }
    }
}

@Composable
private fun CheckDot(
    isOpen: Boolean,
    label: String,
    onOpen: () -> Unit,
    modifier: Modifier,
) {
    val color = MaterialTheme.colorScheme.tertiary
    Box(
        modifier
            .size(48.dp)
            .selectable(isOpen, role = Role.RadioButton, onClick = onOpen)
            .semantics { contentDescription = label },
        Alignment.Center,
    ) {
        Box(Modifier.size(24.dp).background(MaterialTheme.colorScheme.background, CircleShape))
        if (isOpen) Box(Modifier.size(28.dp).border(2.dp, color, CircleShape))
        Box(Modifier.size(16.dp).background(color, CircleShape))
    }
}

/** Whether the child's own family sees the page and what it says. */
@Composable
private fun FamilySwitch(
    road: SeeWritingRoadOutput,
    check: SeeWritingRoadOutputChecksInner,
    app: SchoolsContainer,
) {
    val scope = rememberCoroutineScope()
    var isSaving by remember { mutableStateOf(false) }
    val isOn = check.isShown != isSaving
    ListRow(
        headline = { Text(stringResource(R.string.school_student_family_sees)) },
        trailing = { Switch(checked = isOn, onCheckedChange = null, enabled = !isSaving) },
        modifier =
            Modifier.bleed(LIST_ITEM_INSET).toggleable(
                value = isOn,
                role = Role.Switch,
                enabled = !isSaving,
                onValueChange = { next ->
                    isSaving = true
                    scope.launch {
                        val result = app.classes.showWriting(check.workId, road.classSubjectId, next)
                        isSaving = false
                        if (result is MutationResult.Failed) app.snackbars.show(R.string.school_not_saved)
                    }
                },
            ),
    )
}
