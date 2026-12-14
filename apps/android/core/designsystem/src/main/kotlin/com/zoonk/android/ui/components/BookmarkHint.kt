package com.zoonk.android.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk

@Composable
fun BookmarkHint(
    title: String? = null,
    map: Boolean = false,
) {
    val line = MaterialTheme.colorScheme.outlineVariant
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val rule = MaterialTheme.colorScheme.surfaceContainerHighest
    val energy = MaterialTheme.zoonk.energy
    val shape = RoundedCornerShape(ZoonkRadius.xl)

    Column(
        Modifier
            .widthIn(max = 448.dp)
            .fillMaxWidth()
            .clip(shape)
            .border(1.dp, line, shape)
            .clearAndSetSemantics {},
    ) {
        Row(
            Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(painterResource(R.drawable.ic_close), null, Modifier.size(20.dp), tint = muted)
            Text(
                title.orEmpty(),
                Modifier.weight(1f),
                style = MaterialTheme.typography.titleSmall,
                textAlign = TextAlign.Center,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Box(
                Modifier
                    .size(36.dp)
                    .clip(CircleShape)
                    .background(energy.copy(alpha = 0.15f))
                    .border(2.dp, energy.copy(alpha = 0.4f), CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Icon(painterResource(R.drawable.ic_bookmark), null, Modifier.size(18.dp), tint = energy)
            }
            Icon(painterResource(if (map) R.drawable.ic_download else R.drawable.ic_more_horiz), null, Modifier.size(20.dp), tint = muted)
        }
        HorizontalDivider(color = line)
        if (map) {
            MapBranches()
        } else {
            Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                listOf(0.66f, 0.92f, 0.8f, 0.5f).forEach { width ->
                    Box(
                        Modifier
                            .fillMaxWidth(width)
                            .height(8.dp)
                            .clip(CircleShape)
                            .background(rule),
                    )
                }
            }
        }
    }
}

@Composable
private fun MapBranches() {
    val color = MaterialTheme.zoonk.kindMindMap
    Canvas(Modifier.fillMaxWidth().height(112.dp)) {
        val scale = minOf(size.width / 240f, size.height / 100f)
        withTransform({
            translate(center.x, center.y)
            scale(scale, scale, Offset.Zero)
        }) {
            for (x in listOf(-1f, 1f)) {
                for (y in listOf(-1f, 1f)) {
                    val path =
                        Path().apply {
                            moveTo(0f, 0f)
                            cubicTo(50f * x, 0f, 30f * x, 30f * y, 80f * x, 30f * y)
                        }
                    drawPath(path, color, style = Stroke(3f))
                    drawRoundRect(color, Offset(x * 86 - 22, y * 30 - 6), Size(44f, 12f), CornerRadius(6f))
                }
            }
            drawRoundRect(color, Offset(-32f, -10f), Size(64f, 20f), CornerRadius(10f))
        }
    }
}
