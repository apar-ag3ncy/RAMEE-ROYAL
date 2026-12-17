# Room service and guest access

## Try both sides locally

Run `npm ci`, then `npm run dev -- --host 127.0.0.1 --port 5174 --strictPort` using Node 24. Open [Room service](http://127.0.0.1:5174/#service) and choose **Try as guest**. In a second tab use [Service desk](http://localhost:5174/#admin) and choose **Try as staff**. The two hostnames keep the cookies separate. A separate browser profile also works.

The local code shortcuts only appear when the loopback API supplies sample credentials. Its fictional assignments, products and orders live in the ignored `.room-service/local.db` SQLite database. Changes survive restarts. Use only fictional data here. The hosted handler has no sample logins, records or automatic staff access. The GPS simulator is a separate development-only tool.

## Guest journey

- Open **Room service** on the map, **Order room service** under Meals, or **Order here** from a public venue. A venue shortcut preselects that destination. The map and itinerary remain accessible without signing in.
- Use the private code from your host. Each guest has their own code, including guests who share a room. A session lasts up to 72 hours. Sign out on a shared device.
- Search the menu or filter by Food, Drinks and Essentials. Adjust quantities and open **View basket**. The limit is 10 units per item and 25 per order. The tab remembers product selections only. Delivery notes are cleared when the panel closes.
- Use the assigned room, select a resort venue or describe another resort location. Include a meeting point for a public venue. GPS coordinates stay on the device. Confirm the total and select **Place order**. The service desk handles settlement. The site does not charge a card, post items to the hotel folio or call Zepto.
- **Orders** shows your own requests and their status. A newly placed request can be cancelled until preparation begins. If a connection drops, check Orders or retry without changing the basket. The server recognizes repeat submissions of the same request.
- **Directory** shows other guests who chose to share their name and room. Sharing starts off. Turn it on or off at any time. Staff can always see the assignment.

## Service desk

1. Open `/#admin` and enter the full staff code or the short code on a paired phone. The desk uses one staff role with an eight-hour session. Keep the desk open while receiving requests.
2. Under **Guests**, select **Add guest** and enter a name and room assignment, such as 204, Suite 509 or Cottage 7. Give the displayed code privately to that guest. The desk only displays it at issue time. **Reset code** invalidates older sessions. Use **Revoke access** on departure. Resolve outstanding requests before changing rooms. Editing a guest's name or room removes the shared listing until the guest opts in again.
3. Under **Products**, add items with a description, category, optional picture from the built-in library and a whole-rupee price. Use zero for complimentary items. The availability switch hides items when unavailable. Prices, names and availability are checked again at checkout. This menu uses manual availability, without stock counts.
4. Under **Orders**, check the destination and notes, then tap **Start preparing**, **Send for delivery** and **Mark delivered**. Staff can cancel an active order. Completed and cancelled tickets move to **History**. The desk checks for changes every six seconds and guest screens every ten seconds while visible. These are in-app updates, without background push notifications.
5. Confirm the actual menu, billing, delivery areas and staffing with the resort. Use a dedicated event database and agree on a deletion date with the organizers. Revoking a guest stops access and removes their listing. The underlying records and historical orders remain until the operator deletes them.

## Staff phone setup

The operator can generate a one-use invitation offline with `createStaffSetup(secret, pin)` from `server/staff-phone.mjs`. Use the full staff secret and a short code chosen privately. Append the result to `https://majanilife.vercel.app/#admin/` and deliver the link privately. Keep it out of logs and source control. It expires after seven days.

Open the private link directly or scan its QR on your phone. Use your regular browser and enter the short code. The staff form opens even if a guest is signed in. Successful staff sign-in replaces the guest session in that browser. Use a private window for guest testing. The pending link survives a refresh in the same tab for up to ten minutes when session storage is available. If setup is interrupted, reopen the original link. Only the first successful claim pairs a browser.

After signing out, use the same browser at `/#admin` and enter the short code again. Pairing lasts up to 90 days. Clearing this site's cookies on the phone removes its local pairing. A new browser requires a new invitation or the full code. Rotate the full staff secret if a phone is lost to invalidate all active staff and guest sessions, pairings and outstanding invitations.

## Production setup

Deploy the project root including the [Vercel Node function](https://vercel.com/docs/functions/runtimes/node-js) at `api/service.mjs`, its `server/` modules and the Vite app. A static copy of `dist/` alone can only serve the guide. Use Node 26 on Vercel with [SQLite serialization](https://nodejs.org/api/sqlite.html) and a private Vercel Blob store in Mumbai, alongside the function. The guest entry is [Room service](https://majanilife.vercel.app/#service) and the staff entry is [Service desk](https://majanilife.vercel.app/#admin).

Configure three **server-only** environment variables for the intended Vercel environment before deployment. Keep secrets out of the repository, public assets, browser code and logs.

| Name | Value |
| --- | --- |
| `BLOB_READ_WRITE_TOKEN` | Provided by the dedicated private Blob store connection |
| `ROOM_SERVICE_DB_KEY` | Independent 32-byte encryption key as 64 hexadecimal characters. Keep a secure backup outside Git |
| `ROOM_SERVICE_ADMIN_SECRET` | Random 24–256 character secret shared only with authorized staff, for example the output of `openssl rand -hex 32` |

Keep both `ROOM_SERVICE_*` variables sensitive and production-only. Isolate preview deployments from the live store. The first sign-in initializes the tables. The real menu and directory start empty. Missing configuration returns HTTP 503 for room service, leaving the public guide usable. The API uses same-origin JSON writes, server-side role checks, rate-limited sign-in and expiring HttpOnly cookies. The production cookie requires HTTPS. Conditional polling checks the session before returning an unchanged result. Rotating the admin secret invalidates all active sessions. Check sign-in, a test order and sign-out on the deployed origin before inviting guests.

The server compresses and encrypts each SQLite snapshot with AES-256-GCM before saving it to `room-service/rooms-v1.sqlite.enc`. It checks the latest version on every transaction and uses [conditional writes](https://vercel.com/docs/vercel-blob/using-blob-sdk) to prevent lost updates. Conflicts restart the transaction on the latest version. Each write replaces the entire encrypted snapshot. This design suits a single event with modest traffic. Monitor storage operations and latency, and migrate to a transactional database service well before the 32 MiB uncompressed limit or sustained high write volume. Maintain protected backups of the encrypted snapshot and its key separately. Changing the key requires decrypting and re-encrypting the data first.

## Repeatable verification

Run `npm test` for database, permission, retry, session, order and existing map tests. After `npm run build`, run `node tests/room-service.mjs` with Playwright Chromium and WebKit installed. The script launches its own local server, creates a fresh disposable database and exercises three independent phone-sized browser sessions. It supports the same `CHROMIUM` and `WEBKIT` executable overrides as the map checks.
