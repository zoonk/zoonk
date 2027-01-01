package com.zoonk.android.feature.player.steps

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.code.CopyCode
import com.zoonk.android.ui.components.LargeKeycap
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.theme.ProvideLayoutDirection
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.PlayableLibraryStepExplanationContentPlace
import com.zoonk.api.models.PlayableLibraryStepExplanationContentPlace.Kind

private val MODIFIER = Regex("^(alt|cmd|command|control|ctrl|meta|option|shift)-(?=.)", RegexOption.IGNORE_CASE)
private val PLUS = Regex("(?<=.)\\+(?=.)")

/** `Ctrl+Enter` and `Ctrl-C` are two keys each, and `+` is one. */
internal fun readKeys(keys: String): List<String> =
    keys
        .replace(MODIFIER) { "${it.groupValues[1]}+" }
        .split(PLUS)
        .map(String::trim)
        .filter(String::isNotEmpty)

private val ADDRESS =
    Regex("^(?:https?://|/|localhost\\b|[a-z0-9_-]+(?:\\.[a-z0-9_-]+)+/)", RegexOption.IGNORE_CASE)
private val FILE = Regex("[^\\s]*\\.[a-z0-9]{1,8}", RegexOption.IGNORE_CASE)

/** What a name opens, which says how it's drawn. */
internal enum class Opened { Address, File, Page }

internal fun toOpened(label: String): Opened =
    when {
        ADDRESS.containsMatchIn(label) -> Opened.Address
        FILE.matches(label) -> Opened.File
        else -> Opened.Page
    }

private val WEB_ADDRESS = Regex("^https?://\\S+$", RegexOption.IGNORE_CASE)

private val PANEL_WIDTH = 320.dp
private val MARK = 20.dp
private val COPY_ROOM = 48.dp

/**
 * Main's `ProductPlace`: the one thing people look for on a screen of the product nobody has a picture of, where it is, then the
 * button, the setting or the field. A drawing, except that an address opens and what people need somewhere else can be copied.
 */
@Composable
fun ProductPlace(
    place: PlayableLibraryStepExplanationContentPlace,
    modifier: Modifier = Modifier,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    Column(
        modifier
            .widthIn(min = PANEL_WIDTH)
            .width(IntrinsicSize.Max)
            .background(colors.surfaceContainerHigh.copy(alpha = 0.5f), shape)
            .border(1.dp, colors.outlineVariant, shape)
            .semantics(mergeDescendants = true) {}
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        if (place.path.isNotEmpty()) PlacePath(place.path)
        CompositionLocalProvider(LocalContentColor provides colors.onSurface) { PlaceDrawing(place) }
    }
}

@Composable
private fun PlacePath(path: List<String>) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        path.forEachIndexed { index, name ->
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                if (index > 0) PlaceIcon(R.drawable.ic_chevron_right, 14.dp, muted)
                Text(name, color = muted, style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}

@Composable
private fun PlaceDrawing(place: PlayableLibraryStepExplanationContentPlace) {
    val label = place.label
    val value = place.value.orEmpty()
    val progress = MaterialTheme.colorScheme.tertiary
    when (place.kind) {
        Kind.PRESS -> {
            Box(Modifier.padding(end = 12.dp, bottom = 16.dp)) {
                PlaceBox(Modifier.widthIn(min = 96.dp), isFull = false) { Label(label, Modifier.padding(horizontal = 12.dp)) }
                Hand(Modifier.align(Alignment.BottomEnd).offset(x = 12.dp * glyphScale(), y = 20.dp * glyphScale()))
            }
        }

        Kind.KEYS -> {
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) { readKeys(label).forEach { LargeKeycap(it) } }
        }

        Kind.OPEN -> {
            when (toOpened(label)) {
                Opened.Page -> {
                    PlaceBox {
                        Label(label, Modifier.weight(1f))
                        PlaceIcon(R.drawable.ic_chevron_right, MARK, MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }

                Opened.Address -> {
                    if (WEB_ADDRESS.matches(
                            label,
                        )
                    ) {
                        Link(label)
                    } else {
                        Copied(label) { OpensByName(label, R.drawable.ic_language, ADDRESS_SHAPE, endRoom = it) }
                    }
                }

                Opened.File -> {
                    Copied(label) { OpensByName(label, R.drawable.ic_draft, BOX_SHAPE, endRoom = it) }
                }
            }
        }

        Kind.CHOOSE -> {
            PlaceBox {
                Label(label, Modifier.weight(1f))
                PlaceIcon(R.drawable.ic_check, MARK, progress)
            }
        }

        Kind.TURN_ON -> {
            PlaceBox {
                Label(label, Modifier.weight(1f))
                val scale = glyphScale()
                Box(
                    Modifier.size(40.dp * scale, 24.dp * scale).background(progress, CircleShape).padding(2.dp * scale),
                    Alignment.CenterEnd,
                ) {
                    Box(Modifier.size(MARK * scale).background(MaterialTheme.colorScheme.surface, CircleShape))
                }
            }
        }

        Kind.TYPE -> {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                Copied(value) { PlaceBox(endRoom = it) { Typed(value) } }
            }
        }

        // A screen with a kind this build doesn't know asks for the update before it gets here.
        Kind.UNKNOWN_DEFAULT_OPEN_API -> {}
    }
}

/** What someone needs somewhere else, under the button that copies it, which takes the room it's given at the end. */
@Composable
private fun Copied(
    needed: String,
    content: @Composable (endRoom: Dp) -> Unit,
) = Box {
    content(if (needed.isEmpty()) 0.dp else COPY_ROOM - BOX_PADDING)
    if (needed.isNotEmpty()) CopyCode(needed, Modifier.align(Alignment.TopEnd))
}

/** What's in a field, with the caret where typing stopped. */
@Composable
private fun Typed(value: String) {
    val ink = MaterialTheme.colorScheme.tertiary
    var layout by remember { mutableStateOf<TextLayoutResult?>(null) }
    Text(
        value,
        Modifier.drawBehind {
            val end = layout?.takeIf { it.layoutInput.text.length == value.length }?.getCursorRect(value.length) ?: return@drawBehind
            val room = CARET_ROOM.toPx()
            val left = if (layoutDirection == LayoutDirection.Ltr) end.left + room else end.left - room * 2
            drawRoundRect(ink, Offset(left, end.top), Size(room, end.height), CornerRadius(room / 2))
        },
        style = MaterialTheme.typography.bodyLarge,
        onTextLayout = { layout = it },
    )
}

private val CARET_ROOM = 2.dp

private val BOX_SHAPE = RoundedCornerShape(ZoonkRadius.lg)

/** Round around one line. Rounder, its ends would cut into an address of several. */
private val ADDRESS_SHAPE = RoundedCornerShape(24.dp)
private val BOX_PADDING = 16.dp

@Composable
private fun PlaceBox(
    modifier: Modifier = Modifier,
    shape: Shape = BOX_SHAPE,
    isFull: Boolean = true,
    endRoom: Dp = 0.dp,
    gap: Dp = 12.dp,
    content: @Composable RowScope.() -> Unit,
) = Row(
    modifier
        .then(if (isFull) Modifier.fillMaxWidth() else Modifier)
        .heightIn(min = 48.dp)
        .background(MaterialTheme.colorScheme.surface, shape)
        .border(2.dp, MaterialTheme.colorScheme.outlineVariant, shape)
        .padding(start = BOX_PADDING, end = BOX_PADDING + endRoom, top = 8.dp, bottom = 8.dp),
    horizontalArrangement = Arrangement.spacedBy(gap, if (isFull) Alignment.Start else Alignment.CenterHorizontally),
    verticalAlignment = Alignment.CenterVertically,
    content = content,
)

@Composable
private fun Label(
    words: String,
    modifier: Modifier,
) = Text(words, modifier, style = MaterialTheme.typography.titleMedium)

/** An address or a file, which reads left to right in every language. */
@Composable
private fun OpensByName(
    name: String,
    @DrawableRes icon: Int,
    shape: Shape,
    modifier: Modifier = Modifier,
    endRoom: Dp = 0.dp,
    after: @Composable () -> Unit = {},
) = ProvideLayoutDirection(LayoutDirection.Ltr) {
    PlaceBox(modifier, shape = shape, endRoom = endRoom) {
        PlaceIcon(icon, 18.dp, MaterialTheme.colorScheme.onSurfaceVariant)
        Text(name, Modifier.weight(1f), style = MaterialTheme.zoonkType.code)
        after()
    }
}

@Composable
private fun Link(address: String) {
    val links = LocalUriHandler.current
    OpensByName(
        address,
        R.drawable.ic_language,
        ADDRESS_SHAPE,
        modifier = Modifier.clip(ADDRESS_SHAPE).clickable(role = Role.Button) { links.openUri(address) },
    ) { PlaceIcon(R.drawable.ic_north_east, 16.dp, MaterialTheme.colorScheme.onSurface) }
}

/** Filled with the page's own ground, so what it points at doesn't show through it. */
@Composable
private fun Hand(modifier: Modifier) =
    Box(modifier) {
        PlaceIcon(R.drawable.ic_touch_app_filled, 32.dp, MaterialTheme.colorScheme.surface)
        PlaceIcon(R.drawable.ic_touch_app, 32.dp, MaterialTheme.colorScheme.onSurface)
    }

@Composable
private fun PlaceIcon(
    @DrawableRes icon: Int,
    size: Dp,
    tint: Color,
) = Icon(painterResource(icon), contentDescription = null, Modifier.size(size * glyphScale()), tint = tint)
