import {
  Bank,
  Barbell,
  Bed,
  Butterfly,
  CallBell,
  Car,
  Coffee,
  Confetti,
  DoorOpen,
  Flower,
  FlowerLotus,
  ForkKnife,
  GameController,
  HouseLine,
  MusicNotes,
  Presentation,
  SwimmingPool,
  TreePalm,
  UsersThree,
  Wine,
  type Icon,
} from '@phosphor-icons/react'
import type { Landmark } from './geo'

export const categories = [
  'All',
  'Dining',
  'Halls',
  'Gardens',
  'Leisure',
  'Stay',
  'Essentials',
] as const
export type Category = (typeof categories)[number]
export type Place = {
  id: string
  name: string
  category: Category
  symbol: Icon
  color: string
  location: Landmark
  stop: string
  area: string
  photo: string
  about: string
  rank: number
}
const gold = '#f69720',
  peach = '#f26d45',
  mint = '#18a960',
  lilac = '#906af4',
  blue = '#00a4d4',
  pink = '#ee5586'
const directory: Place[] = []
function add(
  id: string,
  name: string,
  category: Category,
  symbol: Icon,
  color: string,
  location: Landmark,
  stop: string,
  area: string,
  photo: string,
  about: string,
  rank = 3,
) {
  directory.push({ id, name, category, symbol, color, location, stop, area, photo, about, rank })
}
add(
  'reception',
  'Reception',
  'Essentials',
  CallBell,
  gold,
  'lobby',
  'reception',
  'Main building',
  'flowers',
  'Check in, arrange luggage assistance or ask the front desk about an event. Look for the circular building just beyond the car park.',
  0,
)
add(
  'pool',
  'Infinity Pool',
  'Leisure',
  SwimmingPool,
  blue,
  'pool',
  'pool',
  'Pool deck',
  'pool',
  'Follow the garden walk past the cottages to the curved outdoor swimming pool. Ask the team about pool access during private events.',
  0,
)
add(
  'lawn',
  'Aravali Lawn',
  'Gardens',
  TreePalm,
  mint,
  'lawn',
  'lawn',
  'Central gardens',
  'garden',
  'The large green lawn between the reception block and the cottages hosts open-air weddings and evening gatherings.',
  0,
)
add(
  'imperial',
  'Imperial Hall',
  'Halls',
  Bank,
  lilac,
  'hall',
  'hall',
  'Banquet block',
  'hall',
  'A banquet venue for weddings, receptions and conferences. Follow the drive beside Aravali Lawn and check the entrance with your host.',
  0,
)
add(
  'cottages',
  'Cottages',
  'Stay',
  HouseLine,
  gold,
  'cottages',
  'cottage',
  'Hillside cottages',
  'room',
  'A curved row of private cottages above the pool. Follow the room number on your key for your individual entrance.',
  0,
)
add(
  'rooms',
  'Rooms & Suites',
  'Stay',
  Bed,
  gold,
  'wing',
  'rooms',
  'Guest wings',
  'room',
  'The two guest wings meet by the central lobby east of the pool. Check your key for your floor and room number.',
  0,
)
add(
  'spa',
  'Tamara Spa',
  'Leisure',
  FlowerLotus,
  pink,
  'spa',
  'spa',
  'Pool precinct',
  'spa',
  'Take a break near the pool. Contact reception to confirm treatment availability and the spa entrance.',
  1,
)
add(
  'garden',
  'Santorini Garden',
  'Gardens',
  Flower,
  mint,
  'fountain',
  'fountain',
  'South gardens',
  'flowers',
  'An outdoor venue beyond the pool, close to the white garden fountain. Check with your host for private functions.',
  1,
)
add(
  'gate',
  'Main Gate',
  'Essentials',
  DoorOpen,
  peach,
  'gate',
  'gate',
  'Highway entrance',
  'garden',
  'The arrival point off the Udaipur–Ahmedabad highway. Follow the drive through the car park towards the round reception building.',
  1,
)
add(
  'tanatan',
  'Tanatan',
  'Dining',
  ForkKnife,
  peach,
  'dining',
  'reception',
  'Reception block',
  'dining',
  'Contemporary Indian dining with a vegetarian menu. Head to the reception block and ask for the restaurant entrance.',
  2,
)
add(
  'parking',
  'Parking',
  'Essentials',
  Car,
  blue,
  'parking',
  'parking',
  'Arrival drive',
  'garden',
  'Guest parking near the highway entrance, just before reception. Ask the arrival team for an available bay.',
  2,
)
add(
  'pinewood',
  'Café Pinewood',
  'Dining',
  Coffee,
  peach,
  'cafe',
  'reception',
  'Reception block',
  'cafe',
  'A round-the-clock café for coffee, snacks and an informal catch-up in the main building.',
)
add(
  'radda',
  'R-ADDA',
  'Dining',
  MusicNotes,
  pink,
  'roof',
  'reception',
  'Reception block',
  'club',
  'The resort nightclub for music and dancing. Check with reception for tonight’s opening times and access.',
)
add(
  'amritam',
  'Amritam',
  'Dining',
  ForkKnife,
  peach,
  'lobby',
  'reception',
  'Ask at reception',
  'dining',
  'Indian classics and contemporary dishes. Ask at reception for the current dining location.',
)
add(
  'emerald',
  'Emerald Hall',
  'Halls',
  Confetti,
  lilac,
  'hall',
  'hall',
  'Banquet block',
  'event',
  'An indoor function venue for celebrations and meetings. Confirm the room and floor with your host.',
)
add(
  'pearl',
  'Pearl Ball Room',
  'Halls',
  Wine,
  lilac,
  'hall',
  'hall',
  'Banquet block',
  'hall',
  'A ballroom for larger celebrations. The map leads to the banquet area. Look for your event signage on arrival.',
)
add(
  'oyster',
  'Oyster Board Room',
  'Halls',
  Presentation,
  lilac,
  'lobby',
  'reception',
  'Reception block',
  'boardroom',
  'A smaller boardroom for meetings. Check the conference room and floor at reception.',
)
add(
  'amangiri',
  'Amangiri Bagh',
  'Gardens',
  TreePalm,
  mint,
  'gardenWest',
  'gardenWest',
  'Garden walk',
  'garden',
  'An outdoor celebration space. Confirm your event entrance with the resort team before heading to the gardens.',
  2,
)
add(
  'butterfly',
  'Butterfly Garden',
  'Gardens',
  Butterfly,
  mint,
  'gardenEast',
  'gardenEast',
  'Garden walk',
  'flowers',
  'A garden setting for outdoor gatherings. Ask your host to confirm which entrance to use.',
  2,
)
add(
  'necklace',
  'Necklace Garden',
  'Gardens',
  Flower,
  mint,
  'necklace',
  'necklace',
  'Cottage terrace',
  'garden',
  'A garden near the cottages overlooking the pool area. Check the terrace entrance with your host.',
)
add(
  'fitness',
  'Fitness Centre',
  'Leisure',
  Barbell,
  blue,
  'northWing',
  'rooms',
  'Guest wings',
  'fitness',
  'Ask the guest team for the gym floor and current access hours.',
)
add(
  'games',
  'Fun Zone',
  'Leisure',
  GameController,
  blue,
  'entryWing',
  'rooms',
  'Guest wings',
  'games',
  'An indoor games area for families. Confirm opening times and the room location with the guest team.',
)
add(
  'support',
  'Guest Services',
  'Essentials',
  UsersThree,
  gold,
  'lobby',
  'reception',
  'Reception block',
  'flowers',
  'Contact reception for Wi-Fi, laundry, 24-hour room service, housekeeping, airport transfers, accessibility assistance and resort information.',
)
export const places = directory
export const findPlace = (id: string) => places.find((p) => p.id === id)
export const desk = 'tel:+912942669001'
