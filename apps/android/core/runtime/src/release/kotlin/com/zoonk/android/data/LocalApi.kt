package com.zoonk.android.data

import okhttp3.OkHttpClient

/** Only a debug build has a local API to reach. */
fun OkHttpClient.Builder.reachesLocalApi(): OkHttpClient.Builder = this
