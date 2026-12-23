# Wedding sign-in and staff access

Tap **Sign in** on Home. Staff choose **Use staff code** on the same form. The `/#admin` bookmark opens that form too. Sign out before switching accounts on a shared device.

## Guest sign-in

Enter your registered **Mobile number**. For India, use ten digits. For other countries include the country code with a leading `+`. Guests who share a room each use their own number.

On the first visit, choose a **Password** and tap **Sign in**. Use that password on other devices or after signing out. The server stores a salted password hash. The sign-in cookie lasts up to 30 days. Sign out on shared devices.

**My Stay** displays your assigned room immediately. If the room is pending, it appears when hospitality adds it. Signing in from checkout or the room locator returns you to that task.

**First-use risk** — The first person to enter an unclaimed registered phone number can choose its password, see its room assignment and request room services. This flow does not verify ownership of the number. Keep the guest list private, encourage guests to sign in promptly and confirm the recipient on delivery. For account recovery, check the guest’s identity in person, open **Guests → Reset password** and have the guest set a new password immediately. Resetting ends their existing sessions.

### Set up new and existing guests

1. Sign in as the owner or hospitality team. Open **Guests → Excel guest list → Download template**.
2. Put up to 500 guests on the first sheet. Use **Name**, **Phone Number** and **Room Number** as column headings. Give each guest a unique mobile. Leave the room blank until assigned. Keep numbers as text to preserve country codes and leading zeroes.
3. Select **Choose Excel file** and open the filled .xlsx or CSV. Check the preview and correct any flagged rows before choosing **Confirm import**. Identical records are skipped. Imports can fill missing assignments or phone numbers. Edit conflicting details in **Guests** first.
4. To set up one guest, choose **Add guest** or open an existing record. Check the name, **Registered mobile** and **Room or suite**, then **Save guest**. Verify the map location against the room assignment. An active guest with a registered phone can sign in before a room is assigned.
5. Search **Guests** by name, room or phone. **Export guest list** downloads names, phone numbers and rooms. Restrict access to the file and remove unused copies.

The switch from room and phone sign-in ends previous guest sessions. Guest records and order history remain. Guests choose their password on their next visit and can recheck **Wedding alerts**.

## Private information

The directory, personal transfers, Wi-Fi and previous activity require an in-person identity check. The guest never enters a second code.

1. On the guest’s phone, open **My Stay → Guest directory** and tap **Request access**. Finding your own room in **Explore → Room Number** only requires guest sign-in.
2. On the staff dashboard, under **Guests**, open that guest’s record. Check their identity and match the time on their phone to the pending request in India time.
3. Tap **Approve device** and **Confirm approval**. Only that signed-in device receives access. Unconfirmed requests expire after ten minutes.

Use **Sign out devices** to end all sessions. Changing a name, assigned room or registered phone also signs the guest out on all devices. A room change keeps the password. Changing the mobile number clears the password for the new number. Resolve open orders before moving a guest. Revoke access at checkout and create a new guest profile for the next occupant. Use **Restore access** to reactivate a revoked profile.

## Local testing

Run `npm run dev` and open the printed localhost URL. Local data lives in `.room-service/local.db`. The default preview provides one fictional guest login for Room 204. Enter `9000000204` and choose a test password. On later visits use that same password. This number is for localhost only. To test a shared room, add a second guest to Room 204 with a different fictional mobile number, then sign in from a separate browser profile.

- In a separate browser profile, choose **Sign in → Use staff code** on Home and enter `ROYAL-DESK` for owner access. Use `ROYAL-PLANNER`, `ROYAL-HOSPITALITY`, `ROYAL-HOTEL`, `ROYAL-MART`, `ROYAL-TRANSPORT` or `ROYAL-MEDICAL` to check individual team permissions.
- Run `node --test tests/service-api.test.mjs tests/blob-orders.test.mjs` for room assignments, storage, delivery, access controls and concurrent requests.

## Production configuration

Choose staff credentials that cannot be mistaken for room numbers. The shared form rejects staff credentials that match the room format, including purely numeric room numbers up to 32 characters. The server checks the submitted code and never takes a role from the form.

1. Retain the existing private Blob store, `BLOB_READ_WRITE_TOKEN`, `ROOM_SERVICE_DB_KEY` and `ROOM_SERVICE_ADMIN_SECRET`. Changing the database key prevents access to saved records. Keep the owner secret restricted to the wedding lead. Configure the shared admin code separately as a sensitive production variable.
2. Set a separate random server secret for each participating team. Use a distinct 24–256 character value for each, for example one generated with `openssl rand -hex 24`. Leave an unused role unset. Invalid or duplicate credentials prevent the service from starting. Never put credentials in a link, public directory, `VITE_` variable or Git.
3. Under **Guests**, [set up each guest](#set-up-new-and-existing-guests) with their name, assigned room and unique mobile. Confirm staff contact numbers, venue assignments, hours and stock before opening orders.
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

Staff sessions last eight hours. Changing a team credential and redeploying invalidates sessions using that credential. Use duty contacts for urgent help. Guests can opt into the directory and choose whether to include their room. Guest phone numbers stay out of the directory.

### Optional individual staff codes

Set `ROOM_SERVICE_STAFF_CODES` as a sensitive, server-only JSON object. Each key is a team (`planner`, `hospitality`, `hotel`, `mart`, `transport` or `medical`). Its value is a list of individual codes. This example uses placeholders that must be replaced before deployment.

```json
{"mart":["<person A>","<person B>"],"hotel":["<person C>"]}
```

Generate a distinct random 24–256 character code per person, for example with `openssl rand -hex 24`. Keep a private record of who received each code. Each person enters their code under **Sign in → Use staff code**. The dashboard opens with that team’s permissions. The existing shared team codes and owner PIN remain available when configured.

Remove one person’s code and redeploy to revoke that code and its sessions independently. Keep the other codes unchanged. Anyone who knows a shared team code can still use it. Rotate or unset that shared code when moving the team to individual access. Leaving `ROOM_SERVICE_STAFF_CODES` unset preserves the original setup. Invalid JSON, unknown teams, short codes or duplicates prevent startup.
