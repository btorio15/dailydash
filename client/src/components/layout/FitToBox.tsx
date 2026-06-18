/**
 * FitToBox — scales its children down uniformly so they always fit the available
 * box, with NO clipping. If the natural content is taller than the box, it shrinks
 * (even to an unreadable size — that's intentional: the panel must never cut off
 * content). If the content already fits, scale stays at 1.
 *
 * Used by the panels that must never scroll or clip (Weather, Agents). The child
 * must size to its NATURAL height (do not give it height:100%), otherwise there is
 * nothing to measure against the box.
 *
 * Mechanism: the inner wrapper lays out at full width; we measure its unscaled
 * offset size (transforms don't affect offset*), compute scale = min(1, boxH/contentH)
 * and apply transform: scale() from the top-left.
 */
import { useRef, useState, useLayoutEffect } from 'react'

export function FitToBox({ children }: { children: React.ReactNode }) {
  const outerRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)

  useLayoutEffect(() => {
    const outer = outerRef.current
    const inner = innerRef.current
    if (!outer || !inner) return

    let raf = 0
    const measure = () => {
      const contentH = inner.offsetHeight
      const contentW = inner.offsetWidth
      const boxH = outer.clientHeight
      const boxW = outer.clientWidth
      if (!contentH || !boxH || !contentW || !boxW) return
      const next = Math.min(1, boxH / contentH, boxW / contentW)
      // Avoid feedback churn from sub-pixel deltas.
      setScale((prev: number) => (Math.abs(prev - next) > 0.004 ? next : prev))
    }
    const schedule = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(measure)
    }

    // ResizeObserver is absent in some test/SSR environments (e.g. jsdom). Without
    // it we simply leave scale at 1 (content renders naturally) — no crash.
    if (typeof ResizeObserver === 'undefined') {
      schedule()
      return () => cancelAnimationFrame(raf)
    }

    const ro = new ResizeObserver(schedule)
    ro.observe(outer)
    ro.observe(inner)
    schedule()
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [])

  return (
    <div ref={outerRef} style={{ height: '100%', width: '100%', overflow: 'hidden' }}>
      <div
        ref={innerRef}
        style={{
          width: '100%',
          // minHeight 100% + flex column lets a child with `flex: 1 0 auto` grow to
          // fill the box when content fits (so panels fill their space), while still
          // overflowing — and thus triggering scale-down — when content is too tall.
          minHeight: '100%',
          display: 'flex',
          flexDirection: 'column',
          transformOrigin: 'top left',
          transform: scale < 1 ? `scale(${scale})` : undefined,
        }}
      >
        {children}
      </div>
    </div>
  )
}
