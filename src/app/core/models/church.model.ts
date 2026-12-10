import { LatLon } from '../geo/projection';

export type Lang = 'Twi' | 'Ga' | 'Ewe';

export type ServiceKind =
  | 'school'
  | 'clinic'
  | 'hospital'
  | 'monastery'
  | 'trainingCentre'
  | 'deaconsSchool'
  | 'sundaySchool';

export type StampIcon =
  | 'lion'
  | 'shield'
  | 'keys'
  | 'oware'
  | 'canoe'
  | 'raven'
  | 'scroll'
  | 'redcross'
  | 'basket';

/** Defined here (not in minigames/) so core/ never imports from a feature folder. */
export type MiniGameId =
  | 'echo-the-choir'
  | 'workshop-hero'
  | 'fishers-of-men'
  | 'oware'
  | 'across-the-volta'
  | 'ravens-bread'
  | 'matthews-table'
  | 'raise-the-hospital'
  | 'antonys-basket';

export interface LocalWord {
  id: string;
  text: string;
  meaning: string;
  lang: Lang;
  /** e.g. 'audio/words/akwaaba.mp3' (file in public/). Set only when the file exists. */
  audio?: string;
  confirm?: boolean;
}

export interface Adinkra {
  id: string;
  name: string;
  meaning: string;
  /** e.g. 'adinkra/gye-nyame.svg' (file in public/). */
  art?: string;
  confirm?: boolean;
}

export interface ChurchGame {
  id: MiniGameId;
  title: string;
  genre: string;
  pitch: string;
  steps: [string, string, string];
  /** e.g. 'Tap · 3 pads' */
  controls: string;
}

/** A YouTube Short for the church. See docs/HANDOVER.md "Adding a video". */
export interface ChurchVideo {
  /** 11-char YouTube id; validated by YOUTUBE_ID_RE before use. */
  youtubeId: string;
  title: string;
  /** Omit when unknown: the duration pill and "· m:ss" are hidden. */
  durationSec?: number;
}

export interface Church {
  /** kebab-case, unique, stable (saves store it). */
  id: string;
  /** 1..9, the banner numbering; used for "Next church". */
  order: number;
  name: string;
  /** Map label, ≤ 14 chars. */
  shortName: string;
  /** e.g. "St. Peter" (stamp, cards). */
  saintName: string;
  city: string;
  /** e.g. "the first church". */
  area?: string;
  region: string;
  /** Real or approximate; see positionConfirmed. */
  position: LatLon;
  /** false → listed in docs/CONTENT-TODO.md. */
  positionConfirmed: boolean;
  /** World px, visual separation only. Never change `position` for this. */
  mapNudge?: { dx: number; dy: number };
  isDemo?: boolean;
  services: ServiceKind[];
  /** Chips from the parish banner, display text. */
  here: string[];
  arrivalLine: string;
  about: { paragraphs: string[]; facts: { label: string; value: string }[] };
  saintLesson: string;
  /** The "Did you know?" line. */
  ghanaLink: string;
  word: LocalWord;
  adinkra: Adinkra;
  stamp: { label: string; icon: StampIcon };
  game: ChurchGame;
  /** e.g. 'images/st-mark.jpg' (file in public/); render only if set. */
  photo?: string;
  /** YouTube Short; read it only through videoOf(). */
  video?: ChurchVideo;
}
