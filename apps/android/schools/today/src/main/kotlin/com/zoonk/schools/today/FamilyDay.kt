package com.zoonk.schools.today

import androidx.compose.foundation.background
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.scaffold.BottomBar
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListChildrenOutputInner
import com.zoonk.schools.api.models.WhoAmIOutputSchoolsInner
import com.zoonk.schools.data.FamilyDay
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.PAGE_WIDTH
import com.zoonk.schools.ui.PersonFace
import com.zoonk.schools.ui.SchoolLine
import com.zoonk.schools.ui.ShownSchool
import com.zoonk.schools.ui.TodayMark
import com.zoonk.android.R as ZoonkR

/** What a family's day opens and answers, which its own module draws. */
class FamilyOnToday(
    val questions: @Composable (FamilyDay) -> Unit,
    val onAway: (childId: String) -> Unit,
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
    on.questions(day)
    val schoolOf: (ListChildrenOutputInner) -> WhoAmIOutputSchoolsInner? = { child -> schools.firstOrNull { it.id == child.schoolId } }
    val only = day.children.singleOrNull().takeIf { isOnly }
    if (only != null) {
        ChildSection(only, schoolOf(only), showSchool = false, onOpen = null)
        on.child(only, day.questions.map { it.deliveryId }.toSet())
        return
    }
    val severalSchools = day.children.distinctBy { it.schoolId }.size > 1
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        day.children.forEach { child ->
            key(child.id) { ChildSection(child, schoolOf(child), severalSchools) { on.onOpenChild(child.id) } }
        }
    }
}

/** Says who won't be at school, where a phone's thumb is. Once no child has a day with classes left, there's nothing to say. */
@Composable
internal fun FamilyAwayBar(
    day: FamilyDay,
    onAway: (childId: String) -> Unit,
) {
    val eligible = day.children.filter { it.nextClassDay != null }
    if (eligible.isEmpty()) return
    val only = eligible.singleOrNull()
    var choosing by rememberSaveable { mutableStateOf(false) }
    if (choosing && only == null) {
        TitledSheet(title = stringResource(R.string.school_family_who_away), onDismiss = { choosing = false }) {
            Doors {
                eligible.forEach { child ->
                    Door(child.name, art = { PersonFace(child.id, child.initials, size = it) }) {
                        choosing = false
                        onAway(child.id)
                    }
                }
            }
        }
    }
    BottomBar(columnWidth = PAGE_WIDTH) {
        TaskActionBar {
            TaskActions { main ->
                OutlinedButton(onClick = { if (only == null) choosing = true else onAway(only.id) }, modifier = main) {
                    Text(
                        if (only == null) {
                            stringResource(R.string.school_family_somebody_away)
                        } else {
                            stringResource(R.string.school_family_name_away, only.name)
                        },
                    )
                }
            }
        }
    }
}

/** One child, their school, whether they're there today and what's coming. */
@Composable
private fun ChildSection(
    child: ListChildrenOutputInner,
    school: WhoAmIOutputSchoolsInner?,
    showSchool: Boolean,
    /** Null where all there is about them is under it. */
    onOpen: (() -> Unit)?,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        val row =
            if (onOpen == null) {
                Modifier.padding(vertical = 8.dp)
            } else {
                Modifier
                    .clip(RoundedCornerShape(ZoonkRadius.xl))
                    .background(MaterialTheme.colorScheme.surfaceContainerHigh.copy(alpha = 0.7f))
                    .clickable(role = Role.Button, onClick = onOpen)
                    .padding(16.dp)
            }
        Row(row.fillMaxWidth(), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
            PersonFace(child.id, child.initials, size = 48.dp * glyphScale())
            Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) {
                Text(child.name, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
                TodayMark(child.today, school?.timeZone ?: "UTC")
                if (showSchool) SchoolLine(school?.let { ShownSchool(it.name, it.color, it.crestUrl) }, child.className)
            }
            if (onOpen != null) MarkIcon(ZoonkR.drawable.ic_row_chevron, size = 16.dp, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}
