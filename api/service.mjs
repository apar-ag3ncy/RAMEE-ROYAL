import { createService, unavailable } from '../server/http.mjs'
import { enqueue, productionStore } from '../server/production.mjs'

let service

export default function handler(req, res) {
  try {
    service ??= createService({ store: productionStore(), enqueue })
  } catch {
    return unavailable(res)
  }
  return service(req, res)
}
