import { AfterViewInit, Directive, ElementRef, OnDestroy, inject } from '@angular/core';

/** Moves focus into a dialog when it opens and returns it to the opener when it closes. */
@Directive({
  selector: '[appSheetFocus]',
  host: { tabindex: '-1', style: 'outline: none' },
})
export class SheetFocusDirective implements AfterViewInit, OnDestroy {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly previous = document.activeElement as HTMLElement | null;

  ngAfterViewInit(): void {
    this.el.nativeElement.focus({ preventScroll: true });
  }

  ngOnDestroy(): void {
    const p = this.previous;
    if (p && p !== document.body && document.contains(p)) p.focus({ preventScroll: true });
  }
}
