import { get, put } from '@vercel/blob'
import { createBlobDatabase } from '../server/blob-database.mjs'
import { createService, unavailable } from '../server/http.mjs'

import { twilioVerify } from '../server/otp.mjs'
import { teams } from '../server/wedding.mjs'

let service

export default function handler(req, res) {
  if (!service) {
    const key = process.env.ROOM_SERVICE_DB_KEY?.trim()
    const adminSecret = process.env.ROOM_SERVICE_ADMIN_SECRET?.trim()
    if (
      !process.env.BLOB_READ_WRITE_TOKEN ||
      !key ||
      !adminSecret ||
      adminSecret.length < 24 ||
      adminSecret.length > 256
    )
      return unavailable(res)
    try {
      const db = createBlobDatabase({ get, put, key, path: 'room-service/rooms-v1.sqlite.enc' })
      const teamSecrets = Object.fromEntries(
        teams.map((team) => [
          team,
          process.env['ROOM_SERVICE_' + team.toUpperCase() + '_SECRET']?.trim(),
        ]),
      )
      service = createService({
        db,
        adminSecret,
        adminPin: process.env.ROOM_SERVICE_ADMIN_PIN?.trim(),
        teamSecrets,
        otpProvider: twilioVerify(process.env),
      })
    } catch {
      return unavailable(res)
    }
  }
  return service(req, res)
}
