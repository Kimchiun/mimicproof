# When a test fails

Every run saves a report. When a test fails, the report says what went wrong, shows the screen at that moment, and asks you a question. **It does not tell you yet whether the app or the test is at fault.** Your answer to the question does. This page helps when you need more than the report. If you are still not sure at the end, send the report to a developer.

## 1. Open the report

The end of the output says where it is:

```text
1 test: 0 passed, 1 failed
Report: mimicproof-report\1224-0705.html
```

Double-click that file, and it opens in your browser. It also opens without internet, and on a computer that does not have MimicProof.

**If the output says that text of the screen is left out**, the reason is only in the report. So are some of the [notes](#a-pass-can-have-notes-too) of tests that passed. MimicProof does this if an AI tool may be able to read the output: in a window that an AI tool has opened, or if you send the output to a file.

![A report. At the top: Could not tap "Pay". It was not on the screen, but something similar was: "Pay later" (button). Below it are a question with what to do for each answer, and a picture of the screen with a red box around "Pay later".](../readme/report.png)

**Start with "What to do next".** Most of the time it asks one question, and says what to do for each answer. If you can answer it, do that, and you are done. If there is no question, only `Send this file to a developer`, then the app or its server usually reported an error after the last action. You do not have to find out more. If it goes on with `If they say that the screen was changed on purpose`, leave the test as it is until a developer has told you so. The rest of the report shows more:

| Part | What it shows |
|---|---|
| **The screen when it stopped** | A picture of that moment. The red box marks what the failure is about, if MimicProof knows where that was |
| **What MimicProof saw** | What was on the screen instead, and how long it waited |
| **Errors the app reported** | Errors in the app itself, and requests to the server that failed or got no answer. A request that the server turned down, such as a login with a wrong password, is not an error of the app. It is under **What MimicProof saw** and in the list of steps |
| **Steps** | Every step, how long it took, and its line in the test file |
| **Could not be confirmed** | [Notes](#a-pass-can-have-notes-too) about things that MimicProof could not check |
| **For developers** | The full message, as the terminal shows it, what the test typed, and the command that runs the test again |

- **The folder `mimicproof-report` is next to `mimicproof.config.yaml`.** The name of a report is the date and time when the run started. `1224-0705` is December 24, 7:05. A second run in the same minute gets `-2` at the end.
- **A new run never replaces an earlier report.** Nothing deletes the old ones either, so delete those you no longer need.
- **If you ran several tests, they are all in one report.** The ones that need a look come first. If one thing stopped several of them, such as a server that does not answer, they share one card: `The same thing stopped 3 tests`.
- **`6 failed (5 stopped in the app, 1 to correct in the test)`** only says where they stopped. The app may still be fine. The one to correct has no check that proves anything.

## 2. Was the app checked at all?

The report says `Could not be checked` or `Not run` above the headline when the test never got an answer about the app. In the terminal, such a step says `STOP` and not `FAIL`. Fix this first:

| What you see | What to do |
|---|---|
| `File not found: ...` | Are you in the right folder? Type `dir` to see what is in it. If the report also names a file that ends in `.txt`, [rename that file](../../README.md#test-your-own-site) |
| `A test file must be written as "name: value"` | Did you save the file it names? Until you save it in your editor, the file is still empty |
| `This test needs a value in the environment variable ...`, or `The environment variable ... is not set` in the terminal | The test file is fine. Each new terminal window starts without the password. The report shows the command that sets it. Put your test password between [the single quotes](#the-password-may-be-wrong) |
| `Could not connect to ...` | Open the same address in your own browser. Is the site running? Is the address in `mimicproof.config.yaml` right? |
| `The server answered with 503, so the app did not open`, or the same with 502 or 504 | Something answers at that address, but the site is not ready. Someone may be updating it. Try again a little later, or ask whoever looks after the test server |
| `The text, name or id to look for is empty` | The test has quotes with nothing between them, as in `notVisible: ""`. To check that something is gone, name it by its ID: `expect: { notVisible: { id: total } }`. If that fails because an empty box is still on the screen, write `expect: { visible: { id: total }, text: "" }` |
| `still compares the screen with the one right before the last action` | There was no tap or other action before this check. For something that is there when the page opens, write `visible` instead of `still` |
| `The indentation or punctuation is off` | Compare the line it names with the line above it. Text with a `:`, `#` or comma needs quotes: `visible: "Total: $4.50"` |

**If the output has no line that starts with `Report:`,** the settings file or the command is wrong, and only the terminal tells you how:

| What you see | What to do |
|---|---|
| `Could not find mimicproof.config.yaml` | Go to the folder with that file in it. If the message also names a file that ends in `.txt`, [rename that file](../../README.md#test-your-own-site) |
| `apps needs at least one app` | Did you save `mimicproof.config.yaml`? Until you save it in your editor, the file is still empty |
| `write the address of "my-site" like this` | Compare `mimicproof.config.yaml` with the lines under the message. The address goes after `url:`, and the spaces at the start of each line have to be the same |
| `web.url must be a whole address` | Put `http://` or `https://` in front of the address, as in your browser |

`The report was not saved` is something else. The results in the terminal still count, and the end of that line says why there is no file.

## 3. When the question is not enough

For these, there is more to check than the report says:

| The report says | What to check |
|---|---|
| `After the last tap, this came up: "Wrong email or password"` | Can you log in by hand with the same account? [The password may be wrong](#the-password-may-be-wrong). If the test uses `env`, the password is not in the test file, but in your terminal |
| `"Loading" was in the way` | [Slow or stuck?](#slow-or-stuck) |
| Something `was in the way`, and it is a newsletter or cookie window | List the window in `mimicproof.config.yaml`, and it is closed in every test. The report shows what to write under **It only comes up sometimes**. If there is a line for each button, take only the one that closes the window. If the report says that the button `may change data in the app`, find out first what it does. [How to list it, and what to do if it still does not close](your-own-site.md#windows-that-only-appear-sometimes) |
| `The app asked "Delete this order?", and the test does not answer` | Do you know this question? Then add the step that the report shows. [How to answer](your-own-site.md#questions-and-messages-in-a-window). If the question is new, ask a developer whether it should be there |
| `something similar was: "Save" (button)`, but the test looks for the message "Saved" | The button is not the message. Do not change the test to "Save". It would pass even if nothing was saved. Do the same steps by hand. If "Saved" does not come up there either, report it |
| `The server turned down a request (401)`, or another number | The server said no to what the app sent. 401 and 403 usually mean that this account is not logged in, or not allowed to do this. 400, 409 and 422 usually mean that the server did not accept the values, for example because the name is already taken. Check the account and what the test types. If they are right, send the report to a developer |
| `After "..." was tapped, the text on the screen is now the same as before` | If that was a checkbox, skip this question. A checkbox does not change any text. Look at the picture instead. Is the element that the test wanted there, under another name? If it was the second tap on the same button, [the button may still be busy](#the-tap-came-too-early) |
| `After the last tap, "Could not save" (2.0s) came up and went away again` | The number says how long it was there. If it is an error, report it. If it is a new message for success, change the test, and check it right after the tap |
| `It came up after the tap, but went away after 2.0s, before this step` | If this message should go away, move the check to right after the tap, [before any `notVisible`](your-own-site.md#checks-that-prove-something). If it should stay, report it |
| `When it was tapped, nothing in the app was listening for taps on it` | Does the button work when you tap it by hand? If not, it is broken. Report it. If it does, [the tap came too early](#the-tap-came-too-early) |
| `It was tapped right after the page opened, so the app may not have been ready for taps yet` | Open the page by hand, wait a few seconds, and tap. If nothing happens, the button is broken. Report it. If it works, [the tap came too early](#the-tap-came-too-early) |
| `"..." should be checked, but it is not` | Did an earlier run stop halfway and leave this setting on? Then this run turned it off instead of on. [Make sure it is off](your-own-site.md#did-it-really-save) and run the test again. If it still fails, turn the setting on by hand. Is it still on when you open the page again? |
| `"Email news" was as expected right after the last action, but then the app changed it back` | Do the same by hand, and watch the checkbox or the field for a moment. If it should keep what you did, the app has lost it. Report it. If the app changes it back on purpose, [check something that stays instead](your-own-site.md#when-the-app-changes-it-back) |
| `The element is gone, but "Banana" is no longer on the screen either` | Should "Banana" have stayed? Then the app removed too much, or the page went blank. Report it. If it was only a message, check something that stays instead. If another message took its place, [check that one](your-own-site.md#when-one-message-replaces-another) |
| `No answer came from the server` | Open the site in your own browser. If it does not open there either, the server has stopped. Start it again, or ask whoever looks after the test server, and run the test again. If it opens, send the report to a developer |
| `In step 2, the server answered with an error (500)`, `In step 2, no answer came from the server`, or `In step 2, the app reported an error` | The error came earlier, so it may not be what stopped the test. Answer the question, but tell a developer about the error in any case |

Then decide:

- **The app changed on purpose:** update the test.
- **The app should not do this:** report it, even if you do not know why it happens.
- **The data, the server or your own settings are wrong:** neither the app nor the test needs a change. Put it right, or ask whoever looks after the test server, then run the test again.
- **You cannot tell:** do the same steps by hand in a browser. If that does not settle it, send the report to a developer.

It helps to know whether this test has passed before. If it has, and nobody edited it, something else changed: the app, the data or the server. If it has never passed, check the test first.

### Slow or stuck?

Run the test again with more time. If something was in the way, copy the command under the question in the report. It has a longer time limit in it already. Otherwise add `--timeout 30000` to the command yourself. If the test passes then, the page is slow. Tell the developers. If slow is normal on your test server, [raise the limit](your-own-site.md#more-than-one-test). If it still fails, the page is more likely to be stuck. Send the report to a developer.

When a test waited for more than one thing, the report shows them in order:

```text
Waited 10.0s (the element is not on the screen 6.7s, the element keeps moving 0.0s, another element is in the way 3.3s)
```

This page was still loading when the time ran out, so it may be slow, not broken.

### The tap came too early

Some pages show a button before it works. MimicProof waits for the button when it can see that nothing is listening for the tap yet, but not every page lets it see that.

**Tell the developers.** Someone who is quick loses that tap too. Until it is fixed, put two checks before the tap. Use a word that is always on the page, and an error you would not want to see:

```yaml
  - open: { reset: true }
  - expect: { visible: Settings }
  - expect: { notVisible: Could not load }
  - tap: Save
```

`notVisible` keeps watching until the time limit, and that gives the page time to get ready. It makes the test up to 10 seconds longer, unless you changed the limit.

**A button can also be busy with your first tap.** Some buttons change from "Follow" to "Unfollow" at once, but ignore the next tap until the server has answered. Write the second tap with the [ID](your-own-site.md#how-to-say-which-element-you-mean) of the button, such as `tap: { id: follow }`. MimicProof then knows that it is the same button, and waits until the first tap is finished. If the button has no ID, put the two checks above between the taps.

### The password may be wrong

The output hides it, so you cannot see a typing mistake there. First log in by hand, with the same email and password. If that fails too, the password has changed or the account is locked. If it works, set the password again in the terminal where you run the tests:

```powershell
# Windows PowerShell
$env:MY_SITE_PASSWORD = 'your test password'
```

```sh
# macOS, Linux
export MY_SITE_PASSWORD='your test password'
```

Use the name that stands after `env:` in `login.yaml`, and **keep the single quotes**. With double quotes, a `$` in the password would be changed. If the password itself has a single quote in it, type that one twice in PowerShell.

**If `login.yaml` says something like `text: "test-${MY_SITE_PASSWORD}"`**, MimicProof types exactly those characters. Put the whole password into the environment variable, and write `env: MY_SITE_PASSWORD` in place of `text`.

## 4. It is on the screen, but the test cannot find it

This is usually about the test, not the app, even if the report asks something else.

**`look` shows you what to write.** It does the steps of the test again, and lists the screen where they stop, with the line to write for each element:

```sh
npx mimicproof look my-site --flow orders.yaml
```

The steps really happen in the app once more. [More about `look`](your-own-site.md#how-to-say-which-element-you-mean).

The report also has a hint for many of these:

| The report says | What to do |
|---|---|
| `... only as part of a longer text: "Welcome to Acme"` | Is the longer text right? "Not paid" is also a longer text than "Paid". If it is right, write the whole text. If this test used to pass, see [below](#only-the-look-of-the-app-changed) |
| `... but with different capital letters: "welcome to acme"` | Write it the way the screen shows it |
| `2 elements on the screen match it` | Say which row you mean, as in `tap: { text: Delete, row: Apple }`. In most lists and tables, the report shows this line for the first row. [More about rows](your-own-site.md#several-buttons-with-the-same-name). If one of them is left over from an earlier run, [clean it up](your-own-site.md#did-it-really-save) |
| `It was not in the row with "Apple"` | Look at the picture. Is the button in that row? If the report asks you to move the mouse over the row, do that first. Some buttons [only come up then](your-own-site.md#several-buttons-with-the-same-name). If the button is in a bigger box around the row, use the heading of that box instead of "Apple". If the box has no heading, use [the ID of the button](your-own-site.md#when-row-does-not-work). If the button is missing, report it |
| `No row with "Apple" was on the screen` | Is "Apple" written as on the screen? If it is, the row is missing. Report it |
| `"Apple" was on the screen, but there was nothing else in its row, as in a menu` | Look at the picture. Is "Apple" only left in a menu? Then its row is gone. If the app should have kept it, report it. If you can see the whole row, `row` does not work on this page. [Use an ID or a name](your-own-site.md#when-row-does-not-work) |
| `"Apple" is in more than one row` | Use a text that only this row has, such as the number of the order |
| `The page does not show where the row with "Apple" begins and ends` | `row` does not work on this page. [Use an ID or a name](your-own-site.md#when-row-does-not-work) |
| `Expected 2 of "View", but the screen shows 0`, and you can see them in the picture | Open **For developers**. If it says `another role: link 2`, they are links, not buttons. [Write `role: link`](your-own-site.md#how-to-say-which-element-you-mean) |
| `Nothing on the screen reads "More", but there is a button with that name`, or `"More" is the name of a button, not text shown on the screen` | The button is a picture, and the word is only its name. Under **For developers**, the message ends with the words to use. Write them as a step: `- tap: { role: button, name: More }`, or `- expect: { visible: { role: button, name: More } }` |
| `something similar was: "Logo" (picture)`, with exactly your word | The word is only the name of a picture. Write `tap: { role: image, name: Logo }` |
| `This is a list to choose from` | `tap` and `type` do not work on a select box. Use `choose`. The line to write is under **For developers** |
| `The app draws this list itself` | `choose` does not work here. Tap the box, and tap the option in the next step. Both lines are under **For developers** |
| `There was no list to choose from called "Choose a size" on the screen, but there was a button` | Tap that button by hand. If a list opens, the app draws it itself. Write the two steps that the report shows |
| `Could not choose from "Size". It was not on the screen`, and you can see it in the picture | This may also be a list that the app draws itself. Write [two `tap` steps](your-own-site.md#choosing-from-a-list), with the words on the box and not the ones next to it |
| `"2 items left" was not on the screen before "Tap Add" either, so it cannot have stayed` | [`still`](your-own-site.md#when-nothing-should-change) is only for what was there before the tap. If the text should come up, write `visible` |
| You looked for an `id`, and the text is still there | The ID may have changed. Ask a developer, or look for the text instead |
| `Some areas cannot be read: iframe` | The page has a part that comes from somewhere else, such as a card form. If what you look for is in there, MimicProof [cannot read it yet](../../README.md#what-works-today-and-what-does-not) |

### Only the look of the app changed

Sometimes the app is fine, but its words look a little different, and you have to update the test:

| What changed | Does the test need a change? |
|---|---|
| "Saved" became "Saved!" | Yes |
| "Orders" became "Orders (3)" | Usually |
| "Pay" became "PAY" on the screen | Not if only the style changed. Then `Pay` and `PAY` both work. If the app itself now has "PAY", yes |
| "Pay" became "🔒 Pay" | Usually, if you check it with `visible` or write `role` and `name`. If the step is `tap: Pay`, only when the lock was typed into the name of the button |
| A button got a picture that is not an emoji | Not if the step is `tap: Pay`. With `visible`, or with `role` and `name`, only if the picture comes from an icon font. Then it counts as part of the text |

**Copy the words from the report.** It shows the text as MimicProof reads it. If you see a small box there, or a word that is not on the screen, such as `lock Pay`, that is the picture. Use the [ID](your-own-site.md#how-to-say-which-element-you-mean) instead.

MimicProof is strict here on purpose. If `visible: Paid` also accepted "Not paid" or "❌ Paid", the test would pass on a wrong screen.

## 5. Send it to a developer

Send the report. The picture, the steps and the full message are all in that one file, and the developer does not need MimicProof to open it. Add the test file if they do not have it.

**Look through the report before you send it.** The passwords that the test types are hidden in it, and so is everything you set with `env`. Anything else that was on the screen is not, such as a customer's name or address, or a new key that the app shows. It can be in the picture and in the text. Open **For developers** too, and look there. The address of your test site is also in the report. An AI tool that opens the report [can read all of this too](ai-tool.md#what-this-does-not-cover).

**Known problem: in rare cases, a part of a password can be left in the report.** When the browser or your app has shortened a text, a part of the password may be left in it, or even almost all of it, such as `practice-S…`. The same goes for an app that shows a password in pieces, such as its first and second half in two boxes. MimicProof does not always notice that. The part can be anywhere in the report: in the lines at the top, in the picture, in the notes, under **Errors the app reported** and under **For developers**. If you see a part of a password or a key, do not send the report. Tell the developer about the error in your own words. The same text is in the terminal and in the file from `--junit`, and an AI tool can get it if you have allowed all text.

## A pass can have notes too

`PASS` covers what the test checks, and nothing else. Read the lines that start with `NOTE`. In the report, such a test says `1 thing not confirmed` next to its name. Click it to read the note. This one matters most:

```text
  NOTE  Everything checked after "Tap Help" was already true before it, so this run cannot tell whether it worked. Check something that it changes
```

The test passed, but it would also have passed if the button did nothing. Add an `expect` for something that only appears after the tap. If the tap should not change anything, [write `still` instead of `visible`](your-own-site.md#when-nothing-should-change).

This one is about something the app has said while the test went on:

```text
  NOTE  After "Tap Save", the app said "Could not save". It went away again after 1.2s. The checks hold, but the app may not have done what it should
```

Try it in the app yourself. If it does not work there either, tell the developers. If the message is right in this test, put in the line that the note shows, and the note is gone. MimicProof knows messages like that in English and Korean.

And this one is about a value that may be left from yesterday:

```text
  NOTE  text="Kim" was already there on a screen before this test typed or switched it. It may be left from an earlier run, so this test passes even if saving is broken
```

The note goes on with what to do. If the field replaces a value, save another value first. The note shows the lines to add, or an example if they might not work in this test. Some apps show the new value without loading the page again. That may only be what was typed, so open the app again before you check each value. If the test adds something to a list, remove it at the end instead, and check that it is gone. [Did it really save?](your-own-site.md#did-it-really-save) shows a whole test. In an app where you cannot do either, for example because a name can only be changed once a month, the note stays.

**The last line tells you which of these come first.** `9 passed (1 to look at in the app, 2 where the test needs a change)` means that the app may have a problem in one of them. Look at that one first.

Another one is about text that did not stay:

```text
  NOTE  text="Welcome back" was on the screen when it was checked, but it went away while watching for the next check. A message may do that by itself, but it may also have been removed together with something else. If it should stay, check it once more after that
```

What to do depends on [what went away](#a-message-or-something-the-app-should-keep).

Some fields turn what you type into tags, such as the people you invite. This note is about those:

```text
  NOTE  field "Tags": the app took the text out of the field, but nothing new on the screen shows it the way it was typed
```

The page shows something else for what you typed, such as a name, a number or a picture, so MimicProof cannot tell whether the right thing was added. Look at the page yourself once. Then check something that proves it, such as that name or the new number.

This one is about [a row](your-own-site.md#several-buttons-with-the-same-name) that is not on the screen:

```text
  NOTE  No row on the screen has "Apple" in it, so "Sold out" is not there either. If the row should still be there, check it as visible, too
```

"Sold out" was never in a row with "Apple" in this run. So the app may have lost the row, for example because the product never came into the cart. Or "Apple" is written wrong in the test. If the row should be there, check something in it before the `notVisible`, such as `expect: { visible: { text: In stock, row: Apple } }`. The test then fails if the row is missing.

### A message, or something the app should keep?

Some text goes away while the test is still watching. MimicProof cannot always tell whether that is right:

- **A message goes away by itself**, such as "Added to cart". So does a line like "Uploading..." when the upload is done. That is fine, and you can ignore the note. To get rid of it, check only what stays at the end, such as "b.pdf is ready".
- **Something the app should keep must stay**, such as a comment you just posted, or what is in the cart. If it goes away, the app lost it. Report it. To make the test fail until this is fixed, add the same `expect` once more after the `notVisible`.

**The test may pass in both cases.** Often you get the note above, but you cannot count on it:

- If you typed the text yourself, the app shows it as a new row of a list, and the row goes away while MimicProof watches, the test fails.
- For other text, it has to go away during a later check, such as a `notVisible`. If the test ends right after you checked the comment, or goes on with the next tap, there may be no note.
- Even during a later check, there may be no note if it was the first comment on the page, or if nothing else came up together with it, such as a name or a date.

So if something has to stay, **open the page again and check it there.** The test then fails if the app has lost it:

```yaml
  - tap: Send
  - expect: { visible: Thank you }
  - open
  - expect: { visible: Thank you }
```

If it fails and there is also a note that starts with `Stopped waiting for`, the page may have been opened too soon. Add `- expect: { notVisible: Could not send }` before the `open`, which gives the app time until the limit.

[Did it really save?](your-own-site.md#did-it-really-save) shows whole tests like this, and how to keep yesterday's comment from making today's test pass or fail.
