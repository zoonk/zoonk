package com.zoonk.android.feature.player.steps

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.coerceIn
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.player.drawing.ToolHand
import com.zoonk.android.feature.player.model.CountedPlace
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import kotlin.math.roundToInt

private const val TOUCHED_FILL = 0.4f
private val RING = 3.dp

/** Of the thing's own height, so a number on a small one leaves it and the one below in sight. */
private const val NUMBER_SHARE = 0.4f
private const val NUMBER_TEXT_SHARE = 0.6f
private val SMALLEST_NUMBER = 16.dp
private val LARGEST_NUMBER = 28.dp

/** On the first one, low enough that the thing itself stays in view. */
private val HAND_PLACE = BiasAlignment(0.2f, 0.2f)

/**
 * Over the picture, one thing at a time to touch (main's `CountedThings`): each touch says the next number, as a child
 * counts with a finger. [touched] has the things in the order they were touched, so whatever order that is, the numbers go
 * up, and one touched before says its own again.
 */
@Composable
internal fun CountedThings(
    places: List<CountedPlace>,
    touched: List<Int>,
    showsHand: Boolean,
    modifier: Modifier = Modifier,
    onTouch: (touched: List<Int>, said: CountedPlace) -> Unit,
) {
    val accent = MaterialTheme.zoonk.vizAccent
    val fill = MaterialTheme.zoonk.vizAccentSoft.copy(alpha = TOUCHED_FILL)
    val shape = RoundedCornerShape(ZoonkRadius.xl)

    Box(modifier) {
        places.forEachIndexed { thing, place ->
            val at = touched.indexOf(thing)
            val name = if (at < 0) count(thing + 1) else places[at].text
            Box(
                Modifier
                    .over(place)
                    .clip(shape)
                    .then(if (at < 0) Modifier else Modifier.background(fill).border(RING, accent, shape))
                    .clickable(role = Role.Button) {
                        val order = if (at < 0) touched + thing else touched
                        onTouch(order, places[order.indexOf(thing)])
                    }.semantics {
                        contentDescription = name
                        toggleableState = ToggleableState(at >= 0)
                    },
            )
        }
        // After every box, so the row below never covers a number.
        touched.forEachIndexed { at, thing ->
            BoxWithConstraints(Modifier.over(places[thing]), Alignment.BottomCenter) {
                val size = (maxHeight * NUMBER_SHARE).coerceIn(SMALLEST_NUMBER, LARGEST_NUMBER)
                NumberBadge(count(at + 1), size, accent, Modifier.offset(y = size / 2))
            }
        }
        if (showsHand) places.firstOrNull()?.let { Box(Modifier.over(it)) { ToolHand(Modifier.align(HAND_PLACE)) } }
    }
}

@Composable
private fun NumberBadge(
    number: String,
    size: Dp,
    color: Color,
    modifier: Modifier,
) = Box(modifier.size(size).background(color, CircleShape), Alignment.Center) {
    // Sized by its badge, which has no room to grow with the font over what's counted.
    val text = with(LocalDensity.current) { (size * NUMBER_TEXT_SHARE).toSp() }
    Text(
        number,
        Modifier.clearAndSetSemantics {},
        color = MaterialTheme.colorScheme.background,
        softWrap = false,
        style =
            MaterialTheme.typography.titleMedium
                .copy(fontSize = text, lineHeight = text, fontWeight = FontWeight.SemiBold)
                .withTabularFigures(),
    )
}

/** In the box a thing has to itself on the picture, which never turns around with the language. */
private fun Modifier.over(place: CountedPlace) =
    layout { measurable, constraints ->
        val width = constraints.maxWidth
        val height = constraints.maxHeight
        val placeable =
            measurable.measure(Constraints.fixed((place.width * width).roundToInt(), (place.height * height).roundToInt()))
        layout(width, height) { placeable.place((place.left * width).roundToInt(), (place.top * height).roundToInt()) }
    }
