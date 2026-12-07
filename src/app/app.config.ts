import { ApplicationConfig, provideExperimentalZonelessChangeDetection } from '@angular/core';

export const appConfig: ApplicationConfig = {
  // Zoneless: the 60 fps game loop never triggers app-wide change detection.
  providers: [provideExperimentalZonelessChangeDetection()],
};
