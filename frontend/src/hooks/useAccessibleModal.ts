import { useEffect, useRef, type RefObject } from 'react';

export interface UseAccessibleModalOptions<T extends HTMLElement = HTMLElement> {
  isOpen: boolean;
  onClose: () => void;
  disabled?: boolean;
  containerRef: RefObject<T | null>;
  initialFocusRef?: RefObject<HTMLElement | null>;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  '[contenteditable="true"]',
].join(', ');

// Pila de modales abiertos para asegurar que Escape y el focus trap solo afecten al modal superior.
const activeModalStack: symbol[] = [];

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return candidates.filter((el) => {
    if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') {
      return false;
    }
    if (el.closest('[hidden], [aria-hidden="true"]')) {
      return false;
    }
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') {
        return false;
      }
    }
    return true;
  });
}

function isElementFocusable(el: HTMLElement | null | undefined): el is HTMLElement {
  if (!el || !el.isConnected) return false;
  if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') return false;
  return true;
}

/**
 * Gestiona foco inicial, focus trap (Tab/Shift+Tab), cierre con Escape y
 * restauración de foco al disparador para modales y drawers accesibles (WCAG 2.1/2.2).
 */
export function useAccessibleModal<T extends HTMLElement = HTMLElement>({
  isOpen,
  onClose,
  disabled = false,
  containerRef,
  initialFocusRef,
}: UseAccessibleModalOptions<T>): void {
  const onCloseRef = useRef(onClose);
  const disabledRef = useRef(disabled);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') {
      return;
    }

    const container = containerRef.current;
    if (!container) {
      return;
    }

    const modalId = Symbol('accessible-modal');
    activeModalStack.push(modalId);

    const previousActiveElement =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    // Mover foco inicial al elemento preferido, primer control tabulable o al propio contenedor.
    const preferredInitial = initialFocusRef?.current;
    if (isElementFocusable(preferredInitial) && container.contains(preferredInitial)) {
      preferredInitial.focus();
    } else {
      const focusables = getFocusableElements(container);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        if (!container.hasAttribute('tabindex')) {
          container.setAttribute('tabindex', '-1');
        }
        container.focus();
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (activeModalStack[activeModalStack.length - 1] !== modalId) {
        return;
      }

      if (event.key === 'Escape') {
        if (!disabledRef.current) {
          event.preventDefault();
          onCloseRef.current();
        }
        return;
      }

      if (event.key === 'Tab') {
        const focusables = getFocusableElements(container);
        if (focusables.length === 0) {
          event.preventDefault();
          if (!container.hasAttribute('tabindex')) {
            container.setAttribute('tabindex', '-1');
          }
          container.focus();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (event.shiftKey) {
          if (active === first || active === container || !container.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last || !container.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      const stackIdx = activeModalStack.lastIndexOf(modalId);
      if (stackIdx !== -1) {
        activeModalStack.splice(stackIdx, 1);
      }

      if (previousActiveElement && previousActiveElement.isConnected) {
        previousActiveElement.focus();
      }
    };
  }, [isOpen, containerRef, initialFocusRef]);
}
