package com.zoonk.android.ui.components

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.maps.MapFit
import com.zoonk.android.feature.maps.regionAtTap
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.theme.isLargeText

/**
 * The map full screen: pinch, drag, scroll, double-tap or the buttons to zoom and move, with the
 * legend and the readout pinned under it and the same taps as the figure.
 */
@Composable
internal fun MapEnlarged(
    figure: MapFigure,
    pick: MapPick?,
    onPick: (MapPick?) -> Unit,
    onDismiss: () -> Unit,
) {
    FullScreenDialog(onDismissRequest = onDismiss) { MapEnlargedPage(figure, pick, onPick, onDismiss) }
}

@Composable
internal fun MapEnlargedPage(
    figure: MapFigure,
    pick: MapPick?,
    onPick: (MapPick?) -> Unit,
    onDismiss: () -> Unit,
) {
    var view by rememberSaveable(stateSaver = PanZoom.Saver) { mutableStateOf(PanZoom.FIT) }
    var frame by remember { mutableStateOf(Size.Zero) }

    TaskScaffold(
        onClose = onDismiss,
        title = {
            Text(figure.visual.title, maxLines = 2, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center)
        },
    ) { padding ->
        Column(Modifier.fillMaxSize().padding(padding)) {
            HorizontalDivider()
            Box(Modifier.weight(1f).fillMaxWidth()) {
                ZoomedMap(figure, pick, onPick, { view }, { view = it }, { frame }, { frame = it }, Modifier.fillMaxSize())
                ZoomButtons(
                    view = view,
                    onZoomIn = { view = view.zoomedIn(frame) },
                    onZoomOut = { view = view.zoomedOut(frame) },
                    onFit = { view = PanZoom.FIT },
                    modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp),
                )
            }
            HorizontalDivider()
            BoxWithConstraints(Modifier.fillMaxWidth()) {
                val columns = if (isLargeText() || maxWidth < LEGEND_TWO_COLUMNS_FROM) 1 else 2
                Column(
                    Modifier
                        .heightIn(max = maxHeight * PINNED_SHARE)
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                ) {
                    MapLegend(figure, pick, onPick, columns)
                    Box(Modifier.padding(top = 12.dp)) { MapReadout(figure, pick, columns) }
                }
            }
        }
    }
}

@Composable
private fun ZoomedMap(
    figure: MapFigure,
    pick: MapPick?,
    onPick: (MapPick?) -> Unit,
    view: () -> PanZoom,
    onView: (PanZoom) -> Unit,
    frame: () -> Size,
    onFrame: (Size) -> Unit,
    modifier: Modifier,
) {
    val density = LocalDensity.current
    val colors = mapShapeColors(figure.visual)

    // The picture is the square the map fits in, scaled and moved by the view, as the mind map's.
    fun fit(size: Size): Pair<MapFit, Offset> {
        val current = view()
        val side = fitSide(size) * current.scale
        val topLeft = Offset((size.width - side) / 2 + current.x, (size.height - side) / 2 + current.y)
        return MapFit(figure.crop, Size(side, side)) to topLeft
    }

    val shownPick by rememberUpdatedState(pick)
    val pickNow by rememberUpdatedState(onPick)
    // One tap handler for the frame's life, reading the pick as it is now, so the gestures don't restart as the map moves.
    val onTap =
        remember(figure, density) {
            { tap: Offset ->
                val (fit, topLeft) = fit(frame())
                pickNow(tapped(figure.map.regionAtTap(fit, tap - topLeft, figure.listed, density), shownPick))
            }
        }

    Canvas(
        modifier
            .clearAndSetSemantics {}
            .panZoom(view, onView, frame, onFrame, onTap),
    ) {
        val (fit, topLeft) = fit(size)
        translate(topLeft.x, topLeft.y) { drawMapShapes(figure, pick, fit, colors) }
    }
}

/** + and − zoom around the middle; the last button puts the whole map back. */
@Composable
private fun ZoomButtons(
    view: PanZoom,
    onZoomIn: () -> Unit,
    onZoomOut: () -> Unit,
    onFit: () -> Unit,
    modifier: Modifier,
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        shadowElevation = 2.dp,
    ) {
        Column(Modifier.width(48.dp)) {
            ZoomButton(R.drawable.ic_add, R.string.visual_map_zoom_in, enabled = view.scale < PanZoom.MAX_SCALE, onZoomIn)
            HorizontalDivider()
            ZoomButton(R.drawable.ic_remove, R.string.visual_map_zoom_out, enabled = view.scale > 1f, onZoomOut)
            HorizontalDivider()
            ZoomButton(R.drawable.ic_restart_alt, R.string.visual_map_fit, enabled = !view.isFitted, onFit)
        }
    }
}

@Composable
private fun ZoomButton(
    @DrawableRes icon: Int,
    @StringRes label: Int,
    enabled: Boolean,
    onClick: () -> Unit,
) {
    IconButton(onClick = onClick, enabled = enabled, modifier = Modifier.size(48.dp)) {
        Icon(painterResource(icon), contentDescription = stringResource(label))
    }
}

/** The legend and readout take at most this share of the window, so the map keeps the most room. */
private const val PINNED_SHARE = 0.45f
private val LEGEND_TWO_COLUMNS_FROM = 288.dp
