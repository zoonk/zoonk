package com.zoonk.android.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.zoonk

enum class AnswerMark { Right, Wrong, Almost, Done }

/**
 * Main's `AnswerMarks`: a task's answers as marks in the order they were given, for a readout's figure. Blue right, red
 * wrong, amber part right, neutral where an answer has no verdict. Where the screen celebrates they fill in as one
 * meter, once, after [delayMillis]. Decorative: the readout's words say the count.
 */
@Composable
fun AnswerMarks(
    marks: List<AnswerMark>,
    modifier: Modifier = Modifier,
    delayMillis: Int = 0,
) {
    val arrives = celebrates()
    val fill = remember { Animatable(if (arrives) 0f else 1f) }
    LaunchedEffect(arrives) {
        if (arrives) fill.animateTo(1f, tween(ZoonkMotion.FILL_MILLIS, delayMillis, ZoonkMotion.EaseOut))
    }
    val crowded = marks.size > ROOMY_MARKS
    val colors =
        mapOf(
            AnswerMark.Right to MaterialTheme.colorScheme.tertiary,
            AnswerMark.Wrong to MaterialTheme.zoonk.destructive.copy(alpha = WRONG_ALPHA),
            AnswerMark.Almost to MaterialTheme.zoonk.warning,
            AnswerMark.Done to MaterialTheme.colorScheme.onSurface.copy(alpha = DONE_ALPHA),
        )

    Row(
        modifier
            .clearAndSetSemantics {}
            .height(24.dp)
            .then(if (crowded) Modifier.width(112.dp) else Modifier)
            .drawWithContent {
                clipRect(right = size.width * fill.value) { this@drawWithContent.drawContent() }
            },
        horizontalArrangement = Arrangement.spacedBy(if (crowded) 1.dp else 4.dp),
    ) {
        marks.forEach { mark ->
            Box(
                Modifier
                    .fillMaxHeight()
                    .then(if (crowded) Modifier.weight(1f) else Modifier.width(10.dp))
                    .background(colors.getValue(mark), RoundedCornerShape(2.dp)),
            )
        }
    }
}

/** Main's `FixedMarks`: mistakes fixed in a practice, one blue check each, five at most; the words under it carry the count. */
@Composable
fun FixedMarks(
    count: Int,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier.clearAndSetSemantics {},
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        repeat(count.coerceAtMost(MOST_FIXED)) {
            Box(Modifier.size(28.dp).background(MaterialTheme.colorScheme.tertiary, CircleShape), contentAlignment = Alignment.Center) {
                Icon(painterResource(R.drawable.ic_check), null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.background)
            }
        }
    }
}

/** As many marks as a phone's readout holds at full width; more share the same room, thinner. */
private const val ROOMY_MARKS = 12
private const val MOST_FIXED = 5
private const val WRONG_ALPHA = 0.7f
private const val DONE_ALPHA = 0.25f
