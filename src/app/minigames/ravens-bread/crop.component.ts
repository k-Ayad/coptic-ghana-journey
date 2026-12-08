import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** A crop drawn on the 48 × 48 plot grid: maize, cassava, plantain or pepper. Fruit shows only when ripe. */
@Component({
  selector: 'svg:g[app-crop]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'plant', '[class.ripe]': 'ripe()' },
  template: `
    @switch (crop()) {
      @case (0) {
        <svg:path d="M24 41V12M24 30q-10-2-12-10M24 24q10-2 12-10M24 18q-8-2-10-8" class="leaf" />
        @if (ripe()) { <svg:path d="M27 22q6 0 6 8t-6 8q-3-4-3-8t3-8z" class="fruit corn" /> }
      }
      @case (1) {
        <svg:path d="M24 41V16M24 26l-10-8M24 26l10-8M24 20l-6-10M24 20l6-10" class="leaf" />
        @if (ripe()) { <svg:path d="M14 38q4-6 10-2 6-4 10 2" class="fruit root" /> }
      }
      @case (2) {
        <svg:path d="M24 41V20M24 20q-16-4-18-14M24 20q16-4 18-14M24 18Q24 6 24 4" class="leaf" />
        @if (ripe()) { <svg:path d="M22 24q-6 6 0 14M26 24q6 6 0 14M24 24v14" class="fruit banana" /> }
      }
      @default {
        <svg:path d="M24 41V22M24 30q-12-2-14-12M24 30q12-2 14-12M24 22q-4-10-2-14" class="leaf" />
        @if (ripe()) {
          <svg:circle cx="14" cy="32" r="3.4" class="fruit pepper" />
          <svg:circle cx="34" cy="30" r="3.4" class="fruit pepper" />
          <svg:circle cx="24" cy="36" r="3.4" class="fruit pepper" />
        }
      }
    }
  `,
})
export class CropComponent {
  readonly crop = input.required<number>();
  readonly ripe = input(false);
}
