package com.margelo.nitro.app.dialogs

import android.app.AlertDialog
import android.text.InputType
import android.widget.EditText
import android.widget.FrameLayout
import com.margelo.nitro.core.Promise

class HybridDialogs : HybridDialogsSpec() {
  override fun alert(title: String, message: String, buttons: Array<DialogButton>): Promise<Double> {
    val promise = Promise<Double>()
    val activity = DialogsActivity.current
    if (activity == null) {
      promise.reject(IllegalStateException("No activity to show the alert in."))
      return promise
    }
    activity.runOnUiThread {
      val choices = if (buttons.isEmpty()) arrayOf(DialogButton("OK", DialogButtonStyle.DEFAULT)) else buttons
      var settled = false
      fun settle(index: Int) {
        if (settled) return
        settled = true
        promise.resolve(index.toDouble())
      }
      val builder = AlertDialog.Builder(activity)
      if (title.isNotEmpty()) builder.setTitle(title)
      val cancelIndex = choices.indexOfFirst { it.style == DialogButtonStyle.CANCEL }
      val others = choices.indices.filter { it != cancelIndex }
      if (cancelIndex >= 0) builder.setNegativeButton(choices[cancelIndex].text) { _, _ -> settle(cancelIndex) }
      if (others.size > 2) {
        // More choices than Android's three dialog buttons: show them as a list. A list dialog
        // can't also show a message, so the message goes into the title.
        if (message.isNotEmpty()) builder.setTitle(if (title.isNotEmpty()) "$title\n$message" else message)
        builder.setItems(others.map { choices[it].text }.toTypedArray()) { _, which -> settle(others[which]) }
      } else {
        if (message.isNotEmpty()) builder.setMessage(message)
        // Positive (last), negative (cancel style), neutral.
        others.lastOrNull()?.let { i -> builder.setPositiveButton(choices[i].text) { _, _ -> settle(i) } }
        others.dropLast(1).lastOrNull()?.let { i -> builder.setNeutralButton(choices[i].text) { _, _ -> settle(i) } }
      }
      builder.setOnCancelListener { settle(if (cancelIndex >= 0) cancelIndex else choices.size - 1) }
      builder.show()
    }
    return promise
  }

  override fun prompt(options: DialogPromptOptions): Promise<String?> {
    val promise = Promise<String?>()
    val activity = DialogsActivity.current
    if (activity == null) {
      promise.reject(IllegalStateException("No activity to show the dialog in."))
      return promise
    }
    activity.runOnUiThread {
      var settled = false
      fun settle(value: String?) {
        if (settled) return
        settled = true
        promise.resolve(value)
      }
      val input = EditText(activity).apply {
        hint = options.placeholder
        setText(options.defaultValue)
        inputType = when {
          options.secure -> InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
          options.keyboard == DialogKeyboard.URL -> InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
          options.keyboard == DialogKeyboard.EMAIL -> InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
          else -> InputType.TYPE_CLASS_TEXT
        }
      }
      val padding = (20 * activity.resources.displayMetrics.density).toInt()
      val container = FrameLayout(activity).apply {
        setPadding(padding, 0, padding, 0)
        addView(input)
      }
      val builder = AlertDialog.Builder(activity).setView(container)
      if (options.title.isNotEmpty()) builder.setTitle(options.title)
      if (options.message.isNotEmpty()) builder.setMessage(options.message)
      builder.setNegativeButton("Cancel") { _, _ -> settle(null) }
      builder.setPositiveButton(options.confirmText.ifEmpty { "OK" }) { _, _ -> settle(input.text.toString()) }
      builder.setOnCancelListener { settle(null) }
      builder.show()
    }
    return promise
  }

  companion object : HybridDialogsSpec.Companion {
    override fun constructor() = HybridDialogs()
  }
}
