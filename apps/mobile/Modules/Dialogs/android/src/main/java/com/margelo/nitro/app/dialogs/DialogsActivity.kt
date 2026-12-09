package com.margelo.nitro.app.dialogs

import android.app.Activity
import com.margelo.nitroui.runtime.NitroActivity
import com.margelo.nitroui.runtime.NitroActivityInitializer
import java.lang.ref.WeakReference

/** Remembers the running activity so dialogs have a window to attach to. */
object DialogsActivity : NitroActivityInitializer {
  private var activity: WeakReference<Activity>? = null

  val current: Activity?
    get() = activity?.get()

  override fun onCreate(activity: NitroActivity) {
    this.activity = WeakReference(activity)
  }
}
