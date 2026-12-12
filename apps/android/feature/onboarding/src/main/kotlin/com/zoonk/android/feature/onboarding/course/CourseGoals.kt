package com.zoonk.android.feature.onboarding.course

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.GoalLimitReason
import com.zoonk.android.feature.onboarding.goalLimitGateWords
import com.zoonk.android.ui.components.GoalMark
import com.zoonk.api.models.LearnerSummaryGoal

@Composable
fun CourseGoals(
    goals: List<LearnerSummaryGoal>,
    courseTitle: String,
    limit: GoalLimitReason? = null,
    showHint: Boolean = true,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        val style = MaterialTheme.typography.bodySmall
        val muted = MaterialTheme.colorScheme.onSurfaceVariant
        goals.forEach { goal ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                GoalMark(goal.displayName, goal.languageFlag)
                Text(goal.displayName, style = style, fontWeight = FontWeight.Medium)
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(painterResource(R.drawable.ic_add), contentDescription = null, modifier = Modifier.size(18.dp))
            Text(courseTitle, style = style, fontWeight = FontWeight.SemiBold)
        }
        if (limit != null) {
            val words = goalLimitGateWords(limit)
            words.title?.let { Text(it, color = muted, style = style) }
            words.line?.let { Text(it, color = muted, style = style) }
        } else if (showHint) {
            Text(stringResource(R.string.catalog_switch_back), color = muted, style = style)
        }
    }
}
