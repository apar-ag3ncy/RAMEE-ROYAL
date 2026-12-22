# Wedding sign-in and staff access

Tap **Sign in** on Home. Everyone uses the same field. The server opens **My Stay** for an assigned room and the appropriate dashboard for a staff code. Guests signing in from a task such as checkout resume that task. A direct `/#admin` link uses the same form. Sign out before switching accounts on one device.

## Guest sign-in

An active room assignment is the only guest code. Type `42` for Suite 42. Keep wing letters and leading zeroes for rooms like `A-007`. Guests in a shared room also give their registered name. A room without an active guest cannot sign in. Old invitation codes and SMS sign-ins have been retired.

Room sign-in lasts up to 72 hours. It enables room delivery, room requests, help and buggy requests. Guests can track their own activity on the same device. Confirm the recipient before delivering items or sharing sensitive information. Do not put private details in announcements.

## Private information

The directory, personal transfers, Wi-Fi and previous activity require an in-person identity check. The guest never enters a second code.

1. On the guest’s phone, open **My Stay → Guest directory** and tap **Request access**. Finding your own room in **Explore → Room Number** only requires guest sign-in.
2. On the staff dashboard, under **Guests**, open that guest’s record. Check their identity and match the time on their phone to the pending request in India time.
3. Tap **Approve device** and **Confirm approval**. Only that signed-in device receives access. Unconfirmed requests expire after ten minutes.

Use **Sign out devices** to end all sessions. Changing a name, assigned room or registered phone also signs the guest out. Resolve open orders before moving a guest. Revoke access at checkout and create a new guest profile for the next occupant. Use **Restore access** to reactivate a revoked profile.

## Local testing

Run `npm run dev` and open the printed localhost URL. Local data lives in `.room-service/local.db`. Sign in with `204` or `307`. To test shared rooms, add a second guest to the same room and sign in again.

- In a separate browser profile, choose **Sign in** on Home and enter `ROYAL-DESK` for owner access. Use `ROYAL-PLANNER`, `ROYAL-HOSPITALITY`, `ROYAL-HOTEL`, `ROYAL-MART`, `ROYAL-TRANSPORT` or `ROYAL-MEDICAL` to check individual team permissions.
- Run `node --test tests/service-api.test.mjs tests/blob-orders.test.mjs` for room assignments, storage, delivery, access controls and concurrent requests.

## Production configuration

Choose staff credentials that cannot be mistaken for room numbers. The shared form rejects staff credentials that match the room format, including purely numeric room numbers up to 32 characters. The server checks the submitted code and never takes a role from the form.

1. Retain the existing private Blob store, `BLOB_READ_WRITE_TOKEN`, `ROOM_SERVICE_DB_KEY` and `ROOM_SERVICE_ADMIN_SECRET`. Changing the database key prevents access to saved records. Keep the owner secret restricted to the wedding lead. Configure the shared admin code separately as a sensitive production variable.
2. Set a separate random server secret for each participating team. Use a distinct 24–256 character value for each, for example one generated with `openssl rand -hex 24`. Leave an unused role unset. Invalid or duplicate credentials prevent the service from starting. Never put credentials in a link, public directory, `VITE_` variable or Git.
3. Under **Guests**, register each name and assigned room. An optional contact phone can use international format or ten digits for India. Confirm staff contact numbers, venue assignments, hours and stock before opening orders.
4. Test using separate browsers for staff and guests. Confirm that an additional room sign-in cannot read the first device’s previous requests or receipts.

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

Generate a distinct random 24–256 character code per person, for example with `openssl rand -hex 24`. Keep a private record of who received each code. Each person enters their code in **Sign in**. The dashboard opens with that team’s permissions. The existing shared team codes and owner PIN remain available when configured.

Remove one person’s code and redeploy to revoke that code and its sessions independently. Keep the other codes unchanged. Anyone who knows a shared team code can still use it. Rotate or unset that shared code when moving the team to individual access. Leaving `ROOM_SERVICE_STAFF_CODES` unset preserves the original setup. Invalid JSON, unknown teams, short codes or duplicates prevent startup.
