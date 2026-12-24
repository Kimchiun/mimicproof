# Testing your own site

Start with [Test your own site](../../README.md#test-your-own-site) in the README. It takes you to a first test that logs in. This page is for what comes after that.

Check [what does not work yet](../../README.md#what-works-today-and-what-does-not) before you plan your tests.

## How to say which element you mean

Try these from top to bottom, and stop at the first one that works.

| Way | Example | When |
|---|---|---|
| The text on the screen | `tap: Log in` | Most of the time. Write the whole text, with the same capital letters |
| The label of a field | `type: { into: Email, text: a@example.com }` | Typing. If a field has no label, the grey hint inside it works too |
| The kind and the name | `tap: { role: button, name: Log in }` | The page title and the button say the same thing, or the button is only a picture |
| The ID | `tap: { id: cancel-1002 }` | Nothing else can tell it apart, or its text keeps changing |

`role` can be `button`, `link`, `textbox`, `checkbox`, `radio`, `switch`, `combobox`, `tab`, `heading`, `image`, `list`, `listitem` or `text`.

**What looks like a button may be a link.** `role: button` does not find a link, so a check can say `Expected 2 elements, got 0` while you see two of them on the screen. The next line then says `another role: link 2`. Write `role: link` instead. If you are not sure which it is, leave the role out, or look it up as below.

**To find the kind, the ID and the hidden name**, right-click the element in Chrome and choose Inspect. Look at the marked line:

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

## Several buttons with the same name

A list of orders often has a View button on every row. `tap: View` then fails and lists them all, because MimicProof does not guess:

```text
Tap text="View": more than one element matches. 3 candidates:
    - button name="View" (112,153 45x21)
    - button name="View" (112,178 45x21)
    - button name="View order 1003" (112,203 45x21)
```

**Read this list first.** Each line shows the kind, the ID if there is one, and the name. Here the third button has a name of its own, so you can tap it. The first two are the same in every way, so you cannot choose between them yet.

| Works | Does not work yet |
|---|---|
| The button has its own ID: `tap: { id: cancel-1002 }` | "The second View" |
| The button has its own hidden name: `tap: { role: button, name: View order 1003 }` | "The View next to Order 1002" |
| Counting them: `expect: { visible: { role: button, name: View }, count: 3 }` | |

If yours are links, write `role: link` in these examples.

**If the lines are all the same, stop here and ask a developer** for one of these. No other way of writing the step will help. Both are small changes, and they work for links too:

```html
<button data-testid="view-1002">View</button>
<button aria-label="View order 1002">View</button>
```

The second one also helps people who use a screen reader.

## Text that changes every time

You cannot write "any number here" yet, so `visible: "Order #1042 is complete"` only passes once. Check something next to it that stays the same, or check by ID that it is there:

```yaml
  - expect: { visible: { id: order-number } }
```

This passes whatever the number is, so it does not tell you that the number is right.

## Windows that only appear sometimes

A test cannot say "close it if it appears" yet.

- **It appears on every fresh visit**, like most cookie and newsletter windows: start with `open: { reset: true }`, so that it always appears, and close it in the next step.
- **It appears at random**: ask a developer to turn it off on the test server.

```yaml
name: A visitor adds an item
app: my-site
steps:
  - open: { reset: true }
  - tap: No thanks
  - tap: Add
  - expect: { visible: Added }
```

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
- **Do not rely on `notVisible` for errors.** You have to guess the exact words. If you wrote `notVisible: Could not save` and the app says "Save failed", the test passes. Check the message for success as well.
- **To check that something is gone, also check something that should still be there.** An empty page has no error message on it either.
- **The grey hint inside an empty field does not count as visible.** `visible: Search products` fails if those words are only a hint. To check what a field holds, use `value`, as in the next example.

### Did it really save?

"Saved" on the screen does not prove that the server kept it. Open the page again and look. Save **two different values**, one after the other. With only one, the test can pass even when saving is broken, because yesterday's run left the same value there. MimicProof does not warn you about this yet.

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

`open` without `reset` loads the site again and stays logged in. If the field is on another page, add the steps that lead there after each `open`.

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

  The test then passes with a note that everything after the tap was already true. You can ignore that note here, because the check after `open` is the proof.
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

"Banana" was in the cart before the test. Checking it shows that the rest of the list is still there.

### Notes after `notVisible`

You removed "Apple", and now the page says "Apple was removed from your cart." The word is still on the screen, so the test passes with a note. You can make the note go away:

| The note says | What to do |
|---|---|
| `"Apple" went away from one place, but it is still here: "Apple was removed from your cart."` | Check that message too, before the `notVisible`: `expect: { visible: Apple was removed from your cart. }` |
| `"Apple" is not there on its own, but it is part of a longer text` | Write the whole text of the row that should go away: `expect: { notVisible: Apple $3.00 }`. This is also the stricter check. If the row is still there, it fails, while `notVisible: Apple` only adds this note |
| `"Menu" is not there as text, but a button with a picture has that name` | Say that you mean the button: `expect: { notVisible: { role: button, name: Menu } }`. This fails while the button is on the screen |

If the note shows something that should not be there, it may be a bug. Do not make it go away.

## More than one test

Give each test its own file and its own `name`. Run several by listing them:

```sh
npx mimicproof test first.yaml orders.yaml --platform web
```

Start every test with `open: { reset: true }`. Otherwise it may still be logged in from the test before it, and the Log in button will not be there.

If your site often needs more than 10 seconds, raise the limit for the whole project in `mimicproof.config.yaml`. This is 20 seconds:

```yaml
timeoutMs: 20000
apps:
  my-site:
    web:
      url: http://localhost:3000/
```

If the project is in Git, add `.mimicproof/` and `node_modules/` to `.gitignore`. The first only holds screenshots of failures, and the second is what npm installed.
