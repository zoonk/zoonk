package com.zoonk.android.feature.player.steps

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.player.model.LessonDrawing
import com.zoonk.android.ui.components.LimitNavigator
import com.zoonk.android.ui.components.NumberedLine
import com.zoonk.android.ui.richtext.RichTable
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.richtext.richLine
import com.zoonk.api.models.AppliedFigure

val LocalAppliedFigures = compositionLocalOf<List<AppliedFigure>> { emptyList() }

@Composable
fun LessonFigure(
    drawing: LessonDrawing,
    id: String,
    navigator: LimitNavigator,
) {
    when (drawing) {
        is LessonDrawing.Activity -> {
            ExploredActivityCanvas(drawing.explore, false, id, navigator)
        }

        is LessonDrawing.Table -> {
            val table = drawing.fields
            RichTable(
                align = List(table.headings.size) { null },
                header = table.headings.map { richLine(it) },
                rows = table.rows.map { row -> row.map { richLine(it) } },
            )
        }

        is LessonDrawing.Worked -> {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                drawing.fields.steps.forEachIndexed { index, text ->
                    NumberedLine(index + 1, small = true) { RichText(text) }
                }
            }
        }
    }
}
