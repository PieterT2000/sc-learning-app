import { useRef } from 'react';

/**
 * For something that appears the moment a tile or line is tapped (the card of
 * picked questions, Start). On a touchscreen the click that ends the tap goes
 * to whatever is under the finger by then, which can be the thing that just
 * appeared. This ignores a click unless the press also started inside it.
 * A click from the keyboard (detail 0) always counts.
 */
export function useTapGuard() {
  const pressed = useRef(false);
  return {
    onPointerDown: () => {
      pressed.current = true;
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (!pressed.current && e.detail !== 0) {
        e.stopPropagation();
        e.preventDefault();
      }
      pressed.current = false;
    },
  };
}
