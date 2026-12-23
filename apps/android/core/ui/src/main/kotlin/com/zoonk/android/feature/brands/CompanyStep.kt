package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.CompanyMark
import com.zoonk.android.ui.components.companyMarkSize

/** A company's mark and name, over a step about it. */
@Composable
fun CompanyLine(company: BrandMark) {
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
        CompanyMark(company, size = companyMarkSize(28.dp))
        Text(company.name, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.titleSmall)
    }
}

/** Main's `FactList`: what a step says about the learner's own case, one named line at a time. */
@Composable
fun FactList(facts: List<@Composable () -> Unit>) {
    if (facts.isEmpty()) return
    Column {
        facts.forEachIndexed { index, fact ->
            if (index > 0) HorizontalDivider(Modifier.padding(vertical = 12.dp))
            fact()
        }
    }
}

/** Main's `Fact`: a quiet name over what it is, on the onboarding card's own row. */
@Composable
fun Fact(
    label: String,
    content: @Composable () -> Unit,
) {
    Column(
        Modifier.fillMaxWidth().semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
        content()
    }
}

@Composable
fun Fact(
    label: String,
    value: String,
) = Fact(label) { Text(value, fontWeight = FontWeight.Medium, style = MaterialTheme.typography.bodyLarge) }
