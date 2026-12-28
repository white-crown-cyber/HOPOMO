// Hopomo's loading animation: one purple shape that twists from each design into the next.
import { useEffect, useId, useState, type CSSProperties } from 'react'
import './loader.css'

const SHAPES = [
  { id: 'spinner', label: 'Spinner', duration: 920 },
  { id: 'dots', label: 'Dots', duration: 920 },
  { id: 'diamond', label: 'Diamond', duration: 940 },
  { id: 'bars', label: 'Bars', duration: 900 },
  { id: 'square', label: 'Square', duration: 940 },
  { id: 'orbit', label: 'Orbit', duration: 960 },
  { id: 'hexagon', label: 'Hexagon', duration: 940 },
  { id: 'triangle', label: 'Triangle', duration: 940 },
  { id: 'pill', label: 'Pill', duration: 900 },
  { id: 'star', label: 'Star', duration: 920 },
  { id: 'spiral', label: 'Spiral', duration: 960 },
  { id: 'three-dots', label: 'Three Dots', duration: 880 },
] as const

type ShapeId = (typeof SHAPES)[number]['id']

const SPEED = 1.1
const TRANSITION_MS = 360

const HopomoDefs = ({ uid }: { uid: string }) => (
  <defs>
    <linearGradient id={`hp-grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style={{ stopColor: 'var(--hp-highlight)' }} />
      <stop offset="38%" style={{ stopColor: 'var(--hp-bright)' }} />
      <stop offset="72%" style={{ stopColor: 'var(--hp-primary)' }} />
      <stop offset="100%" style={{ stopColor: 'var(--hp-deep)' }} />
    </linearGradient>
    <linearGradient id={`hp-grad-vert-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" style={{ stopColor: 'var(--hp-highlight)' }} />
      <stop offset="50%" style={{ stopColor: 'var(--hp-primary)' }} />
      <stop offset="100%" style={{ stopColor: 'var(--hp-deep)' }} />
    </linearGradient>
    <radialGradient id={`hp-radial-${uid}`} cx="35%" cy="30%" r="75%">
      <stop offset="0%" style={{ stopColor: 'var(--hp-highlight)' }} />
      <stop offset="48%" style={{ stopColor: 'var(--hp-primary)' }} />
      <stop offset="100%" style={{ stopColor: 'var(--hp-deep)' }} />
    </radialGradient>
  </defs>
);

function renderShape(shapeId: ShapeId, speed: number, reducedMotion: boolean, uid: string) {
  const s = (baseMs: number) => `${Math.max(120, baseMs / speed)}ms`;
  const grad = `url(#hp-grad-${uid})`;
  const gradVert = `url(#hp-grad-vert-${uid})`;
  const radial = `url(#hp-radial-${uid})`;

  switch (shapeId) {
    case 'spinner':
      return (
        <svg viewBox="0 0 80 80" className="hp-svg" aria-hidden="true">
          <HopomoDefs uid={uid} />
          <circle
            cx="40"
            cy="40"
            r="28"
            fill="none"
            stroke="var(--hp-deep)"
            strokeOpacity="0.34"
            strokeWidth="7.5"
          />
          <g
            style={{
              transformOrigin: '40px 40px',
              animation: reducedMotion
                ? 'none'
                : `hopomo-spin-slow ${s(1100)} linear infinite`,
            }}
          >
            <circle
              cx="40"
              cy="40"
              r="28"
              fill="none"
              stroke={grad}
              strokeWidth="7.5"
              strokeLinecap="round"
              style={{
                animation: reducedMotion
                  ? 'none'
                  : `hopomo-spinner-dash ${s(1100)} ease-in-out infinite`,
              }}
            />
          </g>
        </svg>
      );

    case 'dots': {
      const count = 8;
      const radius = 25;
      return (
        <svg viewBox="0 0 80 80" className="hp-svg" aria-hidden="true">
          <HopomoDefs uid={uid} />
          {Array.from({ length: count }).map((_, i) => {
            const angle = (i * 360) / count - 90;
            const rad = (angle * Math.PI) / 180;
            const cx = 40 + radius * Math.cos(rad);
            const cy = 40 + radius * Math.sin(rad);
            const delay = (i * 110) / speed;
            return (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r="5.2"
                fill={radial}
                style={{
                  transformOrigin: `${cx}px ${cy}px`,
                  animation: reducedMotion
                    ? 'none'
                    : `hopomo-dot-pulse ${s(880)} ease-in-out ${delay}ms infinite`,
                  opacity: reducedMotion ? (i === 0 ? 1 : 0.35 + i * 0.05) : undefined,
                }}
              />
            );
          })}
        </svg>
      );
    }

    case 'diamond': {
      const items = [
        { x: 40, y: 21, d: 0 },
        { x: 59, y: 40, d: 160 },
        { x: 40, y: 59, d: 320 },
        { x: 21, y: 40, d: 480 },
      ];
      return (
        <svg viewBox="0 0 80 80" className="hp-svg" aria-hidden="true">
          <HopomoDefs uid={uid} />
          {items.map((it, i) => (
            <g
              key={i}
              style={{
                transformOrigin: `${it.x}px ${it.y}px`,
                animation: reducedMotion
                  ? 'none'
                  : `hopomo-diamond-wave ${s(900)} ease-in-out ${it.d / speed}ms infinite`,
              }}
            >
              <rect
                x={it.x - 8.8}
                y={it.y - 8.8}
                width="17.6"
                height="17.6"
                rx="4.2"
                fill={grad}
                transform={`rotate(45 ${it.x} ${it.y})`}
              />
            </g>
          ))}
        </svg>
      );
    }

    case 'bars': {
      const bars = [
        { x: 18, h: 32, y: 24, d: 0 },
        { x: 34, h: 48, y: 16, d: 160 },
        { x: 50, h: 32, y: 24, d: 320 },
      ];
      return (
        <svg viewBox="0 0 80 80" className="hp-svg" aria-hidden="true">
          <HopomoDefs uid={uid} />
          {bars.map((b, i) => (
            <rect
              key={i}
              x={b.x}
              y={b.y}
              width="12"
              height={b.h}
              rx="6"
              fill={gradVert}
              style={{
                transformOrigin: `${b.x + 6}px 40px`,
                animation: reducedMotion
                  ? 'none'
                  : `hopomo-bar-eq ${s(760)} ease-in-out ${b.d / speed}ms infinite`,
              }}
            />
          ))}
        </svg>
      );
    }

    case 'square':
      return (
        <svg viewBox="0 0 80 80" className="hp-svg" aria-hidden="true">
          <HopomoDefs uid={uid} />
          <g
            style={{
              transformOrigin: '40px 40px',
              animation: reducedMotion
                ? 'none'
                : `hopomo-spin-slow ${s(3600)} linear infinite`,
            }}
          >
            <rect
              x="21"
              y="21"
              width="38"
              height="38"
              rx="9"
              fill="none"
              stroke="var(--hp-deep)"
              strokeOpacity="0.38"
              strokeWidth="8"
              transform="rotate(45 40 40)"
            />
            <rect
              x="21"
              y="21"
              width="38"
              height="38"
              rx="9"
              fill="none"
              stroke={grad}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray="62 138"
              transform="rotate(45 40 40)"
              style={{
                animation: reducedMotion
                  ? 'none'
                  : `hopomo-stroke-travel-square ${s(940)} linear infinite`,
              }}
            />
          </g>
        </svg>
      );

    case 'orbit':
      return (
        <svg viewBox="0 0 80 80" className="hp-svg" aria-hidden="true">
          <HopomoDefs uid={uid} />
          <circle
            cx="40"
            cy="40"
            r="30"
            fill="none"
            stroke="var(--hp-deep)"
            strokeOpacity="0.25"
            strokeWidth="3.2"
          />
          <g
            style={{
              transformOrigin: '40px 40px',
              animation: reducedMotion
                ? 'none'
                : `hopomo-spin-slow ${s(1100)} linear infinite`,
            }}
          >
            <path
              d="M 12 40 A 28 28 0 0 1 40 12"
              fill="none"
              stroke={grad}
              strokeWidth="4.2"
              strokeLinecap="round"
            />
            <path
              d="M 68 40 A 28 28 0 0 1 51 65.5"
              fill="none"
              stroke="var(--hp-primary)"
              strokeOpacity="0.55"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </g>
          <g
            style={{
              transformOrigin: '40px 40px',
              animation: reducedMotion
                ? 'none'
                : `hopomo-spin-reverse ${s(820)} linear infinite`,
            }}
          >
            <path
              d="M 40 21 A 19 19 0 0 1 59 40"
              fill="none"
              stroke="var(--hp-highlight)"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
            <path
              d="M 40 59 A 19 19 0 0 1 22 46"
              fill="none"
              stroke="var(--hp-primary)"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
          </g>
        </svg>
      );

    case 'hexagon': {
      const hexPath = 'M 40 12 L 64 26 L 64 54 L 40 68 L 16 54 L 16 26 Z';
      return (
        <svg viewBox="0 0 80 80" className="hp-svg" aria-hidden="true">
          <HopomoDefs uid={uid} />
          <g
            style={{
              transformOrigin: '40px 40px',
              animation: reducedMotion
                ? 'none'
                : `hopomo-breathe ${s(1100)} ease-in-out infinite`,
            }}
          >
            <path
              d={hexPath}
              fill="none"
              stroke="var(--hp-deep)"
              strokeOpacity="0.38"
              strokeWidth="6.5"
              strokeLinejoin="round"
            />
            <path
              d={hexPath}
              fill="none"
              stroke={grad}
              strokeWidth="6.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="64 152"
              style={{
                animation: reducedMotion
                  ? 'none'
                  : `hopomo-stroke-travel-hex ${s(940)} linear infinite`,
              }}
            />
          </g>
        </svg>
      );
    }

    case 'triangle': {
      const triPath = 'M 40 15 L 65 59 L 15 59 Z';
      return (
        <svg viewBox="0 0 80 80" className="hp-svg" aria-hidden="true">
          <HopomoDefs uid={uid} />
          <g
            style={{
              transformOrigin: '40px 44px',
              animation: reducedMotion
                ? 'none'
                : `hopomo-breathe ${s(1050)} ease-in-out infinite`,
            }}
          >
            <path
              d={triPath}
              fill="none"
              stroke="var(--hp-deep)"
              strokeOpacity="0.38"
              strokeWidth="8.5"
              strokeLinejoin="round"
            />
            <path
              d={triPath}
              fill="none"
              stroke={grad}
              strokeWidth="8.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="62 133"
              style={{
                animation: reducedMotion
                  ? 'none'
                  : `hopomo-stroke-travel-tri ${s(940)} linear infinite`,
              }}
            />
          </g>
        </svg>
      );
    }

    case 'pill':
      return (
        <svg viewBox="0 0 80 80" className="hp-svg" aria-hidden="true">
          <HopomoDefs uid={uid} />
          <rect
            x="10"
            y="28"
            width="60"
            height="24"
            rx="12"
            fill="none"
            stroke="var(--hp-deep)"
            strokeOpacity="0.45"
            strokeWidth="5.5"
          />
          <rect
            x="15.5"
            y="33.5"
            width="25"
            height="13"
            rx="6.5"
            fill={grad}
            style={{
              transformOrigin: '28px 40px',
              animation: reducedMotion
                ? 'none'
                : `hopomo-pill-slide ${s(900)} ease-in-out infinite`,
            }}
          />
        </svg>
      );

    case 'star': {
      const starPath =
        'M 40 6 C 42 29, 51 38, 74 40 C 51 42, 42 51, 40 74 C 38 51, 29 42, 6 40 C 29 38, 38 29, 40 6 Z';
      return (
        <svg viewBox="0 0 80 80" className="hp-svg" aria-hidden="true">
          <HopomoDefs uid={uid} />
          <path
            d={starPath}
            fill={radial}
            style={{
              transformOrigin: '40px 40px',
              animation: reducedMotion
                ? 'none'
                : `hopomo-star-twinkle ${s(900)} ease-in-out infinite`,
            }}
          />
        </svg>
      );
    }

    case 'spiral':
      return (
        <svg viewBox="0 0 80 80" className="hp-svg" aria-hidden="true">
          <HopomoDefs uid={uid} />
          <g
            style={{
              transformOrigin: '40px 40px',
              animation: reducedMotion
                ? 'none'
                : `hopomo-spin-slow ${s(1100)} linear infinite`,
            }}
          >
            {[0, 60, 120, 180, 240, 300].map((deg, i) => (
              <path
                key={deg}
                d="M 40 16 C 52 16, 62 24, 62 35 C 57 25, 48 21, 38 22 C 33 22, 30 18, 40 16 Z"
                fill={i % 2 === 0 ? grad : 'var(--hp-deep)'}
                fillOpacity={i % 2 === 0 ? 0.95 : 0.65}
                transform={`rotate(${deg} 40 40)`}
              />
            ))}
          </g>
        </svg>
      );

    case 'three-dots': {
      const dots = [
        { cx: 20, d: 0 },
        { cx: 40, d: 150 },
        { cx: 60, d: 300 },
      ];
      return (
        <svg viewBox="0 0 80 80" className="hp-svg" aria-hidden="true">
          <HopomoDefs uid={uid} />
          {dots.map((dot, i) => (
            <circle
              key={i}
              cx={dot.cx}
              cy="40"
              r="7.8"
              fill={radial}
              style={{
                transformOrigin: `${dot.cx}px 40px`,
                animation: reducedMotion
                  ? 'none'
                  : `hopomo-three-dots ${s(820)} ease-in-out ${dot.d / speed}ms infinite`,
              }}
            />
          ))}
        </svg>
      );
    }

    default:
      return null;
  }
}

export default function Loader({ size = 64 }: { size?: number }) {
  const uid = useId().replace(/:/g, '')
  const [{ active, exiting }, setStep] = useState<{ active: number; exiting?: number }>({ active: 0 })
  const [reduced] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)

  useEffect(() => {
    const timer = setTimeout(
      () => setStep({ active: (active + 1) % SHAPES.length, exiting: active }),
      SHAPES[active].duration / SPEED,
    )
    return () => clearTimeout(timer)
  }, [active])

  useEffect(() => {
    if (exiting === undefined) return
    const timer = setTimeout(() => setStep((s) => ({ active: s.active })), TRANSITION_MS + 30)
    return () => clearTimeout(timer)
  }, [exiting])

  const style = { width: size, height: size, '--hopomo-transition': `${TRANSITION_MS}ms` } as CSSProperties

  return (
    <div className={`hp-loader${reduced ? ' hopomo-reduced' : ''}`} style={style} role="status" aria-label="Loading">
      {exiting !== undefined && !reduced && (
        <div key={`core-${active}`} className="hopomo-morph-core" aria-hidden="true">
          <div className="hopomo-core-ring" />
          <div className="hopomo-core-dot" />
        </div>
      )}
      {exiting !== undefined && (
        <div key={`exit-${exiting}`} className="hopomo-layer hopomo-layer-exit">
          {renderShape(SHAPES[exiting].id, SPEED, reduced, `${uid}-e`)}
        </div>
      )}
      <div key={`active-${active}`} className={`hopomo-layer ${exiting !== undefined ? 'hopomo-layer-enter' : 'hopomo-layer-idle'}`}>
        {renderShape(SHAPES[active].id, SPEED, reduced, `${uid}-a`)}
      </div>
    </div>
  )
}

/** The loader centred in a page or list, with an optional line under it. */
export function Loading({ children, size = 56 }: { children?: string; size?: number }) {
  return (
    <div className="hp-loading">
      <Loader size={size} />
      {children && <span>{children}</span>}
    </div>
  )
}
