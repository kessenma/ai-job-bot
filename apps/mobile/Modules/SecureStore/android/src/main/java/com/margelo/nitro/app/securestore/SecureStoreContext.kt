package com.margelo.nitro.app.securestore

import android.content.Context
import com.margelo.nitroui.runtime.NitroActivity
import com.margelo.nitroui.runtime.NitroActivityInitializer

/** Captures the application context before JavaScript runs. */
object SecureStoreContext : NitroActivityInitializer {
  lateinit var context: Context
    private set

  override fun onCreate(activity: NitroActivity) {
    context = activity.applicationContext
  }
}
