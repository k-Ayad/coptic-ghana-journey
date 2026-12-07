import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, viewChild } from '@angular/core';
import { DialogService } from '../../core/services/dialog.service';

@Component({
  selector: 'app-confirm-dialog',
  template: `
    @if (dialog.current(); as d) {
      <div class="scrim" (click)="dialog.close(false)">
        <section class="box" role="alertdialog" aria-modal="true"
                 aria-labelledby="confirm-title" aria-describedby="confirm-msg"
                 (click)="$event.stopPropagation()">
          <h2 id="confirm-title">{{ d.title }}</h2>
          <p id="confirm-msg">{{ d.message }}</p>
          <div class="row">
            <button #cancel class="cancel" type="button" (click)="dialog.close(false)">{{ d.cancelText ?? 'Cancel' }}</button>
            <button class="ok" [class.danger]="d.tone === 'danger'" type="button" (click)="dialog.close(true)">
              {{ d.confirmText ?? 'OK' }}
            </button>
          </div>
        </section>
      </div>
    }
  `,
  styleUrl: './confirm-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialogComponent {
  protected readonly dialog = inject(DialogService);
  private readonly cancel = viewChild<ElementRef<HTMLButtonElement>>('cancel');

  constructor() {
    // Safe default focus: the non-destructive option.
    effect(() => {
      if (this.dialog.current()) queueMicrotask(() => this.cancel()?.nativeElement.focus());
    });
  }
}
