package com.zoonk.schools.student.certificates

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import java.time.LocalDate
import com.zoonk.android.R as ZoonkR

/** A course finished, as the paper that says so. */
@Composable
internal fun DrawnCertificate(
    name: String,
    title: String,
    day: LocalDate,
    modifier: Modifier = Modifier,
) {
    OutlinedCard(modifier.fillMaxWidth()) {
        Column(
            Modifier
                .padding(10.dp)
                .fillMaxWidth()
                .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(ZoonkRadius.sm))
                .padding(horizontal = 20.dp, vertical = 32.dp)
                .semantics(mergeDescendants = true) {},
            Arrangement.spacedBy(8.dp),
            Alignment.CenterHorizontally,
        ) {
            Icon(
                painterResource(ZoonkR.drawable.ic_workspace_premium),
                contentDescription = null,
                Modifier.size(32.dp),
                MaterialTheme.colorScheme.tertiary,
            )
            Text(
                stringResource(R.string.school_certificate_kind),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
            Text(name, textAlign = TextAlign.Center, style = MaterialTheme.typography.headlineSmall)
            Text(title, textAlign = TextAlign.Center, style = MaterialTheme.typography.titleMedium)
            Text(
                formatDate(day, currentLocale(), DateStyle.LongYear),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.zoonkType.data,
            )
        }
    }
}
