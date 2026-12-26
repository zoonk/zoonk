package com.zoonk.android.app

import com.zoonk.android.data.reachesLocalApi
import okhttp3.OkHttpClient

internal fun OkHttpClient.Builder.buildTypeSetup(): OkHttpClient.Builder = reachesLocalApi()
