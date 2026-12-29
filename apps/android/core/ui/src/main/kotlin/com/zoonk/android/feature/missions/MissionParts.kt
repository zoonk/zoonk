package com.zoonk.android.feature.missions

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk

/** How much of a mission is done: a dash for each step. */
@Composable
fun MissionDashes(
    done: Int,
    total: Int,
) {
    val brain = MaterialTheme.zoonk.brain
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        repeat(total) { index ->
            Box(
                Modifier
                    .weight(1f)
                    .height(6.dp)
                    .clip(CircleShape)
                    .background(if (index < done) brain else track),
            )
        }
    }
}

@Composable
fun CheckDisc() {
    Box(Modifier.size(24.dp * glyphScale()).clip(CircleShape).background(MaterialTheme.zoonk.brain), contentAlignment = Alignment.Center) {
        Icon(
            painterResource(R.drawable.ic_check),
            contentDescription = null,
            Modifier.size(14.dp * glyphScale()),
            tint = MaterialTheme.colorScheme.surface,
        )
    }
}

/** A step of a mission: what it is, whether it's done and, for the [isNext] one, the tint that points at it. [end] is at its end. */
@Composable
fun MissionStepRow(
    label: String,
    @DrawableRes icon: Int,
    isDone: Boolean,
    isNext: Boolean,
    enabled: Boolean,
    onClick: (() -> Unit)?,
    isFaint: Boolean = false,
    end: @Composable () -> Unit,
) {
    val doneLabel = stringResource(R.string.today_step_done)
    Row(
        Modifier
            .fillMaxWidth()
            .padding(vertical = 2.dp)
            .clip(RoundedCornerShape(ZoonkRadius.xl))
            .then(if (isNext) Modifier.background(MaterialTheme.zoonk.brain.copy(alpha = TINT_ALPHA)) else Modifier)
            .then(if (onClick == null) Modifier else Modifier.clickable(enabled = enabled, role = Role.Button, onClick = onClick))
            .semantics { if (isDone) stateDescription = doneLabel }
            .heightIn(min = 52.dp)
            .padding(horizontal = 8.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.width(28.dp * glyphScale()), contentAlignment = Alignment.Center) {
            if (isDone) {
                CheckDisc()
            } else {
                Icon(
                    painterResource(icon),
                    contentDescription = null,
                    Modifier.size(22.dp * glyphScale()),
                    tint = if (isNext) MaterialTheme.zoonk.brainText else MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        Text(
            label,
            Modifier.weight(1f).alpha(if (isFaint) FAINT_ALPHA else 1f),
            color = if (isDone) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
            style = if (isNext) MaterialTheme.typography.titleSmall else MaterialTheme.typography.bodyLarge,
        )
        end()
    }
}

internal const val FAINT_ALPHA = 0.5f
private const val TINT_ALPHA = 0.1f
