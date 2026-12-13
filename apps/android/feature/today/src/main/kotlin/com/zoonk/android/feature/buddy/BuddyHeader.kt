package com.zoonk.android.feature.buddy

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyActor
import com.zoonk.android.ui.characters.BuddyActorState
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.characters.BuddyGlasses
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.ChallengeMedal
import com.zoonk.android.ui.characters.MedalTier
import com.zoonk.android.ui.characters.StandingBuddy
import com.zoonk.android.ui.components.Belt
import com.zoonk.android.ui.components.EnergyBattery
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.BuddyStatus
import com.zoonk.api.models.BuddyStatusCollection

internal fun BuddyStatus.look(): BuddyLook =
    BuddyLook(
        kind = BuddyKind.of(buddy.kind.value),
        glasses = BuddyGlasses.of(buddy.glasses.value),
        belt = Belt.fromKey(belt.color) ?: Belt.White,
        energy = energy.current,
        studiedToday = energy.studiedToday,
    )

/**
 * Main's `BuddyHeader`: the buddy standing over its name and Energy while the conversation is only its
 * hello, and its face in one row over the conversation once the learner [talked]. [nameMenu] is the
 * name, holding the buddy's settings where the page has them.
 */
@Composable
internal fun BuddyHeader(
    look: BuddyLook,
    talked: Boolean,
    modifier: Modifier = Modifier,
    face: BuddyActorState? = null,
    energy: (@Composable () -> Unit)? = null,
    nameMenu: @Composable () -> Unit,
) {
    if (!talked) {
        Column(
            modifier.fillMaxWidth().padding(top = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            StandingBuddy(look, STANDING_HEIGHT, Modifier.padding(bottom = 8.dp))
            nameMenu()
            energy?.invoke()
        }
        return
    }

    Column(modifier.fillMaxWidth()) {
        FlowRow(
            Modifier.fillMaxWidth().padding(bottom = 12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(FACE_SIZE)) {
                    if (face != null) {
                        BuddyActor(look, Modifier.size(FACE_SIZE), crop = BuddyCrop.Face, state = face)
                    } else {
                        Buddy(look, Modifier.size(FACE_SIZE), crop = BuddyCrop.Face)
                    }
                }
                nameMenu()
            }
            energy?.invoke()
        }
        HorizontalDivider()
    }
}

/** The buddy's name as the page's heading, alone where nothing about the buddy can change yet. */
@Composable
internal fun BuddyName(
    name: String,
    modifier: Modifier = Modifier,
) {
    Text(
        name,
        modifier.padding(horizontal = 8.dp).semantics { heading() },
        style = MaterialTheme.typography.titleLarge,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
    )
}

/** The name with its chevron, as a quiet button that opens [onOpen]'s menu. */
@Composable
internal fun BuddyNameButton(
    name: String,
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier
            .heightIn(min = 48.dp)
            .clip(MaterialTheme.shapes.small)
            .clickable(role = Role.Button, onClick = onOpen)
            .padding(horizontal = 8.dp)
            .semantics(mergeDescendants = true) { heading() },
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            name,
            Modifier.weight(1f, fill = false),
            style = MaterialTheme.typography.titleLarge,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Icon(
            painterResource(R.drawable.ic_expand_more),
            contentDescription = null,
            Modifier.size(18.dp),
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

/**
 * Main's `BuddyCollectionDoor`: the pairs the learner owns and, once there's one, the challenges won
 * beside the medal of their tier, as one quiet button that opens the collection.
 */
@Composable
internal fun BuddyCollectionDoor(
    collection: BuddyStatusCollection,
    onOpen: () -> Unit,
) {
    val locale = currentLocale()
    val tier = MedalTier.reachedBy(collection.wins)
    val count = MaterialTheme.zoonkType.data.withTabularFigures()
    val pairs = formatNumber(collection.pairs.toDouble(), locale)
    val wins = formatNumber(collection.wins.toDouble(), locale)
    val label =
        listOfNotNull(
            stringResource(R.string.collection_title),
            pluralStringResource(R.plurals.collection_pairs_said, collection.pairs.toInt(), pairs),
            tier?.let { pluralStringResource(R.plurals.collection_wins_said, collection.wins.toInt(), wins) },
        ).joinToString(", ")

    Row(
        Modifier
            .heightIn(min = 48.dp)
            .clip(MaterialTheme.shapes.small)
            .clickable(role = Role.Button, onClick = onOpen)
            .padding(PaddingValues(horizontal = 6.dp))
            .clearAndSetSemantics {
                contentDescription = label
                role = Role.Button
            },
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(
                painterResource(R.drawable.ic_eyeglasses),
                contentDescription = null,
                Modifier.size(16.dp),
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text(pairs, color = MaterialTheme.colorScheme.onSurfaceVariant, style = count)
        }
        if (tier != null) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                ChallengeMedal(tier, Modifier.size(16.dp))
                Text(wins, color = MaterialTheme.colorScheme.onSurfaceVariant, style = count)
            }
        }
    }
}

/** Main's `BuddyEnergy`: its Energy as a battery and a share, opening Energy's page; a dash before the first lesson. */
@Composable
internal fun BuddyEnergyMark(
    energy: Double?,
    name: String,
    compact: Boolean,
    onOpen: () -> Unit,
) {
    val share = energy?.let { formatPercent(it / PERCENT, currentLocale()) }
    val label = stringResource(R.string.buddy_page_energy_named, name)
    val notYet = stringResource(R.string.stats_not_yet)

    Row(
        Modifier
            .heightIn(min = 48.dp)
            .clip(MaterialTheme.shapes.small)
            .clickable(role = Role.Button, onClick = onOpen)
            .padding(PaddingValues(horizontal = 6.dp))
            .clearAndSetSemantics {
                contentDescription = "$label ${share ?: notYet}"
                role = Role.Button
            },
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        EnergyBattery(share = ((energy ?: 0.0) / PERCENT).toFloat(), modifier = Modifier.width(if (compact) 28.dp else 32.dp))
        Text(
            share ?: DASH,
            Modifier.widthIn(min = 36.dp),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.zoonkType.data.withTabularFigures(),
        )
    }
}

private const val PERCENT = 100.0
private const val DASH = "–"
private val STANDING_HEIGHT = 120.dp
private val FACE_SIZE = 36.dp
