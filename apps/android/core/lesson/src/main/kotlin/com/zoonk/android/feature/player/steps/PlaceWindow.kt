package com.zoonk.android.feature.player.steps

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType

private const val DOTS = 3
private const val DOT_INK = 0.3f

/** Words come up on a screen, so they're drawn on one, with where it is along the top. It runs off the bottom of what clips it. */
@Composable
internal fun PlaceWindow(
    label: String,
    path: List<String>,
) {
    val colors = MaterialTheme.colorScheme
    val line = colors.outlineVariant
    val ground = colors.surface

    Layout(
        contents = listOf({ WindowBar(path) }, { Seen(label) }),
        modifier =
            Modifier
                .wrapContentWidth()
                .widthIn(max = 576.dp)
                .fillMaxWidth()
                .drawBehind {
                    val corner = CornerRadius(ZoonkRadius.xl.toPx())
                    val stroke = 2.dp.toPx()
                    val past = size.height + corner.y + stroke
                    drawRoundRect(ground, size = Size(size.width, past), cornerRadius = corner)
                    drawRoundRect(line, Offset(stroke / 2, stroke / 2), Size(size.width - stroke, past), corner, Stroke(stroke))
                }.padding(start = 2.dp, end = 2.dp, top = 2.dp),
    ) { (bars, words), constraints ->
        val loose = constraints.copy(minHeight = 0)
        val bar = bars.single().measure(loose)
        val seen = words.single().measure(loose)
        val height = maxOf(constraints.minHeight, bar.height + seen.height)
        layout(constraints.maxWidth, height) {
            bar.place(0, 0)
            seen.place(0, bar.height + (height - bar.height - seen.height) / 2)
        }
    }
}

@Composable
private fun WindowBar(path: List<String>) {
    val line = MaterialTheme.colorScheme.outlineVariant
    val dot = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = DOT_INK)
    Row(
        Modifier
            .fillMaxWidth()
            .drawBehind {
                val hairline = 1.dp.toPx()
                drawRect(line, Offset(0f, size.height - hairline), Size(size.width, hairline))
            }.heightIn(min = 40.dp)
            .padding(horizontal = 14.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { repeat(DOTS) { Box(Modifier.size(8.dp).background(dot, CircleShape)) } }
        if (path.isNotEmpty()) PlacePath(path, Alignment.Start)
    }
}

@Composable
private fun Seen(label: String) =
    Text(
        label,
        Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 32.dp),
        style =
            if (toOpened(label) == Opened.Page) {
                MaterialTheme.typography.titleLarge
            } else {
                MaterialTheme.zoonkType.code.copy(fontSize = 16.sp, lineHeight = 24.sp)
            },
        color = MaterialTheme.colorScheme.onSurface,
        textAlign = TextAlign.Center,
    )
