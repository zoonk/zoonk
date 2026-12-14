// Debug-only samples for reviewers: never shipped, so never translated.
@file:Suppress("HardcodedComposeText")

package com.zoonk.android.gallery

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.AssistChip
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyAct
import com.zoonk.android.ui.characters.BuddyActor
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.BuddyGlasses
import com.zoonk.android.ui.characters.BuddyGlassesMark
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.ChallengeMedal
import com.zoonk.android.ui.characters.CharacterActor
import com.zoonk.android.ui.characters.GlassesTone
import com.zoonk.android.ui.characters.MedalTier
import com.zoonk.android.ui.characters.Trickster
import com.zoonk.android.ui.characters.TricksterAct
import com.zoonk.android.ui.characters.TricksterArt
import com.zoonk.android.ui.characters.TricksterDrawing
import com.zoonk.android.ui.characters.TricksterExpression
import com.zoonk.android.ui.characters.rememberBuddyActorState
import com.zoonk.android.ui.characters.rememberTricksterActorState
import com.zoonk.android.ui.components.Belt
import com.zoonk.android.ui.theme.chip
import kotlinx.coroutines.launch

@Composable
internal fun Buddies() {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Samples("Kinds, adult") {
            BuddyKind.entries.forEach { Sample(it.name) { Buddy(BuddyLook(it, belt = Belt.Blue, energy = 60.0), Modifier.size(72.dp)) } }
        }
        Samples("Stages: white, orange and blue belts") {
            listOf(Belt.White, Belt.Orange, Belt.Blue).forEach { belt ->
                Sample(belt.name) { Buddy(BuddyLook(BuddyKind.Beep, belt = belt), Modifier.size(72.dp)) }
            }
        }
        Samples("Energy: napping, awake, glowing") {
            listOf(BuddyKind.Zu, BuddyKind.Beep).forEach { kind ->
                listOf(10.0, 50.0, 95.0).forEach { energy ->
                    Sample("$energy") { Buddy(BuddyLook(kind, belt = Belt.Green, energy = energy), Modifier.size(56.dp)) }
                }
            }
        }
        Samples("Expressions") {
            BuddyExpression.entries.forEach {
                Sample(it.name) { Buddy(BuddyLook(BuddyKind.Noodle, belt = Belt.Black), Modifier.size(64.dp), expression = it) }
            }
        }
        Samples("Glasses") {
            BuddyGlasses.entries.forEach { Sample(it.name) { Buddy(BuddyLook(BuddyKind.Otto, it, Belt.Purple), Modifier.size(64.dp)) } }
        }
        Samples("Glasses on every buddy and stage") {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                BuddyGlasses.entries.forEach { glasses ->
                    Row(horizontalArrangement = Arrangement.spacedBy(2.dp), verticalAlignment = Alignment.Bottom) {
                        BuddyKind.entries.forEach { kind ->
                            listOf(Belt.White, Belt.Orange, Belt.Blue).forEach { belt ->
                                Buddy(BuddyLook(kind, glasses, belt, energy = 60.0), Modifier.size(28.dp))
                            }
                        }
                    }
                }
            }
        }
        Samples("Glasses alone: earned, then not yet") {
            GlassesTone.entries.forEach { tone ->
                BuddyGlasses.entries.forEach { glasses -> BuddyGlassesMark(glasses, Modifier.width(44.dp), tone) }
            }
        }
        Samples("Faces at icon sizes: 24, 32 and 48 dp") {
            BuddyKind.entries.forEach { kind ->
                listOf(24, 32, 48).forEach { size ->
                    Buddy(BuddyLook(kind, belt = Belt.Yellow), Modifier.size(size.dp), crop = BuddyCrop.Face)
                }
            }
        }
    }
}

@Composable
internal fun Tricksters() {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Samples("Sly, smug, defeated, behind his shield") {
            TricksterExpression.entries.forEach { Sample(it.name) { Trickster(Modifier.size(72.dp), it) } }
            Sample("One crack") { TricksterArt(Modifier.size(72.dp), cracks = 1) }
            Sample("Two cracks") { TricksterArt(Modifier.size(72.dp), cracks = 2) }
            Sample("He won") { TricksterArt(Modifier.size(72.dp), won = true, cracks = 2) }
            Sample("Mark") { Trickster(Modifier.size(20.dp)) }
        }
        Samples("Challenge wins medal at 16, 20, 44 and 96 dp: reached, then not yet") {
            GlassesTone.entries.forEach { tone ->
                MedalTier.entries.forEach { tier ->
                    Sample(tier.name) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
                            listOf(16, 20, 44, 96).forEach { size -> ChallengeMedal(tier, Modifier.size(size.dp), tone) }
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun Acts() {
    val scope = rememberCoroutineScope()
    val buddy = rememberBuddyActorState()
    val trickster = rememberTricksterActorState()
    var kind by remember { mutableStateOf(BuddyKind.Zu) }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            BuddyKind.entries.forEach { entry ->
                FilterChip(
                    shape = MaterialTheme.shapes.chip,
                    selected = kind == entry,
                    onClick = { kind = entry },
                    label = { Text(entry.name) },
                )
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(24.dp)) {
            BuddyActor(BuddyLook(kind, belt = Belt.Orange, energy = 70.0), Modifier.size(120.dp), state = buddy)
            CharacterActor(
                remember { TricksterDrawing(cracks = 1) },
                TricksterExpression.Sly,
                null,
                trickster,
                null,
                Modifier.size(120.dp),
            )
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            BuddyAct.entries.forEach { act ->
                AssistChip(shape = MaterialTheme.shapes.chip, onClick = { scope.launch { buddy.play(act) } }, label = { Text(act.name) })
            }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            TricksterAct.entries.forEach { act ->
                AssistChip(
                    shape = MaterialTheme.shapes.chip,
                    onClick = { scope.launch { trickster.play(act) } },
                    label = { Text(act.name) },
                )
            }
        }
    }
}

@Composable
private fun Samples(
    title: String,
    content: @Composable () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(title, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
            itemVerticalAlignment = Alignment.Bottom,
        ) { content() }
    }
}

@Composable
private fun Sample(
    name: String,
    art: @Composable () -> Unit,
) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        art()
        Text(name, style = MaterialTheme.typography.labelSmall)
    }
}
