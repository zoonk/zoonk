package com.zoonk.android.feature.guide

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.PictureFrame
import com.zoonk.api.models.GuideBlock
import com.zoonk.api.models.GuideTool

/** A canvas keeps its own size, and two copies of a picture would load twice. */
private val GuideBlock.canStandIn: Boolean get() = this !is GuideBlock.GuideToolValue && this !is GuideBlock.GuidePictureValue

/**
 * A turn's drawing, top to bottom. Each place in it is as tall as the tallest thing a press can put there ([later], every
 * scene still to come), and one with nothing yet, such as a query's result, is an empty box.
 */
@Composable
internal fun GuideScene(
    scene: List<GuideBlock>,
    later: List<List<GuideBlock>>,
    taps: BlockTaps,
    tool: @Composable (GuideTool) -> Unit,
    picture: @Composable () -> Unit,
) {
    val places = maxOf(scene.size, later.maxOfOrNull { it.size } ?: 0)
    if (places == 0) return

    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        repeat(places) { index ->
            key(index) {
                val block = scene.getOrNull(index)
                val others = remember(later, index) { later.mapNotNull { it.getOrNull(index) }.distinct() }
                val held = @Composable { other: GuideBlock -> SceneBlock(other, others, BlockTaps(), tool, picture) }
                val room = others.filter { it.canStandIn && it != block }
                if (block == null) {
                    OutlinedCard(Modifier.fillMaxWidth(), containerColor = MaterialTheme.colorScheme.surfaceContainerHigh) {
                        Room(room, held) {}
                    }
                } else {
                    Room(room, held) { SceneBlock(block, others, taps, tool, picture) }
                }
            }
        }
    }
}

@Composable
private fun SceneBlock(
    block: GuideBlock,
    later: List<GuideBlock>,
    taps: BlockTaps,
    tool: @Composable (GuideTool) -> Unit,
    picture: @Composable () -> Unit,
) {
    when (block) {
        is GuideBlock.GuideAmountsValue -> {
            AmountsBlock(block.value)
        }

        is GuideBlock.GuideCodeValue -> {
            CodeBlock(block.value, later.filterIsInstance<GuideBlock.GuideCodeValue>().map { it.value })
        }

        is GuideBlock.GuideFactsValue -> {
            FactsBlock(block.value)
        }

        is GuideBlock.GuidePassageValue -> {
            PassageBlock(block.value, taps)
        }

        is GuideBlock.GuidePictureValue -> {
            picture()
        }

        is GuideBlock.GuideRowsValue -> {
            RowsBlock(block.value, later.filterIsInstance<GuideBlock.GuideRowsValue>().map { it.value }, taps)
        }

        is GuideBlock.GuideScreenValue -> {
            ScreenBlock(block.value)
        }

        is GuideBlock.GuideTableValue -> {
            TableBlock(
                block.value,
                later.filterIsInstance<GuideBlock.GuideTableValue>().map { it.value },
                taps,
            )
        }

        is GuideBlock.GuideToolValue -> {
            tool(block.value)
        }

        is GuideBlock.GuideBlockUnknownValue -> {}
    }
}
