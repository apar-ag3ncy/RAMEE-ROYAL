# Wedding sign-in and staff access

Tap **Sign in** on Home. Staff choose **Use staff code** on the same form. The `/#admin` bookmark opens that form too. Sign out before switching accounts on a shared device.

## Guest sign-in

Enter your **Mobile number**. You can sign in before the team adds you, with no room number or OTP. For India, use ten digits. For other countries include the country code with a leading `+`. Guests who share a room each use their own number.

On the first visit, choose a **Password** of up to 256 characters with at least one non-space character and tap **Sign in**. Use that password on other devices or after signing out. The server stores a salted password hash. The sign-in cookie lasts up to 30 days. Sign out on shared devices.

**My Stay** shows **Room pending** until hospitality assigns a room to that number. The first assignment appears automatically on the next refresh, usually within ten seconds while the guide is open. If your room is already assigned, you’ll see it on sign-in. Signing in from checkout or the room locator returns you to that task.

**First-use risk** — The first person to enter an unused number sets its password and can see the assigned room, guest name and names of the other current occupants. No phone verification takes place. Check the guest’s number and signed-in account before linking rooms, including through Excel. Keep the guest list private and confirm the recipient on delivery. For account recovery, check the guest’s identity in person, open **Guests → Reset password** and have the guest set a new password immediately. Resetting ends their existing sessions.

### Set up new and existing guests

Open **Guests** and search for the mobile number. A new sign-in appears with just a phone number and **Room pending**. Open that record, add the name and room, then choose **Save guest**. **Add guest** and Excel imports also match a pending account by its mobile number. They keep the password and the signed-in session. A revoked number stays blocked until staff restore it.

To assign rooms in bulk or prepare guests in advance, follow these steps.

1. Sign in as the full administrator or hospitality team. Open **Guests → Guest list · CSV or Excel**. Use **Download template** or a file with your own column headings.
2. Use the first sheet, up to 500 guests and 4 MB. Include a full name and unique sign-in phone per person for new guests. Keep numbers as text to preserve country codes and leading zeroes.
3. Select **Choose CSV or Excel file** and open an .xlsx or UTF-8 CSV. The first nonempty row supplies headings. The app preselects only unique, exact matches for **Name**, **Phone Number** and **Room Number**. Check or select each column, then check the **Spreadsheet layout**.
   - **One guest per row** uses each person’s room as entered. Select **No room column** to leave rooms unchanged and new guests unassigned.
   - **Room on first row of each group** uses the preceding room for guests with a blank room cell. A blank row ends the group.
   - **One row per room, guests in columns** expands each mapped guest into a separate record. Choose **Map another guest** for each additional set of columns.
4. Review the proposed records by room. Choose **Edit** to correct a row in the preview. The file stays unchanged. **Confirm import** adds new guests and fills blanks in matching records. A phone matches an existing account. An exact name and room can also link a missing phone. Blank cells never clear assignments. Identical records are skipped. Duplicates, revoked access or conflicting details block the whole import. Resolve conflicts in **Guests** or correct the file.
5. Open **Guests → Room assignments** to review who shares each room. Select a guest, change **Room or suite**, and choose **Save guest**. Clear that field to remove an assignment. Check the names carefully because each guest sees their roommates’ names in My Stay.
6. To add one guest, choose **Add guest**. Check the name, **Registered mobile** and **Room or suite**, then **Save guest**. Verify the map location against the room assignment. **Export guest list** downloads names, phone numbers and rooms. Restrict access to the file and remove unused copies.

**Existing guests only** works without a phone column. It matches a unique full name on file and fills missing rooms only. Unknown names, duplicates and conflicting room changes block the import. This is the only import mode for the event owner. That role can move or unassign individual guests in **Room assignments → Save room**. It has no guest creation, phone editing or list export controls.

To limit bulk account creation on shared Wi-Fi, each network address can create up to 360 new accounts in five minutes. This limit applies only to new accounts. Returning guests can continue signing in with their existing passwords.

## Private information

Only staff with guest access receive the room directory. Once a room is assigned, **My Stay** shows the signed-in guest’s name and room, plus the other active guests’ names in that room. It does not send roommates’ contacts, profiles or bookings. Looking up another room number on the map only shows its location.

Personal transfers, Wi-Fi and previous activity require an in-person identity check. The guest never enters a second code.

1. On the guest’s phone, open **My Stay → My transfers** and tap **Request access**. Find your assigned room directly from **View on map**.
2. On the staff dashboard, under **Guests**, open that guest’s record. Check their identity and match the time on their phone to the pending request in India time.
3. Tap **Approve device** and **Confirm approval**. Only that signed-in device receives access. Unconfirmed requests expire after ten minutes.

Use **Sign out devices** to end all sessions. Replacing an existing name, changing an assigned room or changing the mobile number signs the guest out on all devices. A room change keeps the password. Changing the mobile number clears the password for the new number. Resolve open orders before moving a guest. Revoke access at checkout and create a new guest profile for the next occupant. Use **Restore access** to reactivate a revoked profile.

## Local testing

Run `npm run dev` and open the printed localhost URL. Local data lives in `.room-service/local.db`. The default preview provides one fictional guest login for Room 204. Enter `9000000204` and choose a test password. On later visits use that same password. This number is for localhost only. To test a shared room, add a second guest to Room 204 with a different fictional mobile number, then sign in from a separate browser profile.

- In a separate browser profile, choose **Sign in → Use staff code** on Home and enter `ROYAL-DESK` for owner access. Use `ROYAL-PLANNER`, `ROYAL-HOSPITALITY`, `ROYAL-HOTEL`, `ROYAL-MART`, `ROYAL-TRANSPORT` or `ROYAL-MEDICAL` to check individual team permissions.
- Run `node --test tests/service-api.test.mjs tests/blob-orders.test.mjs` for room assignments, storage, delivery, access controls and concurrent requests.

## Production configuration

Choose staff credentials that cannot be mistaken for room numbers. The shared form rejects staff credentials that match the room format, including purely numeric room numbers up to 32 characters. The server checks the submitted code and never takes a role from the form.

1. Retain the existing private Blob store, `BLOB_READ_WRITE_TOKEN`, `ROOM_SERVICE_DB_KEY` and `ROOM_SERVICE_ADMIN_SECRET`. Changing the database key prevents access to saved records. Keep the owner secret restricted to the wedding lead. Configure the shared admin code separately as a sensitive production variable.
2. Set a separate random server secret for each participating team. Use a distinct 24–256 character value for each, for example one generated with `openssl rand -hex 24`. Leave an unused role unset. Invalid or duplicate credentials prevent the service from starting. Never put credentials in a link, public directory, `VITE_` variable or Git.
3. Under **Guests**, [match room assignments](#set-up-new-and-existing-guests) to each guest’s mobile number when rooms are ready. Confirm staff contact numbers, venue assignments, hours and stock before opening orders.
4. Test using separate browsers for staff and guests. Sign in with a new number, assign the room in **Guests** and check that **My Stay** updates without a second sign-in. Confirm that the guest cannot read earlier requests or receipts until staff approve the device.

| Staff secret | Dashboard access |
| --- | --- |
| `ROOM_SERVICE_ADMIN_PIN` | Full dashboard, including all records and private requests |
| `ROOM_SERVICE_PLANNER_SECRET` | Schedule, venues, menus, wardrobe links and announcements |
| `ROOM_SERVICE_HOSPITALITY_SECRET` | Guest access, rooms, contacts, room corrections, special requests and lost property |
| `ROOM_SERVICE_HOTEL_SECRET` | Housekeeping, towels, luggage and checkout requests |
| `ROOM_SERVICE_MART_SECRET` | Catalogue availability, delivery hours, orders, assignments and delivery status |
| `ROOM_SERVICE_TRANSPORT_SECRET` | Guest names, transfers and transport requests |
| `ROOM_SERVICE_MEDICAL_SECRET` | Medical requests and private replies |

Staff sessions last eight hours. Changing a team credential and redeploying invalidates sessions using that credential. Use duty contacts for urgent help. After five failed staff attempts from one network, the service pauses new staff attempts for 5 seconds. Further failures increase the wait to 10, 20 and then 30 seconds. Five minutes without a failed staff attempt clears the counter. An existing five-minute block still expires at its original time. Shorter waits allow more guesses, so protect staff codes. Guest sign-in limits are unchanged.

See the [access review](wedding-admin-review.md) for the delivery and event owner roles. Use separate individual staff codes only after approval. These roles have no default credentials.

### Optional individual staff codes

Set `ROOM_SERVICE_STAFF_CODES` as a sensitive, server-only JSON object. Each key is a team (`planner`, `hospitality`, `hotel`, `mart`, `transport`, `medical`, `delivery` or `eventOwner`). Its value is a list of individual codes. This example uses placeholders that must be replaced before deployment.

```json
{"mart":["<person A>","<person B>"],"hotel":["<person C>"]}
```

Generate a distinct random 24–256 character code per person, for example with `openssl rand -hex 24`. Keep a private record of who received each code. Each person enters their code under **Sign in → Use staff code**. The dashboard opens with that team’s permissions. The existing shared team codes and owner PIN remain available when configured.

Remove one person’s code and redeploy to revoke that code and its sessions independently. Keep the other codes unchanged. Anyone who knows a shared team code can still use it. Rotate or unset that shared code when moving the team to individual access. Leaving `ROOM_SERVICE_STAFF_CODES` unset preserves the original setup. Invalid JSON, unknown teams, short codes or duplicates prevent startup.
