package com.zoonk.android.ui.characters

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.withTransform
import kotlin.math.min

/** The Challenge wins trophy's tiers, by the API's key, each reached [at] that many wins (core's `TROPHY_TIERS`). */
enum class MedalTier(
    val key: String,
    val at: Long,
) {
    Bronze("bronze", 1),
    Silver("silver", 5),
    Gold("gold", 25),
    ;

    companion object {
        fun of(key: String): MedalTier = entries.firstOrNull { it.key == key } ?: Bronze

        /** The tier [wins] reached; none before the first win. */
        fun reachedBy(wins: Long): MedalTier? = entries.lastOrNull { wins >= it.at }
    }
}

/**
 * Main's `ChallengeMedal`: the Trickster beaten, inside a rim that changes with the tier. The rim's
 * shape tells the tier first (bronze one plain band, silver two rings, gold scalloped) and its metal
 * second, so it reads in one color. [GlassesTone.Outline] is the same rim in one neutral color with
 * an empty middle, for a tier not reached yet. Give it a size; it reads from 16 dp.
 */
@Composable
fun ChallengeMedal(
    tier: MedalTier,
    modifier: Modifier = Modifier,
    tone: GlassesTone = GlassesTone.Color,
) {
    val outline = MaterialTheme.colorScheme.onSurfaceVariant.takeIf { tone == GlassesTone.Outline }

    Canvas(modifier.aspectRatio(1f)) {
        val scale = min(size.width, size.height) / MEDAL_BOX

        withTransform({
            translate((size.width - MEDAL_BOX * scale) / 2, (size.height - MEDAL_BOX * scale) / 2)
            scale(scale, scale, pivot = Offset.Zero)
        }) {
            ArtPainter(this, { PartPose.Still }).drawRim(tier, outline)

            if (outline == null) drawBeatenTrickster()
        }
    }
}

/** The Trickster's face, beaten, in the medal's middle. */
private fun DrawScope.drawBeatenTrickster() {
    val source = MedalFace.viewBox

    withTransform({
        translate(FACE_LEFT, FACE_TOP)
        scale(FACE_SIZE / source.width, FACE_SIZE / source.height, pivot = Offset.Zero)
        translate(-source.left, -source.top)
    }) {
        val painter = ArtPainter(this, { MedalFace.pose(TricksterExpression.Defeated, it) ?: PartPose.Still })
        with(MedalFace) { painter.draw(TricksterExpression.Defeated) }
    }
}

private fun ArtPainter.drawRim(
    tier: MedalTier,
    outline: Color?,
) {
    val metal = Metals.getValue(tier)
    val line = outline ?: metal.edge
    val width = if (outline != null) 4f else 2.4f
    val edge = if (tier == MedalTier.Gold) Scallops else circle(50f, 50f, 47f)

    if (outline == null) {
        fill(edge, linearIn(edge, Offset(0f, 0f), Offset(1f, 1f), 0f to metal.light, 0.5f to metal.mid, 1f to metal.dark))
    }
    stroke(edge, line, width, join = StrokeJoin.Round)

    when (tier) {
        MedalTier.Silver -> stroke(circle(50f, 50f, 40f), line, if (outline != null) 4f else 3.4f)
        MedalTier.Gold -> stroke(circle(50f, 50f, 38.5f), line, if (outline != null) 4f else 2.6f)
        MedalTier.Bronze -> Unit
    }

    if (outline == null) fill(Field, metal.field)
    stroke(Field, line, width)
    if (outline == null) stroke(Shine, Color.White, 3f, alpha = 0.7f, cap = StrokeCap.Round)
}

private class Metal(
    val edge: Color,
    val field: Color,
    val light: Color,
    val mid: Color,
    val dark: Color,
)

private val Metals =
    mapOf(
        MedalTier.Bronze to Metal(Color(0xFF7A3F17), Color(0xFFFDF0E4), Color(0xFFF6C196), Color(0xFFCD8049), Color(0xFF8F4F24)),
        MedalTier.Silver to Metal(Color(0xFF5D6776), Color(0xFFF1F4F8), Color(0xFFFBFCFE), Color(0xFFB9C2CE), Color(0xFF7F8A99)),
        MedalTier.Gold to Metal(Color(0xFFA8690C), Color(0xFFFFF6DC), Color(0xFFFFE9A8), Color(0xFFF2B53C), Color(0xFFC27D12)),
    )

/** Sixteen scallops around the gold rim. */
private val Scallops: Path =
    svg(
        "M41.51 7.34 Q50 -1.2 58.49 7.34 Q69.59 2.7 74.17 13.83 Q86.2 13.8 86.17 25.83 Q97.3 30.41 92.66 41.51 " +
            "Q101.2 50 92.66 58.49 Q97.3 69.59 86.17 74.17 Q86.2 86.2 74.17 86.17 Q69.59 97.3 58.49 92.66 " +
            "Q50 101.2 41.51 92.66 Q30.41 97.3 25.83 86.17 Q13.8 86.2 13.83 74.17 Q2.7 69.59 7.34 58.49 " +
            "Q-1.2 50 7.34 41.51 Q2.7 30.41 13.83 25.83 Q13.8 13.8 25.83 13.83 Q30.41 2.7 41.51 7.34 Z",
    )

private val Field = circle(50f, 50f, 32f)
private val Shine = svg("M64 14.5 A38 38 0 0 1 85.5 36")
private val MedalFace = TricksterDrawing(faceOnly = true)

private const val MEDAL_BOX = 100f

/** Where the Trickster's face box sits in the medal, as main places it. */
private const val FACE_LEFT = 13.8f
private const val FACE_TOP = 7.6f
private const val FACE_SIZE = 72.3f
