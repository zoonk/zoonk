package com.zoonk.schools.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.WHOLE_HEADLINE
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListTalksOutputInner
import com.zoonk.schools.api.models.ListTodayOutputSchoolsInner
import com.zoonk.schools.api.models.WhoAmIOutputSchoolsInner
import com.zoonk.android.R as ZoonkR

private val FACE = 40.dp

@Composable
fun talkName(
    name: String,
    child: String?,
    relation: String?,
    isTeacher: Boolean = false,
): String {
    if (child == null) return name
    if (isTeacher) return stringResource(R.string.school_family_teacher, name, child)
    val label =
        when (relation) {
            "aunt" -> R.string.school_messages_aunt
            "father" -> R.string.school_messages_father
            "grandfather" -> R.string.school_messages_grandfather
            "grandmother" -> R.string.school_messages_grandmother
            "guardian" -> R.string.school_messages_guardian
            "mother" -> R.string.school_messages_mother
            "uncle" -> R.string.school_messages_uncle
            else -> R.string.school_messages_about
        }
    return stringResource(label, name, child)
}

/** One conversation: with whom, the last thing said, by whom and when. */
@Composable
fun TalkRow(
    talk: ListTalksOutputInner,
    school: WhoAmIOutputSchoolsInner?,
    /** The list has more than one school, so each says its own. */
    isSeveral: Boolean,
    isTeacher: Boolean = false,
    onOpen: () -> Unit,
) {
    val name = talk.audience?.let { audienceName(it) } ?: talk.name ?: school?.name.orEmpty()
    ListRow(
        headline = { Text(if (talk.audience == null) talkName(name, talk.children.firstOrNull(), talk.relation, isTeacher) else name) },
        onClick = onOpen,
        leading = { Who(talk, school) },
        supporting = {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                LastWords(talk)
                if (isSeveral && school != null) SchoolLine(school.shown, className = null, isInRow = true)
            }
        },
        meta = { LastWhen(talk, school?.timeZone ?: "UTC") },
        headlineBasis = WHOLE_HEADLINE,
    )
}

/** The other person, a group for a message to many, or the school when it wrote itself. */
@Composable
private fun Who(
    talk: ListTalksOutputInner,
    school: WhoAmIOutputSchoolsInner?,
) {
    val size = FACE * glyphScale()
    val initials = talk.initials
    when {
        initials != null -> {
            PersonFace(talk.withId ?: talk.id, initials, size = size)
        }

        talk.audience?.className != null -> {
            ClassCircle(talk.audience?.className.orEmpty(), size = size, isNamed = true)
        }

        talk.audience != null -> {
            Box(
                Modifier.size(size).background(MaterialTheme.colorScheme.surfaceContainerHigh, CircleShape),
                contentAlignment = Alignment.Center,
            ) { MarkIcon(ZoonkR.drawable.ic_group, tint = MaterialTheme.colorScheme.onSurface) }
        }

        school != null -> {
            SchoolCrest(school.shown, size = FACE)
        }
    }
}

val WhoAmIOutputSchoolsInner.shown get() = ShownSchool(name, color, crestUrl)

val ListTodayOutputSchoolsInner.shown get() = ShownSchool(name, color, crestUrl)
