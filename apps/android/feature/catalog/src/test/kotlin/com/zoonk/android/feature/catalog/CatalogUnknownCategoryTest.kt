package com.zoonk.android.feature.catalog

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.unknownValue
import com.zoonk.android.ui.testing.appString
import com.zoonk.api.models.CourseCategoryCounts
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.util.Locale

@RunWith(AndroidJUnit4::class)
class CatalogUnknownCategoryTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aCategoryThisBuildHasNoNameForIsNotOffered() {
        val counts = unknownValue<CourseCategoryCounts>("CourseCategoryCounts.categories.category")
        var links = emptyList<CategoryLink>()

        compose.setContent { links = categoryLinks(counts, selected = null, Locale.ENGLISH) }
        compose.waitForIdle()

        assertEquals(listOf(appString(R.string.catalog_all)), links.map(CategoryLink::label))
    }
}
