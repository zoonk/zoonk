package com.zoonk.android.feature.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.brands.BrandMark
import com.zoonk.android.ui.components.CompanyMark
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import java.time.Instant
import java.time.ZoneId

/**
 * Main's `CompanyLessonsNotice`: a company's month reached its limit, and the day its lessons are back ([backAt], in
 * milliseconds). Until then the goal's lessons are on the learner's own plan.
 */
@Composable
internal fun CompanyLessonsBack(
    company: BrandMark,
    backAt: Long,
    modifier: Modifier = Modifier,
) {
    val day = Instant.ofEpochMilli(backAt).atZone(ZoneId.systemDefault()).toLocalDate()
    OutlinedCard(modifier.fillMaxWidth()) {
        Row(
            Modifier.padding(16.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            CompanyMark(company, size = companyMarkSize(28.dp))
            Text(
                stringResource(R.string.brands_lessons_back, company.name, formatDate(day, currentLocale(), DateStyle.DayMonth)),
                style = MaterialTheme.typography.titleSmall,
            )
        }
    }
}
