import { MiniGameId, MiniGameLoader } from './minigame.types';

/**
 * id → lazy loader. Each game is its own chunk (dynamic import), so the main
 * bundle never grows when a game is added. Games not listed yet are shown in
 * the host as "arriving in a later phase".
 */
export const MINIGAME_REGISTRY: Partial<Record<MiniGameId, MiniGameLoader>> = {
  'echo-the-choir': () =>
    import('./echo-the-choir/echo-the-choir.component').then((m) => m.EchoTheChoirComponent),
  'workshop-hero': () =>
    import('./workshop-hero/workshop-hero.component').then((m) => m.WorkshopHeroComponent),
  'fishers-of-men': () =>
    import('./fishers-of-men/fishers-of-men.component').then((m) => m.FishersOfMenComponent),
  oware: () => import('./oware/oware.component').then((m) => m.OwareComponent),
};
