package com.zoonk.schools.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.foundation.text.appendInlineContent
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.colorspace.ColorSpaces
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.Placeholder
import androidx.compose.ui.text.PlaceholderVerticalAlign
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.ui.components.GoalRing
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.schools.R
import kotlin.math.cos
import kotlin.math.sin
import com.zoonk.android.R as ZoonkR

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

@Composable
fun PersonFace(
    personId: String,
    initials: String,
    modifier: Modifier = Modifier,
    size: Dp = 40.dp,
) {
    val dark = MaterialTheme.colorScheme.surface.luminance() < 0.5f
    val ground =
        remember(personId, dark) {
            val hash = personId.encodeToByteArray().fold(0) { total, byte -> 31 * total + (byte.toInt() and 255) }
            val angle = Math.toRadians(20.0 + (hash and 7) * 45)
            val chroma = if (dark) 0.034f else 0.028f
            Color(if (dark) 0.36f else 0.92f, chroma * cos(angle).toFloat(), chroma * sin(angle).toFloat(), 1f, ColorSpaces.Oklab)
                .convert(ColorSpaces.Srgb)
        }
    Face(initials, modifier, size, color = ground)
}

data class SchoolPerson(
    val id: String,
    val name: String,
    val short: String = name,
    val alerts: List<String> = emptyList(),
)

/** How much of a picture's side one face takes, when there's one, two or three. */
private val ON_CARD = listOf(0.88f, 0.68f, 0.54f)
private val ON_COVER = listOf(0.9f, 0.82f, 0.7f)

/** The first few of these people where a picture goes. Together they're wider than one, so each can be read. */
@Composable
fun FacesPicture(
    people: List<SchoolPerson>,
    side: Dp,
    onCover: Boolean = false,
) {
    val last = people.size.coerceIn(1, ON_CARD.size) - 1
    val edge = side * (if (onCover) ON_COVER else ON_CARD)[last]
    if (!onCover) return FaceStack(people, edge)
    BoxWithConstraints(contentAlignment = Alignment.Center) {
        // A wide cover's picture has a part of it, with room on both sides.
        val room = minOf(200.dp, maxWidth - 32.dp)
        FaceStack(people, minOf(edge, room / (1f + last * (1f - OVERLAP))))
    }
}

/** The first [most] of these people, overlapped, and when it [countsRest] how many more there are. */
@Composable
fun FaceStack(
    people: List<SchoolPerson>,
    edge: Dp,
    most: Int = ON_CARD.size,
    countsRest: Boolean = false,
) {
    val outline = Modifier.border(2.dp, MaterialTheme.colorScheme.surface, CircleShape)
    Row(Modifier.wrapContentWidth(unbounded = true), Arrangement.spacedBy(edge * -OVERLAP)) {
        for (person in people.take(most)) {
            PersonFace(person.id, initialsOf(person.name), outline, edge)
        }
        if (countsRest && people.size > most) {
            Face("+${people.size - most}", outline, edge, contentColor = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

/** Any more and a face covers the last letter of the one before it. */
private const val OVERLAP = 0.2f

@Composable
fun FaceGrid(
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) = SchoolGrid(74.dp, 6.dp, modifier, content)

/** How far along their learning path a student is, and whether what it was for still asks for a hand once it's done. */
data class PathShare(
    val done: Long,
    val of: Long,
    val stillNeeds: Boolean,
)

@Composable
fun StudentFaces(
    students: List<SchoolPerson>,
    numbers: List<Long> = emptyList(),
    /** By person. Whoever is on none has no ring. */
    paths: Map<String, PathShare> = emptyMap(),
    /** Whoever needs a hand and is on no path for it. */
    waiting: Set<String> = emptySet(),
    onClick: (SchoolPerson) -> Unit,
) {
    FaceGrid {
        students.forEachIndexed { index, student ->
            val number = numbers.getOrNull(index)
            val path = paths[student.id]
            val walked = path?.let { stringResource(R.string.school_path_share, it.done, it.of) }
            val needs =
                when {
                    path?.stillNeeds == true -> stringResource(R.string.school_path_still_needs)
                    student.id in waiting -> stringResource(R.string.school_level_needs_hand)
                    else -> null
                }
            FaceResult(
                student.id,
                initialsOf(student.name),
                name = listOfNotNull(number, student.short).joinToString("  "),
                description = (listOfNotNull(number, student.name, walked, needs) + student.alerts).joinToString(),
                line = null,
                share = path?.let { it.done.toFloat() / it.of.coerceAtLeast(1) },
                keepsRing = true,
                needed = needs != null,
                alerts = student.alerts,
            ) { onClick(student) }
        }
    }
}

/** Somebody to pick among others. Picked, their face turns to ink and has a check. */
@Composable
fun StudentChoice(
    personId: String,
    name: String,
    checked: Boolean,
    short: String = name,
    initials: String = initialsOf(name),
    enabled: Boolean = true,
    onToggle: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    Column(
        Modifier
            .fillMaxWidth()
            .clip(MaterialTheme.shapes.large)
            .toggleable(checked, enabled = enabled, role = Role.Checkbox) { onToggle() }
            .clearAndSetSemantics { contentDescription = name }
            .padding(vertical = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(Modifier.size(FACE_ROOM), contentAlignment = Alignment.Center) {
            val face = FACE_ROOM * 0.82f
            if (checked) {
                Face(initials, size = face, color = colors.onSurface, contentColor = colors.surface)
                FaceCheck(FACE_ROOM, ground = colors.onSurface, ink = colors.surface)
            } else {
                PersonFace(personId, initials, size = face)
            }
        }
        Text(short, style = MaterialTheme.typography.labelMedium, textAlign = TextAlign.Center)
    }
}

private val FACE_ROOM = 60.dp

@Composable
private fun BoxScope.FaceCheck(
    size: Dp,
    ground: Color,
    ink: Color,
) = Icon(
    painterResource(ZoonkR.drawable.ic_check),
    contentDescription = null,
    modifier =
        Modifier
            .align(Alignment.BottomEnd)
            .size(size * 0.36f)
            .background(ground, CircleShape)
            .border(2.dp, MaterialTheme.colorScheme.surface, CircleShape)
            .padding(size * 0.08f),
    tint = ink,
)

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
    answered: Boolean? = null,
    personId: String = fullName,
    alerts: List<String> = emptyList(),
    line: String? = null,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val content = if (tone == FaceTone.Solid) colors.surface else colors.onSurface
    val said = (listOfNotNull(fullName, note, line) + alerts).filter(String::isNotEmpty).joinToString()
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
                FaceTone.Plain -> colors.surfaceContainerHigh.copy(alpha = 0.6f)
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
                PersonFace(personId, initials, Modifier.alpha(if (answered == false) 0.38f else 1f))
                Text(name, style = MaterialTheme.typography.labelMedium, textAlign = TextAlign.Center)
                line?.let { Text(it, style = MaterialTheme.typography.bodySmall, textAlign = TextAlign.Center) }
                for (alert in alerts) {
                    val tint = if (tone == FaceTone.Solid) MaterialTheme.zoonk.inverseWarningText else MaterialTheme.zoonk.warningText
                    Alert(alert, tint)
                }
            }
            mark?.let { Corner(it, content, Modifier.align(Alignment.TopEnd)) }
        }
    }
}

/** What whoever is with them has to know, such as an allergy. */
@Composable
private fun Alert(
    words: String,
    tint: Color,
) = Text(
    buildAnnotatedString {
        appendInlineContent(MARK, " ")
        append(" $words")
    },
    color = tint,
    style = MaterialTheme.typography.labelSmall,
    textAlign = TextAlign.Center,
    maxLines = 4,
    overflow = TextOverflow.Ellipsis,
    inlineContent =
        mapOf(
            MARK to
                InlineTextContent(Placeholder(12.sp, 12.sp, PlaceholderVerticalAlign.TextCenter)) {
                    Icon(painterResource(ZoonkR.drawable.ic_warning), null, Modifier.fillMaxSize(), tint = tint)
                },
        ),
)

private const val MARK = "alert"

@Composable
private fun Corner(
    @DrawableRes icon: Int,
    tint: Color,
    modifier: Modifier,
) = Icon(painterResource(icon), contentDescription = null, modifier.padding(6.dp).size(CORNER * glyphScale()), tint)

private val CORNER: Dp = 14.dp

@Composable
fun ProgressFace(
    personId: String,
    initials: String,
    share: Float?,
    size: Dp,
    /** A whole ring when it's full, where a check would say there's nothing left to do for them. */
    keepsRing: Boolean = false,
    /** Somebody who needs whoever is looking, as an amber dot. */
    needed: Boolean = false,
) {
    val face = size * 0.82f
    val person: @Composable BoxScope.() -> Unit = {
        PersonFace(personId, initials, size = face)
        if (needed) NeededDot(face * 0.2f, Modifier.align(Alignment.TopEnd).padding((size - face) / 2))
    }
    if (share != null && (keepsRing || share < 1f)) {
        GoalRing(share, size = size, content = person)
    } else {
        Box(Modifier.size(size), contentAlignment = Alignment.Center) {
            person()
            if (share != null) FaceCheck(size, MaterialTheme.colorScheme.tertiary, MaterialTheme.colorScheme.onTertiary)
        }
    }
}

@Composable
private fun NeededDot(
    size: Dp,
    modifier: Modifier,
) = Box(
    modifier
        .background(MaterialTheme.colorScheme.surface, CircleShape)
        .padding(2.dp)
        .size(size)
        .background(MaterialTheme.zoonk.warning, CircleShape),
)

@Composable
fun FaceResult(
    personId: String,
    initials: String,
    name: String,
    description: String,
    line: String?,
    share: Float?,
    keepsRing: Boolean = false,
    needed: Boolean = false,
    alerts: List<String> = emptyList(),
    onClick: () -> Unit,
) {
    Column(
        Modifier
            .fillMaxWidth()
            .clip(MaterialTheme.shapes.large)
            .clickable(role = Role.Button, onClick = onClick)
            .clearAndSetSemantics { contentDescription = description }
            .padding(vertical = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        ProgressFace(personId, initials, share, FACE_ROOM, keepsRing, needed)
        Text(name, style = MaterialTheme.typography.labelMedium, textAlign = TextAlign.Center)
        line?.let {
            Text(
                it,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
                textAlign = TextAlign.Center,
            )
        }
        for (alert in alerts) Alert(alert, MaterialTheme.zoonk.warningText)
    }
}
