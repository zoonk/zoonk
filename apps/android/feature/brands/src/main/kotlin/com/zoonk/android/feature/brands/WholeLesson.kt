package com.zoonk.android.feature.brands

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.key
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.app.openProduct
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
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
            val view = CompanyStepView(room = maxHeight - 32.dp, isWide = maxWidth >= CARDS_FROM, isLarge = false, isReading = true)
            LazyColumn(
                Modifier.taskColumn(),
                contentPadding = PaddingValues(top = 16.dp, bottom = 48.dp),
                verticalArrangement = Arrangement.spacedBy(48.dp),
            ) {
                item { StepTitle(lesson.title) }
                items(lesson.steps, key = { it.id }) { ReadStep(it, view) }
            }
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
    val action = (step.content as? StepContent.Explanation)?.content?.action

    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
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
