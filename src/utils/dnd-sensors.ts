import { PointerSensor } from '@dnd-kit/core';
import type { PointerEvent as ReactPointerEvent } from 'react';

/**
 * Verifica se o clique/toque ocorreu em um elemento interativo que não deve iniciar drag
 * (inputs, botões comuns, links ou áreas marcadas com data-no-dnd="true").
 * A alça de arraste explícita (data-dnd-handle="true") sempre permite iniciar o drag.
 */
function shouldHandleDragEvent(element: HTMLElement | null): boolean {
  let current = element;
  while (current) {
    if (current.dataset?.dndHandle === 'true') {
      return true;
    }
    if (current.dataset?.noDnd === 'true') {
      return false;
    }
    const tag = current.tagName.toLowerCase();
    if (
      tag === 'button' ||
      tag === 'input' ||
      tag === 'textarea' ||
      tag === 'select' ||
      tag === 'a' ||
      current.isContentEditable
    ) {
      return false;
    }
    current = current.parentElement;
  }
  return true;
}

/**
 * Sensor de ponteiro inteligente para cartões Kanban:
 * permite arrastar o cartão clicando na alça ou em qualquer área livre do card,
 * preservando 100% dos cliques em botões, inputs e comentários.
 */
export class SmartPointerSensor extends PointerSensor {
  static activators = [
    {
      eventName: 'onPointerDown' as const,
      handler: ({ nativeEvent: event }: ReactPointerEvent) => {
        if (!event.isPrimary || event.button !== 0) {
          return false;
        }
        return shouldHandleDragEvent(event.target as HTMLElement | null);
      },
    },
  ];
}
