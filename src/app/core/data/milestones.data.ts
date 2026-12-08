/**
 * Milestones unlock by number of STAMPS (docs/GAME_DESIGN_SPEC.md §8.1).
 * Rewards are data only for now; the features that use them come in later phases.
 */
export type MilestoneRewardKind =
  | 'modalOnly'
  | 'mapLegend'
  | 'clinicBadges'
  | 'schoolBadges'
  | 'fastTravel'
  | 'companion'
  | 'ending';

export interface Milestone {
  id: string;
  name: string;
  /** Stamps needed. */
  at: number;
  reward: MilestoneRewardKind;
  /** Shown in the unlock modal and the Passport journey road. */
  description: string;
}

export const MILESTONES: readonly Milestone[] = [
  { id: 'existence', name: 'Existence', at: 1, reward: 'modalOnly', description: 'The first stamp: the Coptic Church in Ghana began with one church.' },
  { id: 'coptic-church', name: 'Coptic Church', at: 2, reward: 'mapLegend', description: 'A Map legend button appears in the HUD.' },
  { id: 'building-reputation', name: 'Building Reputation', at: 3, reward: 'clinicBadges', description: 'Clinic badges appear on the markers of churches with a clinic.' },
  { id: 'growing-church', name: 'Growing Church', at: 5, reward: 'schoolBadges', description: 'School badges appear on the markers of churches with a school.' },
  { id: 'exploration', name: 'Exploration', at: 6, reward: 'fastTravel', description: 'Fast travel by tro-tro between churches you have stamped.' },
  { id: 'team-building', name: 'Team Building', at: 8, reward: 'companion', description: 'A companion joins your walk.' },
  { id: 'empowered-church', name: 'Empowered Church', at: 9, reward: 'ending', description: 'All nine churches are lit: the ending.' },
];
