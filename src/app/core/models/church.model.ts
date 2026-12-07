import { LatLon } from '../geo/projection';

/**
 * What a church offers when visited. Each church can have any mix —
 * the panel shows only the tabs that exist.
 */
export interface ChurchContent {
  about: {
    summary: string;
    paragraphs: string[];
    facts: { label: string; value: string }[];
  };
  /** Mini-game id (games are added later). */
  game?: { id: string; title: string; description: string };
  /** Video (added later). */
  video?: { title: string; url?: string };
}

export interface Church {
  id: string;
  name: string;
  /** Short name for the map label. */
  shortName: string;
  city: string;
  region: string;
  position: LatLon;
  /** Placeholder content that must be replaced before release. */
  isDemo?: boolean;
  content: ChurchContent;
}
