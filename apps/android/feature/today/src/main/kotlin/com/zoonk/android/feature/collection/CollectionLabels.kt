package com.zoonk.android.feature.collection

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.characters.BuddyGlasses
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.api.models.ChallengeWin
import com.zoonk.api.models.CollectionGlasses
import com.zoonk.api.models.CollectionOpens
import java.util.UUID

internal val CollectionGlasses.pair: BuddyGlasses get() = BuddyGlasses.of(glasses.value)

/** The pairs whose rule counts toward a number, drawn with a meter until they're earned. */
private val COUNTED = setOf(BuddyGlasses.CatEye, BuddyGlasses.Retro)

/** Main's `useGlassesActionLabel`: what the learner does to earn a pair, as the button that starts it. */
@Composable
internal fun glassesAction(
    glasses: BuddyGlasses,
    buddyName: String,
): String =
    when (glasses) {
        BuddyGlasses.Star -> stringResource(R.string.collection_do_star)
        BuddyGlasses.Aviator -> stringResource(R.string.collection_do_aviator)
        BuddyGlasses.CatEye -> stringResource(R.string.collection_do_cat_eye)
        BuddyGlasses.Retro -> stringResource(R.string.collection_do_retro)
        BuddyGlasses.Monocle -> stringResource(R.string.collection_do_monocle)
        BuddyGlasses.Diamond -> stringResource(R.string.collection_do_diamond, buddyName)
        BuddyGlasses.Heart -> stringResource(R.string.collection_do_heart)
        BuddyGlasses.Shutter -> stringResource(R.string.collection_do_shutter)
        BuddyGlasses.HalfMoon -> stringResource(R.string.collection_do_half_moon)
        BuddyGlasses.Goggles -> stringResource(R.string.collection_do_goggles)
        BuddyGlasses.Hexagon -> stringResource(R.string.collection_do_hexagon)
        BuddyGlasses.FlipUp -> stringResource(R.string.collection_do_flip_up)
        BuddyGlasses.Round -> stringResource(R.string.collection_do_round)
    }

/** A counted pair's progress and its words under the meter, or null for a pair that isn't counted. */
internal class PairProgress(
    val share: Float,
    val words: String,
)

@Composable
internal fun pairProgress(pair: CollectionGlasses): PairProgress? {
    val current = pair.current ?: return null
    val target = pair.target?.takeIf { it > 0 } ?: return null
    if (pair.pair !in COUNTED) return null

    val locale = currentLocale()
    val shownCurrent = formatNumber(current.toDouble(), locale)
    val shownTarget = formatNumber(target.toDouble(), locale)
    val words =
        if (pair.pair == BuddyGlasses.CatEye) {
            pluralStringResource(R.plurals.collection_cat_eye_count, current.toInt(), shownCurrent, shownTarget)
        } else {
            stringResource(R.string.collection_retro_count, shownCurrent, shownTarget)
        }
    return PairProgress((current.toFloat() / target).coerceIn(0f, 1f), words)
}

/** A win's row when the fight kept no title: which kind of fight it was. */
@Composable
internal fun winKindName(kind: ChallengeWin.Kind?): String? =
    when (kind) {
        ChallengeWin.Kind.WEEKLY_TRICKSTER -> stringResource(R.string.collection_kind_trickster)
        ChallengeWin.Kind.BOSS -> stringResource(R.string.collection_kind_boss)
        ChallengeWin.Kind.FINAL_BOSS -> stringResource(R.string.collection_kind_final_boss)
        ChallengeWin.Kind.UNKNOWN_DEFAULT_OPEN_API -> stringResource(R.string.collection_kind_boss)
        null -> null
    }

/** Where a pair's feature opens, as main's collection links it: a page, or one of today's blocks. */
internal sealed interface PairDoor {
    data class Page(
        val route: AppRoute,
    ) : PairDoor

    data class Block(
        val blockId: UUID,
    ) : PairDoor
}

internal val CollectionGlasses.door: PairDoor?
    get() =
        when (val to = opens) {
            is CollectionOpens.CollectionOpensBlockValue -> PairDoor.Block(to.value.blockId)
            is CollectionOpens.CollectionOpensCallValue -> PairDoor.Page(AppRoute.LanguageUnit(to.value.chapterId.toString()))
            is CollectionOpens.CollectionOpensBuddyValue -> PairDoor.Page(AppRoute.Buddy())
            is CollectionOpens.CollectionOpensExamSpeakingValue -> PairDoor.Page(AppRoute.Exam(speaking = true))
            is CollectionOpens.CollectionOpensMindMapsValue -> PairDoor.Page(AppRoute.MindMaps())
            is CollectionOpens.CollectionOpensMistakesValue -> PairDoor.Page(AppRoute.MistakePractice())
            is CollectionOpens.CollectionOpensMockChooserValue -> PairDoor.Page(AppRoute.MockChooser)
            is CollectionOpens.CollectionOpensTodayValue -> PairDoor.Page(AppRoute.Today)
            is CollectionOpens.CollectionOpensPronunciationValue -> PairDoor.Page(AppRoute.Pronunciation(to.value.goalId.toString()))
            is CollectionOpens.CollectionOpensUnknownValue, null -> null
        }
