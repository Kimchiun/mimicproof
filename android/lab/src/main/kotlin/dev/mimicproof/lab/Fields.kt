package dev.mimicproof.lab

import android.text.Editable
import android.text.InputFilter
import android.text.InputType
import android.text.TextWatcher
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.ComposeView

/** Fields that take a text as it is, and fields that change it. The app writes down what each of them holds. */
class Fields(private val app: MainActivity, private val slot: FrameLayout) {
    private val column = LinearLayout(app).apply { orientation = LinearLayout.VERTICAL }

    fun show() {
        // The other screens leave the window as it is, so that the keyboard covers a part of them. Here it makes room, as in most apps.
        app.window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        slot.addView(ScrollView(app).apply { addView(column) }, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        field("Name")
        field("Short") { filters = arrayOf(InputFilter.LengthFilter(3)) }
        field("Digits") { inputType = InputType.TYPE_CLASS_NUMBER }
        field("Phone") { inputType = InputType.TYPE_CLASS_PHONE; addTextChangedListener(Dashes()) }
        field("Secret") { inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD }
        field("Short secret") { filters = arrayOf(InputFilter.LengthFilter(4)); inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD }
        field("Notes") { inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE; minLines = 2 }
        field("Search") { isSingleLine = true; setOnEditorActionListener { v, _, e -> if (e == null || e.action == KeyEvent.ACTION_DOWN) app.hit("search ${v.text}"); true } }
        column.addView(ComposeView(app).apply { setContent {
            var text by remember { mutableStateOf("") }
            OutlinedTextField(text, { text = it; app.note("holds Composed \"$it\"") }, label = { Text("Composed") })
        } })
    }

    private fun field(name: String, more: EditText.() -> Unit = {}) {
        val input = EditText(app).apply { id = View.generateViewId(); more() }
        input.addTextChangedListener(object : TextWatcher {
            override fun afterTextChanged(s: Editable) = app.note("holds $name \"$s\"")
            override fun beforeTextChanged(s: CharSequence, start: Int, count: Int, after: Int) = Unit
            override fun onTextChanged(s: CharSequence, start: Int, before: Int, count: Int) = Unit
        })
        column.addView(TextView(app).apply { text = name; labelFor = input.id })
        column.addView(input, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
    }

    /** 01012345678 becomes 010-1234-5678 while it is typed. */
    private class Dashes : TextWatcher {
        private var busy = false
        override fun afterTextChanged(s: Editable) {
            if (busy) return
            busy = true
            val d = s.filter(Char::isDigit).toString()
            s.replace(0, s.length, listOf(d.take(3), d.drop(3).take(4), d.drop(7)).filter { it.isNotEmpty() }.joinToString("-"))
            busy = false
        }
        override fun beforeTextChanged(s: CharSequence, start: Int, count: Int, after: Int) = Unit
        override fun onTextChanged(s: CharSequence, start: Int, before: Int, count: Int) = Unit
    }
}
