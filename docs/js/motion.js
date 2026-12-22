export const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const scrollBehavior = () => (prefersReducedMotion() ? 'auto' : 'smooth');

/** Runs a browser animation, or nothing at all for visitors who asked their device for less motion. */
export function animate(node, keyframes, options) {
  if (prefersReducedMotion()) return null;
  return node.animate(keyframes, options);
}

export const beat = (heart) =>
  animate(
    heart.querySelector('.heart-front'),
    [{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }],
    { duration: 800, easing: 'ease-in-out' },
  );

export function popIn(heart, delay) {
  const appear = [{ transform: 'scale(0)' }, { transform: 'scale(1.25)', offset: 0.7 }, { transform: 'scale(1)' }];
  heart.querySelectorAll('.heart-front, text').forEach((shape) =>
    animate(shape, appear, { duration: 450, delay, easing: 'ease-out', fill: 'backwards' }),
  );
}

export const slideIn = (node, delay) =>
  animate(
    node,
    [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }],
    { duration: 400, delay, easing: 'ease-out', fill: 'backwards' },
  );
