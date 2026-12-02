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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import androidx.window.core.layout.WindowSizeClass
import com.zoonk.android.ui.scaffold.windowAdaptiveInfo
import com.zoonk.android.ui.theme.zoonkType

enum class StageAlign { Center, Start }

private val LocalStageAlign = compositionLocalOf { StageAlign.Center }
private val LocalStageShort = compositionLocalOf { false }
private val LocalStageWide = compositionLocalOf { false }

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

/** A stage readout's figure: larger on a wide stage, as main's `--readout-size` is at `lg`. */
@Composable
fun stageFigure(): TextStyle {
    val figure = MaterialTheme.typography.displaySmall
    return if (stageIsWide()) figure.copy(fontSize = 56.sp, lineHeight = 60.sp) else figure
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
            window.isHeightAtLeastBreakpoint(WindowSizeClass.HEIGHT_DP_MEDIUM_LOWER_BOUND)
    BoxWithConstraints(modifier.fillMaxSize()) {
        val short = maxHeight < SHORT_STAGE
        val center = align == StageAlign.Center
        val room = maxHeight
        CompositionLocalProvider(
            LocalStageAlign provides align,
            LocalStageShort provides short,
            LocalStageWide provides (tablet && !short),
        ) {
            Column(
                Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .heightIn(min = room)
                    .padding(horizontal = if (center) 24.dp else TASK_MARGIN)
                    .padding(
                        top =
                            if (center) {
                                0.dp
                            } else if (short) {
                                8.dp
                            } else {
                                (room * START_SHARE).coerceIn(32.dp, 144.dp)
                            },
                    ).padding(bottom = if (short) 16.dp else 64.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = if (center) Arrangement.Center else Arrangement.Top,
            ) {
                Column(
                    Modifier.widthIn(max = STAGE_WIDTH).fillMaxWidth(),
                    horizontalAlignment = if (center) Alignment.CenterHorizontally else Alignment.Start,
                ) {
                    content()
                    // The room under the title is kept on every screen, so a screen with more under it doesn't lift the title.
                    if (center && !short) Spacer(Modifier.height(STAGE_FOOT))
                }
            }
        }
    }
}

@Composable
fun StageObject(
    burst: Boolean = false,
    content: @Composable () -> Unit,
) {
    val start = LocalStageAlign.current == StageAlign.Start
    val short = stageIsShort()
    val height: Dp? =
        when {
            short -> null
            start -> if (stageIsWide()) 192.dp else 160.dp
            else -> if (stageIsWide()) 320.dp else 256.dp
        }
    Box(
        Modifier
            .fillMaxWidth()
            .then(if (height != null) Modifier.height(height) else Modifier.padding(top = 8.dp))
            .padding(bottom = if (start || short) 0.dp else 8.dp)
            .then(if (burst) Modifier.stageBurst() else Modifier),
        contentAlignment = if (start) Alignment.Center else Alignment.BottomCenter,
    ) { content() }
}

@Composable
fun StageTitle(
    text: String,
    modifier: Modifier = Modifier,
) {
    val center = LocalStageAlign.current == StageAlign.Center
    val wide = stageIsWide()
    Text(
        text,
        modifier
            .padding(
                top =
                    when {
                        stageIsShort() || !center -> 12.dp
                        wide -> 40.dp
                        else -> 24.dp
                    },
            ).fillMaxWidth()
            .semantics {
                heading()
                liveRegion = LiveRegionMode.Polite
            },
        style =
            MaterialTheme.typography.headlineMedium.let {
                if (wide) it.copy(fontSize = 48.sp, lineHeight = 52.8.sp, letterSpacing = (-0.03).em) else it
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
        shape = RoundedCornerShape(6.dp),
        color = MaterialTheme.colorScheme.surface,
        border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Text(
            text,
            Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
            style = MaterialTheme.typography.labelMedium,
        )
    }
}

enum class StageLabelTone { Muted, Brain, Success }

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
    Text(
        text,
        modifier.padding(top = 12.dp).fillMaxWidth(),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyLarge,
        textAlign = if (center) TextAlign.Center else TextAlign.Start,
    )
}

@Composable
fun StageReadouts(content: @Composable () -> Unit) {
    val center = LocalStageAlign.current == StageAlign.Center
    FlowRow(
        Modifier.padding(top = if (stageIsShort()) 16.dp else 32.dp).fillMaxWidth(),
        horizontalArrangement =
            Arrangement.spacedBy(
                if (stageIsWide()) 56.dp else 24.dp,
                if (center) Alignment.CenterHorizontally else Alignment.Start,
            ),
        verticalArrangement = Arrangement.spacedBy(16.dp),
        itemVerticalAlignment = Alignment.Bottom,
    ) { content() }
}

@Composable
fun StageReadout(
    label: String,
    content: @Composable () -> Unit,
) {
    Column(
        Modifier.semantics(mergeDescendants = true) {},
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Box(Modifier.heightIn(min = 44.dp), contentAlignment = Alignment.BottomCenter) { content() }
        Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelLarge)
    }
}

private val SHORT_STAGE = 560.dp
private val STAGE_FOOT = 100.dp
private val STAGE_WIDTH = 480.dp
private const val START_SHARE = 0.14f
