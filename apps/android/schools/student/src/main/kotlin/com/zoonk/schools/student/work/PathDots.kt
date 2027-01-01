package com.zoonk.schools.student.work

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.unit.dp
import com.zoonk.schools.R
import com.zoonk.schools.api.models.DayItemPath

/** How many things a path has, and which are done. */
@Composable
internal fun PathDots(path: DayItemPath) {
    val said = stringResource(R.string.school_path_share, path.done, path.of)
    val colors = MaterialTheme.colorScheme
    Row(
        Modifier.clearAndSetSemantics {
            contentDescription = said
            role = Role.Image
        },
        Arrangement.spacedBy(4.dp),
    ) {
        for (index in 0 until path.of) {
            Box(
                Modifier.size(8.dp).then(
                    if (index < path.done) {
                        Modifier.background(colors.tertiary, CircleShape)
                    } else {
                        Modifier.border(1.5.dp, colors.onSurface.copy(alpha = 0.3f), CircleShape)
                    },
                ),
            )
        }
    }
}
