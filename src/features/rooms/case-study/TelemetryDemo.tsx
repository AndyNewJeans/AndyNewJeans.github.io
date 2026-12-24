import { useState } from 'react'
import type { Lang } from '@/domain'
import { DemoStage } from './DemoStage'

// A fixed example run keeps the forecast and the later observations comparable.
const chartCeiling = 38
const chartFloor = 16
const chartHeight = chartCeiling - chartFloor
const readings = [
  { time: '09', forecast: 20, spread: 2, actual: 21 },
  { time: '10', forecast: 22, spread: 2, actual: 22 },
  { time: '11', forecast: 23, spread: 3, actual: 24 },
  { time: '12', forecast: 25, spread: 3, actual: 34 },
  { time: '13', forecast: 24, spread: 3, actual: 23 },
  { time: '14', forecast: 22, spread: 4, actual: 22 },
]

function pathFor(value: (reading: (typeof readings)[number]) => number, reverse = false) {
  const points = readings.map((reading, i) => {
    const x = (i + 0.5) * 100 / readings.length
    return x + ',' + (chartCeiling - value(reading))
  })
  return (reverse ? points.reverse() : points).join(' ')
}

const band = pathFor(r => r.forecast + r.spread) + ' ' + pathFor(r => r.forecast - r.spread, true)
const forecastLine = pathFor(r => r.forecast)
const actualLine = pathFor(r => r.actual)

export function TelemetryDemo({ lang }: { readonly lang: Lang }) {
  const [observed, setObserved] = useState(false)
  const [selected, setSelected] = useState(3) // Noon is the outlier in this sample.
  const zh = lang === 'zh'
  const sample = readings[selected]!
  const low = sample.forecast - sample.spread
  const high = sample.forecast + sample.spread
  const anomaly = sample.actual < low || sample.actual > high
  const label = zh ? '温度示例' : 'Sample temperature'

  return (
    <DemoStage
      project="telemetry"
      label={label}
      title={zh ? ['预测范围，', '找出异常。'] : ['Forecast.', 'Spot the spike.']}
      action={observed ? (zh ? '查看预测' : 'Show forecast') : (zh ? '对比实测值' : 'Compare readings')}
      onAction={() => setObserved(!observed)}
    >
      <div className="signal-panel">
        <div className="signal-label">
          <span>{label}</span>
          <span>{observed ? (zh ? '实测' : 'Observed') : (zh ? '预测' : 'Forecast')}</span>
        </div>
        <div className="signal-metric" aria-live="polite" aria-atomic="true">
          <strong>{observed ? sample.actual : sample.forecast}°C</strong>
          <span>{sample.time}:00 · {zh ? '预测区间' : 'Interval'} {low}–{high}°C</span>
          <b>
            {observed
              ? anomaly
                ? (zh ? '异常 · 超出区间' : 'Anomaly · outside interval')
                : (zh ? '在预测区间内' : 'Within interval')
              : (zh ? '选择时间查看预测' : 'Select an hour to inspect')}
          </b>
        </div>
        <div className="signal-chart">
          <svg viewBox={'0 0 100 ' + chartHeight} preserveAspectRatio="none" aria-hidden="true">
            <polygon points={band} fill="currentColor" opacity=".24" />
            <polyline points={forecastLine} stroke="currentColor" strokeDasharray={observed ? '4 4' : undefined} />
            {observed && <polyline points={actualLine} stroke="white" />}
          </svg>
          {readings.map(({ time, actual, forecast }, i) => {
            const value = observed ? actual : forecast
            return (
              <button
                key={time}
                type="button"
                aria-label={time + ':00 · ' + value + '°C'}
                aria-pressed={selected === i}
                onClick={() => setSelected(i)}
              >
                <span style={{ top: (chartCeiling - value) / chartHeight * 100 + '%' }} />
                <small>{time}</small>
              </button>
            )
          })}
        </div>
      </div>
    </DemoStage>
  )
}
