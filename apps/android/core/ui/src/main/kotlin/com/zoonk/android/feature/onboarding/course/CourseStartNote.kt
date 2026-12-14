package com.zoonk.android.feature.onboarding.course

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.GoalLimitReason
import com.zoonk.android.feature.onboarding.goalLimitGateWords

@Composable
fun CourseStartNote(limit: GoalLimitReason? = null) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        val style = MaterialTheme.typography.bodySmall
        val muted = MaterialTheme.colorScheme.onSurfaceVariant
        if (limit != null) {
            val words = goalLimitGateWords(limit)
            words.title?.let { Text(it, color = muted, style = style) }
            words.line?.let { Text(it, color = muted, style = style) }
        } else {
            Text(stringResource(R.string.catalog_switch_back), color = muted, style = style)
        }
    }
}
