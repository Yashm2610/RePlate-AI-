import { useEffect, useRef } from 'react';
import { animate, motion, useInView, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { formatNumber } from '../utils';

/**
 * Animated count for a real headline number.
 *
 * Structure adapted from 21st.dev "Number Ticker" (https://21st.dev/@danielpetho/components/basic-number-ticker):
 * a motion value tweened towards the target and rendered without React re-renders.
 * Differences: it starts once scrolled into view, tweens from the last shown value
 * (so live updates glide instead of restarting at 0), honours reduced motion, and
 * exposes only the final value to assistive technology.
 */
export function NumberTicker({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  duration = 1.1,
  className
}: {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  // Vertical margin only: a horizontal inset would hide a narrow number sitting near the screen edge.
  const inView = useInView(ref, { once: true, margin: '-40px 0px' });
  const reduceMotion = useReducedMotion();
  const count = useMotionValue(reduceMotion ? value : 0);
  const text = useTransform(count, (v) => `${prefix}${formatNumber(v, decimals)}${suffix}`);
  const finalText = `${prefix}${formatNumber(value, decimals)}${suffix}`;

  useEffect(() => {
    if (reduceMotion) {
      count.set(value);
      return;
    }
    if (!inView) return;
    const controls = animate(count, value, { duration, ease: [0.22, 1, 0.36, 1] });
    return () => controls.stop();
  }, [value, inView, reduceMotion, duration, count]);

  return (
    <span ref={ref} className={className}>
      <motion.span aria-hidden data-testid="ticker-visual">{text}</motion.span>
      <span className="sr-only">{finalText}</span>
    </span>
  );
}
