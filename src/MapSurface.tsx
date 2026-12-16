import { memo } from 'react'

// These vectors use the same 992 × 1586 coordinates as the artwork and route
// anchors. Render only at close range. The satellite layer is left unaltered.
const paths = [
  'M452 331 Q421 425 400 454 Q378 496 425 555 Q458 597 449 670 Q447 702 502 722 Q569 751 635 706 Q703 647 651 583 Q627 564 588 540 Q559 521 574 473 Q590 427 533 429',
  'M565 725 Q601 817 528 861',
  'M737 600 Q730 743 665 756',
  'M446 712 Q473 723 466 767 L447 831',
  'M322 1196 Q369 1240 437 1249 M434 1246 Q469 1295 552 1292',
]
const parasols = [
  [417, 868],
  [439, 873],
  [467, 897],
  [479, 919],
  [485, 943],
  [484, 965],
  [477, 988],
  [466, 1004],
  [313, 919],
  [293, 925],
  [272, 929],
  [252, 932],
  [224, 931],
  [233, 954],
  [259, 955],
  [282, 950],
]
export const MapSurface = memo(function MapSurface() {
  return (
    <svg viewBox="0 0 992 1586" className="surface-detail" aria-hidden="true">
      <defs>
        <pattern
          id="stone"
          width="6.6"
          height="4.4"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(13)"
        >
          <path
            fill="none"
            stroke="#351e153c"
            strokeWidth=".32"
            d="M0 0H7 M0 2.2H7 M.2 0V2.2 M3.3 2.2V4.4"
          />
          <path fill="none" stroke="#fff7df3d" strokeWidth=".25" d="M0 .35H7 M0 2.55H7" />
        </pattern>
        <pattern
          id="tiles"
          width="2.9"
          height="2.9"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-18)"
        >
          <path d="M0 3V0H3" fill="none" strokeWidth=".38" stroke="#bfffff66" />
          <path d="M.33 3V.33H3" fill="none" strokeWidth=".25" stroke="#012e4038" />
        </pattern>
        <pattern
          id="grass"
          width="37"
          height="48"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-21)"
        >
          <path d="M8 0V49" fill="none" stroke="#cdff5910" strokeWidth="16" />
          {Array.from({ length: 180 }, (_, i) => {
            const x = (i * 303.77) % 37,
              y = (i * i * 172.17) % 48
            return (
              <path
                key={i}
                d={'M' + x + ' ' + y + 'l.7 -.35'}
                stroke={i % 2 ? '#1d321956' : '#eeff7e51'}
                strokeWidth=".38"
              />
            )
          })}
        </pattern>
        <pattern id="collector" width="5.1" height="4.5" patternUnits="userSpaceOnUse">
          <path d="M0 4.5V0H5.1" fill="none" stroke="#e0f5ff72" strokeWidth=".45" />
        </pattern>
      </defs>
      <path
        d="M474 423 Q503 416 554 452 Q529 526 581 550 Q663 582 642 643 Q640 669 595 695 Q530 718 483 686 Q485 609 452 549 Q409 453 474 423Z"
        fill="url(#grass)"
      />
      {paths.map((p) => (
        <path key={p} d={p} stroke="url(#stone)" strokeWidth="9" fill="none" />
      ))}
      <path
        d="M328 949Q362 956 385 987 L406 1011 C460 1022 489 894 397 897 Q367 897 328 922Z"
        fill="url(#tiles)"
      />
      {parasols.map(([x, y]) => (
        <g
          key={x + ',' + y}
          transform={'translate(' + x + ' ' + y + ') scale(1 .70) rotate(' + (x % 27) + ')'}
        >
          <path
            d="M-8 0H8 M0-8V8 M-5.65-5.65L5.65 5.65 M5.65-5.65L-5.65 5.65"
            stroke="#583c282c"
            strokeWidth=".38"
          />
          <circle r=".86" fill="#f8e6c3" stroke="#37251560" strokeWidth=".4" />
        </g>
      ))}
      <g transform="rotate(-9 590 323)">
        <ellipse
          cx="590"
          cy="323"
          rx="30"
          ry="18"
          stroke="#fef1bd73"
          strokeWidth=".75"
          fill="none"
        />
        {Array.from({ length: 12 }, (_, i) => (
          <path
            key={i}
            d={
              'M590 323L' +
              (590 + 29.5 * Math.cos((i * Math.PI) / 6)) +
              ' ' +
              (323 + 17.5 * Math.sin((i * Math.PI) / 6))
            }
            stroke="#baecff50"
            strokeWidth=".46"
          />
        ))}
      </g>
      {[
        [599, 791, 38, 14],
        [594, 823, 42, 14],
        [577, 924, 39, 42],
        [568, 976, 42, 15],
        [560, 1026, 41, 33],
        [543, 1134, 42, 34],
      ].map(([x, y, w, h]) => (
        <g key={x} transform={'translate(' + x + ' ' + y + ') rotate(7)'}>
          <rect x={-w / 2} y={-h / 2} width={w} height={h} fill="url(#collector)" />
        </g>
      ))}
    </svg>
  )
})
