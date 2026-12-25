import type { Lang } from '@/domain'

const actions = {
  read: ['#18191b', 'M-4-11h-5v22h18V-5l-6-6h-7M3-10v6h6M0 7v-8m-3 3 3-3 3 3'],
  join: ['#6337e5', 'M-10 10C-8 0 0 5 0-5V-10M10 10C9 1 0 4 0-4M-3-7 0-10 3-7'],
  group: ['#279d9f', 'M7-6v-4H-7L1 0-7 10H7V6'],
} as const

function Node({ x, y, kind, title, field }: {
  x: number; y: number; kind: keyof typeof actions; title: string; field: string
}) {
  const [color, glyph] = actions[kind]
  return (
    <g transform={'translate(' + x + ' ' + y + ')'}>
      <rect width="224" height="90" rx="14" fill="white" stroke="#12181f13" style={{ filter: 'drop-shadow(0 3px 6px #1015100a)' }}/>
      <rect x="14" y="23" width="44" height="44" rx="11" fill={color}/>
      <path d={glyph} transform="translate(36 45)" fill="none" stroke="white" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"/>
      <text x="72" y="39" fontSize="18.5" fontWeight="650" fill="#17191e">{title}</text>
      <text x="72" y="65" fontSize="16" fill="#525257">{field}</text>
    </g>
  )
}

function Edge({ d, x, y, label, last }: { d: string; x: number; y: number; label: string; last?: boolean }) {
  return (
    <g>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.6" opacity=".66"/>
      <circle r="6.5" fill="var(--project-color)" style={{ offsetPath: 'path("' + d + '")', offsetDistance: '100%', animationDelay: last ? '1.6s' : '.4s' }}/>
      <text x={x} y={y} textAnchor="middle" fill="currentColor" stroke="var(--bg)" strokeWidth="10"
        strokeLinejoin="round" paintOrder="stroke" fontSize="17">{label}</text>
    </g>
  )
}

// All measurements for one drawing live together in its SVG coordinate space.
const wide = {
  viewBox: '0 0 1000 310',
  readings: { d: 'M224 59C318 59 301 145 406 145', x: 315, y: 109 },
  assets: { d: 'M224 251C318 251 301 165 406 165', x: 315, y: 215 },
  output: { d: 'M630 155H776', x: 703, y: 161 },
  log: { x: 0, y: 14 },
  register: { x: 0, y: 206 },
  join: { x: 406, y: 110 },
  group: { x: 776, y: 110 },
}

const narrow: typeof wide = {
  viewBox: '0 0 484 463',
  readings: { d: 'M112 90V130Q112 142 127 142H234Q242 142 242 155V186', x: 112, y: 124 },
  assets: { d: 'M372 90V130Q372 142 357 142H251Q242 142 242 155V186', x: 372, y: 124 },
  output: { d: 'M242 276V372', x: 242, y: 330 },
  log: { x: 0, y: 0 },
  register: { x: 260, y: 0 },
  join: { x: 130, y: 186 },
  group: { x: 130, y: 372 },
}

export function BuildingFlow({ lang, compact = false }: { lang: Lang; compact?: boolean }) {
  const layout = compact ? narrow : wide
  const zh = lang === 'zh'
  const readings = zh ? '1,512 行' : '1,512 rows'
  return (
    <svg viewBox={layout.viewBox} aria-hidden="true">
      <Edge {...layout.readings} label={readings} />
      <Edge {...layout.assets} label={zh ? '3 行' : '3 rows'} />
      <Edge {...layout.output} label={readings} last />
      <Node {...layout.log} kind="read" title="Read CSV" field={zh ? '传感器日志' : 'Sensor log'} />
      <Node {...layout.register} kind="read" title="Read CSV" field={zh ? '设备台账' : 'Asset register'} />
      <Node {...layout.join} kind="join" title={zh ? '关联' : 'Join'} field="asset_id" />
      <Node {...layout.group} kind="group" title={zh ? '分组' : 'Group by'} field={zh ? '楼宇' : 'Building'} />
    </svg>
  )
}
