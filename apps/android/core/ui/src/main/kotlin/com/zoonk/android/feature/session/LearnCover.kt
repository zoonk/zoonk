package com.zoonk.android.feature.session

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.steps.LessonIconImage
import com.zoonk.android.ui.characters.Trickster
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.ROW_PICTURE_SIZE
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.color
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.LessonIcon

data class Cover(
    val title: String,
    val line: String,
    val kind: LearnKind?,
    val picture: LessonIcon? = null,
    val held: Boolean = false,
)

@Composable
fun Cover.startLabel() = stringResource(if (kind == LearnKind.Challenge) R.string.story_fight else R.string.session_next_start)

data class CoverAction(
    val label: String,
    val onClick: () -> Unit,
    val busy: Boolean = false,
    val enabled: Boolean = true,
)

@Composable
fun LearnCover(
    cover: Cover,
    action: CoverAction?,
    modifier: Modifier = Modifier,
    second: CoverAction? = null,
    progress: Float? = null,
) {
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val wide = maxWidth >= 560.dp
        // The words keep the width they read well in, and the picture takes the rest.
        val roomy = maxWidth >= 768.dp
        val words: @Composable () -> Unit = {
            WholeWordsText(
                cover.title,
                modifier = Modifier.semantics { heading() },
                style = if (wide) MaterialTheme.typography.titleLarge else MaterialTheme.zoonkType.sheetTitle,
            )
            Text(
                cover.line,
                Modifier.fillMaxWidth().padding(top = if (wide) 8.dp else 4.dp),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = if (wide) MaterialTheme.typography.bodyLarge else MaterialTheme.typography.bodyMedium,
                overflow = TextOverflow.Ellipsis,
                maxLines =
                    when {
                        LocalDensity.current.fontScale > 1f -> Int.MAX_VALUE
                        wide -> 3
                        else -> 2
                    },
                minLines = 2,
            )
        }
        if (wide) {
            Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(28.dp)) {
                CoverArt(cover, Modifier.weight(1f).fillMaxHeight().clip(RoundedCornerShape(ZoonkRadius.xl)), progress)
                Column(
                    (if (roomy) Modifier.width(384.dp) else Modifier.weight(1f))
                        .heightIn(min = 208.dp)
                        .fillMaxHeight()
                        .padding(vertical = 6.dp),
                ) {
                    words()
                    Spacer(Modifier.weight(1f).heightIn(min = 16.dp))
                    if (action != null) CoverActions(action, second)
                }
            }
        } else {
            val height =
                with(LocalDensity.current) {
                    (
                        LocalWindowInfo.current.containerSize.height
                            .toDp() * 0.18f
                    ).coerceIn(104.dp, 152.dp)
                }
            Column {
                CoverArt(cover, Modifier.bleed(pageMargin()).fillMaxWidth().height(height), progress, minOf(112.dp, height * 0.82f))
                Spacer(Modifier.height(16.dp))
                words()
                Spacer(Modifier.height(14.dp))
                if (action != null) CoverActions(action, second)
            }
        }
    }
}

@Composable
private fun CoverActions(
    action: CoverAction,
    second: CoverAction?,
) {
    Layout(
        content = {
            second?.let {
                OutlinedButton(it.onClick, enabled = it.enabled, busy = it.busy, size = ButtonSize.Large) {
                    Text(it.label, textAlign = TextAlign.Center)
                }
            }
            Button(action.onClick, enabled = action.enabled, busy = action.busy, size = ButtonSize.Large) {
                Text(action.label, textAlign = TextAlign.Center)
            }
        },
    ) { buttons, constraints ->
        val gap = 10.dp.roundToPx()
        val width = constraints.maxWidth
        val half = (width - gap) / 2
        val beside = buttons.size == 2 && buttons.all { it.maxIntrinsicWidth(Constraints.Infinity) <= half }
        val placed = buttons.map { it.measure(Constraints.fixedWidth(if (beside) half else width)) }
        val height = if (beside) placed.maxOf { it.height } else placed.sumOf { it.height } + gap * (placed.size - 1)
        layout(width, height) {
            placed.first().placeRelative(0, 0)
            if (placed.size == 2) placed.last().placeRelative(if (beside) width - half else 0, height - placed.last().height)
        }
    }
}

@Composable
internal fun CoverArt(
    cover: Cover,
    modifier: Modifier,
    progress: Float? = null,
    size: Dp = 112.dp,
) {
    val colors = MaterialTheme.colorScheme
    val kind = cover.kind
    val tint =
        when {
            cover.held -> colors.surfaceContainerHighest.copy(alpha = 0.6f)
            kind == LearnKind.Challenge -> MaterialTheme.zoonk.trickster.copy(alpha = 0.13f)
            kind == null || kind == LearnKind.Lesson -> colors.tertiary.copy(alpha = 0.14f)
            else -> kind.color.copy(alpha = 0.15f)
        }
    Box(modifier.background(tint), contentAlignment = Alignment.Center) {
        when (kind) {
            LearnKind.Lesson -> {
                LessonPicture(cover.picture, size, cover.held)
            }

            LearnKind.Challenge -> {
                Trickster(Modifier.size(size), face = true)
            }

            null -> {
                Icon(painterResource(R.drawable.ic_flag), null, Modifier.size(64.dp), tint = colors.tertiary)
            }

            else -> {
                Icon(
                    painterResource(kind.icon),
                    null,
                    Modifier.size(
                        if (kind ==
                            LearnKind.Conversation
                        ) {
                            64.dp
                        } else {
                            56.dp
                        },
                    ),
                    tint = kind.color,
                )
            }
        }
        if (progress != null) Meter(progress, Modifier.align(Alignment.BottomCenter), height = 4.dp)
    }
}

@Composable
fun LessonPicture(
    picture: LessonIcon?,
    size: Dp,
    outline: Boolean,
) {
    val ink = MaterialTheme.colorScheme.onSurface
    if (picture == null) {
        Icon(
            painterResource(LearnKind.Lesson.icon),
            null,
            Modifier.size(minOf(size, 56.dp)),
            tint = LearnKind.Lesson.color,
        )
    } else {
        LessonIconImage(picture, size, ink = ink.takeIf { outline })
    }
}

data class StageLesson(
    val title: String,
    val picture: LessonIcon?,
    val done: Boolean,
    val onClick: (() -> Unit)? = null,
)

@Composable
fun StageRows(
    lessons: List<StageLesson>,
    modifier: Modifier = Modifier,
) {
    Column(modifier.bleed(LIST_ITEM_INSET)) {
        for (lesson in lessons.sortedBy { it.done }) {
            ListRow(
                headline = {
                    Text(lesson.title, color = if (lesson.done) MaterialTheme.colorScheme.onSurfaceVariant else Color.Unspecified)
                },
                leading = { LessonPicture(lesson.picture, ROW_PICTURE_SIZE, !lesson.done) },
                leadingIsGlyph = false,
                stateDescription = if (lesson.done) stringResource(R.string.plan_done) else null,
                trailing =
                    if (lesson.done) {
                        { DoneMark(Modifier.offset(x = 3.dp * glyphScale())) }
                    } else {
                        null
                    },
                chevron = false,
                onClick = lesson.onClick,
            )
        }
    }
}

@Composable
fun PathStop.cover(): Cover {
    val description =
        when (kind) {
            StopKind.Trickster -> {
                stringResource(R.string.learn_trickster_line)
            }

            StopKind.Review -> {
                questions?.let { pluralStringResource(R.plurals.learn_review_line, it, it) }
            }

            StopKind.Mock, StopKind.Test, StopKind.Essay -> {
                listOfNotNull(
                    minutes?.let {
                        formatMinutes(it, currentLocale())
                    },
                    stopQuestionCount(this),
                ).factsLine()
            }

            else -> {
                line ?: stopLine(this)
            }
        }
    return Cover(stopTitle(this), description.orEmpty(), kind.learnKind, picture, held = hold != null)
}
