package com.zoonk.android.feature.howitworks

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import com.zoonk.android.R
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.isLargeText
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.ExamSubjectWorth

private class WorthRow(
    /** Null for a subject nobody has read yet: a line [lineShare] wide stands for it. */
    val name: String?,
    val questions: Long?,
    val share: Double,
    val lineShare: Float = 0f,
)

/** The subjects with a row of their own. A longer list ends on how many more there are, so none seems left out. */
internal fun List<ExamSubjectWorth>.withRows() = take(if (size > SHOWN) SHOWN - 1 else SHOWN)

/**
 * An exam's subjects by what they count, the first one where a plan starts; only lines while it isn't known. In a drawing
 * it keeps the drawing's size; on a page it grows with the learner's text.
 */
@Composable
fun WorthList(
    worth: List<ExamSubjectWorth>,
    fillAfterMillis: Int = 0,
) {
    val rows =
        if (worth.isEmpty()) {
            UNREAD.map { (share, line) -> WorthRow(name = null, questions = null, share, line) }
        } else {
            worth.withRows().map { WorthRow(it.name, it.questions, it.share) }
        }
    val most = rows.maxOf { it.share }
    val more = (worth.size - rows.size).coerceAtLeast(0)

    Column(Modifier.padding(0.6.em), verticalArrangement = Arrangement.spacedBy(0.1.em)) {
        rows.forEachIndexed { index, row ->
            WorthRow(
                row,
                next = index == 0,
                share =
                    if (most >
                        0
                    ) {
                        (row.share / most).toFloat()
                    } else {
                        0f
                    },
                fillAfterMillis,
            )
        }
        if (more > 0) {
            Text(
                pluralStringResource(R.plurals.how_it_works_more_subjects, more, more),
                Modifier.padding(start = 2.35.em, top = 0.3.em, bottom = 0.2.em),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = drawnText(0.9),
            )
        }
    }
}

@Composable
private fun WorthRow(
    row: WorthRow,
    next: Boolean,
    share: Float,
    fillAfterMillis: Int,
) {
    val ink = MaterialTheme.colorScheme.onSurface
    val fill by rememberArrival(ZoonkMotion.FILL_MILLIS, ZoonkMotion.EaseOut, fillAfterMillis)
    Column(
        Modifier
            .fillMaxWidth()
            .background(if (next) MaterialTheme.colorScheme.surfaceContainerHigh else Color.Transparent, RoundedCornerShape(0.6.em))
            .padding(horizontal = 0.7.em, vertical = 0.3.em)
            .semantics(mergeDescendants = true) {},
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(0.75.em), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.width(0.9.em), contentAlignment = Alignment.Center) { PlaceDot(next) }
            Box(Modifier.weight(1f)) {
                if (row.name == null) {
                    Box(Modifier.padding(vertical = 0.45.em)) { TextLine(row.lineShare) }
                } else {
                    Text(
                        row.name,
                        color = ink,
                        maxLines = if (isLargeText()) Int.MAX_VALUE else 1,
                        overflow = TextOverflow.Ellipsis,
                        style = drawnText(1.0, if (next) FontWeight.SemiBold else FontWeight.Medium, line = 1.4),
                    )
                }
            }
            row.questions?.let {
                Text(
                    pluralStringResource(R.plurals.exam_questions, it.toInt(), it.toInt()),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = drawnText(0.85, line = 1.4).withTabularFigures(),
                )
            }
        }
        Box(
            Modifier
                .padding(start = 1.65.em, top = 0.28.em)
                .fillMaxWidth()
                .height(0.3.em)
                .clip(CircleShape)
                .background(ink.copy(alpha = TRACK_ALPHA)),
        ) {
            Box(
                Modifier
                    .fillMaxWidth(share)
                    .fillMaxHeight()
                    .graphicsLayer {
                        transformOrigin = TransformOrigin(0f, 0.5f)
                        scaleX = fill
                    }.background(if (next) ink else ink.copy(alpha = REST_ALPHA), CircleShape),
            )
        }
    }
}

private const val SHOWN = 6

private val UNREAD = listOf(34.0 to 0.72f, 22.0 to 0.54f, 15.0 to 0.8f, 11.0 to 0.46f, 8.0 to 0.66f)
private const val TRACK_ALPHA = 0.08f
private const val REST_ALPHA = 0.35f
