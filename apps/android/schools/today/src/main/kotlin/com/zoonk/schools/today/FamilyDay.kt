package com.zoonk.schools.today

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.schools.api.models.ListChildrenOutputInner
import com.zoonk.schools.api.models.ListMeetingsTogetherOutputInner
import com.zoonk.schools.api.models.ListQuestionsOutputInner
import com.zoonk.schools.api.models.WhoAmIOutputSchoolsInner
import com.zoonk.schools.data.FamilyDay
import com.zoonk.schools.ui.ComingDays
import com.zoonk.schools.ui.Face
import com.zoonk.schools.ui.SchoolLine
import com.zoonk.schools.ui.ShownSchool
import com.zoonk.schools.ui.TodayMark
import com.zoonk.android.R as ZoonkR

/** What a family's day opens and answers, which its own module draws. */
class FamilyOnToday(
    val question: @Composable (ListQuestionsOutputInner) -> Unit,
    val meetings: @Composable (List<ListMeetingsTogetherOutputInner>) -> Unit,
    val onOpenChild: (childId: String) -> Unit,
    /** All there is about a family's only child, with the questions Today asks already. */
    val child: @Composable (ListChildrenOutputInner, asked: Set<String>) -> Unit,
)

/**
 * What needs an answer, then each child, from every school they go to. A parent with one child has all there is about them right
 * here, and someone who also works at a school finds each under their own day.
 */
@Composable
internal fun FamilyDay(
    day: FamilyDay,
    schools: List<WhoAmIOutputSchoolsInner>,
    on: FamilyOnToday,
    isOnly: Boolean,
) {
    day.asked.forEach { question -> key(question.deliveryId) { on.question(question) } }
    day.together
        .groupBy { it.schoolId }
        .values
        .forEach { picks -> on.meetings(picks) }
    val isOneChild = isOnly && day.children.size == 1
    day.children.forEach { child ->
        key(child.id) {
            val open = { on.onOpenChild(child.id) }
            ChildSection(child, schools.firstOrNull { it.id == child.schoolId }, onOpen = open.takeUnless { isOneChild })
            if (isOneChild) on.child(child, day.questions.map { it.deliveryId }.toSet())
        }
    }
}

/** One child, their school, whether they're there today and what's coming. */
@Composable
private fun ChildSection(
    child: ListChildrenOutputInner,
    school: WhoAmIOutputSchoolsInner?,
    /** Null where all there is about them is under it. */
    onOpen: (() -> Unit)?,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        val row =
            if (onOpen == null) {
                Modifier.padding(vertical = 8.dp)
            } else {
                Modifier
                    .bleed(8.dp)
                    .clip(RoundedCornerShape(ZoonkRadius.xl))
                    .clickable(role = Role.Button, onClick = onOpen)
                    .padding(8.dp)
            }
        Row(row.fillMaxWidth(), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
            Face(child.initials, size = 48.dp * glyphScale())
            Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) {
                Text(child.name, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
                SchoolLine(school?.let { ShownSchool(it.name, it.color, it.crestUrl) }, child.className)
            }
            TodayMark(child.today, school?.timeZone ?: "UTC")
            if (onOpen != null) MarkIcon(ZoonkR.drawable.ic_row_chevron, size = 16.dp, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        ComingDays(child)
    }
}
