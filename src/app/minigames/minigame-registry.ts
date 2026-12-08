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
  'across-the-volta': () =>
    import('./across-the-volta/across-the-volta.component').then((m) => m.AcrossTheVoltaComponent),
  'ravens-bread': () => import('./ravens-bread/ravens-bread.component').then((m) => m.RavensBreadComponent),
  'matthews-table': () =>
    import('./matthews-table/matthews-table.component').then((m) => m.MatthewsTableComponent),
  'raise-the-hospital': () =>
    import('./raise-the-hospital/raise-the-hospital.component').then((m) => m.RaiseTheHospitalComponent),
  'antonys-basket': () => import('./antonys-basket/antonys-basket.component').then((m) => m.AntonysBasketComponent),
  oware: () => import('./oware/oware.component').then((m) => m.OwareComponent),
};
