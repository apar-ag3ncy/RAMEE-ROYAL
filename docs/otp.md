# Wedding sign-in and staff access

## Local testing

Run `npm run dev` and use the printed localhost URL. The preview requires both a loopback connection and a loopback Host header. It stores data in `.room-service/local.db` and never sends an SMS.

- Use `+12025550104` to request a six-digit preview code for Anaya. The code appears only in the local preview. Kabir's test number is `+12025550107`.
- In MJ Mart, use room number `204` or `307` for a room order. To test shared rooms, add a second guest to the same room and sign in again. Enter the registered name only when asked.
- To exercise private-code sign-in, use `ROYAL-204` for Anaya or `ROYAL-307` for Kabir.
- In a separate browser profile, open `/#admin` with `ROYAL-DESK` for owner access. Use `ROYAL-PLANNER`, `ROYAL-HOSPITALITY`, `ROYAL-HOTEL`, `ROYAL-MART`, `ROYAL-TRANSPORT` or `ROYAL-MEDICAL` to check individual team permissions.
- Run `node --test tests/service-api.test.mjs tests/blob-orders.test.mjs` to test disposable SQLite and encrypted Blob storage, access limits, concurrent requests and a mocked SMS provider.

## Production configuration

1. Retain the existing private Blob store, `BLOB_READ_WRITE_TOKEN`, `ROOM_SERVICE_DB_KEY` and `ROOM_SERVICE_ADMIN_SECRET`. Changing the database key prevents access to saved records. Keep the owner secret restricted to the wedding lead. Configure the shared admin code separately as a sensitive production variable.
2. Set a separate random server secret for each participating team. Use a distinct 24–256 character value for each, for example one generated with `openssl rand -hex 24`. Leave an unused role unset. Invalid or duplicate credentials prevent the service from starting. Never put credentials in a link, public directory, `VITE_` variable or Git.
3. For SMS, create a dedicated [Twilio Verify service](https://www.twilio.com/docs/verify/api/verification) with SMS and six-digit codes. Confirm sender setup, destination permissions, guest consent and billing for the countries involved. Set the server environment variables `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_VERIFY_SERVICE_SID`. Without these credentials SMS sign-in is unavailable. Guests can still sign in with private invitation codes.
4. Deploy after setting variables. Use the hospitality dashboard to register each guest with their own verified mobile number, name, room and stay details. Use international format such as `+12025550104`. Ten bare digits assume India. Give guests without a unique mobile their own private code. Check the duty numbers before opening sign-in. The hospitality number and event schedule changes are public, including menu and wardrobe links. Keep personal information out of these fields.
5. Use an authorized test number to check delivery and confirm sign-in. Check that a second guest sees only explicitly shared information. Test a room delivery, one request per team, an assigned ride and a schedule change. Review stock, service hours in India and guest assignments before launch.

| Staff secret | Dashboard access |
| --- | --- |
| `ROOM_SERVICE_ADMIN_PIN` | Full dashboard, including all records and private requests |
| `ROOM_SERVICE_PLANNER_SECRET` | Schedule, venues, menus, wardrobe links and announcements |
| `ROOM_SERVICE_HOSPITALITY_SECRET` | Guest access, rooms, contacts, room corrections, special requests and lost property |
| `ROOM_SERVICE_HOTEL_SECRET` | Housekeeping, towels, luggage and checkout requests |
| `ROOM_SERVICE_MART_SECRET` | Catalogue availability, delivery hours, orders, assignments and delivery status |
| `ROOM_SERVICE_TRANSPORT_SECRET` | Guest names, transfers and transport requests |
| `ROOM_SERVICE_MEDICAL_SECRET` | Medical requests and private replies |

## Access and privacy

The server checks the registered number before requesting a message. The public response does not confirm registration. Each number can request a code once every 30 seconds and four times per ten minutes. Codes expire in five minutes and allow five checks. An IP address can make 60 requests and 120 checks per five minutes. The provider may also limit attempts. A successful [verification check](https://www.twilio.com/docs/verify/api/verification-check) consumes the local challenge in the same transaction that creates the guest session.

Guest sessions last 72 hours. Staff sessions last eight hours. Rotate a team secret and redeploy to invalidate that team's sessions on the new deployment. A change of registered phone ends current guest sessions and clears outstanding verification attempts. Use **Revoke** for a departing guest or a compromised private code. Do not reassign an old guest profile to a different person. Issue a fresh profile so the new guest cannot see another person's history.

Sharing a name, room number or contact details requires guest opt-in. Removing a listing also clears its room and phone permissions. The server sends personal requests to the assigned team, owner and requesting guest. Use duty contacts when urgent help is needed.
