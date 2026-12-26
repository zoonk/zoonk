package com.zoonk.schools.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk

/** Four across on a phone, as many as seven on a wide screen, and fewer when the words are large. */
class FaceCells(
    private val scale: Float,
) : GridCells {
    override fun Density.calculateCrossAxisCellSizes(
        availableSize: Int,
        spacing: Int,
    ): List<Int> {
        val count = ((availableSize + spacing) / ((FACE_WIDTH * scale).roundToPx() + spacing)).coerceIn(2, MOST_ACROSS)
        val room = availableSize - spacing * (count - 1)
        return List(count) { room / count + if (it < room % count) 1 else 0 }
    }

    override fun equals(other: Any?) = other is FaceCells && other.scale == scale

    override fun hashCode() = scale.hashCode()

    private companion object {
        val FACE_WIDTH = 74.dp
        const val MOST_ACROSS = 7
    }
}

enum class FaceTone { Outline, Plain, Solid }

/** One student to tap. [note] says to TalkBack what [mark] and [warning] draw in the corners. */
@Composable
fun FaceTile(
    initials: String,
    name: String,
    fullName: String,
    note: String,
    isChecked: Boolean,
    tone: FaceTone,
    enabled: Boolean,
    onPress: () -> Unit,
    modifier: Modifier = Modifier,
    @DrawableRes mark: Int? = null,
    @DrawableRes warning: Int? = null,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val content = if (tone == FaceTone.Solid) colors.surface else colors.onSurface
    val said = listOf(fullName, note).filter(String::isNotEmpty).joinToString()
    Surface(
        modifier =
            modifier
                .fillMaxWidth()
                .clip(shape)
                .toggleable(isChecked, enabled = enabled, role = Role.Checkbox) { onPress() }
                .then(if (tone == FaceTone.Outline) Modifier.border(2.dp, colors.onSurface, shape) else Modifier)
                .semantics { contentDescription = said },
        shape = shape,
        color =
            when (tone) {
                FaceTone.Outline -> colors.surface
                FaceTone.Plain -> colors.surfaceContainerHigh
                FaceTone.Solid -> colors.onSurface
            },
        contentColor = content,
    ) {
        Box(Modifier.clearAndSetSemantics {}) {
            Column(
                Modifier.fillMaxWidth().heightIn(min = 64.dp).padding(horizontal = 4.dp, vertical = 8.dp),
                Arrangement.spacedBy(4.dp),
                Alignment.CenterHorizontally,
            ) {
                Face(
                    initials,
                    color = if (tone == FaceTone.Solid) content.copy(alpha = 0.15f) else colors.surface,
                    contentColor = content,
                )
                Text(
                    name,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    style = MaterialTheme.typography.labelMedium,
                    textAlign = TextAlign.Center,
                )
            }
            mark?.let { Corner(it, content, Modifier.align(Alignment.TopEnd)) }
            warning?.let {
                val tint = if (tone == FaceTone.Solid) MaterialTheme.zoonk.inverseWarningText else MaterialTheme.zoonk.warningText
                Corner(it, tint, Modifier.align(Alignment.TopStart))
            }
        }
    }
}

@Composable
private fun Corner(
    @DrawableRes icon: Int,
    tint: Color,
    modifier: Modifier,
) = Icon(painterResource(icon), contentDescription = null, modifier.padding(6.dp).size(CORNER * glyphScale()), tint)

private val CORNER: Dp = 14.dp
