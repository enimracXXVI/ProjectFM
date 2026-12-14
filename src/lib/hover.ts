/** Whether the device has a mouse-like pointer that can hover (not a phone or tablet). */
export const canHover = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover)').matches

/** How to use a list of roles, for a pop-up's header. */
export const roleRowsHint = () =>
  canHover() ? 'hover for details, click to pick' : 'tap for details, tap again to pick'
