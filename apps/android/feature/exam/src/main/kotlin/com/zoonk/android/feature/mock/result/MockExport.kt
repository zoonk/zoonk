package com.zoonk.android.feature.mock.result

import android.content.ClipData
import android.content.Context
import android.content.Intent
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.core.content.FileProvider
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.certificates.CertificateFiles
import com.zoonk.android.feature.mock.runner.MockRunStore
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.BusyContent
import kotlinx.coroutines.launch
import java.io.File

/** What an export came to for the visit that asked: the file to share, or a failure to say. */
sealed interface MockExported {
    data class Ready(
        val file: File,
    ) : MockExported

    data object Failed : MockExported
}

/** Main's `MockResultExport`: the finished mock as one file the learner can hand to their own AI tools. */
class MockExportViewModel(
    private val store: MockRunStore,
    private val blockId: String,
) : ViewModel() {
    /** This visit to the result: a file prepared after it ended opens no share sheet. */
    val visit = Visit()

    val exported = visit.outcome<MockExported>()

    var exporting by mutableStateOf(false)
        private set

    fun export() {
        if (exporting) return
        exporting = true
        val started = visit.number
        viewModelScope.launch {
            try {
                when (val result = store.export(blockId)) {
                    is MutationResult.Done -> exported.send(started, MockExported.Ready(result.value))
                    is MutationResult.Failed -> exported.send(started, MockExported.Failed)
                    MutationResult.Obsolete -> Unit
                }
            } finally {
                exporting = false
            }
        }
    }
}

/** Where the result shows: a prepared file opens Android's share sheet, so the learner saves it or sends it to an app of theirs. */
@Composable
internal fun ExportOutcomes(
    viewModel: MockExportViewModel,
    app: AppContainer,
) {
    val context = LocalContext.current
    VisitOf(viewModel.visit)
    ActOn(viewModel.exported) { outcome ->
        when (outcome) {
            is MockExported.Ready -> context.shareFile(outcome.file)
            MockExported.Failed -> app.snackbars.show(R.string.settings_download_failed)
        }
    }
}

/** The bar's Export, drawn as Android's share: the file goes wherever the learner sends it. */
@Composable
internal fun ExportButton(viewModel: MockExportViewModel) {
    IconButton(onClick = viewModel::export) {
        BusyContent(viewModel.exporting) {
            Icon(painterResource(R.drawable.ic_share), contentDescription = stringResource(R.string.mock_result_export))
        }
    }
}

private fun Context.shareFile(file: File) {
    val uri = FileProvider.getUriForFile(this, packageName + CertificateFiles.AUTHORITY_SUFFIX, file)
    val send =
        Intent(Intent.ACTION_SEND).apply {
            // Plain text reaches every app that takes text; the file is Markdown, which reads as it is.
            type = "text/plain"
            putExtra(Intent.EXTRA_STREAM, uri)
            clipData = ClipData.newRawUri(file.name, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
    startActivity(Intent.createChooser(send, null))
}
