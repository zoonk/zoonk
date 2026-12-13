package com.zoonk.android.ui.characters

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.answerTone
import com.zoonk.android.ui.components.controlInk

/** Main's glasses picker: the pairs the learner owns ([owned], in the collection's order), each on [look]'s buddy. */
@Composable
fun BuddyGlassesPicker(
    look: BuddyLook,
    owned: Set<BuddyGlasses>,
    selected: BuddyGlasses,
    onSelect: (BuddyGlasses) -> Unit,
    modifier: Modifier = Modifier,
) {
    val label = stringResource(R.string.buddy_glasses)

    Column(
        modifier = modifier.selectableGroup().semantics { contentDescription = label },
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        BuddyGlasses.entries.filter { it in owned }.forEach { glasses ->
            val isSelected = glasses == selected
            val tone = answerTone(picked = isSelected, result = null)

            OutlinedCard(
                modifier =
                    Modifier
                        .fillMaxWidth()
                        .selectable(selected = isSelected, role = Role.RadioButton) { onSelect(glasses) },
                border = tone.border,
                colors = CardDefaults.outlinedCardColors(containerColor = tone.container),
            ) {
                Row(
                    modifier = Modifier.padding(8.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Buddy(look = look.copy(glasses = glasses), modifier = Modifier.size(48.dp), expression = BuddyExpression.Happy)
                    Text(stringResource(glasses.label), Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
                    RadioButton(selected = isSelected, onClick = null, modifier = Modifier.controlInk())
                }
            }
        }
    }
}

val BuddyGlasses.label: Int
    get() =
        when (this) {
            BuddyGlasses.Round -> R.string.buddy_glasses_round
            BuddyGlasses.Star -> R.string.buddy_glasses_star
            BuddyGlasses.Aviator -> R.string.buddy_glasses_aviator
            BuddyGlasses.CatEye -> R.string.buddy_glasses_cat_eye
            BuddyGlasses.Retro -> R.string.buddy_glasses_retro
            BuddyGlasses.Monocle -> R.string.buddy_glasses_monocle
            BuddyGlasses.Diamond -> R.string.buddy_glasses_diamond
            BuddyGlasses.Heart -> R.string.buddy_glasses_heart
            BuddyGlasses.Shutter -> R.string.buddy_glasses_shutter
            BuddyGlasses.HalfMoon -> R.string.buddy_glasses_half_moon
            BuddyGlasses.Goggles -> R.string.buddy_glasses_goggles
            BuddyGlasses.Hexagon -> R.string.buddy_glasses_hexagon
            BuddyGlasses.FlipUp -> R.string.buddy_glasses_flip_up
        }

/** What the buddy wears, as a row's line says it ("Round glasses", "A monocle"). */
val BuddyGlasses.worn: Int
    get() =
        when (this) {
            BuddyGlasses.Round -> R.string.buddy_glasses_worn_round
            BuddyGlasses.Star -> R.string.buddy_glasses_worn_star
            BuddyGlasses.Aviator -> R.string.buddy_glasses_worn_aviator
            BuddyGlasses.CatEye -> R.string.buddy_glasses_worn_cat_eye
            BuddyGlasses.Retro -> R.string.buddy_glasses_worn_retro
            BuddyGlasses.Monocle -> R.string.buddy_glasses_worn_monocle
            BuddyGlasses.Diamond -> R.string.buddy_glasses_worn_diamond
            BuddyGlasses.Heart -> R.string.buddy_glasses_worn_heart
            BuddyGlasses.Shutter -> R.string.buddy_glasses_worn_shutter
            BuddyGlasses.HalfMoon -> R.string.buddy_glasses_worn_half_moon
            BuddyGlasses.Goggles -> R.string.buddy_glasses_worn_goggles
            BuddyGlasses.Hexagon -> R.string.buddy_glasses_worn_hexagon
            BuddyGlasses.FlipUp -> R.string.buddy_glasses_worn_flip_up
        }

/** How the learner earns a pair, as the collection's sheet says it ("Finish your first call"); the diamond's takes the buddy's name. */
val BuddyGlasses.howToEarn: Int
    get() =
        when (this) {
            BuddyGlasses.Star -> R.string.buddy_glasses_earn_star
            BuddyGlasses.Aviator -> R.string.buddy_glasses_earn_aviator
            BuddyGlasses.CatEye -> R.string.buddy_glasses_earn_cat_eye
            BuddyGlasses.Retro -> R.string.buddy_glasses_earn_retro
            BuddyGlasses.Monocle -> R.string.buddy_glasses_earn_monocle
            BuddyGlasses.Diamond -> R.string.buddy_glasses_earn_diamond
            BuddyGlasses.Heart -> R.string.buddy_glasses_earn_heart
            BuddyGlasses.Shutter -> R.string.buddy_glasses_earn_shutter
            BuddyGlasses.HalfMoon -> R.string.buddy_glasses_earn_half_moon
            BuddyGlasses.Goggles -> R.string.buddy_glasses_earn_goggles
            BuddyGlasses.Hexagon -> R.string.buddy_glasses_earn_hexagon
            BuddyGlasses.FlipUp -> R.string.buddy_glasses_earn_flip_up
            BuddyGlasses.Round -> R.string.buddy_glasses_earn_round
        }
