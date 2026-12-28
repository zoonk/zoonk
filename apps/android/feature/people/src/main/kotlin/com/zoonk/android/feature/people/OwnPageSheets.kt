package com.zoonk.android.feature.people

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.feedback.FeedbackTarget
import com.zoonk.android.feature.feedback.rememberReportProblem
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.NotFoundMessage
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.api.models.FeedbackSubmissionContext
import com.zoonk.api.models.OwnPage
import com.zoonk.api.models.Today
import java.util.UUID
import kotlinx.coroutines.launch

/** One at a time, over whichever tab is open. */
@Composable
internal fun OwnPageSheets(
    page: OwnPage,
    pages: OwnPageViewModel,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val wrongYear =
        rememberReportProblem(app, FeedbackTarget(PUBLISH_SCREEN, reportType = FeedbackSubmissionContext.ReportType.BIRTH_YEAR))
    val sheet = pages.sheet ?: return
    // Each opening starts from what the page has then.
    key(sheet) {
        when (sheet) {
            PageSheet.Cv -> CvSheet(pages)
            PageSheet.Details -> DetailsSheet(page, pages)
            is PageSheet.Order -> OrderSheet(sheet.tab, page, pages)
            PageSheet.Photo -> PhotoSheet(page, pages)
            PageSheet.Publish -> PublishSheet(page, pages, app, onWrongYear = wrongYear::open)
            PageSheet.Seen -> SeenSheet(page, pages)
            PageSheet.Share -> ShareSheet(page, pages, app)
            PageSheet.MakePrivate -> MakePrivateDialog(pages)
            is PageSheet.Role -> RoleSheet(sheet, page, pages, app, navigator::open)
            is PageSheet.Project -> ProjectSheet(sheet, page, pages)
            is PageSheet.Skill -> OwnSkillSheet(sheet, page, pages)
            PageSheet.AddInterest -> AddInterestSheet(page, pages, app)
            is PageSheet.Interest -> InterestSheet(sheet, page, pages)
        }
    }
}

@Composable
private fun MakePrivateDialog(pages: OwnPageViewModel) =
    AlertDialog(
        onDismissRequest = pages::close,
        title = { Text(stringResource(R.string.people_private_question)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(stringResource(R.string.people_private_description))
                pages.problem?.let { InlineFailure(stringResource(it.words)) }
            }
        },
        confirmButton = {
            TextButton(onClick = { pages.save(PageChange.Unpublish) }, busy = pages.saving != null) {
                Text(stringResource(R.string.people_make_private))
            }
        },
        dismissButton = {
            TextButton(onClick = pages::close, enabled = pages.saving == null) { Text(stringResource(R.string.people_cancel)) }
        },
    )

/** Something of one's own, as others see it, with the way to change it. */
@Composable
internal fun OwnProjectScreen(
    id: UUID,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val state = app.ownPage.collectPage()
    val scope = rememberCoroutineScope()
    val pages = rememberOwnPage(app)
    // Removed from its own sheet, it leaves the list it was on.
    var wasThere by rememberSaveable { mutableStateOf(false) }

    ResourceScaffold(
        state,
        onBack = { navigator.back() },
        onRetry = { scope.launch { app.ownPage.page.refresh() } },
        onGoHome = { navigator.showRoot(AppTab.Today) },
    ) { page ->
        val project = page.projects.firstOrNull { it.id == id }
        if (project == null) {
            if (wasThere) LaunchedEffect(Unit) { navigator.back() }
            PageScaffold(onBack = { navigator.back() }) { padding ->
                if (!wasThere) NotFoundMessage(onGoHome = { navigator.showRoot(AppTab.Today) }, Modifier.padding(padding))
            }
            return@ResourceScaffold
        }
        LaunchedEffect(Unit) { wasThere = true }
        ProjectPage(
            ProjectDetails(
                project.title,
                project.about ?: project.line,
                project.imageUrl,
                project.url,
                page.skills.filter { it.id in project.skillIds }.map { it.id to it.facts },
            ),
            onBack = { navigator.back() },
            onSkill = { pages.open(PageSheet.Skill(it.toString(), isNew = false)) },
            actions = {
                OutlinedButton(
                    onClick = { pages.open(PageSheet.Project(id.toString(), isNew = false)) },
                    // Nothing after it in the bar, so its line ends on the page's edge.
                    modifier = Modifier.padding(end = 12.dp),
                    size = ButtonSize.Small,
                    leadingIcon = { ButtonIcon(R.drawable.ic_edit) },
                ) { Text(stringResource(R.string.people_edit)) }
            },
            note =
                if (project.isShown) {
                    null
                } else {
                    { PlainFact(stringResource(R.string.people_only_you), R.drawable.ic_visibility_off) }
                },
        )
        OwnPageSheets(page, pages, app, navigator)
    }
}

private const val PUBLISH_SCREEN = "page-publish"
