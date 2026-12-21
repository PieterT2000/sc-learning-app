/** True with a mouse or trackpad, false on a touchscreen. The same test as Tailwind's `mouse:` (tailwind.config.ts). */
export const hasMouse = () => matchMedia('(hover: hover) and (pointer: fine)').matches;
