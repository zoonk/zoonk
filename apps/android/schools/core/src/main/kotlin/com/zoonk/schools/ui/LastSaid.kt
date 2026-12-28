package com.zoonk.schools.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListTalksOutputInner
import java.time.LocalDate
import java.time.ZoneId
import kotlin.time.toJavaInstant

/** The last thing said in a conversation, in a row about it, and whether it was whoever is reading. */
@Composable
fun LastWords(talk: ListTalksOutputInner) {
    val you = stringResource(R.string.school_messages_you)
    val unread = SpanStyle(color = MaterialTheme.colorScheme.onSurface, fontWeight = FontWeight.Medium)
    Text(
        buildAnnotatedString {
            // What went to many is always the reader's own.
            if (talk.isMine && talk.audience == null) append("$you ")
            if (talk.isNew) withStyle(unread) { append(talk.words) } else append(talk.words)
        },
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
    )
}

/** When it was said, by the school's clock, after a dot for something they haven't read: the time today, and the day before that. */
@Composable
fun LastWhen(
    talk: ListTalksOutputInner,
    timeZone: String,
) {
    val at = talk.at.toJavaInstant()
    val zone = ZoneId.of(timeZone)
    val isToday = at.atZone(zone).toLocalDate() == LocalDate.now(zone)
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        if (talk.isNew) {
            val new = stringResource(R.string.school_messages_new)
            Box(Modifier.size(8.dp).background(MaterialTheme.colorScheme.onSurface, CircleShape).semantics { contentDescription = new })
        }
        DayDetail(if (isToday) showSchoolTime(at, timeZone) else showSchoolDay(at, timeZone))
    }
}
