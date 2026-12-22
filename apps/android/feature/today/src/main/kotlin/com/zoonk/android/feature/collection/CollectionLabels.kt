package com.zoonk.android.feature.collection

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.session.StopRef
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.characters.BuddyGlasses
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.api.models.ChallengeWin
import com.zoonk.api.models.CollectionGlasses
import com.zoonk.api.models.CollectionOpens

internal val CollectionGlasses.pair: BuddyGlasses get() = BuddyGlasses.of(glasses.value)

/** Main's `useGlassesActionLabel`: what the learner does to earn a pair, as the button that starts it. */
@Composable
internal fun glassesAction(
    pair: CollectionGlasses,
    buddyName: String,
): String {
    val glasses = pair.pair
    // A language's stages have no fight: its lessons earn the pairs a fight earns elsewhere.
    if (pair.opens is CollectionOpens.CollectionOpensTodayValue && glasses != BuddyGlasses.CatEye) {
        return stringResource(R.string.collection_do_lessons)
    }

    return when (glasses) {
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
}

/** A counted pair's progress and its count under the meter (the line under the title says what it counts), or null for a pair that isn't counted. */
internal class PairProgress(
    val share: Float,
    val words: String,
)

@Composable
internal fun pairProgress(pair: CollectionGlasses): PairProgress? {
    val current = pair.current ?: return null
    val target = pair.target?.takeIf { it > 0 } ?: return null

    val locale = currentLocale()
    val shownCurrent = formatNumber(current.toDouble(), locale)
    val shownTarget = formatNumber(target.toDouble(), locale)
    val words = stringResource(R.string.collection_pair_count, shownCurrent, shownTarget)
    return PairProgress((current.toFloat() / target).coerceIn(0f, 1f), words)
}

/** A win's row when the fight kept no title: which kind of fight it was, else a challenge. */
@Composable
internal fun winKindName(kind: ChallengeWin.Kind?): String =
    when (kind) {
        ChallengeWin.Kind.WEEKLY_TRICKSTER -> stringResource(R.string.collection_kind_trickster)
        ChallengeWin.Kind.FINAL_BOSS -> stringResource(R.string.collection_kind_final_boss)
        ChallengeWin.Kind.BOSS, ChallengeWin.Kind.UNKNOWN_DEFAULT_OPEN_API, null -> stringResource(R.string.collection_kind_boss)
    }

/** Where a pair's feature opens, as main's collection links it: a page, or a stop of the goal's set. */
internal sealed interface PairDoor {
    data class Page(
        val route: AppRoute,
    ) : PairDoor

    data class Stop(
        val stop: StopRef,
    ) : PairDoor
}

/** A pair this app can't draw has no tile. */
internal fun List<CollectionGlasses>.known() = filterNot { it.glasses == CollectionGlasses.Glasses.UNKNOWN_DEFAULT_OPEN_API }

internal val CollectionGlasses.door: PairDoor?
    get() =
        when (val to = opens) {
            is CollectionOpens.CollectionOpensStopValue -> PairDoor.Stop(StopRef(to.value.goalId, to.value.stopKey))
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
