// HOPOMO icon set. One language: 24px grid, 1.75 round stroke, soft lavender by default (currentColor).
// "active" fills or thickens the icon; "fresh" plays the short activation animation (see icons.css).
import type { ReactNode } from 'react'
import './icons.css'

export interface IconProps { size?: number; active?: boolean; fresh?: boolean; className?: string }
const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ')

function Svg({ size = 24, className, strokeWidth = 1.75, children }: { size?: number; className?: string; strokeWidth?: number; children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className}>{children}</svg>
  )
}

// Like / Profile icon: the supplied signature + pen artwork. On activation the signature is drawn, then the pen,
// with a glow that fades out (see icons.css). Active = purple; no permanent glow.
export function LikeIcon({ size = 24, active, fresh, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 -7 100 100" aria-hidden="true" focusable="false"
      className={cx('ico like', active && 'on', fresh && 'fresh', className)}>
      <path className="signature" pathLength={1} d="M10 65 C10 47 24 29 39 27 C48 26 49 35 43 43 C35 53 20 57 18 65 C17 73 26 74 37 68 C45 63 49 58 54 59 C59 61 63 64 70 60 L88 51" />
      <path className="nib" pathLength={1} d="M59 45 C56 42 59 37 63 33 L80 16 C85 11 91 16 87 21 L68 42 C65 45 62 47 59 45 Z" />
      <g className="glow">
        <path d="M10 65 C10 47 24 29 39 27 C48 26 49 35 43 43 C35 53 20 57 18 65 C17 73 26 74 37 68 C45 63 49 58 54 59 C59 61 63 64 70 60 L88 51" /><path d="M59 45 C56 42 59 37 63 33 L80 16 C85 11 91 16 87 21 L68 42 C65 45 62 47 59 45 Z" />
      </g>
    </svg>
  )
}

export function CommentIcon({ size, active, fresh, className }: IconProps) {
  return (
    <Svg size={size} className={cx('ico cmt', active && 'on', fresh && 'fresh', className)}>
      <path className="bubble" d="M12 3.5c-4.7 0-8.5 3.2-8.5 7.2 0 2.2 1 4.1 2.7 5.4L5.5 20.5l3.9-1.8c.8.2 1.7.3 2.6.3 4.7 0 8.5-3.2 8.5-7.2S16.7 3.5 12 3.5Z" />
      <g className="dots"><circle cx="8.5" cy="11.200" r="1.150" /><circle cx="12" cy="11.200" r="1.150" /><circle cx="15.500" cy="11.200" r="1.150" /></g>
    </Svg>
  )
}

export function RepostIcon({ size, active, fresh, className }: IconProps) {
  return (
    <Svg size={size} strokeWidth={active ? 2.3 : 1.75} className={cx('ico rep', active && 'on', fresh && 'fresh', className)}>
      <path d="M4.5 11.500V10A3.500 3.500 0 0 1 8 6.500h11" /><path d="m16 3.500 3 3-3 3" />
      <path d="M19.500 12.500V14a3.500 3.500 0 0 1-3.500 3.500H5" /><path d="m8 14.500-3 3 3 3" />
    </Svg>
  )
}

export function BookmarkIcon({ size, active, fresh, className }: IconProps) {
  return (
    <Svg size={size} className={cx('ico bkm', active && 'on', fresh && 'fresh', className)}>
      <path className="flag" d="M7 3.500h10a1 1 0 0 1 1 1v16l-6-4.200-6 4.200v-16a1 1 0 0 1 1-1Z" />
    </Svg>
  )
}

export function ShareIcon({ size, fresh, className }: IconProps) {
  return (
    <Svg size={size} className={cx('ico shr', fresh && 'fresh', className)}>
      <circle className="hub" cx="6" cy="12" r="2.500" /><circle cx="18" cy="5.500" r="2.500" /><circle cx="18" cy="18.500" r="2.500" />
      <path className="ln" pathLength={1} d="m8.200 10.800 7.600-4.100" /><path className="ln" pathLength={1} d="m8.200 13.200 7.600 4.100" />
    </Svg>
  )
}

export function SendIcon({ size, fresh, className }: IconProps) {
  return <Svg size={size} className={cx('ico snd', fresh && 'fresh', className)}><g className="plane"><path d="M21 3 3 9.500l7.500 4L14.500 21Z" /><path d="M10.500 13.500 21 3" /></g></Svg>
}

export function MoreIcon({ size, vertical, className }: IconProps & { vertical?: boolean }) {
  const dots = vertical ? [[12, 5], [12, 12], [12, 19]] : [[5, 12], [12, 12], [19, 12]]
  return <Svg size={size} className={className}>{dots.map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.600" fill="currentColor" stroke="none" />)}</Svg>
}

export function BellIcon({ size, fresh, className }: IconProps) {
  return <Svg size={size} className={cx('ico bell-ico', fresh && 'fresh', className)}><g className="bell"><path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15Z" /><path d="M10 21a2.200 2.200 0 0 0 4 0" /></g></Svg>
}

// "turns" is how many quarter turns the gear has made; it rotates only when the person interacts.
export function SettingsIcon({ size, turns = 0, className }: IconProps & { turns?: number }) {
  return <Svg size={size} className={cx('ico gear', className)}><g className="gear-body" style={{ transform: `rotate(${turns * 90}deg)` }}><path d="M18.79 10.31L21.19 10.55L21.19 13.45L18.79 13.69A7.0 7.0 0 0 1 18.00 15.61L18.00 15.61L19.52 17.47L17.47 19.52L15.61 18.00A7.0 7.0 0 0 1 13.69 18.79L13.69 18.79L13.45 21.19L10.55 21.19L10.31 18.79A7.0 7.0 0 0 1 8.39 18.00L8.39 18.00L6.53 19.52L4.48 17.47L6.00 15.61A7.0 7.0 0 0 1 5.21 13.69L5.21 13.69L2.81 13.45L2.81 10.55L5.21 10.31A7.0 7.0 0 0 1 6.00 8.39L6.00 8.39L4.48 6.53L6.53 4.48L8.39 6.00A7.0 7.0 0 0 1 10.31 5.21L10.31 5.21L10.55 2.81L13.45 2.81L13.69 5.21A7.0 7.0 0 0 1 15.61 6.00L15.61 6.00L17.47 4.48L19.52 6.53L18.00 8.39A7.0 7.0 0 0 1 18.79 10.31Z" /><circle cx="12" cy="12" r="2.800" /></g></Svg>
}

export function SearchIcon({ size, fresh, className }: IconProps) {
  return <Svg size={size} className={cx('ico srch', fresh && 'fresh', className)}><circle cx="10.500" cy="10.500" r="6.500" /><path className="handle" d="m15.500 15.500 5 5" /></Svg>
}

export function HomeIcon({ size, active, fresh, className }: IconProps) {
  return <Svg size={size} className={cx('ico home', active && 'on', fresh && 'fresh', className)}><path d="M4 11 12 4l8 7v8.500a1 1 0 0 1-1 1h-4.500v-6h-5v6H5a1 1 0 0 1-1-1Z" fill={active ? 'currentColor' : 'none'} /></Svg>
}

// Snips: play button in a ring.
export function SnipsIcon({ size, className }: IconProps) {
  return <Svg size={size} className={className}><circle cx="12" cy="12" r="9" /><path d="M10 8.600v6.800l5.800-3.400Z" /></Svg>
}

// Relay: a squared message with a forward arrow. Deliberately different from Comment (round, dots) and Repost (looping arrows).
export function RelayIcon({ size, className }: IconProps) {
  return (
    <Svg size={size} className={className}>
      <path d="M6 4.500h12A2.500 2.500 0 0 1 20.500 7v7.500A2.500 2.500 0 0 1 18 17h-3.500L11 20.500V17H6a2.500 2.500 0 0 1-2.500-2.500V7A2.500 2.500 0 0 1 6 4.500Z" />
      <path d="M8 10.750h7m-2.500-2.750 2.750 2.750L12.500 13.500" />
    </Svg>
  )
}

// Play and Pause share one icon: the bars and the triangle cross-fade (see icons.css).
export function PlayPauseIcon({ size, playing, className }: { size?: number; playing: boolean; className?: string }) {
  return (
    <Svg size={size} className={cx('ico pp', playing && 'playing', className)}>
      <path className="tri" d="M8 5.500v13L19 12Z" fill="currentColor" />
      <path className="bars" strokeWidth={3} d="M8.500 5.500v13M15.500 5.500v13" />
    </Svg>
  )
}

export function PlayIcon({ size, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M8 5.500v13L19 12Z" fill="currentColor" /></Svg>
}

export function PlusIcon({ size, className }: IconProps) {
  return <Svg size={size} strokeWidth={2.2} className={className}><path d="M12 5v14M5 12h14" /></Svg>
}

export function ComposeIcon({ size, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M11 4.500H6.500A2.500 2.500 0 0 0 4 7v10.500A2.500 2.500 0 0 0 6.500 20H17a2.500 2.500 0 0 0 2.500-2.500V13" /><path d="M17.500 3.500a1.800 1.800 0 0 1 2.500 2.500L12 14l-3.500 1 1-3.500Z" /></Svg>
}

export function GridIcon({ size, className }: IconProps) {
  return <Svg size={size} className={className}><rect x="4" y="4" width="6.500" height="6.500" rx="1.200" /><rect x="13.500" y="4" width="6.500" height="6.500" rx="1.200" /><rect x="4" y="13.500" width="6.500" height="6.500" rx="1.200" /><rect x="13.500" y="13.500" width="6.500" height="6.500" rx="1.200" /></Svg>
}

export function EyeIcon({ size, className }: IconProps) {
  return <Svg size={size} className={className}><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12Z" /><circle cx="12" cy="12" r="3" /></Svg>
}

export function GlobeIcon({ size, className }: IconProps) {
  return <Svg size={size} className={className}><circle cx="12" cy="12" r="8.500" /><path d="M3.500 12h17M12 3.500c3 3 3 14 0 17M12 3.500c-3 3-3 14 0 17" /></Svg>
}
