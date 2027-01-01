package com.zoonk.schools.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.BoxWithConstraintsScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.components.ProgressMark
import com.zoonk.android.ui.components.StudyCover
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.LessonIcon
import com.zoonk.schools.R

enum class CoverGround { Next, Needed, Language, Unwritten, Calm }

@Composable
private fun CoverGround.tint(): Color {
    val colors = MaterialTheme.colorScheme
    return when (this) {
        CoverGround.Next -> colors.tertiary.copy(alpha = 0.14f)
        CoverGround.Needed -> MaterialTheme.zoonk.warning.copy(alpha = 0.17f)
        CoverGround.Language -> MaterialTheme.zoonk.kindConversation.copy(alpha = 0.15f)
        CoverGround.Unwritten, CoverGround.Calm -> colors.surfaceContainerHighest.copy(alpha = 0.6f)
    }
}

/** A card where it has room, and across a phone from edge to edge. */
@Composable
fun BoxWithConstraintsScope.isWideCover(): Boolean = maxWidth >= 512.dp * LocalDensity.current.fontScale.coerceAtLeast(1f)

@Composable
fun SchoolCover(
    title: String,
    kind: PictureKind,
    modifier: Modifier = Modifier,
    line: String? = null,
    /** What the line says, opened by it. */
    onLine: (() -> Unit)? = null,
    picture: LessonIcon? = null,
    ground: CoverGround = CoverGround.Next,
    art: (@Composable (Dp) -> Unit)? = null,
    chip: (@Composable () -> Unit)? = null,
    fields: (@Composable () -> Unit)? = null,
    tag: (@Composable () -> Unit)? = null,
    note: (@Composable () -> Unit)? = null,
    actions: (@Composable () -> Unit)? = null,
) {
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val wide = isWideCover()
        StudyCover(
            wide = wide,
            art = { place, size, width ->
                Box(place.background(ground.tint()), contentAlignment = Alignment.CenterEnd) {
                    Box(if (width == null) Modifier.fillMaxWidth() else Modifier.width(width), contentAlignment = Alignment.Center) {
                        if (art == null) {
                            Box(Modifier.rotate(6f)) { KindPicture(kind, size, picture, ground == CoverGround.Unwritten) }
                        } else {
                            art(size)
                        }
                    }
                }
            },
            tag = tag?.let { { place -> Box(place) { it() } } },
        ) {
            WholeWordsText(
                title,
                if (wide) MaterialTheme.typography.headlineSmall else MaterialTheme.zoonkType.sheetTitle,
                Modifier.semantics { heading() },
            )
            FlowRow(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalArrangement = Arrangement.spacedBy(8.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                val style = if (wide) MaterialTheme.typography.bodyLarge else MaterialTheme.typography.bodyMedium
                if (!line.isNullOrBlank() && onLine != null) {
                    OpenLine(line, style = style, onClick = onLine)
                } else if (!line.isNullOrBlank()) {
                    Text(
                        line,
                        Modifier.padding(top = if (wide) 8.dp else 4.dp, end = 8.dp),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = style,
                    )
                }
                chip?.invoke()
            }
            if (fields != null) {
                Spacer(Modifier.height(16.dp))
                fields()
            }
            if (actions != null) {
                Spacer(Modifier.height(if (wide) 20.dp else 14.dp))
                actions()
            }
            if (note != null) {
                Spacer(Modifier.height(8.dp))
                note()
            }
        }
    }
}

/** A quiet line that opens what it says, such as "3 questions ›". */
@Composable
fun OpenLine(
    words: String,
    modifier: Modifier = Modifier,
    style: TextStyle = MaterialTheme.typography.bodyMedium,
    onClick: () -> Unit,
) {
    Row(
        modifier.clip(MaterialTheme.shapes.small).clickable(role = Role.Button, onClick = onClick).heightIn(min = 48.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(words, Modifier.weight(1f, fill = false), color = MaterialTheme.colorScheme.onSurfaceVariant, style = style)
        ListRowChevron()
    }
}

@Composable
fun CoverButton(
    label: String,
    enabled: Boolean = true,
    busy: Boolean = false,
    /** What it opens is the school's website. */
    inBrowser: Boolean = false,
    onClick: () -> Unit,
) {
    val outside: (@Composable () -> Unit)? = if (inBrowser) ({ InBrowserIcon() }) else null
    Button(onClick, Modifier.fillMaxWidth(), enabled = enabled, busy = busy, trailingIcon = outside, size = ButtonSize.Large) {
        Text(label, textAlign = TextAlign.Center)
    }
}

data class Taken(
    val here: Long,
    val of: Long,
)

@Composable
fun HereChip(
    taken: Taken?,
    onClick: () -> Unit,
) {
    TextButton(onClick, Modifier.background(MaterialTheme.colorScheme.surfaceContainerHigh, CircleShape), shape = CircleShape) {
        if (taken == null) {
            Text(stringResource(R.string.school_today_attendance))
        } else {
            ProgressMark(taken.here.toFloat() / taken.of.coerceAtLeast(1))
            Spacer(Modifier.width(6.dp))
            Text(stringResource(R.string.school_look_here, taken.here, taken.of))
        }
    }
}

@Composable
fun Pager(
    current: Int,
    of: Int,
    onClick: () -> Unit,
) {
    if (of < 2) return
    TextButton(onClick, edge = ButtonEdge.End) {
        Text(stringResource(R.string.school_attendance_here, current, of), color = MaterialTheme.colorScheme.onSurfaceVariant)
        ListRowChevron()
    }
}

@Composable
fun ThingHead(
    title: String,
    modifier: Modifier = Modifier,
    line: String? = null,
    art: (@Composable (Dp) -> Unit)? = null,
    readout: (@Composable () -> Unit)? = null,
) {
    FlowRow(
        modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            art?.invoke(64.dp)
            Column {
                WholeWordsText(title, MaterialTheme.typography.headlineLarge, Modifier.pageTitle())
                line?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant) }
            }
        }
        readout?.invoke()
    }
}

@Composable
fun QuestionPage(
    title: String,
    onBack: (() -> Unit)?,
    modifier: Modifier = Modifier,
    kind: PictureKind? = null,
    line: String? = null,
    art: (@Composable (Dp) -> Unit)? = null,
    top: @Composable RowScope.() -> Unit = {},
    bar: (@Composable ColumnScope.() -> Unit)? = null,
    wide: Boolean = false,
    content: @Composable ColumnScope.() -> Unit,
) {
    StepPage(null, onBack, modifier, actions = top, bar = bar, width = if (wide) PAGE_WIDTH else STEP_WIDTH) {
        Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(16.dp), Alignment.CenterHorizontally) {
            if (art != null) {
                art(96.dp)
            } else if (kind != null) {
                KindPicture(kind, 96.dp)
            }
            WholeWordsText(title, MaterialTheme.typography.headlineMedium, Modifier.pageTitle(), textAlign = TextAlign.Center)
            line?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center) }
        }
        content()
    }
}
