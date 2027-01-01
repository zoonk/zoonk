package com.zoonk.android.feature.brands

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.key
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.app.openProduct
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.steps.CompanyVideo
import com.zoonk.android.feature.player.steps.SortBoard
import com.zoonk.android.feature.player.steps.gradeSort
import com.zoonk.android.feature.player.steps.rightSort
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.screenKeys
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.theme.zoonkType

/**
 * Every screen of a lesson under each other, to skim it first or find a command again. Leaving it leads back to the screen
 * someone was on, and nothing here counts.
 */
@Composable
internal fun WholeLesson(
    lesson: PageLesson,
    onWatch: (CompanyVideo) -> Unit,
    onClose: () -> Unit,
) {
    BackHandler(onBack = onClose)
    TaskScaffold(
        onClose = onClose,
        modifier =
            Modifier
                .semantics { paneTitle = lesson.title }
                .screenKeys { event -> (event.key == Key.Escape).also { if (it) onClose() } },
    ) { padding ->
        BoxWithConstraints(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.TopCenter) {
            val room = maxHeight - 32.dp
            val isWide = maxWidth >= CARDS_FROM
            LazyColumn(
                Modifier.taskColumn(),
                contentPadding = PaddingValues(top = 16.dp, bottom = 48.dp),
                verticalArrangement = Arrangement.spacedBy(48.dp),
            ) {
                item { StepTitle(lesson.title) }
                itemsIndexed(lesson.steps, key = { _, step -> step.id }) { index, step ->
                    val view = CompanyStepView(room, isWide, isLarge = false, video = lesson.videoOn(step, onWatch), isReading = true)
                    Numbered(index, isBeside = isWide) { ReadStep(step, view) }
                }
            }
        }
    }
}

/** A screen under its number, or beside it where there's room, so what's found again is easy to name. */
@Composable
private fun Numbered(
    index: Int,
    isBeside: Boolean,
    screen: @Composable () -> Unit,
) {
    val number = @Composable {
        Box(Modifier.clearAndSetSemantics {}) {
            CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onSurfaceVariant) { RowNumber(index) }
        }
    }
    if (isBeside) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            number()
            Box(Modifier.weight(1f)) { screen() }
        }
    } else {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            number()
            screen()
        }
    }
}

/** A screen as it is once someone is past it: a guess and a sort with their answer and why. */
@Composable
private fun ReadStep(
    step: LessonStep,
    view: CompanyStepView,
) {
    val context = LocalContext.current
    val sorting = remember(step) { step.rightSort }
    val result = remember(step) { sorting?.let(step::gradeSort) }
    val reveal = (step.content as? StepContent.Guess)?.content?.reveal ?: result?.feedback
    val explanation = (step.content as? StepContent.Explanation)?.content
    val action = explanation?.action

    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        explanation?.title?.let {
            RichText(it, Modifier.semantics(mergeDescendants = true) { heading() }, style = MaterialTheme.typography.titleLarge)
        }
        CompanyStep(
            step,
            CompanyStepPart.Whole,
            view,
            pick = null,
            showsAnswer = true,
            onPick = {},
            onPress = null,
            sort = { SortBoard(step, sorting, result, onAnswer = {}, takeNumberKeys = {}) },
            link = { action?.let { ProductLink(it.label) { openProduct(context, it.url.toString()) } } },
        )
        reveal?.let { RichText(it, style = MaterialTheme.zoonkType.context.copy(color = MaterialTheme.colorScheme.onSurfaceVariant)) }
    }
}
