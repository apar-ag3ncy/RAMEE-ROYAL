# Mahima & Jay’s wedding itinerary

[The schedule](public/events.json) covers 15–17 February 2027 at Ramee Royal Resort & Spa, Udaipur. The guide keeps all 12 events and six meals in the hosts’ order across the three days. The programme remains available after the wedding.

## During the wedding

Sign into `/#admin` as the planner or owner. Choose **Events**, select the entry and edit its time, end time, venue, map pin, menu, outfit guidance or HTTPS wardrobe page. Confirm the map pin corresponds to the new venue. Clear it for an unconfirmed location. **Save and announce** updates the guide and posts the announcement to signed-in guests. The schedule fields and wardrobe links are public. Use **Announcements** for a separate note. Signed-in guest screens check for changes every ten seconds while open. The public schedule checks every thirty seconds.

The base itinerary stays in the JSON file. Staff edits take precedence for that event ID. Changing a start time updates in-app reminders. Calendar exports are individual downloads. After a schedule change, guests must update imported calendar entries themselves.

The itinerary marks a confirmed start as happening now until the supplied end time or the next confirmed start. Where no end has been supplied, the indicator lasts up to an hour. This is a display window only. Flexible times remain written as supplied. The full Events and Meals lists retain every entry. Suggested looks are optional until the hosts supply their wardrobe links.

## Details awaiting confirmation

- Confirm the lunch venue for 16 February. The options are Imperial Hall, Grand Ballroom and Banquet.
- Confirm the exact times of Jay’s Baraat, the wedding welcome, Sangeet, the after-party and checkout.
- Confirm the order and times of lunch, Varmala and the wedding ceremony. The listed sequence is provisional.

## Updating the programme

1. Edit [public/events.json](public/events.json). Keep `sample` set to `false`. Use one entry per activity with an explicit `date` in `YYYY-MM-DD` format. Set `kind` to `event` or `meal`. Each `id` must be unique and stable so reminders follow time changes.
2. Put the name in `title` and any subtitle in `description`. Use an empty string for an absent subtitle. The subtitle appears in the detail view. To include artwork for a new entry, add its ID and one-word label to `eventCards` in [Outfits.tsx](src/Outfits.tsx) and place a landscape WebP named after that ID in [public/itinerary](public/itinerary/). Omit `look` for an entry without an outfit suggestion.
3. Use `timeLabel` for the guest-facing time. An exact Udaipur time such as `9:00 AM sharp`, `11:00 AM onwards` or `8:15 PM` enables reminders and calendar downloads. For a flexible time, enter a phrase such as `During Haldi`, `Afternoon` or `To be confirmed`. No clock time or duration will be inferred.
4. Put the location and arrival details in `venue`. Set `placeId` to an existing [map directory ID](src/places.ts) for a corresponding venue. Leave it empty for an undecided venue or guests’ individual rooms. The map links for the two Baraats and the wedding welcome show the general venue area. Confirm the exact assembly points with the hosts.
5. Revise the `pending` list in the same JSON file as details are confirmed. An empty list removes the pending confirmations panel from both sections.
6. Update the relevant schedule checks in [tests/events.test.mjs](tests/events.test.mjs) and run `npm test`. Publish the revised schedule with the guide. Open pages refresh every minute and when guests return. A failed refresh retains the last valid itinerary until the page reloads.

## Wedding alerts

In **Events → Announcements**, choose **Send now** or **Schedule**. Enter the date and time in India Standard Time for scheduled messages. The server sends the announcement even when the dashboard is closed. Use **Cancel announcement** to withdraw a pending message. **Save and announce** on an event also sends an immediate update.

On first opening Home, guests can tap **Allow both** for notifications and map location, or uncheck location to allow just notifications. Each phone asks for its own permissions. On iPhone, first use Safari’s **Share → Add to Home Screen** and open the guide from its icon. Guests who choose notifications before signing in finish setup by entering their room number in the same tab.

Guests who choose **Not now** can sign in and open **Wedding alerts** on Home or My Stay to turn on notifications later. They can also turn alerts off there. Signing out stops alerts for that device. The guest feed in Events keeps the latest 30 announcements.

Allowing notifications, signing in and setting a reminder are silent. Guests only see the option to turn wedding alerts on or off. Complete room sign-in to receive announcements.

Both **Send now** and **Schedule** request the phone’s normal notification tone. The phone receives a short preview of the message as its only text field. Put the key detail in the first 22 characters. Tapping opens the complete announcements in Events. In the guide, the announcement banner shows **MJ WEDDING** above one line of message text.

Event and meal reminders put the name and countdown together in the phone alert. Tapping opens Events or Meals. The phone controls the source label, text size and wrapping, so the number of visible lines can vary.

iOS automatically adds “from” and the name saved on the Home Screen. If it still shows “Guest guide”, turn off alerts in the old app. In Safari, use **Share → Add to Home Screen** and confirm the name **MaJaNiLife**. Open the new icon, sign in and allow notifications.

For developer testing, sign in with the private owner credential and open **Events → Private sound check**. Shared admin and staff codes do not have this option. Choose **Test sound** for an immediate check or **Test in 15s** for a private push. Once the button says **Scheduled**, close the app and stay signed in. Only that device receives the test. It stays out of the announcements feed. Use **Announcements** only for real guest updates.

If the alert arrives quietly on Android, press and hold it, open notification settings and select **Alerting**. On iPhone, turn off Silent Mode and check **Settings → Notifications → MaJaNiLife → Sounds**. Check notification volume and Focus or Do Not Disturb as well.

The dashboard counts phones whose push service accepted a notification. The phone’s connection and notification settings affect when it appears. Keep announcements suitable for a lock screen.

Vercel Queues invokes `api/deliver.mjs` in production. The worker checks the scheduled time and cancellation state, renews delays beyond six days, and retries temporary failures. The encrypted event database holds subscriptions and the signing key pair. The local preview uses its own database and timers.

## Personal reminders

Fiesta de Haldi and Mahima’s Baraat are the two events with confirmed clock times. Reminders use Indian Standard Time, regardless of the guest’s phone time zone. Guests’ selections stay in their own browsers. If storage is unavailable, selections last for the current visit.

The guide alerts guests ten minutes before a selected event, or immediately if they opt in during the last ten minutes. Compatible browsers with permission can also show device notifications over HTTPS or localhost. The guide must remain open to schedule alerts. A phone may suspend background tabs.

The calendar download contains the confirmed start, venue and a ten-minute alert. It leaves the end time unspecified. The guest’s calendar controls delivery. After a time change, guests must update any previously imported calendar entry.
