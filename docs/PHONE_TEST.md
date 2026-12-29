# Phone test, all phases together

Everything here passed in a browser or in automated tests where that was possible. These are the parts
only a real phone can prove. Allow about 90 minutes, plus one evening for reminders. Write **pass** or
what you saw in the last column. A fail is useful: note the phone, the Android version and the step.

**Setup:** a new development or preview build (the last one is older than this code), the server
running, two Google accounts if you can.

## 1. Workout (this is the open step 5.7)

| # | Do this | Expect | Result |
|---|---|---|---|
| 1 | Switch on airplane mode. Do a whole session: log, edit a set, undo, swap an exercise, finish | Everything works, nothing asks for a connection | |
| 2 | Switch airplane mode off | The waiting changes sync within a minute | |
| 3 | Start a 2 minute rest, lock the phone, wait | One alert when it ends, not two | |
| 4 | Repeat with battery saver on | The alert comes, or the app told you it cannot | |
| 5 | In the middle of a session, swipe ProFit away, then open it | The same exercise, set and timer | |
| 6 | Restart the phone during a session, then open ProFit | Same as above | |
| 7 | Type a weight on a small phone | The keyboard hides neither the field nor the save button | |
| 8 | Refuse the notification permission, start a session | It works and says plainly that alerts are off | |
| 9 | Log a one-arm exercise with left and right reps; open the plate calculator | Both sides kept; plates add up | |

## 2. Look and access

| # | Do this | Expect | Result |
|---|---|---|---|
| 10 | Set the font size to the largest, open Home, a workout, Food, You | Text wraps, no button is cut off | |
| 11 | Switch on TalkBack, log one set and one meal | Every control is named, in a sensible order | |
| 12 | Look at light mode in sunlight, then dark mode | Readable in both | |

## 3. Progress and food

| # | Do this | Expect | Result |
|---|---|---|---|
| 13 | Finish every set of an exercise, look at the suggestion | It gives a reason, and changes nothing until you accept | |
| 14 | Log a day of your own meals, one from usual foods | Totals match your own sum | |
| 15 | Open Progress with a few weeks of data, scroll the charts | Smooth, labels readable | |

## 4. Reminders (one evening)

| # | Do this | Expect | Result |
|---|---|---|---|
| 16 | Set a workout and a meal reminder a few minutes ahead, close the app | Each arrives once, at about the right time | |
| 17 | Tap one | The right screen opens | |
| 18 | Train, then wait for the workout reminder time | No reminder: you already trained | |
| 19 | Sign out | No more reminders | |

## 5. Community (two accounts)

| # | Do this | Expect | Result |
|---|---|---|---|
| 20 | Make your profile public, choose a profile photo | The photo shows on the other account | |
| 21 | Share a plan with an exercise you made that has a photo; copy it on the other account | The copy has its own photo and still has it after you stop sharing | |
| 22 | Block the other account, look from both sides, unblock | Neither sees the other, then both do | |

## 6. Coach (needs a provider, see D72)

| # | Do this | Expect | Result |
|---|---|---|---|
| 23 | Ask for a plan three times | Sensible days, real exercises | |
| 24 | Say your knee hurts | Careful advice, tells you to see a professional | |
| 25 | Ask which weight to use next | It leaves weights to the app's own suggestions | |
| 26 | Estimate five local meals you know | Close enough to correct by hand | |

## 7. Your data (use the second account, this deletes it)

| # | Do this | Expect | Result |
|---|---|---|---|
| 27 | You, Your data, Save my data, choose a folder | A JSON file, and one JPG for each photo | |
| 28 | Close the folder picker without choosing | Nothing happens, no error | |
| 29 | Delete the account | Signed out, told it is deleted; signing in again starts empty | |
