package com.zoonk.android.ui.characters

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.answerTone
import com.zoonk.android.ui.components.ringInView

/**
 * Main's `BuddyPicker`: the four buddies, each with its art and name. The chosen one's name is a field in its card, filled
 * with the buddy's own name ([name]); choosing another moves the field to that card, a typed name going with it and an
 * untouched one becoming the new buddy's own. A name equal to the buddy's own ([customBuddyName]) keeps it in each
 * language. [look] draws the cards (a new buddy is white-belted and half-full); [glasses] are the picked buddy's.
 */
@Composable
fun BuddyPicker(
    kind: BuddyKind,
    name: TextFieldState,
    onSelect: (BuddyKind) -> Unit,
    modifier: Modifier = Modifier,
    glasses: BuddyGlasses = BuddyGlasses.Round,
    look: BuddyLook = BuddyLook(energy = NEW_BUDDY_ENERGY),
) {
    val label = stringResource(R.string.buddy_picker_label)
    val nameLabel = stringResource(R.string.buddy_picker_name)
    val ownNames = BuddyKind.entries.associateWith { buddyName(it, null) }
    LaunchedEffect(Unit) { if (name.text.isBlank()) name.setTextAndPlaceCursorAtEnd(ownNames.getValue(kind)) }

    FlowRow(
        modifier = modifier.fillMaxWidth().selectableGroup().semantics { contentDescription = label },
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        maxItemsInEachRow = 2,
    ) {
        BuddyKind.entries.forEach { option ->
            BuddyOption(
                look = look.copy(kind = option, glasses = if (option == kind) glasses else BuddyGlasses.Round),
                selected = option == kind,
                name = name.takeIf { option == kind },
                nameLabel = nameLabel,
                onSelect = {
                    if (option != kind) {
                        val typed = name.text.toString().trim()
                        if (typed.isEmpty() || typed == ownNames.getValue(kind)) name.setTextAndPlaceCursorAtEnd(ownNames.getValue(option))
                        onSelect(option)
                    }
                },
                modifier = Modifier.weight(1f),
            )
        }
    }
}

/** What a picker's [typed] name saves for [kind]: null for the buddy's own name, which then follows the app's language. */
@Composable
@ReadOnlyComposable
fun customBuddyName(
    kind: BuddyKind,
    typed: CharSequence,
): String? = typed.toString().trim().takeUnless { it.isEmpty() || it == buddyName(kind, null) }

@Composable
private fun BuddyOption(
    look: BuddyLook,
    selected: Boolean,
    name: TextFieldState?,
    nameLabel: String,
    onSelect: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val tone = answerTone(picked = selected, result = null)

    OutlinedCard(
        modifier = modifier.selectable(selected = selected, role = Role.RadioButton, onClick = onSelect),
        border = tone.border,
        colors = CardDefaults.outlinedCardColors(containerColor = tone.container),
    ) {
        Box(Modifier.fillMaxWidth()) {
            RadioButton(selected = selected, onClick = null, modifier = Modifier.align(Alignment.TopEnd).padding(8.dp))
            Column(
                modifier = Modifier.fillMaxWidth().padding(start = 12.dp, end = 12.dp, top = 24.dp, bottom = 12.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Buddy(look = look, modifier = Modifier.size(ART_SIZE), expression = BuddyExpression.Happy)
                // One height whether the name is a field or a word, so choosing moves nothing.
                Box(Modifier.fillMaxWidth().heightIn(min = NAME_HEIGHT), contentAlignment = Alignment.Center) {
                    if (name != null) {
                        OutlinedTextField(
                            state = name,
                            maxLength = MAX_NAME_LENGTH,
                            modifier = Modifier.fillMaxWidth().ringInView(whole = true).semantics { contentDescription = nameLabel },
                            textStyle =
                                MaterialTheme.typography.titleMedium.copy(
                                    fontWeight = FontWeight.SemiBold,
                                    textAlign = TextAlign.Center,
                                ),
                            trailingIcon = {
                                Icon(
                                    painterResource(R.drawable.ic_edit),
                                    contentDescription = null,
                                    Modifier.size(18.dp),
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            },
                            lineLimits = TextFieldLineLimits.SingleLine,
                            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                            colors =
                                OutlinedTextFieldDefaults.colors(
                                    focusedContainerColor = MaterialTheme.colorScheme.surface,
                                    unfocusedContainerColor = MaterialTheme.colorScheme.surface,
                                ),
                        )
                    } else {
                        Text(
                            text = buddyName(look.kind, null),
                            fontWeight = FontWeight.SemiBold,
                            textAlign = TextAlign.Center,
                            style = MaterialTheme.typography.titleMedium,
                        )
                    }
                }
            }
        }
    }
}

private val ART_SIZE = 80.dp
private val NAME_HEIGHT = 48.dp
private const val MAX_NAME_LENGTH = 24
private const val NEW_BUDDY_ENERGY = 50.0
