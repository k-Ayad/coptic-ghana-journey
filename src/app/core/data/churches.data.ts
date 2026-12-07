import { Church } from '../models/church.model';

/**
 * The Coptic Orthodox churches in Ghana.
 * Add the remaining churches here — the map, progress and HUD all read from
 * this list, so nothing else needs to change.
 */
export const CHURCHES: Church[] = [
  {
    id: 'st-mark-accra',
    name: "St. Mark's Coptic Orthodox Church",
    shortName: "St. Mark's",
    city: 'Accra',
    region: 'Greater Accra',
    // DEMO position (central Accra) — replace with the church's real coordinates.
    position: { lat: 5.585, lon: -0.222 },
    isDemo: true,
    content: {
      about: {
        summary:
          'A demo entry for St. Mark’s church in Accra. Real history, photos and details will be added later.',
        paragraphs: [
          'The Coptic Orthodox Church traces its roots to St. Mark the Apostle, who preached in Alexandria in the first century. Today the Church serves communities across Africa, including Ghana.',
          'This church is named after St. Mark, the founder of the Church of Alexandria and writer of the Gospel of Mark. Here you would read about how the community in Accra began, its priests and servants, and its life today.',
        ],
        facts: [
          { label: 'City', value: 'Accra, Greater Accra' },
          { label: 'Patron saint', value: 'St. Mark the Apostle' },
          { label: 'Founded', value: 'Demo — to be confirmed' },
          { label: 'Divine Liturgy', value: 'Demo — Sundays, morning' },
        ],
      },
      game: {
        id: 'tbd',
        title: 'Mini-game',
        description: 'A mini-game about this church will appear here.',
      },
      video: { title: 'Video tour' },
    },
  },
];
