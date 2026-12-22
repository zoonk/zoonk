package com.zoonk.android.feature.activities.play

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.activities.play.drawing.InstrumentPosition

/** The phone standing on the table, showing what it will ask for first, and the sound reaching it. */
@Composable
fun PlayBridgePicture(
    model: PlaySetModel,
    modifier: Modifier = Modifier,
) {
    val words = rememberPlayWords(model.set)
    val first =
        model.set.parts
            .first()
            .steps
            .firstNotNullOfOrNull { it as? PlayStep.Sounded } ?: return
    val ink = MaterialTheme.colorScheme.onSurface
    val shape = RoundedCornerShape(topStart = 32.dp, topEnd = 32.dp, bottomStart = 26.dp, bottomEnd = 26.dp)

    Column(modifier.fillMaxWidth().clearAndSetSemantics {}, horizontalAlignment = Alignment.CenterHorizontally) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            Canvas(Modifier.size(width = 80.dp, height = 128.dp)) {
                val center = Offset(-size.width * 0.35f, size.height / 2)
                listOf(0.42f, 0.7f, 0.98f).forEach { share ->
                    val radius = size.width * share + size.width * 0.1f
                    drawArc(
                        ink.copy(alpha = 0.25f),
                        -34f,
                        68f,
                        false,
                        center - Offset(radius, radius),
                        Size(radius * 2, radius * 2),
                        style = Stroke(6.dp.toPx(), cap = StrokeCap.Round),
                    )
                }
            }
            Column(
                Modifier
                    .size(width = 176.dp, height = 288.dp)
                    .border(6.dp, ink, shape)
                    .background(MaterialTheme.colorScheme.surface, shape)
                    .padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                StepName(words.name(first), height = 56.dp, width = 140.dp)
                InstrumentPosition(
                    model.set.drawing,
                    first.position,
                    Modifier.weight(1f, fill = false),
                    isFlipped = LocalLeftHanded.current.isOn,
                )
            }
        }
        HorizontalDivider(Modifier.widthIn(max = 448.dp), thickness = 4.dp, color = MaterialTheme.colorScheme.outlineVariant)
    }
}
