import { useId } from 'react'
import { cx } from './cx'
import styles from './Poster.module.css'

/** Условные постеры из макета: rings — лайм, triangle — сиреневый, circles — персиковый. */
export type PosterArt = 'rings' | 'triangle' | 'circles'

type Props = {
  art: PosterArt
  /** Картинка вместо условного рисунка. */
  src?: string
  /** thumb 64, thumb-sm 56, featured — карточка 200, hero — шапка события 280. */
  size?: 'thumb' | 'thumb-sm' | 'featured' | 'hero'
  /** false — большой постер без орнамента (он только на афише). */
  ornament?: boolean
}

const ink = 'var(--poster-ink)'
const lime = 'var(--poster-lime)'

// Орнамент «кошкар-мүйіз»: только на большом постере афиши.
const HORN =
  'M20 12C20 4 8 3 6 10C5 15 11 18 14 14C16 11 13 8 10.5 10M20 12C20 4 32 3 34 10C35 15 29 18 26 14C24 11 27 8 29.5 10M20 8L24 12L20 16L16 12Z'

function Rings({ cx, cy, radii }: { cx: number; cy: number; radii: [number, number, number] }) {
  return (
    <>
      <circle cx={cx} cy={cy} r={radii[0]} fill={ink} />
      <circle cx={cx} cy={cy} r={radii[1]} fill={lime} />
      <circle cx={cx} cy={cy} r={radii[2]} fill={ink} />
    </>
  )
}

const background = { rings: lime, triangle: 'var(--poster-lilac)', circles: 'var(--poster-peach)' }

/** Фигуры в квадрате 64×64. */
function Shapes({ art }: { art: PosterArt }) {
  if (art === 'rings') return <Rings cx={42} cy={32} radii={[26, 15, 5]} />
  if (art === 'triangle') return <path d="M8 54L32 10l24 44z" fill={ink} />
  return (
    <>
      <circle cx="22" cy="32" r="16" fill={ink} />
      <circle cx="42" cy="32" r="16" fill="none" stroke={ink} strokeWidth="4" />
    </>
  )
}

function Artwork({ art, size }: { art: PosterArt; size: NonNullable<Props['size']> }) {
  if (art === 'rings' && size === 'hero') {
    return (
      <svg viewBox="0 0 390 280" preserveAspectRatio="xMidYMid slice">
        <rect width="390" height="280" fill={lime} />
        <Rings cx={270} cy={150} radii={[150, 92, 32]} />
        <path d="M24 214h110v5H24zM24 228h72v5H24zM24 242h36v5H24z" fill={ink} />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 64 64" preserveAspectRatio="xMidYMid meet">
      {/* Фон с запасом, чтобы закрывал и широкие размеры. */}
      <rect x="-200" y="-200" width="464" height="464" fill={background[art]} />
      <Shapes art={art} />
    </svg>
  )
}

/** Большой постер афиши: рисунок события и полоса орнамента поверх, одна для любого события. */
function Featured({ art, src, ornament }: Pick<Props, 'art' | 'src' | 'ornament'>) {
  const patternId = useId()
  return (
    <svg viewBox="0 0 350 200" preserveAspectRatio="xMidYMid slice">
      {ornament && (
        <defs>
          <pattern id={patternId} width="40" height="24" patternUnits="userSpaceOnUse">
            <path d={HORN} fill="none" stroke={ink} strokeWidth="1.4" strokeLinecap="round" />
          </pattern>
        </defs>
      )}
      <rect width="350" height="200" fill={background[art]} />
      {src ? (
        <image href={src} width="350" height="200" preserveAspectRatio="xMidYMid slice" />
      ) : art === 'rings' ? (
        <Rings cx={236} cy={104} radii={[118, 70, 24]} />
      ) : (
        <svg viewBox="0 0 64 64" width="350" height="200">
          <Shapes art={art} />
        </svg>
      )}
      {ornament && <rect y="176" width="350" height="24" fill={`url(#${patternId})`} />}
    </svg>
  )
}

/** Декоративный: название события всегда есть рядом текстом. */
export function Poster({ art, src, size = 'thumb', ornament = true }: Props) {
  return (
    <div className={cx(styles.poster, styles[size])} aria-hidden="true">
      {size === 'featured' ? (
        <Featured art={art} src={src} ornament={ornament} />
      ) : src ? (
        <img src={src} alt="" />
      ) : (
        <Artwork art={art} size={size} />
      )}
    </div>
  )
}
