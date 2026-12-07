import { Injectable, signal } from '@angular/core';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  tone?: 'default' | 'danger';
}

interface PendingDialog extends ConfirmOptions {
  resolve: (ok: boolean) => void;
}

/** In-game replacement for window.confirm / alert. */
@Injectable({ providedIn: 'root' })
export class DialogService {
  readonly current = signal<PendingDialog | null>(null);

  confirm(options: ConfirmOptions): Promise<boolean> {
    this.current()?.resolve(false);
    return new Promise((resolve) => this.current.set({ ...options, resolve }));
  }

  close(result: boolean): void {
    const dialog = this.current();
    this.current.set(null);
    dialog?.resolve(result);
  }
}
