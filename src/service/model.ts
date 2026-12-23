import type { Announcement, DirectoryEntry, Stay, Team, WeddingCommand, WeddingData } from './weddingModel'
// All monetary amounts are whole INR. Timestamps are Unix milliseconds.
export const photos = [
  'kurkure',
  'dairymilk',
  'bhujia',
  'aampanna',
  'goodday',
  'coffee',
  'tictac',
  'wipes',
  'lipbalm',
  'bandaid',
  'crocin',
  'ors',
  'chai',
  'water',
  'towels',
  'dental',
  'pads',
  'hairties',
  'pins',
  'tape',
  'sewing',
  'cable',
  'powerbank',
  'none',
] as const
export type Product = {
  id: string
  name: string
  description: string
  category: string
  photo: (typeof photos)[number] | `upload-${string}`
  price: number
  available: boolean
}
export type Guest = {
  id: string
  name: string
  room: string
  listed: boolean
  active: boolean
  hasPassword?: boolean
  stay?: Stay
  accessRequests?: { id: string; createdAt: number }[]
}
export const stages = ['Placed', 'Preparing', 'On the way', 'Delivered'] as const
export type Status = (typeof stages)[number] | 'Cancelled'
export type Order = {
  id: string
  guestId: string
  name: string
  room: string
  destination: string
  note: string
  items: { id: string; name: string; price: number; quantity: number }[]
  total: number
  status: Status
  cancelReason?: string
  scheduledFor?: number
  priority?: boolean
  createdAt: number
  updatedAt?: number
  assignee?: string
}
export const stageLabel: Record<Status, string> = {
  Placed: 'Received',
  Preparing: 'Packing',
  'On the way': 'Out for delivery',
  Delivered: 'Delivered',
  Cancelled: 'Cancelled',
}
type Shared = WeddingData & { products: Product[]; orders: Order[] }
export type PublishedAnnouncement = Announcement & {
  pushSent?: number
  pushFailed?: number
  pushPending?: number
}
export type AdminSnapshot = Omit<Shared, 'announcements'> & {
  role: 'admin'
  signups?: Array<{ id: string; name: string; mobile: string; createdAt: number }>
  categories: string[]
  demo?: boolean
  team?: Team | 'owner'
  canTestPush?: boolean
  guests: Guest[]
  pushSubscribers?: number
  scheduledAnnouncements?: { id: string; message: string; scheduledFor: number }[]
  announcements?: PublishedAnnouncement[]
}
export type GuestSnapshot = Shared & {
  role: 'guest'
  deviceId: string
  roomOnly?: boolean
  accessRequestedAt?: number
  guest: Guest
  directory: DirectoryEntry[]
}
export type Snapshot = (
  | AdminSnapshot
  | GuestSnapshot
  | { role: null; signup?: { id: string }; settings?: WeddingData['settings']; updates?: WeddingData['updates'] }
) & {
  demo?: boolean
  orderId?: string
}
export type Command =
  | WeddingCommand
  | { action: 'login'; unified: true; code: string }
  | { action: 'login'; mobile: string; password: string }
  | { action: 'signup'; name: string; mobile: string; password: string }
  | { action: 'approveSignup'; id: string; guestId: string | null; room: string }
  | { action: 'rejectSignup'; id: string }
  | { action: 'logout' }
  | {
      action: 'saveProduct'
      product: Omit<Product, 'id'> & { id?: string }
      image?: string
      previous?: Product
    }
  | { action: 'deleteProduct'; id: string; previous: Product }
  | { action: 'addCategory'; name: string }
  | { action: 'updateCategory'; name: string; nextName: string; position: number; previous: string[] }
  | { action: 'removeCategory'; name: string; moveTo?: string }
  | { action: 'saveGuest'; id?: string; name: string; room: string; stay?: Stay; password?: string }
  | { action: 'requestAccess' }
  | { action: 'approveDevice' | 'signOutGuest' | 'restore' | 'revoke'; id: string }
  | { action: 'listing'; listed: boolean; shareRoom?: boolean; shareContact?: boolean }
  | {
      action: 'status'
      id: string
      status: Status
      cancelReason?: string
      confirmEarly?: boolean
      correction?: boolean
      correctionReason?: string
    }
  | {
      action: 'order'
      key: string
      room: string
      destination: 'room'
      note: string
      scheduledFor?: number
      items: Order['items']
    }
export type Send = (command: Command) => Promise<Snapshot | null>
export const requestTime = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
})
export const roomLabel = (room: string) =>
  !room ? 'Room pending' : /^(room|suite|cottage|villa)\b/i.test(room) ? room : 'Room ' + room
export const photoUrl = (photo: Product['photo']) =>
  photo === 'none'
    ? ''
    : photo.startsWith('upload-')
      ? '/api/service?photo=' + encodeURIComponent(photo)
      : '/service/shop/' + photo + '.webp'
