const WHEEL_SPOKES = [0, 72, 144, 216, 288]

export function SupercarSvg({ className, color = '#facc15' }: { className?: string; color?: string }) {
  return (
    <span className={className} style={{ color: color || '#facc15' }} aria-hidden="true">
      <svg viewBox="0 0 112 40" width="112" height="40" focusable="false" aria-hidden="true">
        <path
          d="M4 28 7 20 24 18 41 10Q46 8 58 8Q69 8 78 14L86 18 102 21Q108 22 109 27L107 32H6Z"
          fill="currentColor"
          stroke="var(--car-shade)"
          strokeWidth="1.25"
        />
        <path d="M3 18 18 17 26 18 22 20 5 20Z" fill="var(--car-shade)" />
        <path d="M29 18 43 11Q47 10 59 10Q69 10 76 15L81 18Q62 20 29 18Z" fill="#1c222e" />
        <path d="M57 10Q67 10 73 14L78 17H68L61 13 57 13Z" fill="#45576a" />
        <path d="M46 12 39 17M53 11.5 46 17" fill="none" stroke="#c6deeb" strokeOpacity=".43" strokeWidth="1.1" />
        <path
          d="M7 22Q19 20 35 21Q59 24 85 19M92 21l12 2"
          fill="none"
          stroke="var(--car-highlight)"
          strokeWidth="1"
          strokeLinecap="round"
        />
        <path
          d="M4 27 20 25Q25 20 31 23L41 28 72 26Q78 20 85 22L94 26 109 28 107 33H7Z"
          fill="var(--car-shade)"
        />
        <path d="M57 23 49 26 64 26 70 23Z" fill="#1b1c23" />
        <path
          d="M43 31H71M97 30h11M4 30h12"
          fill="none"
          stroke="var(--car-highlight)"
          strokeOpacity=".65"
          strokeWidth=".75"
        />
        <path d="M5 22h8l-2 2H5Z" fill="#ff4560" stroke="#ff314f" strokeOpacity=".36" strokeWidth="1.6" />
        <path d="M98 22.5 106 24 107 25.5 100 25Z" fill="#fff8dd" stroke="#ffc970" strokeOpacity=".65" strokeWidth="1.4" />
        {[26, 86].map(x => (
          <g key={x} transform={`translate(${x} 29)`}>
            <circle r="8.5" fill="#0d0e13" stroke="#383940" strokeWidth="1" />
            <circle r="6.3" fill="#25262e" stroke="var(--car-rim)" strokeWidth=".6" />
            <g className="car-wheel" fill="var(--car-rim)">
              {WHEEL_SPOKES.map(angle => (
                <path key={angle} d="M-.8-1.4-2-5.7-.3-6.2 1.2-1.4Z" transform={`rotate(${angle})`} />
              ))}
              <circle r="1.55" />
            </g>
          </g>
        ))}
      </svg>
    </span>
  )
}
