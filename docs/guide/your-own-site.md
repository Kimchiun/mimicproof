# Testing your own site

Start with [Test your own site](../../README.md#test-your-own-site) in the README. It takes you to a first test that logs in. This page is for what comes after that.

Check [what does not work yet](../../README.md#what-works-today-and-what-does-not) before you plan your tests.

## How to say which element you mean

**Let `look` tell you.** It lists what is on the screen, from top to bottom, with a line for each element that you can copy into your test:

```sh
npx mimicproof look my-site
```

Each line was tried on that screen and finds only that element. If an element has no line, the list says why, such as `more than one has this name, so a test cannot tell which one`.

- **For a later page**, such as the one after logging in, put the steps that lead there into a test file and add `--flow login.yaml`. If the steps cannot go on, you see the screen where they stopped. To do only the first five steps of a longer file, add `--steps 5`.
- **The steps really happen in your app**, every time you run this. If they place an order, there is one more order each time.
- **If the list is long**, add `--find pay` to see only what has "pay" in it. Without it, the list ends after 100 elements. `--all` shows the rest.
- **Leave out what changes from day to day**, such as a date or the number of an order. The line for it is right today, but not tomorrow.
- `look` does not show what is typed into a field, only that it is `already filled in`.

**If you write the line yourself**, try these from top to bottom, and stop at the first one that works.

| Way | Example | When |
|---|---|---|
| The text on the screen | `tap: Log in` | Most of the time. Write the whole text, with the same capital letters |
| The label of a field | `type: { into: Email, text: a@example.com }` | Typing, and [choosing from a list](#choosing-from-a-list). If a field has no label, the grey hint inside it works too |
| The kind and the name | `tap: { role: button, name: Log in }` | The page title and the button say the same thing, or the button is only a picture |
| A text in the same row | `tap: { text: Delete, row: Apple }` | [Every row has the same button](#several-buttons-with-the-same-name) |
| The ID | `tap: { id: cancel-1002 }` | Nothing else can tell it apart, or its text keeps changing |

`role` can be `button`, `link`, `textbox`, `checkbox`, `radio`, `switch`, `combobox`, `tab`, `menuitem`, `option`, `heading`, `image`, `list`, `listitem` or `text`.

**What looks like a button may be a link.** `role: button` does not find a link, so a check can say `Expected 2 elements, got 0` while you see two of them on the screen. The next line then says `another role: link 2`. Write `role: link` instead. If you are not sure which it is, leave the role out. `look` also says which it is, after the `#`.

**Capital letters count.** `tap: place order` does not find "Place Order". Some pages only make their text look like capital letters. If the app has "Place Order" and the screen shows "PLACE ORDER", both `tap: Place Order` and `tap: PLACE ORDER` work. This is the same for `visible`, `notVisible` and `name`.

**If `look` has no line for an element**, you can look it up in Chrome. Right-click the element and choose Inspect. The marked line shows the kind, the ID and the hidden name:

| In the line | What it means |
|---|---|
| It starts with `<button` | `role: button` |
| It starts with `<a` | Most likely `role: link` |
| `data-testid="..."` or `id="..."` | The ID. If it has both, use `data-testid` |
| `aria-label="..."` | The hidden name. Use it as `name` |

**Put quotes around text** that has a colon, a `#` or a comma:

```yaml
name: Text with punctuation
app: my-site
steps:
  - open: { reset: true }
  - expect: { visible: "Total: $4.50" }
  - expect: { visible: "Order #1001" }
  - expect: { visible: "Fast, free delivery" }
```

## Choosing from a list

For a select box, such as a country or a size, write the label next to the box and the option, both as you see them:

```yaml
  - choose: { from: Shipping, option: Express }
  - expect: { visible: { role: combobox, name: Shipping }, value: Express }
```

The second line checks that the box really shows "Express" now. Some apps put another option in its place, for example when the one you chose is not available. Without this check, the test then passes with a note.

- **If the list does not have the option**, the test fails and shows what is in the list. If the option is there but cannot be chosen now, such as a size that is sold out, it says so.
- **If the list has headings, and the option is under more than one of them**, add the heading: `choose: { from: Category, under: Drinks, option: Other }`.
- **Some apps draw the list themselves.** Then tap the box, and tap the option in the next step. If you write `choose` there, the test fails and the report shows both lines. It finds the box by the words on it, such as "Choose a size". If you wrote other words, it only says that the box `was not on the screen`. This is what the two steps look like:

  ```yaml
    - tap: Choose a size
    - tap: Large
  ```

- **If a test from an older version has the value behind the option**, such as `value: exp`, change it to the words you see: `value: Express`.

## Several buttons with the same name

A list of orders often has View on every row. **Say which row you mean, by a text that is in it:**

```yaml
  - tap: { text: View, row: "Order #1002" }
```

With only `tap: View`, the test fails, because MimicProof does not guess. The result then shows the line for the first row, and you only have to change the text in it:

```text
Tap text="View": more than one element matches. 3 candidates:
    - link name="View" (402,110 34x17)
    - link name="View" (402,138 34x17)
    - link name="View" (402,166 34x17)
  To say which one, add a text from its row: { text: View, row: "Order #1001" }
```

This works in tables, in lists and for cards next to each other. `look` shows such lines, too.

| What you want | How to write it |
|---|---|
| Tap a button that is only a picture | `tap: { role: button, name: Delete, row: Apple }` |
| Tick a checkbox next to a text, as in a to-do list | `tap: { role: checkbox, row: Milk }` |
| Check that it is ticked | `expect: { visible: { role: checkbox, row: Milk }, checked: true }` |
| Check something in the row | `expect: { visible: { text: Canceled, row: Apple } }` |
| Type into a field in the row | `type: { into: { name: Quantity, row: Apple }, text: "5" }` |
| Check a field in the row | `expect: { visible: { role: textbox, name: Quantity, row: Apple }, value: "5" }` |
| Choose from a select box in the row | `choose: { from: { name: Size, row: Apple }, option: Large }` |
| Count the buttons on all rows | `expect: { visible: { role: button, name: View }, count: 3 }`, or `role: link` if they are links |

- **Use a text that only this row has**, such as the number of the order. If two rows have "Apple" in them, the test fails and says so.
- **Write the whole text**, as everywhere else. If the row says "Apple $3.00" in one piece, `row: Apple` fails, and the result shows you the longer text.
- **If the row does not have what you look for, the test fails.** It does not take the button of another row.
- **If the button only comes up when the mouse is over the row**, the test cannot find it at first, and the report asks you about that. Tap a text in the row before it, one that is not a link: `tap: Bread`, and then `tap: { text: Delete, row: Bread }`.
- **If the row has a smaller list in it, use a text next to the button.** An order may list its items and have one Delete button for all of them. On some pages, `row: Apple` then fails. On others, it taps that button, and the whole order is deleted. Write `row: "Order #1002"` instead.
- **Some product cards have the name in a small list, too**, such as "Apple" and "Large" below each other. `row: Apple` can fail there. If the card has a title, use that after `row:`. If it has none, the button needs [an ID](#when-row-does-not-work).
- **With `notVisible`, also check what the row should say now.** `expect: { notVisible: { text: Waiting, row: Apple } }` also passes if the whole row is gone. You only get [a note](when-a-test-fails.md#a-pass-can-have-notes-too) if "Waiting" was never in that row in this run, for example because you mistyped "Apple". Put `expect: { visible: { text: Done, row: Apple } }` before it. If the row has no new text to check, use `expect: { visible: Apple }`.
- **If the row itself should be gone**, write `expect: { notVisible: Apple }`, and check something that should still be there, such as `expect: { visible: Banana }`.
- You cannot say "the second View" yet.

### When `row` does not work

On some pages, MimicProof cannot tell where a row begins and ends. The test then fails with `The page does not show where the row with "Apple" begins and ends`. And if two rows have the same words in them, no text tells them apart. Then the button needs its own ID or name. **Ask a developer for one of these.** Both are small changes, and they work for links too:

```html
<button data-testid="view-1002">View</button>
<button aria-label="View order 1002">View</button>
```

For the first one, write `tap: { id: view-1002 }`. For the second, write `tap: { role: button, name: View order 1002 }`. The second one also helps people who use a screen reader.

## Text that changes every time

You cannot write "any number here" yet, so `visible: "Order #1042 is complete"` only passes once. Check something next to it that stays the same, or check by ID that it is there:

```yaml
  - expect: { visible: { id: order-number } }
```

This passes whatever the number is, so it does not tell you that the number is right.

## If an AI tool writes your tests

An AI tool can write a test with you, step by step in the open app, or use `look` in a terminal. It sees nothing of your app that way until you allow it. The reports are not part of this limit. [Writing tests with an AI tool](ai-tool.md) shows how to connect it, what it sees, and how to check the test it wrote.

## Questions and messages in a window

Some apps ask "Delete this order?" in a window, or show "Saved" in one. There are two kinds:

- **A window of the browser.** It is at the top, with the address of the site in it, and nothing on the page works until you close it. Use `dialog`.
- **A window that the app draws on its own page.** Tap its button, like any other: `tap: OK`.

If you use the wrong one, the test fails and the result tells you which one it is.

```yaml
name: A customer deletes an order
app: my-site
steps:
  - open: { reset: true }
  - tap: Delete
  - dialog: { text: Delete this order?, answer: accept }
  - expect: { visible: The order was deleted }
```

| What you want | How to write it |
|---|---|
| Press OK | `dialog: { text: Delete this order?, answer: accept }` |
| Press Cancel | `dialog: { text: Delete this order?, answer: dismiss }`. Then check that the order is still there |
| Press OK, whatever the question is | `dialog: accept` |
| Check a message that only has an OK button | `dialog: { text: Saved }` |

- **If the app asks and no step answers, the test fails**, and the result shows the line to add. **Older versions always pressed Cancel.** If you have a test from then, add the line, also if you want Cancel.
- **Write the question, too, not only `dialog: accept`.** If "Delete this order?" turns into "Delete all orders?" one day, `dialog: accept` still presses OK, and the test passes. With the text, it fails.
- **Write all of the text in the window.** If it has several lines, write them one after the other: `Delete the file? This cannot be undone.` If the window says something else, the test fails, and MimicProof does not press OK.
- **If two windows come up one after the other**, such as a message and then a question, write two `dialog` steps.
- **A message that no step checks** is closed, and the test gets a note: `A dialog (alert) appeared: "Saved"`.
- **You cannot type into such a window yet.** If it has a field, `accept` takes what is already in the field.

## Windows that only appear sometimes

A newsletter or cookie window may cover the page in one run and stay away in the next. List such windows in `mimicproof.config.yaml`, under the name of the app. For each one, write a text in the window and the button that closes it:

```yaml
apps:
  my-site:
    web:
      url: http://localhost:3000/
    popups:
      - { visible: Special offer, tap: Close }
      - { visible: We use cookies, tap: Accept }
```

This counts for every test of this app, so the tests need no step for it. When such a window is in the way, MimicProof taps the button in that window, goes on, and adds a line to the result: `Closed the window "Special offer"`. If the window does not come up, or is not in the way, nothing happens.

- **Write the whole text**, as in a test. `Special offer` does not find "Special offer: 20% off".
- **If a test has failed because of the window, copy the line from its report.** It is under **It only comes up sometimes**. It also works if the button is only an × or a picture, as in `tap: "×"` or `tap: { role: button, name: Close }`.
- **The window is closed before your step if the page has the same words as the window**, such as a second "OK". So your steps are for the page. If only the window has them, or your test has just checked the text of the window, it stays open for your step.
- **Find out first what the button does.** Close only closes the window, but Accept or OK may change something in the app. The report reminds you of that.
- **Never list an error message or a question of the app**, such as "Your card was refused". It would be closed, too, and the test could pass although something went wrong.
- **A window inside an iframe** cannot be closed. The result then says `In the way: <iframe>`. Ask a developer to turn it off on the test server.

If a window that you have listed still holds up a test, the result says why:

| The result says | What to do |
|---|---|
| `a window is written as "Special offer", but the one in the way says "Special offer: 20% off"` | If it is the same window, write it the way it is shown. If it is an error, do not list it: the app has a problem. The report has the corrected line, under **It only comes up sometimes** |
| `The window in the way is not under popups` | This is another window than the ones you have listed. The same part of the report has the line to add |
| `no button in that window shows the text "Close"` | The button is only an × or a picture. Replace `tap: Close` with what stands after `Write there:` |
| `there is no "Close" in that window` | The button has another name. In the report, the step under **Yes** has what to write after `tap:` |
| `"Close" is in that window more than once` | Name the button by its ID: `tap: { id: offer-close }`. A developer can tell you the ID |
| `the page does not show where its window begins and ends` | Add the ID of the window: `{ visible: Special offer, tap: Close, in: { id: offer } }`. A developer can tell you the ID |
| `"Close" was tapped once, but the window is still there` | Close it by hand. If that does not work either, the button is broken. Report it |

## Cards that slide sideways

`swipe: left` turns the mouse wheel in the middle of the window. It only moves cards that are in the middle and that react to the wheel. If the card does not move, tap the button that shows the next one:

```yaml
  - tap: Next
  - expect: { visible: Second offer }
```

## Logins that need a code or an identity check

MimicProof cannot read a code from a text message, an email or an app, and it does not get past identity checks. Ask a developer to skip that step for your test account, **on the test server only**. Never have it turned off on the real site.

## Checks that prove something

- **After a tap, check words that only appear when it worked**, such as "Your order is complete". A title like "Payment result" also shows up when the payment fails.
- **Do not rely on `notVisible` for errors.** You have to guess the exact words. If you wrote `notVisible: Could not save` and the app says "Save failed", the test passes. It also passes if the right words come up but go away by themselves before the time limit, and there is no note about that yet. So check the message for success as well. If that check fails, the report shows the error, even if it has gone away. Some apps say "Done" and show an error at the same time. Then only [opening the page again](#did-it-really-save) shows whether it worked.
- **Check the message for success first, and `notVisible` after it.** Many messages go away after a few seconds, and `notVisible` keeps watching until the time limit. If it comes first, "Saved" may be gone before the test looks for it. The test then fails, although the app is fine.
- **To check that something is gone, also check something that should still be there.** An empty page has no error message on it either.
- **If a tap should change nothing, use [`still`](#when-nothing-should-change).**
- **The grey hint inside an empty field does not count as visible.** `visible: Search products` fails if those words are only a hint. To check what a field holds, use `value`, as in the next example.

### Did it really save?

"Saved" on the screen does not prove that the server kept it. Open the page again and look. Save **two different values**, one after the other. With only one, the test can pass even when saving is broken, because yesterday's run left the same value there. If MimicProof saw that value on a screen before the test typed it, it warns you with [a note](when-a-test-fails.md#a-pass-can-have-notes-too). For typed text, it also shows the lines to add, or an example. It cannot do that if the test never opens such a screen.

**Open the page again before you check each value, the first one too.** On the page where you tapped Save, the field can still show what you typed, even if nothing was saved. A value that the app refuses, for example with "This name is already taken", does not count as one of the two.

**Check both values in the same place.** Suppose you check the first one in the settings, and the second one in the greeting "Hello, Kim Two" on the home page. If the greeting stops changing one day, the test still passes, because yesterday's run left that name there. To test the greeting as well, check both values there too.

```yaml
name: A new display name is still there after opening the page again
app: my-site
steps:
  - open: { reset: true }
  - type: { into: Display name, text: Kim One }
  - tap: Save
  - expect: { visible: Saved }
  - open
  - expect: { visible: { role: textbox, name: Display name }, value: Kim One }
  - type: { into: Display name, text: Kim Two }
  - tap: Save
  - expect: { visible: Saved }
  - open
  - expect: { visible: { role: textbox, name: Display name }, value: Kim Two }
```

`open` without `reset` loads the site again. If the field is on another page, add the steps that lead there after each `open`.

**If your site needs a login**, add `- use: login.yaml` after the first `open` ([how to write that file](../../README.md#test-your-own-site), step 6). Most sites keep you logged in after that, but some apps forget the login every time the page loads. To find out, log in by hand and reload the page in the browser. If you have to log in again, add `- use: login.yaml` after **every** `open`. If you are still logged in, leave it out there. The test would fail, because there is no Log in button to tap.

**For a setting that you turn on or off, do both in one test.** Turn it on and check, then turn it off and check. This one starts with the setting off:

```yaml
name: Email news can be turned on and off again
app: my-site
steps:
  - open: { reset: true }
  - tap: Email news
  - expect: { visible: Saved }
  - open
  - expect: { visible: { role: checkbox, name: Email news }, checked: true }
  - tap: Email news
  - expect: { visible: Saved }
  - open
  - expect: { visible: { role: checkbox, name: Email news }, checked: false }
```

- **Do not tap it only once.** Tomorrow the same tap would turn it off again, and `checked: true` would fail although the app is fine. After two taps it is back where it started.
- **Open the page again before both checks**, for the same reason as above.
- **Wait for a message such as "Saved" before you open the page again.** Some apps save a moment after the tap, and opening the page too soon stops that. If your app has a Save button, add `tap: Save` after each tap on the setting.
- **If your app shows no message**, replace each `Saved` line with these two. Use a word that stays on the page, and the error you would expect:

  ```yaml
    - expect: { visible: Settings }
    - expect: { notVisible: Could not save }
  ```

  `notVisible` keeps watching until the time limit, so the app has time to save, even if you do not know the exact words of the error. This takes 10 seconds each time, unless you changed the limit. An app that needs longer than the limit to save still fails.
- **If the test stops halfway, the setting may stay on.** The next run then fails at `checked: true`, although the app is fine. After a failed run, look at the setting and turn it off by hand.
- If the test does not find the checkbox and lists a `switch` with that name under `Similar elements`, write `role: switch` instead.

**If you add something to a list**, open the page again and check it, then remove it and check that only this one is gone. Otherwise tomorrow's list has two of the same, and `visible` fails with `more than one element matches`, although the app is fine. This also happens with comments, activity logs and orders. If your app cannot remove them, have the test data cleaned up before each run.

```yaml
name: A customer adds an umbrella and removes it again
app: my-site
steps:
  - open: { reset: true }
  - type: { into: New item, text: Umbrella }
  - tap: Add
  - open
  - expect: { visible: Umbrella }
  - tap: { role: button, name: Remove Umbrella }
  - expect: { visible: Umbrella was removed from your cart. }
  - expect: { visible: Banana }
  - expect: { notVisible: Umbrella }
```

"Banana" was in the cart before the test. Checking it shows that the rest of the list is still there. If every row has the same Remove button, write `tap: { text: Remove, row: Umbrella }`.

**If you remove something on another page and then go back to the list, write it exactly as the list shows it:** `notVisible: Apple $3.00`, not `notVisible: Apple`. With only the name, the test can pass even if the row "Apple $3.00" is still in the list, sometimes without a note.

### When the app changes it back

Some apps show a checkbox as ticked at once, and take that back when the server turns it down. Others empty a field that should have kept its text. If you check `checked` or `value` right after the tap or the typing, MimicProof looks once more before the step passes:

- **It watches for half a second after the tap or the typing.** If the app has sent something to the server, it also waits for the answer, at most until the time limit, or until the app says something new, such as "Saved". A message like that may be gone soon, and the next step may need it. If no other action comes after the check, MimicProof waits at the end of the test for the answer that is still missing, once for all checks, and looks again. If it still does not come, or if there was another action, such as a tap or `open`, the test passes with [a note](when-a-test-fails.md#a-pass-can-have-notes-too) that ends with `What the answer changes was not seen`. Waiting at the end takes up to 10 seconds. If the app changes the screen once the answer is there, for example to an error or another page, another note says so, unless a short message such as "Saved" comes up. You also get a note if the app takes a field away or puts a window over it after its `value` was as expected. In both cases, add a check at the end for something that is not there before the answer, and the note is gone.
- **If the app has changed it back by then, or there is nothing left on the screen, the test fails**, and the report says so.
- **If other text on the screen is gone as well, the test passes with a note.** The app may have moved on, for example to the next question of a quiz, where nothing is chosen yet. Then check the text of the new screen instead, and the note is gone. If a new message says that the app could not save, the test still fails. MimicProof knows such messages in English and Korean.
- **If the app changes it back later than that, and not because of an answer from the server, the test passes.** To be sure that a setting was kept, [open the page again](#did-it-really-save) and check it there.

**Some apps do this on purpose.** A task that repeats is ticked, moves to its next date, and is not ticked any more. A field for product codes sends each code by itself, and is empty again. Leave out the check of the box or the field there, and check what stays:

```yaml
  - tap: Water the plants
  - expect: { visible: "Next: Friday" }
```

A field that is emptied when you tap Send is no problem. The check before that tap has passed by then.

### When nothing should change

Sometimes the right answer of the app is to do nothing, for example when someone adds an empty entry to a to-do list. A `visible` check does not prove much here, because the text was there before the tap as well. The test then passes with a note. Write `still` instead:

```yaml
name: An empty entry is not added to the list
app: my-site
steps:
  - open: { reset: true }
  - tap: Add
  - expect: { still: 1 item left }
```

This passes if "1 item left" was on the screen right before the tap, and is still there one second after the last answer of the server has come. If the app adds the empty entry, the test fails, and the report says `"1 item left" was not on the screen. The screen shows "2 items left".`

- **Choose a text that would change if something went wrong**, such as a number. The title "My list" stays the same whether the entry was added or not.
- **It also passes if the button does nothing at all.** The report reminds you of that at this step. So do not use it after saving or deleting, and have another test that adds a real entry.
- **Write it after the tap that should change nothing.** It compares the screen with the one right before the last action. If there was none since the app was opened, the test stops.
- It takes the same words as `visible`, such as `still: { text: Waiting, row: Apple }`. Put other checks in steps of their own. Several checks after one tap are fine.
- **After `answer: dismiss`, `visible` is enough**, as in `visible: Order 1042`. MimicProof watches the order for one second there, too, so the test fails if the app deletes it a moment after Cancel.

### Notes after `notVisible`

You removed "Apple", and now the page says "Apple was removed from your cart." The word is still on the screen, so the test passes with a note. You can make the note go away:

| The note says | What to do |
|---|---|
| `"Apple" went away from one place, but it is still here: "Apple was removed from your cart."` | Check that message too, before the `notVisible`: `expect: { visible: Apple was removed from your cart. }` |
| `"Apple" is not there on its own, but it is part of a longer text` | Write the whole text of the row that should go away: `expect: { notVisible: Apple $3.00 }`. This is also the stricter check. If the row is still there, it fails, while `notVisible: Apple` still passes, and does not always add this note |
| `"Apple" is gone, but the line in its place still has the word: "Apple (removing...)"` | The line stayed like this until the time ran out. If it should have gone away, the app is slow or stuck. Report it. If the page is right that way, look at the end of the note. After `add this check`, it shows what to add before the `notVisible`: `expect: { visible: "Apple (removing...)" }` |
| The same, but it ends with `check other text that newly appears after this step` | The line has a time or another number in it, such as "Apple (removed at 19:41)", and that may be different next time. If the page is right that way, check something else that is new after the tap, before the `notVisible`, such as `expect: { visible: Your cart has changed }` |
| `"Menu" is not there as text, but a button with a picture has that name` | Say that you mean the button: `expect: { notVisible: { role: button, name: Menu } }`. This fails while the button is on the screen |
| `"Apple" stands alone in its row, so "Overdue" is not there either` | Look at the page. **If "Apple" is only left in a menu**, its row is gone. If the app should have kept the row, report it. To make the test fail then, check something else in the row before the `notVisible`: `expect: { visible: { text: "Order #1002", row: Apple } }`. **If it is the right row, and nothing else should be in it**, you can ignore the note. If no row should have the word, write `expect: { notVisible: Overdue }`, which gives no note |

If the note shows something that should not be there, it may be a bug. Do not make it go away.

### When one message replaces another

In some shops, "Added to cart" turns into "$3.00 to go for free delivery" after a moment. If your test adds a second product while the first "Added to cart" is still there, `notVisible` can fail with `text="Added to cart" is no longer on the screen either`, although the app is fine. After the last tap, check only the message that stays:

```yaml
name: A customer adds two products
app: my-site
steps:
  - open: { reset: true }
  - tap: Add Apple
  - expect: { visible: Added to cart }
  - tap: Add Grapes
  - expect: { visible: $3.00 to go for free delivery }
  - expect: { notVisible: Could not add }
```

If you check both messages after the last tap, the test still fails.

## More than one test

Give each test its own file and its own `name`. Run several by listing them:

```sh
npx mimicproof test first.yaml orders.yaml
```

All of them are in [one report](when-a-test-fails.md#1-open-the-report). The ones that need a look come first.

**If your tests share `login.yaml`, end that file with a check**, such as `- expect: { visible: Log out }`. When the password has changed one day, all of them stop at that same line, and the report shows them as one problem. Without it, each test stops at its own next check and gets a card of its own.

Start every test with `open: { reset: true }`. Otherwise it may still be logged in from the test before it, and the Log in button will not be there.

If your site often needs more than 10 seconds, raise the limit for the whole project in `mimicproof.config.yaml`. This is 20 seconds:

```yaml
timeoutMs: 20000
apps:
  my-site:
    web:
      url: http://localhost:3000/
```

### If the project is in Git

Put these lines in the file `.gitignore`, next to `mimicproof.config.yaml`. If there is none, make it with `New-Item .gitignore` in PowerShell, or `touch .gitignore` on macOS and Linux:

```text
node_modules/
.mimicproof/
mimicproof-report/
```

The first is what npm installed. The other two hold pictures and text from your site, and there may be customer data in them. With these lines, Git leaves them out, so they are not shared together with your tests.

### On a build server

`--junit` also saves the results as JUnit XML, a format made for build servers. You choose the name of the file:

```sh
npx mimicproof test first.yaml orders.yaml --junit results.xml
```

**We have not tried it on a real build server yet.** This is what we know:

- **The file is replaced on every run**, unlike the report. MimicProof puts it in the folder where you run the command.
- **It has no pictures.** If you want them, have the server keep the folder `mimicproof-report` too.
- **It has text from the screen in it**, so there may be customer data in it, as in the report. The passwords that your tests use are hidden, but in rare cases [a part of one can still show](when-a-test-fails.md#5-send-it-to-a-developer). If the project is in Git, add `results.xml` to `.gitignore` as well.
- **`failure`** means that something was not as the test expects. **`error`** means that the app could not be checked.
- **The exit code counts too:** `0` passed, `1` failed, `2` could not be checked. If the settings file is wrong, the run ends with `2` and writes no file, so an old one may still be there.
- **If the output says that text of the screen is left out**, MimicProof does not know that this is a build server. Set the environment variable `CI` to `true` there. Many build servers do that themselves. The report and the file from `--junit` have the whole reason in any case.
- Set `MY_SITE_PASSWORD` in the settings of the server, in the place it has for secrets. Do not write the password into a file.
