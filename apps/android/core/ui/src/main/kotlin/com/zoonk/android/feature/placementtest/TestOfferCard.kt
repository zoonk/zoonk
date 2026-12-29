package com.zoonk.android.feature.placementtest

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.answerTone
import com.zoonk.android.ui.components.controlInk
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType

/**
 * One way to start, or a level to test (main's `TestOfferCard`): the picked one in the pick's soft fill, the others on their
 * line; a lone card, with no [onPick], has no radio.
 */
@Composable
fun TestOfferCard(
    label: AnnotatedString,
    picked: Boolean,
    onPick: (() -> Unit)?,
    line: AnnotatedString? = null,
    drawn: Map<String, InlineTextContent> = emptyMap(),
    kind: LearnKind? = null,
    minutes: Int? = null,
) {
    val tone = answerTone(picked = picked, result = null)
    val choosable = onPick != null || picked
    Surface(
        shape = RoundedCornerShape(ZoonkRadius.xl),
        color = if (picked) tone.container else Color.Transparent,
        border = if (picked) tone.border else BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier =
            Modifier.fillMaxWidth().then(
                if (choosable) {
                    Modifier.selectable(
                        selected = picked,
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                        enabled = onPick != null,
                        role = Role.RadioButton,
                    ) { onPick?.invoke() }
                } else {
                    Modifier
                },
            ),
    ) {
        Row(
            Modifier.padding(16.dp),
            horizontalArrangement = Arrangement.spacedBy(16.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            kind?.let { KindMark(it) }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(label, inlineContent = drawn, style = MaterialTheme.zoonkType.shortReading.copy(fontWeight = FontWeight.Medium))
                line?.let {
                    Text(
                        it,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        inlineContent = drawn,
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
            minutes?.let { Readout(formatMinutes(it, currentLocale()), style = MaterialTheme.typography.headlineSmall) }
            if (choosable) RadioButton(selected = picked, onClick = null, modifier = Modifier.controlInk())
        }
    }
}
