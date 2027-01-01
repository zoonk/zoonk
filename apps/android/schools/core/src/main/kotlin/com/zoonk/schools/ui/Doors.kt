package com.zoonk.schools.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.keyboardRing
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.LessonIcon
import com.zoonk.schools.R
import com.zoonk.android.R as ZoonkR

@Composable
fun CountMark(
    count: Int,
    label: String,
    modifier: Modifier = Modifier,
    needed: Boolean = false,
) {
    if (count <= 0) return
    Box(
        modifier
            .background(if (needed) MaterialTheme.zoonk.warning else MaterialTheme.colorScheme.onSurface, CircleShape)
            .defaultMinSize(24.dp, 24.dp)
            .padding(horizontal = 6.dp, vertical = 2.dp)
            .clearAndSetSemantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) {
        Text(
            count.toString(),
            color = if (needed) Color.Black else MaterialTheme.colorScheme.surface,
            style = MaterialTheme.typography.labelMedium,
        )
    }
}

@Composable
internal fun SchoolGrid(
    least: Dp,
    gap: Dp,
    modifier: Modifier,
    content: @Composable () -> Unit,
) {
    Layout(content, modifier.fillMaxWidth()) { tiles, constraints ->
        val space = gap.roundToPx()
        val width = constraints.maxWidth
        val count = ((width + space) / ((least * fontScale.coerceAtLeast(1f)).roundToPx() + space)).coerceIn(1, 7)
        val cell = (width - (count - 1) * space) / count
        val rows =
            tiles.chunked(count).map { row ->
                val height = row.maxOf { it.maxIntrinsicHeight(cell) }
                row.map { it.measure(Constraints.fixed(cell, height)) }
            }
        layout(width, rows.sumOf { it.first().height } + space * (rows.size - 1).coerceAtLeast(0)) {
            var y = 0
            for (row in rows) {
                row.forEachIndexed { index, tile -> tile.placeRelative(index * (cell + space), y) }
                y += row.first().height + space
            }
        }
    }
}

@Composable
fun Doors(
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) = SchoolGrid(144.dp, 12.dp, modifier, content)

/** One extra card takes the place of “1 more”. Each list keeps its own expansion across navigation. */
@Composable
fun <T> FirstCards(
    cards: List<T>,
    most: Int = 11,
    card: @Composable (T) -> Unit,
) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    val count = if (!expanded && cards.size > most + 1) most else cards.size
    for (index in 0 until count) card(cards[index])
    if (count < cards.size) MoreCard(cards.size - count) { expanded = true }
}

@Composable
fun MoreCard(
    count: Int,
    onClick: () -> Unit,
) {
    Door(
        stringResource(R.string.school_look_more, count),
        art = { size ->
            Box(
                Modifier.size(size * 0.7f).background(MaterialTheme.colorScheme.surface, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    painterResource(ZoonkR.drawable.ic_more_horiz),
                    contentDescription = null,
                    modifier = Modifier.size(size * 0.45f),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        },
        onClick = onClick,
    )
}

@Composable
fun Door(
    title: String?,
    kind: PictureKind = PictureKind.Lesson,
    line: String? = null,
    picture: LessonIcon? = null,
    art: (@Composable (Dp) -> Unit)? = null,
    count: Int = 0,
    countLabel: String = count.toString(),
    needed: Boolean = false,
    locked: Boolean = false,
    picked: Boolean = false,
    done: Boolean = false,
    unwritten: Boolean = false,
    mark: (@Composable () -> Unit)? = null,
    detail: (@Composable () -> Unit)? = null,
    onClick: (() -> Unit)? = null,
) {
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val colors = MaterialTheme.colorScheme
    val spoken =
        when {
            picked -> stringResource(R.string.school_look_picked)
            done -> stringResource(R.string.school_attendance_done)
            locked -> stringResource(R.string.school_look_locked)
            else -> null
        }
    Box(
        Modifier
            .then(if (onClick == null) Modifier else Modifier.keyboardRing(shape))
            .clip(shape)
            .background(if (picked) colors.tertiary.copy(alpha = 0.14f) else colors.surfaceContainerHigh.copy(alpha = 0.7f))
            .then(if (onClick == null) Modifier else Modifier.clickable(role = Role.Button, onClick = onClick))
            .semantics(mergeDescendants = true) { spoken?.let { stateDescription = it } },
        contentAlignment = if (title == null && line == null) Alignment.Center else Alignment.TopStart,
    ) {
        Column(
            Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Box(Modifier.size(72.dp), contentAlignment = Alignment.Center) {
                if (art == null) KindPicture(kind, picture = picture, unwritten = unwritten) else art(72.dp)
            }
            if (title != null || line != null) Spacer(Modifier.height(20.dp))
            if (title != null) WholeWordsText(title, MaterialTheme.typography.titleSmall, textAlign = TextAlign.Center)
            line?.let {
                Text(
                    it,
                    Modifier.padding(top = 4.dp),
                    color = colors.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                    textAlign = TextAlign.Center,
                )
            }
            if (detail != null) {
                Spacer(Modifier.height(8.dp))
                detail()
            }
        }
        Box(Modifier.align(Alignment.TopEnd).padding(10.dp)) {
            when {
                locked -> Icon(painterResource(ZoonkR.drawable.ic_lock), null, Modifier.size(18.dp))
                done || picked -> DoneMark()
                mark != null -> mark()
                count > 0 -> CountMark(count, countLabel, needed = needed)
            }
        }
    }
}

fun isClassNameCut(name: String): Boolean = classMark(name) != name.filterNot { it.isWhitespace() }

@Composable
fun ClassCard(
    name: String,
    about: String?,
    line: String?,
    state: CircleState,
    crest: ShownSchool? = null,
    onOpen: () -> Unit,
) {
    val cut = isClassNameCut(name)
    Door(
        if (cut) name else about,
        line = line,
        art = {
            ClassCircle(
                name,
                size = it,
                isNamed = cut,
                plainColor = MaterialTheme.colorScheme.surface,
                state = state,
                crest = crest,
            )
        },
        onClick = onOpen,
    )
}

data class WaitingThing(
    val title: String,
    val kind: PictureKind = PictureKind.Lesson,
    val line: String? = null,
    val picture: LessonIcon? = null,
    val art: (@Composable (Dp) -> Unit)? = null,
    val crest: ShownSchool? = null,
    val classState: CircleState? = null,
    val open: () -> Unit,
)

@Composable
fun WaitingCards(
    things: List<WaitingThing>,
    more: () -> Unit,
) {
    if (things.isEmpty()) return
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val cards = maxWidth >= 512.dp * LocalDensity.current.fontScale.coerceAtLeast(1f)
        val limit = if (cards) 3 else 2
        val shown =
            if (things.size <= 3) {
                things
            } else {
                things.take(limit) +
                    WaitingThing(
                        stringResource(R.string.school_look_more, things.size - limit),
                        art = { Icon(painterResource(ZoonkR.drawable.ic_more_horiz), null, Modifier.size(it * 0.6f)) },
                        open = more,
                    )
            }
        if (cards) {
            Doors {
                for (thing in shown) {
                    if (thing.classState != null) {
                        ClassCard(thing.title, null, thing.line, thing.classState, thing.crest, thing.open)
                    } else {
                        Door(thing.title, line = thing.line, art = { thing.Art(it) }, onClick = thing.open)
                    }
                }
            }
        } else {
            WaitingList(shown)
        }
    }
}

@Composable
private fun WaitingThing.Art(size: Dp) {
    if (classState != null) {
        ClassCircle(title, size = size, state = classState, crest = crest, isNamed = true)
        return
    }
    Box(Modifier.size(size), contentAlignment = Alignment.Center) {
        val drawing = art
        if (drawing == null) KindPicture(kind, size, picture = picture) else drawing(size)
        crest?.let { SchoolCrest(it, Modifier.align(Alignment.BottomStart), size = size * 0.4f, isNamed = true) }
    }
}

@Composable
fun WaitingList(things: List<WaitingThing>) {
    Column(Modifier.bleed(16.dp), Arrangement.spacedBy(4.dp)) {
        for (thing in things) {
            ListRow(
                headline = { Text(thing.title) },
                leading = { thing.Art(40.dp) },
                supporting = thing.line?.let { { Text(it) } },
                onClick = thing.open,
            )
        }
    }
}
