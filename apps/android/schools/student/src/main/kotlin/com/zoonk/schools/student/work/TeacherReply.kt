package com.zoonk.schools.student.work

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.input.then
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.QuietDisclosure
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ReplyTeacher
import com.zoonk.schools.api.models.SeeHandInOutputReadForInner
import com.zoonk.schools.api.models.SeeHandInOutputReply
import com.zoonk.schools.api.models.SeeHandInOutputReplyPointsInner
import com.zoonk.schools.api.models.SeeOwnReplyOutput
import com.zoonk.schools.api.models.TextToReadFirst
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.PersonFace
import com.zoonk.schools.ui.initialsOf
import com.zoonk.schools.ui.well
import com.zoonk.android.R as ZoonkR

/** What a teacher wrote back, first on the page it's about. */
@Composable
internal fun TeacherWords(
    words: String,
    teacher: ReplyTeacher?,
) {
    val label = stringResource(R.string.school_work_from_teacher)
    Row(
        Modifier
            .fillMaxWidth()
            .well(16.dp)
            .padding(16.dp)
            .semantics(mergeDescendants = true) { contentDescription = label },
        Arrangement.spacedBy(12.dp),
    ) {
        if (teacher != null) {
            PersonFace(teacher.id, initialsOf(teacher.name))
        } else {
            MarkIcon(ZoonkR.drawable.ic_mail, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            teacher?.let { Text(it.name, style = MaterialTheme.typography.titleSmall) }
            Text(words, style = MaterialTheme.typography.bodyLarge)
        }
    }
}

/** A teacher's words about a lesson or practice, over the answers they read. */
@Composable
internal fun TeacherReply(reply: SeeOwnReplyOutput) {
    TeacherWords(reply.words, reply.from)
    if (reply.answers.isEmpty()) return
    DayRows(reply.answers) { answer ->
        ListRow(
            headline = {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(answer.question, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                    Text(answer.text, style = MaterialTheme.typography.bodyLarge)
                }
            },
            leading = {
                val went = stringResource(if (answer.isRight) ZoonkR.string.questions_right else R.string.school_work_see_again)
                val said = Modifier.semantics { contentDescription = went }
                if (answer.isRight) {
                    MarkIcon(ZoonkR.drawable.ic_check, said, tint = MaterialTheme.colorScheme.tertiary)
                } else {
                    MarkIcon(ZoonkR.drawable.ic_replay, said, tint = MaterialTheme.zoonk.warning)
                }
            },
        )
    }
}

/** What was given to read, open until they start writing: then their own text is what they come for. */
@Composable
internal fun TextsFirst(
    texts: List<TextToReadFirst>,
    startsOpen: Boolean,
) {
    QuietDisclosure(stringResource(R.string.school_work_read_first), startsOpen = startsOpen) {
        Column(Modifier.padding(top = 12.dp), Arrangement.spacedBy(12.dp)) {
            texts.forEach { text ->
                Column(
                    Modifier
                        .fillMaxWidth()
                        .well(16.dp)
                        .padding(16.dp),
                    Arrangement.spacedBy(8.dp),
                ) {
                    Text(text.title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)
                    Text(text.text, style = MaterialTheme.typography.bodyLarge)
                    text.author?.let {
                        Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }
        }
    }
}

/** What the teacher reads a text for, one press away while they write. */
@Composable
internal fun ReadFor(points: List<SeeHandInOutputReadForInner>) {
    QuietDisclosure(stringResource(R.string.school_work_read_for)) {
        Column(Modifier.padding(top = 12.dp), Arrangement.spacedBy(12.dp)) {
            points.forEach { point ->
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(point.criterion, style = MaterialTheme.typography.titleSmall)
                    Text(point.description, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
    }
}

/** What a teacher made of a text, for the student who wrote it: what works first, beside their own words. */
@Composable
internal fun TextReply(
    reply: SeeHandInOutputReply,
    prompt: String,
    text: String,
    showText: Boolean,
) {
    var openId by rememberSaveable { mutableStateOf<String?>(null) }
    val press = { id: String -> openId = id.takeIf { it != openId } }
    Column {
        reply.points.forEachIndexed { index, point ->
            if (index > 0) HorizontalDivider()
            val pressed =
                if (!showText || point.span == null) {
                    Modifier
                } else {
                    Modifier.selectable(openId == point.id, role = Role.Button) { press(point.id) }
                }
            Column(Modifier.fillMaxWidth().then(pressed).padding(vertical = 16.dp), Arrangement.spacedBy(4.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(point.criterion, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                    point.level?.let { LevelBars(it.toInt()) }
                }
                if (point.reason.isNotEmpty()) {
                    Text(point.reason, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
    }
    if (prompt.isNotEmpty()) Text(prompt, style = MaterialTheme.typography.titleMedium)
    if (showText) {
        val written = reply.text.ifEmpty { text }
        if (written.isNotEmpty()) MarkedText(written, reply.points, openId, press)
    }
}

private const val TOP_LEVEL = 4

/** From this level a passage does what was asked. */
private const val WORKS_FROM = 3

/** How much of a point is there, as bars and never as a number: a mark is another page's. */
@Composable
private fun LevelBars(level: Int) {
    val label = stringResource(R.string.school_work_level, level, TOP_LEVEL)
    Row(Modifier.semantics { contentDescription = label }, Arrangement.spacedBy(4.dp)) {
        repeat(TOP_LEVEL) { place ->
            val color = if (place < level) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.surfaceContainerHighest
            Box(Modifier.size(24.dp, 8.dp).background(color, RoundedCornerShape(2.dp)))
        }
    }
}

/** A piece of a text, and the point somebody made about it. */
internal data class TextPiece(
    val start: Int,
    val end: Int,
    val point: SeeHandInOutputReplyPointsInner?,
)

/** Cuts a text where a passage begins or ends, as the web's `cutText` does. Where two meet, the open one shows. */
internal fun cutText(
    length: Int,
    points: List<SeeHandInOutputReplyPointsInner>,
    openId: String?,
): List<TextPiece> {
    val marked =
        points.mapNotNull { point -> point.span?.let { point to it.start.toInt()..it.end.toInt() } }.sortedByDescending {
            it.first.id ==
                openId
        }
    val cuts =
        (
            listOf(0, length) +
                marked.flatMap { (_, span) ->
                    listOf(span.first, span.last)
                }
        ).filter { it <= length }.distinct().sorted()
    val pieces = mutableListOf<TextPiece>()
    for ((start, end) in cuts.zipWithNext()) {
        val point = marked.firstOrNull { (_, span) -> span.first <= start && end <= span.last }?.first
        val last = pieces.lastOrNull()
        // One passage is one shape, even where another begins inside it.
        if (last != null && point != null && last.point?.id == point.id) {
            pieces[pieces.lastIndex] = last.copy(end = end)
        } else {
            pieces += TextPiece(start, end, point)
        }
    }
    return pieces
}

/**
 * A student's words with the passages someone pointed at. Blue does what was asked, amber is where to look again, and pressing one
 * opens its point, so color never says it alone.
 */
@Composable
private fun MarkedText(
    text: String,
    points: List<SeeHandInOutputReplyPointsInner>,
    openId: String?,
    onPress: (String) -> Unit,
) {
    val works = MaterialTheme.colorScheme.tertiary
    val again = MaterialTheme.zoonk.warning
    val plain = MaterialTheme.colorScheme.onSurfaceVariant
    val shown =
        buildAnnotatedString {
            cutText(text.length, points, openId).forEach { (start, end, point) ->
                val words = text.substring(start, end)
                if (point == null) {
                    append(words)
                    return@forEach
                }
                val level = point.level
                val color =
                    if (level == null) {
                        plain
                    } else if (level >= WORKS_FROM) {
                        works
                    } else {
                        again
                    }
                val isOpen = point.id == openId
                val style =
                    SpanStyle(
                        background = color.copy(alpha = if (isOpen) 0.4f else 0.2f),
                        textDecoration = if (isOpen) TextDecoration.Underline else null,
                    )
                withLink(LinkAnnotation.Clickable(point.id, TextLinkStyles(style)) { onPress(point.id) }) { append(words) }
            }
        }
    Text(shown, style = MaterialTheme.typography.bodyLarge.copy(lineHeight = 32.sp))
}
