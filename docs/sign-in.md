# Wedding sign-in and staff access

Tap **Sign in** on Home. Guests enter their registered mobile number and password. Staff choose **Use staff code** on the same form. The server opens **My Stay** for guests and the appropriate dashboard for staff. Signing in during checkout or from the room locator returns the guest to that task. The `/#admin` bookmark opens the same form. Sign out before switching accounts on one device.

## Guest sign-in

Guests sharing a room use separate accounts. Enter ten digits for an Indian mobile number or include the country code with a leading `+`. Type the password exactly as you chose it or received it from hospitality, including spaces and capital letters.

### First visit

**Room already assigned** — Use **Sign in** with the registered mobile and the password shared privately by the host. My Stay opens with the assigned room immediately. Entering those same credentials on **Sign up** works too. Neither form needs another approval or changes the existing guest details.

If an assigned guest has no password yet, open **Guests**, choose the record marked **Needs password**, then **Set password** and **Save guest**. Share the password privately with the registered guest. This clears any pending sign-up for that number. A guest on the pending screen can tap **Back to sign-in** and use the shared password.

**No room assigned yet**

1. Choose **No password yet? Sign up** and enter the name on the invitation, mobile number and a password with at least three words and one digit.
2. Show the **Room pending** reference to hospitality on your phone. Keep your password private. The request is valid for 72 hours. The latest phone signed in with this password will receive the room when approved.
3. The owner or hospitality team opens **Guests → Pending sign-ups**. Verify the guest's identity and phone ownership in person against the invitation list, then match the reference displayed on their device. Enter the room for a new or unassigned guest. For a guest who already has a room, use the password process above. If details differ, resolve the mismatch before approving. Dismiss incorrect requests.
4. Tap **Approve sign-up**. My Stay refreshes automatically, or the guest can tap **Check status**. Approval enables the same limited room access as password sign-in. Private details still require the separate device check below.

Guest sign-in lasts up to 72 hours. It enables room directions, delivery, room requests, help and buggy requests. Guests can track their own activity on the same device. Confirm the recipient before delivering items or sharing sensitive information. Do not put private details in announcements.

### Set up new and existing guests

1. As the owner or hospitality team, open **Guests**. Select an existing record or choose **Add guest**. For existing records, look for **Needs password** or **Needs mobile and password**.
2. Check **Guest name** and **Room or suite**. The room number automatically selects the map location. Verify the displayed building, floor and section against the assignment. If the form reports no pin, check the resort plan before sharing directions. You can save a guest before allocation and fill in the room at check-in.
3. Enter **Registered mobile** and use **Set password**. Choose a unique password with at least three words and one digit, up to 128 characters. Select **Save guest** and share it privately with the guest. The dashboard only shows whether a password is set.
4. To replace a forgotten password, verify the guest’s identity, enter a new one in **Reset password** and select **Save guest**. Leave the field empty on unrelated edits to keep the current password. Changing the registered number clears the old password. Set a new one in the same edit to keep sign-in available.

**Upgrading from room sign-in** ends previous room-number sessions and removes the alert subscriptions linked to those sessions. Existing guest records and order history remain. Each guest needs a password before signing in again. Room numbers, names and old invitations cannot be used as credentials. After signing in, check **Wedding alerts** on the guest’s phone and enable alerts again if needed.

## Private information

The directory, personal transfers, Wi-Fi and previous activity require an in-person identity check. The guest never enters a second code.

1. On the guest’s phone, open **My Stay → Guest directory** and tap **Request access**. Finding your own room in **Explore → Room Number** only requires guest sign-in.
2. On the staff dashboard, under **Guests**, open that guest’s record. Check their identity and match the time on their phone to the pending request in India time.
3. Tap **Approve device** and **Confirm approval**. Only that signed-in device receives access. Unconfirmed requests expire after ten minutes.

Use **Sign out devices** to end all sessions. Changing a name, assigned room, registered phone or password also signs the guest out on all devices. After a room change, the same mobile number and password open the updated assignment. Resolve open orders before moving a guest. Revoke access at checkout and create a new guest profile for the next occupant. Use **Restore access** to reactivate a revoked profile.

## Local testing

Run `npm run dev` and open the printed localhost URL. Local data lives in `.room-service/local.db`. The default preview provides one fictional guest login for Room 204. Enter `9000000204` and `blue lake garden 7`. These credentials are for localhost only. To test a shared room, add a second guest to Room 204 with a different fictional mobile number and password, then sign in from a separate browser profile.

- In a separate browser profile, choose **Sign in → Use staff code** on Home and enter `ROYAL-DESK` for owner access. Use `ROYAL-PLANNER`, `ROYAL-HOSPITALITY`, `ROYAL-HOTEL`, `ROYAL-MART`, `ROYAL-TRANSPORT` or `ROYAL-MEDICAL` to check individual team permissions.
- Run `node --test tests/service-api.test.mjs tests/blob-orders.test.mjs` for room assignments, storage, delivery, access controls and concurrent requests.

## Production configuration

Choose staff credentials that cannot be mistaken for room numbers. The shared form rejects staff credentials that match the room format, including purely numeric room numbers up to 32 characters. The server checks the submitted code and never takes a role from the form.

1. Retain the existing private Blob store, `BLOB_READ_WRITE_TOKEN`, `ROOM_SERVICE_DB_KEY` and `ROOM_SERVICE_ADMIN_SECRET`. Changing the database key prevents access to saved records. Keep the owner secret restricted to the wedding lead. Configure the shared admin code separately as a sensitive production variable.
2. Set a separate random server secret for each participating team. Use a distinct 24–256 character value for each, for example one generated with `openssl rand -hex 24`. Leave an unused role unset. Invalid or duplicate credentials prevent the service from starting. Never put credentials in a link, public directory, `VITE_` variable or Git.
3. Under **Guests**, [set up each guest](#set-up-new-and-existing-guests) with their name, assigned room, unique mobile and password. Confirm staff contact numbers, venue assignments, hours and stock before opening orders.
4. Test using separate browsers for staff and guests. Confirm that a newly signed-in guest sees only their own room pin and cannot read earlier requests or receipts until the device is approved.

| Staff secret | Dashboard access |
| --- | --- |
| `ROOM_SERVICE_ADMIN_PIN` | Full dashboard, including all records and private requests |
| `ROOM_SERVICE_PLANNER_SECRET` | Schedule, venues, menus, wardrobe links and announcements |
| `ROOM_SERVICE_HOSPITALITY_SECRET` | Guest access, rooms, contacts, room corrections, special requests and lost property |
| `ROOM_SERVICE_HOTEL_SECRET` | Housekeeping, towels, luggage and checkout requests |
| `ROOM_SERVICE_MART_SECRET` | Catalogue availability, delivery hours, orders, assignments and delivery status |
| `ROOM_SERVICE_TRANSPORT_SECRET` | Guest names, transfers and transport requests |
| `ROOM_SERVICE_MEDICAL_SECRET` | Medical requests and private replies |

Staff sessions last eight hours. Changing a team credential and redeploying invalidates sessions using that credential. Use duty contacts for urgent help. Guests decide whether to share their name, room or contact details in the directory.

### Optional individual staff codes

Set `ROOM_SERVICE_STAFF_CODES` as a sensitive, server-only JSON object. Each key is a team (`planner`, `hospitality`, `hotel`, `mart`, `transport` or `medical`). Its value is a list of individual codes. This example uses placeholders that must be replaced before deployment.

```json
{"mart":["<person A>","<person B>"],"hotel":["<person C>"]}
```

Generate a distinct random 24–256 character code per person, for example with `openssl rand -hex 24`. Keep a private record of who received each code. Each person enters their code under **Sign in → Use staff code**. The dashboard opens with that team’s permissions. The existing shared team codes and owner PIN remain available when configured.

Remove one person’s code and redeploy to revoke that code and its sessions independently. Keep the other codes unchanged. Anyone who knows a shared team code can still use it. Rotate or unset that shared code when moving the team to individual access. Leaving `ROOM_SERVICE_STAFF_CODES` unset preserves the original setup. Invalid JSON, unknown teams, short codes or duplicates prevent startup.
