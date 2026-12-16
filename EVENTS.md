# Guest events

The five entries in [public/events.json](public/events.json) are **examples**. Replace them with the hotel's approved schedule before sharing the guide with guests. Set `sample` to `false` after replacing the examples. Changing that flag also removes the sample label from device alerts and calendar exports.

## Updating the schedule

1. Edit the JSON file. Give each event a stable `id` made of letters, numbers, hyphens or underscores. Keep it the same for time or description changes so saved reminders follow the update.
2. Use a map entry's `placeId` and its guest-facing name for `venue`. These fields control the map target and the calendar location.
3. Set `time` as a 24-hour local Udaipur time in `HH:MM` format. Set `minutes` to the duration, from 1 to 1440. Add `"date": "2027-03-14"` to a one-off entry. An omitted date repeats the event daily. The guide includes upcoming dated entries, today's and tomorrow's daily entries, and any event still running from yesterday.
4. Run `npm test` and publish the updated `/events.json` alongside the guide. Open pages check for updates every minute and when a guest returns to the page. If the update fails, a page retains its last valid schedule until reloaded. Use an empty `events` array when nothing is scheduled.

## How guests get reminders

The guide stores selected event IDs and delivery times in that browser. With storage disabled, selections last for the current page visit. No guest location is used or sent by this feature.

A reminder appears ten minutes before the event, or immediately if the guest opts in less than ten minutes before it begins. A browser with permission can also show a [device notification](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/showNotification). This needs HTTPS or localhost and a browser that supports service worker notifications.

The page must be running to schedule alerts. Phones can pause background tabs. Guests who may close the page can import the downloaded calendar entry with its ten-minute alert. The phone's calendar settings determine delivery. Imported entries are snapshots and will not automatically update when the schedule changes.
