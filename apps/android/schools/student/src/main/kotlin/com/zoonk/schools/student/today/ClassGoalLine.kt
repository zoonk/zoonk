package com.zoonk.schools.student.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.coerceAtMost
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.StandingBuddy
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.schools.R
import com.zoonk.schools.student.buddy.schoolLook
import com.zoonk.android.R as ZoonkR

/**
 * What a class does together this week: four buddies on one line, going to one flag. It has no number, no name and no days left, so
 * nobody can be behind.
 */
@Composable
internal fun ClassGoalLine(share: Float) {
    val isThere = share >= 1f
    val said = stringResource(R.string.school_goal_share, formatPercent(share.toDouble(), currentLocale()))
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionHeader(stringResource(if (isThere) R.string.school_goal_there else R.string.school_goal_title))
        Column(Modifier.clearAndSetSemantics { contentDescription = said }) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) {
                if (share > 0f) Spacer(Modifier.weight(share.coerceAtMost(1f)))
                Row(horizontalArrangement = Arrangement.spacedBy((-6).dp), verticalAlignment = Alignment.Bottom) {
                    TEAM.forEach {
                        StandingBuddy(
                            schoolLook(it),
                            48.dp,
                            expression = if (isThere) BuddyExpression.Cheer else BuddyExpression.Happy,
                        )
                    }
                }
                if (share < 1f) Spacer(Modifier.weight(1f - share))
                Icon(painterResource(ZoonkR.drawable.ic_flag), contentDescription = null, Modifier.size(24.dp))
            }
            Meter(share, Modifier.fillMaxWidth())
        }
    }
}

/** The order the class's wall shows them in. */
private val TEAM = listOf(BuddyKind.Beep, BuddyKind.Noodle, BuddyKind.Zu, BuddyKind.Otto)
