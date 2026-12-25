import type { ProductTour, TourScreen } from '../tour/types'
import { PlotlineStory } from './PlotlineStory'
import { ForecastCover } from './ForecastCover'
import icon from './images/icon.svg'
import forecast from './images/forecast.webp'
import explore from './images/explore.webp'
import builder from './images/builder.webp'
import comparison from './images/comparison.webp'
import anomalies from './images/anomalies.webp'

// The opening forecast is also the first image in the full-size tour.
const screens = [
  {
    id: 'overview',
    label: { en: 'Overview', zh: '概览' },
    src: forecast,
    detail: [1015, 375],
    width: 1220,
    height: 662,
    title: { en: 'Tomorrow’s power demand', zh: '明天的用电需求' },
    description: {
      en: 'The dashed line forecasts the next 24 hours for the north air handler. The shaded band shows the 80% prediction interval. All readings in this tour are synthetic.',
      zh: '虚线是北区空调机组未来 24 小时的功率预测，阴影表示 80% 预测区间。演示中的读数均为模拟数据。',
    },
    alt: {
      en: 'Recorded power for AHU-North-01 followed by a dashed ETS forecast inside a peach band.',
      zh: '北区机组的实测功率曲线与橙色区间内的 ETS 预测虚线。',
    },
  },
  {
    id: 'explore',
    label: { en: 'Data', zh: '数据' },
    src: explore,
    detail: [1036, 376],
    width: 1160,
    height: 660,
    title: { en: 'Two spikes in the last week', zh: '最后一周出现了两个尖峰' },
    description: {
      en: 'For this demo I used 1,512 synthetic readings from three air handlers over 21 days. I averaged power every two hours to see where each unit broke its daily pattern.',
      zh: '这次演示用了三台空调机组连续 21 天的 1,512 条模拟读数。我每两小时取一次平均功率，看看哪台机组在什么时候偏离了日常规律。',
    },
    alt: {
      en: 'The three units cycle up each morning and down each evening. Two peaks rise above the usual daily curves.',
      zh: '三台机组的功率每天早升晚降，两次峰值明显超过日常水平。',
    },
  },
  {
    id: 'builder',
    label: { en: 'Builder', zh: '流程' },
    src: builder,
    detail: [1115, 428],
    width: 1440,
    height: 820,
    title: { en: 'Which building was it?', zh: '是哪栋楼？' },
    description: {
      en: 'Each reading has an equipment ID. I used it to look up the building in the asset register, then calculated average power and peak supply air temperature for each building.',
      zh: '传感器只上报设备编号，楼宇信息则在设备台账里。我按编号关联两张表，再按楼宇分组，查看平均功率和最高送风温度。',
    },
    alt: {
      en: 'Two CSV inputs feed a join on asset_id, followed by a Group step with the aggregation settings open.',
      zh: '编辑器中，两个 CSV 输入按 asset_id 关联，左侧打开了分组聚合设置。',
    },
  },
  {
    id: 'models',
    label: { en: 'Models', zh: '模型' },
    src: comparison,
    detail: [958, 346],
    width: 1160,
    height: 660,
    title: { en: 'Will the spike happen again?', zh: '明天还会出现同样的尖峰吗？' },
    description: {
      en: 'A stuck valve caused the south unit’s spike. Of the three models, only Seasonal Naive predicts it again tomorrow. It copies yesterday’s pattern, fault and all.',
      zh: '南区机组的阀门卡住了。季节性朴素模型会照搬前一天的走势，把这次尖峰也带进明天的预测。我把三种模型的结果并排放在一起，方便工程师看出差异。',
    },
    alt: {
      en: 'ETS predicts a daily cycle, Naive stays flat and Seasonal Naive repeats the south unit’s spike.',
      zh: 'ETS 预测日常起伏，朴素模型保持水平，季节性朴素模型则重复了南区机组的尖峰。',
    },
  },
  {
    id: 'alerts',
    label: { en: 'Alerts', zh: '异常' },
    src: anomalies,
    detail: [997, 361],
    width: 1160,
    height: 660,
    title: { en: 'The north unit stayed hot', zh: '北区机组持续过热' },
    description: {
      en: 'The north unit usually supplies air at 17–21°C. In the last week, it held at 25–27°C for hours. I marked each flagged reading on the original curve so an engineer can see how long the fault lasted.',
      zh: '北区机组平时的送风温度在 17–21°C 之间，最后一周却有几个小时维持在 25–27°C。我把异常点直接标在原始曲线上，方便工程师看清故障持续了多久。',
    },
    alt: {
      en: 'Red points mark a sustained rise above the usual temperature cycle for AHU-North-01.',
      zh: '北区机组的蓝色温度曲线上，一串红点标出了持续超出日常范围的读数。',
    },
  },
] as const satisfies readonly TourScreen[]

export const plotline = {
  icon,
  screens,
  Cover: ForecastCover,
  Story: PlotlineStory,
  chapters: [
    { id: 'explore', label: { en: 'Signals', zh: '读数' } },
    { id: 'models', label: { en: 'Models', zh: '模型' } },
    { id: 'alerts', label: { en: 'Faults', zh: '故障' } },
    { id: 'builder', label: { en: 'Builder', zh: '流程' } },
    { id: 'details', label: { en: 'Notes', zh: '回顾' } },
  ],
  intro: {
    platform: { en: 'Local web app', zh: '本地网页应用' },
    problem: {
      en: 'If a valve sticks today, a forecast can treat the spike as part of tomorrow’s routine.',
      zh: '今天阀门卡住造成的用电尖峰，明天可能被模型当成了日常规律。',
    },
    solution: {
      en: 'Put each forecast beside the original readings so an engineer can check what it picked up.',
      zh: '把预测接在实测曲线后面，方便工程师看出模型延续了哪些变化。',
    },
  },
} satisfies ProductTour
