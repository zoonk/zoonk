package com.zoonk.android.feature.onboarding

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import com.zoonk.android.R
import com.zoonk.api.models.InstrumentChoice
import com.zoonk.api.models.InstrumentId

/** The instrument drawn small, beside its name. */
@Composable
internal fun InstrumentMark(
    instrument: InstrumentChoice,
    modifier: Modifier = Modifier,
    tint: Color = LocalContentColor.current,
) = Icon(painterResource(instrument.icon), contentDescription = null, modifier = modifier, tint = tint)

/** The ones a learner can pick: one newer than this build has no id it could save. */
internal val List<InstrumentChoice>.pickable: List<InstrumentChoice> get() = filter { it.id != InstrumentId.UNKNOWN_DEFAULT_OPEN_API }

private val saxes = setOf(InstrumentId.ALTO_SAX, InstrumentId.SOPRANO_SAX, InstrumentId.TENOR_SAX)

@get:DrawableRes
internal val InstrumentChoice.icon: Int
    get() =
        when (family) {
            InstrumentChoice.Family.BOWED -> R.drawable.ic_instrument_bowed
            InstrumentChoice.Family.BRASS -> R.drawable.ic_instrument_brass
            InstrumentChoice.Family.FRETS -> R.drawable.ic_instrument_frets
            InstrumentChoice.Family.KEYS -> R.drawable.ic_instrument_keys
            InstrumentChoice.Family.VOICE -> R.drawable.ic_instrument_voice
            InstrumentChoice.Family.WOODWIND -> if (id in saxes) R.drawable.ic_instrument_sax else R.drawable.ic_instrument_woodwind
            InstrumentChoice.Family.UNKNOWN_DEFAULT_OPEN_API -> R.drawable.ic_music_note
        }

private val InstrumentChoice.isVoice: Boolean get() = family == InstrumentChoice.Family.VOICE

/** What the level question asks: how much a learner knows, or whether they have played or sung before. */
@get:StringRes
internal val InstrumentChoice?.levelTitle: Int
    get() =
        when {
            this == null -> R.string.onboarding_level_title
            isVoice -> R.string.onboarding_level_sung_title
            else -> R.string.onboarding_level_played_title
        }

/** The words for a level a learner of this instrument gave. One who knows it well plays whole songs. */
@StringRes
internal fun InstrumentChoice.levelWords(level: String?): Int? =
    when (level) {
        "none" -> R.string.onboarding_level_played_never
        "basic" -> R.string.onboarding_level_played_little
        "intermediate", "advanced" -> if (isVoice) R.string.onboarding_level_sung_songs else R.string.onboarding_level_played_songs
        else -> null
    }
