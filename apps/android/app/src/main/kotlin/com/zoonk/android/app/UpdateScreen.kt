package com.zoonk.android.app

import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.PointMode
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.core.view.WindowCompat
import com.zoonk.android.R
import com.zoonk.android.ui.characters.ActReaction
import com.zoonk.android.ui.characters.BuddyAct
import com.zoonk.android.ui.characters.BuddyActor
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.bodyInk
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.pageFold
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

/**
 * The whole window of a build Zoonk no longer supports: updating is the only way on. The learner's buddy stands on the
 * button, on the public site's blue field.
 */
@Composable
internal fun UpdateScreen(
    buddy: BuddyLook,
    onUpdate: () -> Unit,
) {
    val title = UpdatePosterTitle(stringResource(R.string.app_update_headline))
    val update = stringResource(R.string.player_update_app)
    val titleStyle = MaterialTheme.typography.displayLarge.merge(TitleStyle)
    val buttonStyle = MaterialTheme.typography.labelLarge.merge(ButtonStyle)
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val direction = LocalLayoutDirection.current
    val safe = WindowInsets.safeDrawing
    var span by remember { mutableStateOf<PageSpan?>(null) }

    LightSystemBarIcons()
    UpdateField(Modifier.fillMaxSize())

    BoxWithConstraints(Modifier.fillMaxSize().safeDrawingPadding().onPageSpan { span = it }) {
        val fold = pageFold(maxWidth, span)
        val ink = buddy.bodyInk
        val insets =
            with(density) {
                Rect(
                    safe.getLeft(density, direction).toDp().value,
                    safe.getTop(density).toDp().value,
                    safe.getRight(density, direction).toDp().value,
                    safe.getBottom(density).toDp().value,
                )
            }
        val titleWidth = { text: String -> measurer.widthAtOne(text, titleStyle, density) }
        val layout =
            UpdatePosterLayout(
                measured = Size(maxWidth.value, maxHeight.value),
                insets = insets,
                fold = fold?.let { it.start.value..it.end.value },
                title = title,
                textScale = density.fontScale,
                buddy = ink.size,
                titleWidth = titleWidth,
                buttonWidth = measurer.widthAtOne(update, buttonStyle, density),
            )

        Headline(title, layout, titleStyle, titleWidth)

        BuddyActor(
            buddy,
            Modifier.placed(layout.buddy),
            expression = BuddyExpression.Happy,
            crop = BuddyCrop.Ink,
            reaction = LookAround,
        )

        Button(
            onClick = onUpdate,
            modifier = Modifier.placed(layout.button),
            shape = RoundedCornerShape(ZoonkRadius.xxl),
            colors =
                ButtonDefaults.buttonColors(
                    containerColor = MaterialTheme.zoonk.poster.action,
                    contentColor = MaterialTheme.zoonk.poster.actionText,
                ),
            contentPadding = PaddingValues(horizontal = 16.dp),
        ) {
            val size = with(density) { layout.buttonTextSize.dp.toSp() }
            Text(update, style = buttonStyle.copy(fontSize = size, lineHeight = 1.3.em), softWrap = false)
        }
    }
}

@Composable
private fun Headline(
    title: UpdatePosterTitle,
    layout: UpdatePosterLayout,
    style: TextStyle,
    width: (String) -> Float,
) {
    val colors = MaterialTheme.zoonk.poster
    val size = layout.titleSize.dp
    val fitted = with(LocalDensity.current) { style.copy(fontSize = size.toSp()) }

    Column(
        Modifier.placed(layout.title).clearAndSetSemantics {
            contentDescription = title.spoken
            heading()
        },
        horizontalAlignment = if (layout.centersTitle) Alignment.CenterHorizontally else Alignment.Start,
    ) {
        title.lines(layout.title.width / layout.titleSize, width).forEach { line ->
            Box(Modifier.height(size * UpdatePosterTitle.LINE_HEIGHT), contentAlignment = Alignment.Center) {
                Text(
                    line.text,
                    Modifier.wrapContentHeight(unbounded = true),
                    color = if (line.isAccent) colors.accent else colors.text,
                    style = fitted,
                    softWrap = false,
                )
            }
        }
    }
}

/** The public site's blue field: its gradient under the lesson canvas's dots, which fade out toward the top and the bottom. */
@Composable
private fun UpdateField(modifier: Modifier) {
    val colors = MaterialTheme.zoonk.poster

    Canvas(modifier) {
        // CSS's 145deg: the line runs through the center and ends level with the far corners.
        val across = Offset(sin(FIELD_ANGLE).toFloat(), -cos(FIELD_ANGLE).toFloat())
        val reach = across * ((abs(size.width * across.x) + abs(size.height * across.y)) / 2)
        drawRect(Brush.linearGradient(listOf(colors.start, colors.middle, colors.end), center - reach, center + reach))

        val step = 18.dp.toPx()
        val columns = (center.x / step).toInt()
        val rows = (center.y / step).toInt()

        for (row in -rows..rows) {
            val y = center.y + row * step
            val place = y / size.height
            val shown = if (place < 0.42f) (place - 0.04f) / 0.38f else (0.96f - place) / 0.54f
            drawPoints(
                (-columns..columns).map { Offset(center.x + it * step, y) },
                PointMode.Points,
                colors.text,
                strokeWidth = 2.2.dp.toPx(),
                cap = StrokeCap.Round,
                alpha = 0.15f * shown.coerceIn(0f, 1f),
            )
        }
    }
}

/** The field is deep in light and dark, so the status and navigation bars take white icons while it shows. */
@Composable
private fun LightSystemBarIcons() {
    val window = LocalActivity.current?.window ?: return

    DisposableEffect(window) {
        val bars = WindowCompat.getInsetsController(window, window.decorView)
        val status = bars.isAppearanceLightStatusBars
        val navigation = bars.isAppearanceLightNavigationBars
        bars.isAppearanceLightStatusBars = false
        bars.isAppearanceLightNavigationBars = false

        onDispose {
            bars.isAppearanceLightStatusBars = status
            bars.isAppearanceLightNavigationBars = navigation
        }
    }
}

private fun Modifier.placed(place: Rect) = offset(place.left.dp, place.top.dp).size(place.width.dp, place.height.dp)

/** How wide [text] draws on one line, as a share of its size. */
private fun TextMeasurer.widthAtOne(
    text: String,
    style: TextStyle,
    density: Density,
): Float {
    val size = 100.dp
    val sized = with(density) { style.copy(fontSize = size.toSp()) }
    return measure(text, sized, softWrap = false).size.width / with(density) { size.toPx() }
}

private val TitleStyle = TextStyle(fontWeight = FontWeight.Bold, letterSpacing = (-0.05).em, lineHeight = 1.3.em)
private val ButtonStyle = TextStyle(fontWeight = FontWeight.SemiBold, letterSpacing = (-0.02).em)
private val LookAround = ActReaction(BuddyAct.Glance, delayMillis = 600)
private const val FIELD_ANGLE = 145 * PI / 180
