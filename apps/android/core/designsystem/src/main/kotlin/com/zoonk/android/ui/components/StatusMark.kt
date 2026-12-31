package com.zoonk.android.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import kotlin.math.roundToInt

/** [Open] is a thing the learner ticks off themselves, not ticked yet, as main's checklist draws it. */
enum class MarkStatus { Done, Next, Skipped, SkippedBlock, Todo, Open }

/**
 * The learner's place is a dot with a halo, never a fill: a fill means done. Decorative unless
 * `contentDescription` names a state the row's words don't.
 */
@Composable
fun StatusMark(
    status: MarkStatus,
    modifier: Modifier = Modifier,
    contentDescription: String? = null,
) {
    val box = if (LocalMarkEdge.current == null) markSize() else rowMarkSize()
    // One size in a row's narrower slot too, as main's 8px dot is.
    val dot = markSize() * DOT_SHARE
    val tertiary = MaterialTheme.colorScheme.tertiary
    val todo = MaterialTheme.colorScheme.onSurface.copy(alpha = TODO_ALPHA)
    val skipped = MaterialTheme.colorScheme.onSurfaceVariant
    val open = MaterialTheme.colorScheme.onSurface.copy(alpha = OPEN_ALPHA)

    Box(
        modifier = modifier.size(box).markSemantics(contentDescription),
        contentAlignment = Alignment.Center,
    ) {
        when (status) {
            MarkStatus.Done -> {
                DoneMark()
            }

            MarkStatus.Skipped -> {
                Icon(
                    painter = painterResource(R.drawable.ic_fast_forward_filled),
                    contentDescription = null,
                    modifier = Modifier.size(markSize() * SKIPPED_SHARE),
                    tint = skipped,
                )
            }

            MarkStatus.SkippedBlock -> {
                Canvas(Modifier.size(box)) {
                    val stroke = 1.5.dp.toPx()
                    drawCircle(
                        skipped.copy(alpha = 0.5f),
                        radius = (dot.toPx() - stroke) / 2,
                        style = Stroke(width = stroke),
                    )
                }
            }

            MarkStatus.Next -> {
                Canvas(Modifier.size(box)) {
                    val radius = dot.toPx() / 2
                    drawCircle(tertiary.copy(alpha = HALO_ALPHA), radius = radius * HALO_SCALE)
                    drawCircle(tertiary, radius = radius)
                }
            }

            MarkStatus.Todo -> {
                Canvas(Modifier.size(box)) {
                    drawCircle(todo, radius = dot.toPx() / 2)
                }
            }

            MarkStatus.Open -> {
                Canvas(Modifier.size(box)) {
                    val stroke = 1.5.dp.toPx()
                    drawCircle(open, radius = (size.minDimension * OPEN_SHARE - stroke) / 2, style = Stroke(width = stroke))
                }
            }
        }
    }
}

/** Part done, as a blue ring filling on the track: a chapter or topic the learner has started. */
@Composable
fun ProgressMark(
    progress: Float,
    modifier: Modifier = Modifier,
    contentDescription: String? = null,
) {
    Box(
        modifier = modifier.size(if (LocalMarkEdge.current == null) markSize() else rowMarkSize()).markSemantics(contentDescription),
        contentAlignment = Alignment.Center,
    ) {
        CircularProgressIndicator(
            progress = { progress },
            modifier = Modifier.fillMaxSize(RING_SHARE),
            color = MaterialTheme.colorScheme.tertiary,
            trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
            strokeWidth = 2.dp,
            gapSize = 0.dp,
        )
    }
}

@Composable
fun DoneMark(modifier: Modifier = Modifier) {
    Icon(
        painter = painterResource(R.drawable.ic_check),
        contentDescription = null,
        modifier = modifier.size(if (LocalMarkEdge.current == null) markSize() * ICON_SHARE else rowMarkSize()),
        tint = MaterialTheme.colorScheme.tertiary,
    )
}

@Composable
fun textIconSize(size: Dp): Dp = with(LocalDensity.current) { size.value.sp.toDp() }

/** One line of body text, so marks grow with the font and rows' words start in one place. */
@Composable
fun markSize(): Dp =
    with(LocalDensity.current) {
        MaterialTheme.typography.bodyLarge.lineHeight
            .toDp()
    }

/**
 * How much a glyph beside words grows with the text size: as a mark's line does, 1 at the default size and about
 * 1.5 at 200%. Every row mark, row end glyph and button glyph takes it, so none stays small beside larger words.
 */
@Composable
fun glyphScale(): Float = markSize() / MaterialTheme.typography.bodyLarge.lineHeight.value.dp

/** A row's mark drawn from a Material Symbol: [size] at the default text size, growing with the text as every mark does. */
@Composable
fun MarkIcon(
    @DrawableRes id: Int,
    modifier: Modifier = Modifier,
    size: Dp = MARK_ICON_SIZE,
    tint: Color = LocalContentColor.current,
) {
    val inRow = LocalMarkEdge.current != null
    val glyph = if (inRow) modifier.centerGlyphInk(id) else modifier.glyphInk(id)
    Icon(
        painterResource(id),
        contentDescription = null,
        modifier = glyph.size(if (inRow) rowMarkSize() else size * glyphScale()),
        tint = tint,
    )
}

private val MARK_ICON_SIZE = 24.dp

internal fun Modifier.markSemantics(contentDescription: String?): Modifier =
    layoutNoWords().clearAndSetSemantics {
        if (contentDescription != null) {
            this.contentDescription = contentDescription
            role = Role.Image
        }
    }

internal const val ICON_SHARE = 0.75f
private const val SKIPPED_SHARE = 0.5f
private const val RING_SHARE = 0.8f

const val DOT_SHARE = 1 / 3f
private const val HALO_SCALE = 1.75f
private const val HALO_ALPHA = 0.25f

/** Faint in every scheme, so ahead never outshouts the learner's place. */
private const val TODO_ALPHA = 0.2f

/** Main's checklist ring: 10 of a 24 line, at 30% of the ink. */
private const val OPEN_SHARE = 10 / 24f
private const val OPEN_ALPHA = 0.3f

/** Align the words beside this mark with alignByBaseline(), even when they wrap. */
@Composable
fun RowScope.FirstLineIcon(
    @DrawableRes icon: Int,
    style: TextStyle,
    size: Dp,
    modifier: Modifier = Modifier,
    contentDescription: String? = null,
    tint: Color = MaterialTheme.colorScheme.onSurfaceVariant,
) {
    val halfCaps = with(LocalDensity.current) { style.fontSize.toPx() } * GEIST_CAP_HEIGHT_EM / 2
    Icon(
        painterResource(icon),
        contentDescription = contentDescription,
        modifier = modifier.alignBy { (it.measuredHeight / 2f + halfCaps).roundToInt() }.centerGlyphInk(icon).size(size),
        tint = tint,
    )
}

private const val GEIST_CAP_HEIGHT_EM = 0.71f
