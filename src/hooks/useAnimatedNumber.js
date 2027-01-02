import { useEffect, useRef, useState } from "react";

/**
 * Smoothly animates a numeric value on change using requestAnimationFrame
 * with cubic ease-out, respecting `prefers-reduced-motion`.
 */
export function useAnimatedNumber(target, durationMs = 520) {
  const numericTarget = Number.isFinite(Number(target)) ? Number(target) : 0;
  const [displayValue, setDisplayValue] = useState(numericTarget);
  const previousRef = useRef(numericTarget);

  useEffect(() => {
    const start = previousRef.current;
    const end = numericTarget;
    previousRef.current = end;

    if (start === end) {
      setDisplayValue(end);
      return undefined;
    }

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    if (prefersReduced) {
      setDisplayValue(end);
      return undefined;
    }

    let frameId = 0;
    const startedAt = performance.now();

    function tick(now) {
      const elapsed = now - startedAt;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(start + (end - start) * eased);

      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        setDisplayValue(end);
      }
    }

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [numericTarget, durationMs]);

  return displayValue;
}
