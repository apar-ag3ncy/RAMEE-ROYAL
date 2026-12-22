import { get, put, del } from '@vercel/blob'
import { blobPhotos } from '../server/product-photos.mjs'
import { createService, unavailable } from '../server/http.mjs'
import { enqueue, productionStore } from '../server/production.mjs'

let service

export default function handler(req, res) {
  try {
    service ??= createService({
      store: productionStore(),
      enqueue,
      productPhotos: blobPhotos({ get, put, del }),
    })
  } catch {
    return unavailable(res)
  }
  return service(req, res)
}
