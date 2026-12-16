package com.zoonk.android.feature.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.MarkedLine
import com.zoonk.android.ui.components.StatusMark

@Composable
fun ChecklistRow(
    label: AnnotatedString,
    done: Boolean,
    modifier: Modifier = Modifier,
    description: String? = null,
) {
    val state = stringResource(if (done) R.string.conversation_goal_done else R.string.conversation_goal_not_yet)
    MarkedLine(
        firstLine = MaterialTheme.typography.bodyMedium,
        mark = { StatusMark(if (done) MarkStatus.Done else MarkStatus.Todo) },
        modifier = modifier.fillMaxWidth().padding(vertical = 10.dp).semantics(mergeDescendants = true) { stateDescription = state },
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(label, style = MaterialTheme.typography.bodyMedium)
            description?.let {
                Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}
