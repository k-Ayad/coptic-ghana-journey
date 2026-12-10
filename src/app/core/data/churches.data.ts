import { Church } from '../models/church.model';

/**
 * The nine Coptic Orthodox churches in Ghana (docs/GAME_DESIGN_SPEC.md §3.1).
 * Church facts come from the parish banner; games and Ghana content are design
 * proposals. Every ★ below is unconfirmed and listed in docs/CONTENT-TODO.md.
 * The map, progress and HUD all read this list.
 *
 * `position` is the real (or approximate) lat/lon. `mapNudge` only separates
 * markers visually — always go through churchAnchor() (core/geo/church-anchor.ts).
 */
export const CHURCHES: Church[] = [
  {
    id: 'st-mark-achimota',
    video: { youtubeId: 'a_7FGl3c8uI', title: 'St. Mark Church in Ghana', durationSec: 53 },
    order: 1,
    name: 'St. Mark Coptic Orthodox Church',
    shortName: 'St. Mark',
    saintName: 'St. Mark',
    city: 'Achimota',
    area: 'the first church',
    region: 'Greater Accra',
    position: { lat: 5.6185, lon: -0.229 }, // ★
    mapNudge: { dx: -28, dy: -50 }, // visual separation only (§3.2)
    positionConfirmed: false,
    isDemo: true,
    services: ['clinic', 'sundaySchool', 'deaconsSchool'],
    here: [
      'First church',
      'Perfect Light clinic',
      'Deacons school',
      'Choir',
      'Meeting for Egyptian kids',
    ],
    arrivalLine:
      'The first Coptic church in Ghana: a clinic, a choir and a deacons school meet here.',
    about: {
      paragraphs: [
        'St. Mark is the first Coptic church in Ghana, in Achimota, Greater Accra.',
        'Here you will find the Perfect Light clinic, a deacons school, a choir and a meeting for Egyptian kids.',
      ],
      facts: [
        { label: 'City', value: 'Achimota' },
        { label: 'Region', value: 'Greater Accra' },
        { label: 'Patron saint', value: 'St. Mark' },
        { label: 'Founded', value: 'To be confirmed' }, // ★
      ],
    },
    saintLesson:
      'St. Mark brought the Gospel to Alexandria; Coptic hymns are still passed on by ear.',
    ghanaLink: 'Akwaaba is the first word every visitor to Ghana hears.',
    word: { id: 'akwaaba', text: 'Akwaaba', meaning: 'Welcome', lang: 'Twi', confirm: true }, // ★
    adinkra: {
      id: 'gye-nyame',
      name: 'Gye Nyame',
      meaning: 'Except God: the greatness of God',
      confirm: true, // ★
    },
    stamp: { label: 'Lion of St. Mark', icon: 'lion' },
    game: {
      id: 'echo-the-choir',
      title: 'Echo the Choir',
      genre: 'Rhythm memory',
      pitch:
        'The choir plays a short phrase on cymbals, triangle and a Ghanaian drum. Play it back. Each round adds one beat until the full hymn phrase rings out.',
      steps: [
        'Listen: the three instruments light up in order.',
        'Tap the big pads to echo the pattern.',
        'Five rounds unlock the full choir phrase.',
      ],
      controls: 'Tap · 3 pads',
    },
  },
  {
    id: 'st-george-hobor-asalaja',
    video: { youtubeId: 'BzfEPy7X9AU', title: 'St. George Church in Ghana', durationSec: 55 },
    order: 2,
    name: 'St. George Coptic Orthodox Church',
    shortName: 'St. George',
    saintName: 'St. George',
    city: 'Hobor Asalaja', // ★ place name not verified
    region: 'Greater Accra', // ★
    position: { lat: 5.705, lon: -0.3 }, // ★ placeholder
    positionConfirmed: false,
    isDemo: true,
    services: ['trainingCentre', 'clinic', 'sundaySchool', 'school'],
    here: ['Training centre', 'Medical clinic', 'Sunday school', 'St. Mary Coptic School'],
    arrivalLine:
      'A training centre where young people learn a trade, next to a clinic and a school.',
    about: {
      paragraphs: [
        'St. George is home to a training centre where young people learn a trade.',
        'Next to it are a medical clinic, a Sunday school and a St. Mary Coptic School.',
      ],
      facts: [
        { label: 'City', value: 'Hobor Asalaja' }, // ★
        { label: 'Region', value: 'Greater Accra' }, // ★
        { label: 'Patron saint', value: 'St. George' },
        { label: 'Founded', value: 'To be confirmed' }, // ★
      ],
    },
    saintLesson: 'St. George was brave; here bravery means learning a new skill.',
    ghanaLink: "Ghana's young people are learning trades in towns all over the country.", // ★
    word: { id: 'medaase', text: 'Medaase', meaning: 'Thank you', lang: 'Twi', confirm: true }, // ★
    adinkra: {
      id: 'hwemudua',
      name: 'Hwemudua',
      meaning: 'Measuring stick: doing things well',
      confirm: true, // ★
    },
    stamp: { label: 'Shield', icon: 'shield' },
    game: {
      id: 'workshop-hero',
      title: 'Workshop Hero',
      genre: 'Sorting',
      pitch:
        'Tools slide along the training-centre bench. Send each one to the right workshop before the bell, then see what the trainees build with them.',
      steps: [
        'A tool slides onto the bench.',
        'Tap the workshop it belongs to (4 big doors).',
        'Streaks speed the bench up; finished items fill a shelf.',
      ],
      controls: 'Tap · 4 doors',
    },
  },
  {
    id: 'st-peter-kasoa',
    order: 3,
    name: 'St. Peter Coptic Orthodox Church',
    shortName: 'St. Peter',
    saintName: 'St. Peter',
    city: 'Kasoa',
    region: 'Central', // ★
    position: { lat: 5.5345, lon: -0.417 }, // ★
    positionConfirmed: false,
    isDemo: true,
    services: ['clinic', 'trainingCentre', 'deaconsSchool', 'sundaySchool', 'school'],
    here: [
      'Clinic',
      'Training centre',
      'Deacons school',
      'Baptism preparation',
      'St. Mary Coptic School',
    ],
    arrivalLine:
      'A clinic, a training centre and a deacons school meet here, and new believers prepare for baptism.',
    about: {
      paragraphs: [
        'St. Peter in Kasoa is a clinic, a training centre and a deacons school in one place.',
        'New believers prepare for baptism here, and there is a St. Mary Coptic School too.',
      ],
      facts: [
        { label: 'City', value: 'Kasoa' },
        { label: 'Region', value: 'Central' }, // ★
        { label: 'Patron saint', value: 'St. Peter' },
        { label: 'Founded', value: 'To be confirmed' }, // ★
      ],
    },
    saintLesson: 'Peter left his nets to follow Christ.',
    ghanaLink: "Colourful fishing canoes line the beaches of Ghana's Central Region.",
    word: {
      id: 'mema-wo-akye',
      text: 'Mema wo akye',
      meaning: 'Good morning',
      lang: 'Twi',
      confirm: true, // ★
    },
    adinkra: {
      id: 'nyame-dua',
      name: 'Nyame Dua',
      meaning: "God's tree: God is with us",
      confirm: true, // ★
    },
    stamp: { label: 'Keys', icon: 'keys' },
    game: {
      id: 'fishers-of-men',
      title: 'Fishers of Men',
      genre: 'Catching',
      pitch:
        'Peter was a fisherman. Fish swim past carrying the words of a verse; steer the canoe and catch them in the right order.',
      steps: [
        'Drag the canoe left and right.',
        'Catch the words of the verse in order.',
        'A wrong word just swims away: try again.',
      ],
      controls: 'Drag · 1 thumb',
    },
  },
  {
    id: 'st-philopater-dansoman',
    order: 4,
    name: 'St. Philopater Coptic Orthodox Church',
    shortName: 'St. Philopater',
    saintName: 'St. Philopater',
    city: 'Dansoman',
    region: 'Greater Accra',
    position: { lat: 5.548, lon: -0.262 }, // ★
    mapNudge: { dx: -21, dy: 35 }, // visual separation only (§3.2)
    positionConfirmed: false,
    isDemo: true,
    services: ['school', 'clinic', 'sundaySchool'],
    here: ["St. Mary's School Dansoman", 'Clinic', 'Sunday school', 'Primary & preparatory'],
    arrivalLine: "Part of St. Mary's School Dansoman: classrooms, a clinic and Sunday school.",
    about: {
      paragraphs: [
        "St. Philopater is part of St. Mary's School Dansoman, with primary and preparatory classes.",
        'A clinic and a Sunday school are here too.',
      ],
      facts: [
        { label: 'City', value: 'Dansoman' },
        { label: 'Region', value: 'Greater Accra' },
        { label: 'Patron saint', value: 'St. Philopater' },
        { label: 'Founded', value: 'To be confirmed' }, // ★
      ],
    },
    saintLesson: "Philopater means 'lover of the Father'.",
    ghanaLink: 'Oware is played with seeds on a wooden board all across Ghana.',
    word: { id: 'ete-sen', text: 'Ɛte sɛn?', meaning: 'How are you?', lang: 'Twi', confirm: true }, // ★
    adinkra: {
      id: 'ese-ne-tekrema',
      name: 'Ese ne Tekrema',
      meaning: 'Teeth and tongue: friendship',
      confirm: true, // ★
    },
    stamp: { label: 'Oware board', icon: 'oware' },
    game: {
      id: 'oware',
      title: 'Oware at Break Time',
      genre: 'Board game',
      pitch:
        "At break, a pupil challenges you to Oware, Ghana's great counting game. A short, friendly version teaches sowing and capturing.",
      steps: [
        'Tap one of your pits to sow its seeds.',
        'Make 2 or 3 seeds in a pit on their side to capture them.',
        'Win or lose, you both say Ese ne Tekrema: we need each other.',
      ],
      controls: 'Tap · turn-based',
    },
  },
  {
    id: 'st-moses-battor',
    video: { youtubeId: 'N6OpZyZ1V1I', title: 'St. Moses Church in Ghana', durationSec: 52 },
    order: 5,
    name: 'St. Moses Coptic Orthodox Church',
    shortName: 'St. Moses',
    saintName: 'St. Moses',
    city: 'Battor Adidokpavu',
    region: 'Volta',
    position: { lat: 6.085, lon: 0.415 }, // ★
    positionConfirmed: false,
    isDemo: true,
    services: ['school', 'clinic', 'sundaySchool'],
    here: ['School & school hall', 'Medical clinic', 'Sunday school', 'Meetings for women'],
    arrivalLine:
      'Across the Volta: a school with its own hall, a clinic, and meetings for women.',
    about: {
      paragraphs: [
        'St. Moses in Battor Adidokpavu, in the Volta Region, has a school with its own hall.',
        'There is a medical clinic, a Sunday school, and meetings for women.',
      ],
      facts: [
        { label: 'City', value: 'Battor Adidokpavu' },
        { label: 'Region', value: 'Volta' },
        { label: 'Patron saint', value: 'St. Moses' },
        { label: 'Founded', value: 'To be confirmed' }, // ★
      ],
    },
    saintLesson:
      'St. Moses the Strong became a humble monk and used his strength for others.',
    ghanaLink: 'The Volta River flows into the sea at Ada, east of Accra.', // ★
    word: { id: 'woezo', text: 'Woezɔ', meaning: 'Welcome', lang: 'Ewe', confirm: true }, // ★
    adinkra: {
      id: 'dwennimmen',
      name: 'Dwennimmen',
      meaning: "Ram's horns: humble and strong",
      confirm: true, // ★
    },
    stamp: { label: 'Canoe', icon: 'canoe' },
    game: {
      id: 'across-the-volta',
      title: 'Across the Volta',
      genre: 'Steering',
      pitch:
        'Paddle a canoe across the Volta River to bring school books and medicine to Battor. Ride the current, dodge floating logs, reach the landing.',
      steps: [
        'Hold the left or right side of the screen to steer.',
        'Pick up crates; logs only slow you down.',
        'At the landing, children carry the crates to the school hall.',
      ],
      controls: 'Hold · 2 sides',
    },
  },
  {
    id: 'st-paul-monastery-tema',
    order: 6,
    name: 'St. Paul Coptic Orthodox Monastery',
    shortName: 'St. Paul',
    saintName: 'St. Paul',
    city: 'Tema',
    area: 'first monastery in Ghana',
    region: 'Greater Accra',
    position: { lat: 5.7, lon: -0.03 }, // ★
    mapNudge: { dx: -13, dy: -20 }, // visual separation only (§3.2)
    positionConfirmed: false,
    isDemo: true,
    services: ['monastery'],
    here: [
      'Main gates built',
      'Church (planned)',
      'Retreat & conference house',
      'School (planned)',
      'Plant & animal farms',
    ],
    arrivalLine:
      'The first Coptic monastery in Ghana is rising here: gates first, then a church, a retreat house and a school.',
    about: {
      paragraphs: [
        'St. Paul Monastery in Tema is the first Coptic monastery in Ghana, and it is still rising.',
        'The main gates are built. A church, a retreat and conference house and a school are planned, along with plant and animal farms.',
      ],
      facts: [
        { label: 'City', value: 'Tema' },
        { label: 'Region', value: 'Greater Accra' },
        { label: 'Patron saint', value: 'St. Paul' },
        { label: 'Founded', value: 'To be confirmed' }, // ★
      ],
    },
    saintLesson: 'St. Paul the Hermit, the first monk, was fed by a raven for many years.',
    ghanaLink: 'Tema sits on the prime meridian: 0° longitude runs right through it.',
    word: {
      id: 'nyame-nhyira-wo',
      text: 'Nyame nhyira wo',
      meaning: 'God bless you',
      lang: 'Twi',
      confirm: true, // ★
    },
    adinkra: {
      id: 'sankofa',
      name: 'Sankofa',
      meaning: 'Go back and fetch it: learn from the past',
      confirm: true, // ★
    },
    stamp: { label: 'Raven & bread', icon: 'raven' },
    game: {
      id: 'ravens-bread',
      title: "The Raven's Bread",
      genre: 'Farming',
      pitch:
        'A raven brought bread to St. Paul in the desert every day. Catch its bread, plant and water the farm, and watch the monastery rise around you.',
      steps: [
        'Tap a plot to plant, tap again to water.',
        "Catch the raven's bread to refill your energy.",
        'Each harvest builds the next part of the monastery.',
      ],
      controls: 'Tap · grid',
    },
  },
  {
    id: 'st-mathew-tema',
    video: { youtubeId: '2DNWWOA6p0Y', title: 'St. Mathew Church in Ghana' },
    order: 7,
    name: 'St. Mathew Coptic Orthodox Church',
    shortName: 'St. Mathew',
    saintName: 'St. Mathew',
    city: 'Tema',
    region: 'Greater Accra',
    position: { lat: 5.67, lon: -0.01 }, // ★
    mapNudge: { dx: 13, dy: 20 }, // visual separation only (§3.2)
    positionConfirmed: false,
    isDemo: true,
    services: ['school', 'clinic', 'sundaySchool'],
    here: [
      'Bible study twice a week',
      'Medical clinic',
      'Sunday school',
      'St. Mary Coptic School',
    ],
    arrivalLine: 'Bible study twice a week, a clinic, and a St. Mary Coptic School.',
    about: {
      paragraphs: [
        'St. Mathew in Tema holds Bible study twice a week.',
        'There is a medical clinic, a Sunday school and a St. Mary Coptic School.',
      ],
      facts: [
        { label: 'City', value: 'Tema' },
        { label: 'Region', value: 'Greater Accra' },
        { label: 'Patron saint', value: 'St. Mathew' },
        { label: 'Founded', value: 'To be confirmed' }, // ★
      ],
    },
    saintLesson: 'Matthew left his tax table to follow Christ.',
    ghanaLink: "Tema has Ghana's biggest harbour.", // ★
    word: {
      id: 'oyiwaladonn',
      text: 'Oyiwaladonn',
      meaning: 'Thank you',
      lang: 'Ga',
      confirm: true, // ★
    },
    adinkra: {
      id: 'mate-masie',
      name: 'Mate Masie',
      meaning: 'What I hear, I keep: wisdom',
      confirm: true, // ★
    },
    stamp: { label: 'Scroll', icon: 'scroll' },
    game: {
      id: 'matthews-table',
      title: "Matthew's Table",
      genre: 'Word puzzle',
      pitch:
        'Matthew left his tax table to follow Christ. The coins on his table turn into words; put the verse back in order.',
      steps: [
        'The coins show the words of a verse, mixed up.',
        'Tap two coins to swap them.',
        'Solved: the verse is read aloud and becomes a Gospel scroll.',
      ],
      controls: 'Tap · swap',
    },
  },
  {
    id: 'st-mary-abeka',
    video: { youtubeId: 'qZFbxmmPnY4', title: 'St. Mary Church in Ghana' },
    order: 8,
    name: 'St. Mary Coptic Orthodox Church',
    shortName: 'St. Mary',
    saintName: 'St. Mary',
    city: 'Abeka Lapaz', // ★ banner says "Abeka, Labaz"
    region: 'Greater Accra',
    position: { lat: 5.595, lon: -0.245 }, // ★
    mapNudge: { dx: -1, dy: 15 }, // visual separation only (§3.2)
    positionConfirmed: false,
    isDemo: true,
    services: ['hospital'],
    here: [
      'Hospital under construction',
      'Medical centre',
      'Specialty clinics',
      'First Divine Liturgy held here',
    ],
    arrivalLine:
      'A hospital is being built here: a medical centre and specialty clinics.',
    about: {
      paragraphs: [
        'St. Mary in Abeka Lapaz is where a hospital is under construction.',
        'It will have a medical centre and specialty clinics. The first Divine Liturgy was held here.',
      ],
      facts: [
        { label: 'City', value: 'Abeka Lapaz' }, // ★
        { label: 'Region', value: 'Greater Accra' },
        { label: 'Patron saint', value: 'St. Mary' },
        { label: 'Founded', value: 'To be confirmed' }, // ★
      ],
    },
    saintLesson: 'St. Mary cared for others first; the hospital continues her care.',
    ghanaLink: 'Abeka is a busy neighbourhood in the north-west of Accra.', // ★
    word: { id: 'akpe', text: 'Akpe', meaning: 'Thank you', lang: 'Ewe', confirm: true }, // ★
    adinkra: {
      id: 'boa-me-na-me-mmoa-wo',
      name: 'Boa Me Na Me Mmoa Wo',
      meaning: 'Help me and let me help you',
      confirm: true, // ★
    },
    stamp: { label: 'Red cross', icon: 'redcross' },
    game: {
      id: 'raise-the-hospital',
      title: 'Raise the Hospital',
      genre: 'Stacking',
      pitch:
        'A crane swings each part of the new hospital. Tap to drop it straight; a tidy stack raises the medical centre floor by floor.',
      steps: [
        'Tap when the block is above the tower.',
        'Perfect drops add a glow; off-centre drops get trimmed.',
        'At the top: see how the parish is building the real hospital.',
      ],
      controls: 'Tap · timing',
    },
  },
  {
    id: 'st-antony',
    order: 9,
    name: 'St. Antony Coptic Orthodox Church',
    shortName: 'St. Antony',
    saintName: 'St. Antony',
    city: 'Mansoura', // ★ place name not verified
    region: 'Central', // ★
    position: { lat: 5.562, lon: -0.34 }, // ★ placeholder
    positionConfirmed: false,
    isDemo: true,
    services: ['school', 'clinic', 'deaconsSchool', 'sundaySchool'],
    here: [
      'Part of St. Mary School Kasoa',
      'Medical clinic',
      'Deacons school',
      'Meetings for women',
      'Baptism preparation',
    ],
    arrivalLine: 'Part of St. Mary School Kasoa, with a clinic and a deacons school.',
    about: {
      paragraphs: [
        'St. Antony is part of St. Mary School Kasoa.',
        'There is a medical clinic and a deacons school, with meetings for women and baptism preparation.',
      ],
      facts: [
        { label: 'City', value: 'Mansoura' }, // ★
        { label: 'Region', value: 'Central' }, // ★
        { label: 'Patron saint', value: 'St. Antony' },
        { label: 'Founded', value: 'To be confirmed' }, // ★
      ],
    },
    saintLesson: 'St. Antony the Great, father of all monks, worked with his hands and prayed.',
    ghanaLink: 'Bolga baskets are hand-woven from straw in Bolgatanga, in the far north.',
    word: { id: 'nante-yie', text: 'Nante yie', meaning: 'Walk well / safe journey', lang: 'Twi', confirm: true }, // ★
    adinkra: {
      id: 'nkyinkyim',
      name: 'Nkyinkyim',
      meaning: 'Twisting path: keep going',
      confirm: true, // ★
    },
    stamp: { label: 'Woven basket', icon: 'basket' },
    game: {
      id: 'antonys-basket',
      title: "Antony's Basket",
      genre: 'Rhythm weaving',
      pitch:
        "St. Antony wove palm baskets in the desert. Weave over and under in rhythm, like the famous Bolga baskets of northern Ghana, then fill it with gifts for the school.",
      steps: [
        'Tap in time as the strand passes over each spoke.',
        'Coloured rows appear as your streak grows.',
        'The finished basket is filled with gifts for the school.',
      ],
      controls: 'Tap · rhythm',
    },
  },
];
