import type { StoryProps } from '../tour/types'
import { StoryNotes } from '../tour/StoryNotes'
import { BuildingFlow } from './BuildingFlow'
import explore from './images/explore.webp'
import anomalies from './images/anomalies.webp'
import builder from './images/builder.webp'
import forecast from './images/forecast.webp'

function Signals({ open, lang }: StoryProps) {
  const zh = lang === 'zh'
  return (
    <section className="story-part plot-part" data-sec="explore">
      <div data-rise="">
        <h2>{zh ? '最后一周，出现了两个尖峰。' : 'Two spikes in the last week.'}</h2>
        <p className="story-prose">{zh
          ? '把 1,512 条读数按机组拆开，每两小时取一次平均，就能看到每天早上开机、晚上关机的节奏。蓝线先跳了一下，两天后，南区的棕线升得更高。'
          : 'I split the 1,512 readings by unit and averaged power every two hours. You can see the equipment start up every morning and slow down at night. Then the blue line jumps. Two days later, the south unit goes even higher.'}</p>
      </div>
      <button type="button" className="plot-signals" data-rise="" aria-haspopup="dialog" onClick={() => open('explore')}
        aria-label={zh ? '放大三台机组的功率曲线' : 'Enlarge the power readings for all three units'}>
        <span className="plot-key">
          <span>AHU-North-01</span><span>AHU-North-02</span><span>AHU-South-01</span>
        </span>
        <span className="plot-lines">
          <img alt="" src={explore} width="1160" height="660" loading="lazy"/>
          <svg viewBox="0 0 1060 352" fill="none" aria-hidden="true">
            <g className="signal-south">
              <circle cx="1018" cy="49" r="17" stroke="#ab6010" strokeWidth="2.4"/>
              <path d="M1001 49H875" stroke="#ab6010" strokeWidth="1.6"/>
              <text x="859" y="56" textAnchor="end">{zh ? '南区 · 9 月 21 日' : 'South · Sep 21'}</text>
            </g>
            <g className="signal-north">
              <circle cx="939" cy="135" r="15" stroke="#2568d6" strokeWidth="2.4"/>
              <path d="M924 135H750" stroke="#2568d6" strokeWidth="1.6"/>
              <text x="734" y="142" textAnchor="end">{zh ? '北区 · 9 月 19 日' : 'North · Sep 19'}</text>
            </g>
          </svg>
        </span>
        <span className="plot-mobile-label">{zh ? '最后一周的平均功率 (kW)' : 'Average power in the last week (kW)'}</span>
      </button>
    </section>
  )
}

// A common scale and the same September 21 trace make the model differences visible.
const measured = 'M5 139 Q38 139 68 128L78 23Q106 15 130 14L140 128Q163 129 192 139L202 244Q222 250 244 252'
const models = [
  { name: 'Naive', path: 'M5 252H244', en: 'Keeps the last reading.', zh: '延用最后一个读数。' },
  { name: 'ETS', path: 'M5 210l10-6 33-4 12-1 7-6 11-100 10 0 11-9 12 5 19-3 10 7 20 1 12 6 11 1 9 4 10 92 16 6 14-2 12 9', en: 'Smooths out the spike.', zh: '保留日常起伏，平滑掉尖峰。' },
  { name: 'Seasonal Naive', path: measured, en: 'Repeats the spike.', zh: '连阀门卡住的尖峰也重现了。' },
] as const

function Comparison({ lang, open }: StoryProps) {
  const zh = lang === 'zh'
  return (
    <section className="story-part plot-part plot-models" data-sec="models">
      <div data-rise="">
        <h2>{zh ? '一个模型把故障也学了进去。' : 'One forecast repeats the fault.'}</h2>
        <p className="story-prose">{zh
          ? '南区机组的阀门卡住了。三种模型看到的都是同一天的功率，但只有 Seasonal Naive 把整条曲线原样搬到第二天，连故障也带了过去。'
          : 'A valve on the south unit got stuck. I gave three models the same readings. Seasonal Naive copies the previous day, right down to the hours the valve was stuck.'}</p>
      </div>
      <button type="button" data-rise="" className="model-triptych" aria-haspopup="dialog"
        onClick={() => open('models')} aria-label={zh ? '放大查看模型对比' : 'See the three models overlaid in Plotline'}>
        <span className="model-key">
          <span>{zh ? '9 月 21 日 · 实测' : 'Sep 21 · Recorded'}</span>
          <span>{zh ? '9 月 22 日 · 预测' : 'Sep 22 · Forecast'}</span>
        </span>
        {models.map(model => (
          <span key={model.name} className="model-view">
            <svg viewBox="-6 -12 515 296" fill="none" aria-hidden="true">
              <path d="M0 60H500M0 130H500M0 200H500M0 270H500" stroke="currentColor" strokeOpacity=".12" strokeWidth="2"/>
              <path d="M249 -3V270" stroke="currentColor" strokeOpacity=".22" strokeWidth="2"/>
              <path d={measured} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4.2"/>
              <g transform="translate(250 0)" className="model-future">
                <path d={model.path} stroke="var(--model)" strokeWidth="5" strokeDasharray="9 8" strokeLinejoin="round" strokeLinecap="round"/>
              </g>
              {model.name === 'Seasonal Naive' && <ellipse className="plot-callout" cx="354" cy="51" rx="68" ry="58" stroke="var(--model)" strokeWidth="3.5" pathLength="1"/>}
            </svg>
            <strong>{model.name}</strong><span>{model[lang]}</span>
          </span>
        ))}
      </button>
    </section>
  )
}

function Temperature({ lang, open }: StoryProps) {
  const zh = lang === 'zh'
  return (
    <section className="story-part plot-part plot-heat" data-sec="alerts">
      <div data-rise="">
        <h2>{zh ? '北区的问题持续了好几个小时。' : 'In the north, the air stayed warm for hours.'}</h2>
        <p className="story-prose">{zh
          ? '另一台机组的送风温度平时在 17–21°C 之间波动，这次却一直停在 25–27°C。我把异常点直接放到原始曲线上。这样，一次跳动和连续几个小时的故障就很容易分开了。'
          : 'On a different unit, the supply air usually cycles between 17 and 21°C. This time it held at 25–27°C. I put the flags on the temperature curve so you can see how long it lasted.'}</p>
      </div>
      <button className="plot-lens" data-rise="" type="button" aria-haspopup="dialog" onClick={() => open('alerts')}
        aria-label={zh ? '查看北区机组的异常温度' : 'Enlarge the north unit’s temperature readings'}>
        <span className="plot-fault">
          <img alt="" src={anomalies} loading="lazy" width="1160" height="660"/>
          <svg viewBox="0 0 1160 660" fill="none" aria-hidden="true">
            <path className="plot-flag-marker" d="M969 257H1024V476H969Z" stroke="#c54646" strokeDasharray="7 7" strokeWidth="2.7" />
          </svg>
        </span>
        <span className="plot-detail">
          <span className="plot-glass">
            <img alt="" src={anomalies} loading="lazy" width="1160" height="660" />
          </span>
          <span>25–27°C</span>
        </span>
      </button>
    </section>
  )
}

function Workflows({ lang, open }: StoryProps) {
  const zh = lang === 'zh'
  return (
    <section className="story-part plot-part" data-sec="builder">
      <div data-rise="">
        <h2>{zh ? '传感器数据里没有楼名。' : 'The sensor log doesn’t say which building.'}</h2>
        <p className="story-prose">{zh
          ? '日志和设备台账都有同一个字段 asset_id。我用它把两张表连起来，再按楼宇计算平均功率和最高送风温度。连线上会显示每一步的行数，这样我就能检查有没有漏掉读数。'
          : 'The log and the equipment register both have an asset ID. I join them on that field, then group by building to get average power and peak supply temperature. I put the row counts on the connections so I can check the join as I work.'}</p>
      </div>
      <button className="plot-flow" aria-haspopup="dialog" type="button" data-rise="" onClick={() => open('builder')}
        aria-label={zh ? '查看流程编辑器' : 'Inspect the join in the workflow builder'}>
        <BuildingFlow lang={lang} />
        <BuildingFlow lang={lang} compact />
      </button>
      <div className="plot-handoff" data-rise="">
        <h2>{zh ? '重跑流程可以跳过编辑器。' : 'You can run it without opening the editor.'}</h2>
        <p className="story-prose">{zh
          ? '我在 Creator 里逐步测试，再把流程分享给工程师。他们在 User 视图换一份数据就能重跑。两个视图共用 FastAPI 生成的接口类型，模型在本地执行时也能实时看到进度。'
          : 'I test the steps in Creator and share the workflow. In the User view an engineer can run it on a new file. Both views use types generated from FastAPI, which streams progress as the models run locally.'}</p>
      </div>
      <div className="plot-views" data-rise="">
        <button className="plot-editor" aria-haspopup="dialog" type="button" onClick={() => open('builder')}>
          <img alt="" src={builder} loading="lazy" width="1440" height="820" />
          <span>Creator</span>
        </button>
        <button className="plot-run" aria-haspopup="dialog" type="button" onClick={() => open('overview')}>
          <img alt="" src={forecast} loading="lazy" width="1220" height="662" />
          <span>User</span>
        </button>
      </div>
    </section>
  )
}

export function PlotlineStory(props: StoryProps) {
  const zh = props.lang === 'zh'
  return (
    <>
      <Signals {...props} />
      <Comparison {...props} />
      <Temperature {...props} />
      <Workflows {...props} />
      <StoryNotes lang={props.lang}
        kept={zh ? '我会保留最简单的模型。看到它把阀门故障原样带到第二天，比只看一个误差数字更容易理解预测结果。'
          : 'I’d keep the simple models in the comparison. Watching one copy the valve fault into tomorrow tells me something I’d miss in a single error score.'}
        next={zh ? '我想把维修记录放到曲线上，看看工程师能否由此分辨临时停机和真正的设备故障。'
          : 'I’d try marking maintenance windows on the same timeline. Would that help an engineer tell a planned shutdown from a fault?'} />
    </>
  )
}
