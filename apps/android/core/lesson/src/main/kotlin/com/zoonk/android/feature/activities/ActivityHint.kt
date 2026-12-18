package com.zoonk.android.feature.activities

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.theme.zoonk

/** Main's `ActivityHintRow`: a hint's sentence after its lightbulb, on a pattern tester and a code exercise alike. */
@Composable
fun ActivityHintRow(
    text: String,
    modifier: Modifier = Modifier,
    literalNumbers: Boolean = false,
) {
    val style = MaterialTheme.typography.bodyMedium
    Row(modifier.semantics(mergeDescendants = true) {}, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        LineMarker(style) {
            Icon(
                painterResource(R.drawable.ic_lightbulb),
                contentDescription = null,
                modifier = Modifier.size(16.dp),
                tint = MaterialTheme.zoonk.vizHighlight,
            )
        }
        RichText(text, style = style, literalNumbers = literalNumbers)
    }
}
