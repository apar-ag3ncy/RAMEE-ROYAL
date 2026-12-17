import type { DirectoryEntry, Stay, Team, WeddingCommand, WeddingData } from './weddingModel'
// All monetary amounts are whole INR. Timestamps are Unix milliseconds.
export const categories = ['Snacks', 'Drinks', 'Essentials', 'Food'] as const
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
  'breakfast',
  'tacos',
  'lunch',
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
  category: (typeof categories)[number]
  photo: (typeof photos)[number]
  price: number
  available: boolean
}
export type Guest = {
  id: string
  name: string
  room: string
  listed: boolean
  active: boolean
  stay?: Stay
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
export type AdminSnapshot = Shared & { role: 'admin'; team?: Team | 'owner'; guests: Guest[] }
export type GuestSnapshot = Shared & {
  role: 'guest'
  guest: Guest
  directory: DirectoryEntry[]
}
export type Snapshot = (
  | AdminSnapshot
  | GuestSnapshot
  | { role: null; settings?: WeddingData['settings']; updates?: WeddingData['updates'] }
) & {
  smsAvailable?: boolean
  otpSent?: boolean
  demoOtp?: string
  demoMobile?: string
  demo?: boolean
  demoCodes?: { guest: string; staff: string }
  issuedCode?: string
  orderId?: string
}
export type Command =
  | WeddingCommand
  | { action: 'login'; code: string; setup?: string; staff?: boolean }
  | { action: 'logout' }
  | { action: 'saveProduct'; product: Omit<Product, 'id'> & { id?: string } }
  | { action: 'saveGuest'; id?: string; name: string; room: string; stay?: Stay }
  | { action: 'resetCode' | 'revoke'; id: string }
  | { action: 'listing'; listed: boolean; shareRoom?: boolean; shareContact?: boolean }
  | { action: 'status'; id: string; status: Status }
  | {
      action: 'order'
      key: string
      room: string
      destination: string
      note: string
      scheduledFor?: number
      priority?: boolean
      items: Order['items']
    }
export type Send = (command: Command) => Promise<Snapshot | null>
export const priceLabel = (price: number) =>
  price ? '₹' + price.toLocaleString('en-IN') : 'Complimentary'
export const roomLabel = (room: string) =>
  !room ? 'Room pending' : /^(room|suite|cottage|villa)\b/i.test(room) ? room : 'Room ' + room
export const photoUrl = (photo: Product['photo']) =>
  photo === 'none' ? '' : '/service/shop/' + photo + '.webp'
