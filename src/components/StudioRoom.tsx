import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { GlassActionButton } from '@/components/liquid-glass/glass-action-button'
import { toast } from '@/components/liquid-glass/glass-toast'
import { GitHubIcon, Specimen } from '@/components/Specimens'
import {
  ABOUT_DATA,
  GITHUB_HANDLE,
  GITHUB_URL,
  ROOM_ORDER,
  STACK_CATEGORIES,
  STACK_INTRO,
  UI_COPY,
  getProjectById,
  getRoomById,
  t,
  type RoomId,
} from '@/content/portfolio'
import type { Lang } from '@/lib/i18n'

interface StudioRoomProps {
  room: RoomId
  active: boolean
  settled: boolean
  lang: Lang
  onSelectRoom: (room: RoomId) => void
}

interface ClockReadout {
  time: string
  period: string
  hourAngle: number
  minuteAngle: number
  secondAngle: number
}

function readHkClockParts(lang: Lang) {
  const now = new Date()
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Hong_Kong',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now)
  const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? '12')
  const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? '0')
  const ss = Number(parts.find((p) => p.type === 'second')?.value ?? '0')
  return {
    time: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
    period: lang === 'zh' ? '中国香港 · UTC+8' : 'Hong Kong · UTC+8',
    hourAngle: ((hh % 12) + mm / 60) * 30,
    minuteAngle: (mm + ss / 60) * 6,
    ss,
  }
}

function useHongKongClock(lang: Lang, active: boolean): ClockReadout {
  const [tick, setTick] = useState(() => {
    const p = readHkClockParts(lang)
    return {
      time: p.time,
      hourAngle: p.hourAngle,
      minuteAngle: p.minuteAngle,
      ss: p.ss,
      turns: 0,
    }
  })

  useEffect(() => {
    if (!active) return
    const sync = () => {
      const p = readHkClockParts(lang)
      setTick((prev) => ({
        time: p.time,
        hourAngle: p.hourAngle,
        minuteAngle: p.minuteAngle,
        ss: p.ss,
        turns: p.ss < prev.ss ? prev.turns + 1 : prev.turns,
      }))
    }
    const timer = window.setInterval(sync, 1000)
    return () => window.clearInterval(timer)
  }, [active, lang])

  return {
    time: tick.time,
    period: lang === 'zh' ? '中国香港 · UTC+8' : 'Hong Kong · UTC+8',
    hourAngle: tick.hourAngle,
    minuteAngle: tick.minuteAngle,
    secondAngle: tick.turns * 360 + tick.ss * 6,
  }
}

const CASE_SECTIONS = [
  { id: 'overview', en: 'Overview', zh: '概览' },
  { id: 'problem', en: 'Problem', zh: '问题' },
  { id: 'details', en: 'Built', zh: '实现' },
] as const

const RAIL_START_Y = 17
const RAIL_STEP_Y = 50
const RAIL_END_Y = RAIL_START_Y + (CASE_SECTIONS.length - 1) * RAIL_STEP_Y

const STACK_DOT_CLASSES = ['d-steel', 'd-jade', 'd-brass', 'd-terracotta', 'd-jade'] as const

const STACK_KEYCAPS = [
  { id: 'ts', label: 'TS', tone: 't-porcelain', categories: ['frontend', 'backend'] as const },
  { id: 'ui', label: 'UI', tone: 't-celadon', categories: ['frontend'] as const },
  { id: 'api', label: 'API', tone: 't-slate', categories: ['backend', 'data'] as const },
  { id: 'ai', label: 'AI', tone: 't-terracotta', categories: ['ai', 'quality'] as const },
] as const

export function StudioRoom({ room, active, settled, lang, onSelectRoom }: StudioRoomProps) {
  const uid = useId()
  const [activeSection, setActiveSection] = useState<string>('overview')
  const [selectedKeycap, setSelectedKeycap] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const fillLineRef = useRef<SVGLineElement | null>(null)
  const runnerRef = useRef<HTMLSpanElement | null>(null)
  const scrollRafRef = useRef<number>(0)
  const pinRef = useRef<{ id: string; until: number } | null>(null)

  const hk = useHongKongClock(lang, active && room === 'about')

  const project = getProjectById(room)
  const currentIdx = ROOM_ORDER.indexOf(room)
  const nextRoomId = ROOM_ORDER[(currentIdx + 1) % ROOM_ORDER.length]
  const nextRoom = getRoomById(nextRoomId)

  const applyRailVisual = useCallback((progress: number) => {
    const clamped = Math.max(0, Math.min(CASE_SECTIONS.length - 1, progress))
    const ny = RAIL_START_Y + clamped * RAIL_STEP_Y
    if (fillLineRef.current) {
      fillLineRef.current.setAttribute('y2', ny.toFixed(2))
    }
    if (runnerRef.current) {
      runnerRef.current.style.transform = `translate3d(0, ${ny.toFixed(2)}px, 0)`
    }
  }, [])

  // Reset scroll & rail when opening room; reset section & Stack keycap selection after exit fade
  useEffect(() => {
    if (active) {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = 0
      }
      pinRef.current = null
      applyRailVisual(0)
      return
    }
    const timer = window.setTimeout(() => {
      setActiveSection('overview')
      setSelectedKeycap(null)
    }, 420)
    return () => window.clearTimeout(timer)
  }, [active, room, applyRailVisual])

  // Stage 2: Scroll-linked reveals inside project rooms (kiabai.me cv-rise / li-rise)
  useEffect(() => {
    const scroller = scrollRef.current
    if (!scroller || !project) return
    const nodes = Array.from(scroller.querySelectorAll<HTMLElement>('[data-rise]'))
    if (nodes.length === 0) return

    if (!active) {
      const resetTimer = window.setTimeout(() => {
        for (const node of nodes) node.classList.remove('in')
      }, 440)
      return () => window.clearTimeout(resetTimer)
    }

    if (!settled) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced || typeof IntersectionObserver === 'undefined') {
      for (const node of nodes) node.classList.add('in')
      return
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('in')
            io.unobserve(entry.target)
          }
        }
      },
      { root: scroller, threshold: 0.14 },
    )

    for (const node of nodes) io.observe(node)
    return () => io.disconnect()
  }, [active, settled, project])

  // Continuous 60fps SVG progress-thread calculation (piecewise linear like kiabai.me)
  const syncRailFromScroll = useCallback(() => {
    const scroller = scrollRef.current
    if (!scroller || !project) return

    const scrollerRect = scroller.getBoundingClientRect()
    const scrollTop = scroller.scrollTop
    const maxScroll = Math.max(1, scroller.scrollHeight - scroller.clientHeight)
    const anchorOffset = Math.min(240, scroller.clientHeight * 0.34)

    const stops = CASE_SECTIONS.map((sec, idx) => {
      if (idx === 0) return 0
      const el = scroller.querySelector<HTMLElement>(`[data-sec="${sec.id}"]`)
      if (!el) return (idx / (CASE_SECTIONS.length - 1)) * maxScroll
      const rawTop = el.getBoundingClientRect().top - scrollerRect.top + scrollTop - anchorOffset
      return Math.max(0, Math.min(maxScroll, rawTop))
    })

    // Ensure strictly increasing stop targets even on tall viewports
    for (let i = 1; i < stops.length; i++) {
      if (stops[i] <= stops[i - 1] + 8) {
        stops[i] = Math.min(maxScroll, stops[i - 1] + Math.max(16, maxScroll * 0.35))
      }
    }

    let progress = 0
    if (scrollTop >= maxScroll - 14) {
      progress = CASE_SECTIONS.length - 1
    } else {
      for (let i = 0; i < stops.length - 1; i++) {
        const a = stops[i]
        const b = stops[i + 1]
        if (scrollTop >= a && scrollTop <= b) {
          progress = i + (scrollTop - a) / Math.max(1, b - a)
          break
        }
        if (scrollTop > b) {
          progress = i + 1
        }
      }
    }

    applyRailVisual(progress)

    const pin = pinRef.current
    if (pin && performance.now() < pin.until) {
      setActiveSection(pin.id)
      return
    }
    pinRef.current = null

    const nearestIdx =
      scrollTop >= maxScroll - 24
        ? CASE_SECTIONS.length - 1
        : Math.max(0, Math.min(CASE_SECTIONS.length - 1, Math.round(progress)))
    setActiveSection(CASE_SECTIONS[nearestIdx].id)
  }, [project, applyRailVisual])

  const handleProjectScroll = () => {
    if (scrollRafRef.current) return
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = 0
      syncRailFromScroll()
    })
  }

  useEffect(() => {
    return () => {
      if (scrollRafRef.current) window.cancelAnimationFrame(scrollRafRef.current)
    }
  }, [])

  const clearRailPin = () => {
    if (pinRef.current) pinRef.current = null
  }

  const jumpToSection = (secId: string) => {
    const scroller = scrollRef.current
    if (!scroller) return
    const idx = CASE_SECTIONS.findIndex((s) => s.id === secId)
    pinRef.current = { id: secId, until: performance.now() + 900 }
    setActiveSection(secId)
    if (idx >= 0) applyRailVisual(idx)

    const el = scroller.querySelector<HTMLElement>(`[data-sec="${secId}"]`)
    if (el) {
      const relTop =
        el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
      scroller.scrollTo({
        top: Math.max(0, relTop - 28),
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'auto'
          : 'smooth',
      })
    }
  }

  const handleCopyGithub = async () => {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(GITHUB_URL)
    } else {
      const textarea = document.createElement('textarea')
      textarea.value = GITHUB_URL
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      textarea.remove()
    }
    toast.success(t(UI_COPY.copiedToastTitle, lang), {
      description: GITHUB_URL,
    })
  }

  const highlightedStackIds = selectedKeycap
    ? (STACK_KEYCAPS.find((k) => k.id === selectedKeycap)?.categories ?? [])
    : []

  return (
    <div
      ref={scrollRef}
      className="room-scroll"
      onScroll={project ? handleProjectScroll : undefined}
      onWheel={project ? clearRailPin : undefined}
      onTouchStart={project ? clearRailPin : undefined}
    >
      <div className={`room-content kind-${project ? 'case' : room}`}>
        {/* ABOUT ROOM — Calm 3-column sculptural ceramic spread */}
        {room === 'about' && (
          <div className="about-spread">
            <aside
              className="about-well"
              data-reveal=""
              style={{ '--stagger': 0 } as CSSProperties}
              aria-label={lang === 'zh' ? '香港时区' : 'Hong Kong local time'}
            >
              <div className="about-well-inner">
                <div className="clock-dial-wrap" aria-hidden="true">
                  <svg className="clock-dial-svg" viewBox="0 0 180 180">
                    <circle cx="90" cy="90" r="80" className="dial-bezel-ring" />
                    <circle cx="90" cy="90" r="73" className="dial-face" />
                    <circle cx="90" cy="90" r="52" className="dial-ring faint" />
                    {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
                      <line
                        key={deg}
                        x1="90"
                        y1={deg % 90 === 0 ? '20' : '24'}
                        x2="90"
                        y2={deg % 90 === 0 ? '31' : '29'}
                        transform={`rotate(${deg} 90 90)`}
                        className={deg % 90 === 0 ? 'dial-tick major' : 'dial-tick'}
                      />
                    ))}
                    <text x="90" y="45" textAnchor="middle" className="dial-num">
                      12
                    </text>
                    <text x="139" y="93.5" textAnchor="middle" className="dial-num">
                      3
                    </text>
                    <text x="90" y="143" textAnchor="middle" className="dial-num">
                      6
                    </text>
                    <text x="41" y="93.5" textAnchor="middle" className="dial-num">
                      9
                    </text>
                    <line
                      x1="90"
                      y1="96"
                      x2="90"
                      y2="34"
                      transform={`rotate(${hk.minuteAngle} 90 90)`}
                      className="dial-hand-min"
                    />
                    <line
                      x1="90"
                      y1="96"
                      x2="90"
                      y2="50"
                      transform={`rotate(${hk.hourAngle} 90 90)`}
                      className="dial-hand-hr"
                    />
                    <g
                      className="dial-sec-group"
                      style={{ transform: `rotate(${hk.secondAngle}deg)` }}
                    >
                      <line x1="90" y1="104" x2="90" y2="29" className="dial-hand" />
                    </g>
                    <circle cx="90" cy="90" r="4.4" className="dial-center" />
                  </svg>
                </div>

                <div className="well-clock-readout">
                  <span className="well-time">{hk.time}</span>
                  <span className="well-period">{hk.period}</span>
                </div>
              </div>
            </aside>

            <div
              className="about-bio"
              data-reveal=""
              style={{ '--stagger': 1 } as CSSProperties}
            >
              <div>
                <p className="eyebrow">{t(ABOUT_DATA.eyebrow, lang)}</p>
                <h1
                  id={active ? 'room-heading' : undefined}
                  className="display-title"
                  tabIndex={active ? -1 : undefined}
                >
                  {t(ABOUT_DATA.headline, lang)}
                </h1>
                <p className="about-role">{t(ABOUT_DATA.role, lang)}</p>
              </div>

              <div className="about-prose">
                {ABOUT_DATA.bio.map((line) => (
                  <p key={line.en} className="bio-p">
                    {t(line, lang)}
                  </p>
                ))}
                <p className="quiet-note">{t(UI_COPY.privacyNote, lang)}</p>
              </div>
            </div>

            <div
              className="about-bento"
              data-reveal=""
              style={{ '--stagger': 2 } as CSSProperties}
            >
              <p className="slabel">
                <span className="slabel-dot" aria-hidden="true" />
                {lang === 'zh' ? '链接与概况' : 'GitHub & details'}
              </p>

              <a
                className="ccard primary-ccard"
                href={GITHUB_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className="cc-icon" aria-hidden="true">
                  <GitHubIcon className="size-5" />
                </span>
                <span className="cc-arrow" aria-hidden="true">
                  ↗
                </span>
                <span className="cc-body">
                  <strong>{t(UI_COPY.githubCta, lang)}</strong>
                  <span>{GITHUB_HANDLE}</span>
                </span>
              </a>

              {/* Recessed action tray framing the gooey-droplet Liquid Glass Copy button */}
              <div className="about-action-bar">
                <span className="about-action-url">github.com/AndyNewJeans</span>
                <GlassActionButton
                  size="sm"
                  tint={0.28}
                  pendingLabel={t(UI_COPY.copying, lang)}
                  successLabel={t(UI_COPY.copied, lang)}
                  resetAfter={2200}
                  onAction={handleCopyGithub}
                  className="about-copy-btn"
                >
                  {lang === 'zh' ? '复制' : 'Copy'}
                </GlassActionButton>
              </div>

              <div className="cgrid">
                <div className="ccard static-ccard">
                  <span className="cc-body">
                    <strong>{lang === 'zh' ? '三语沟通' : 'Trilingual'}</strong>
                    <span>{lang === 'zh' ? '英 · 普 · 粤' : 'EN · ZH · YUE'}</span>
                  </span>
                </div>

                <div className="ccard static-ccard">
                  <span className="cc-body">
                    <strong>{lang === 'zh' ? '中国香港' : 'Hong Kong'}</strong>
                    <span>UTC+8</span>
                  </span>
                </div>

                <div className="ccard static-ccard col-span-2">
                  <span className="cc-body">
                    <strong>{lang === 'zh' ? '开放全远程机会' : 'Open to remote roles'}</strong>
                    <span>
                      {lang === 'zh'
                        ? '初级全栈 · TypeScript / React / Node / Python / AI'
                        : 'Junior Full-Stack · TypeScript / React / Node / Python / AI'}
                    </span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TECH STACK ROOM — Interactive 4-key switch tester + calm borderless tiles */}
        {room === 'stack' && (
          <div className="stack-spread">
            <aside
              className="stack-intro-col"
              data-reveal=""
              style={{ '--stagger': 0 } as CSSProperties}
            >
              {/* Interactive clear acrylic 4-key switch tester echoing the floating Stack miniature */}
              <div
                className="stack-anchor-emblem"
                role="group"
                aria-label={lang === 'zh' ? '按键筛选技术栈' : 'Filter stack by switch key'}
              >
                <span className="emblem-screw tl" aria-hidden="true" />
                <span className="emblem-screw tr" aria-hidden="true" />
                <span className="emblem-screw bl" aria-hidden="true" />
                <span className="emblem-screw br" aria-hidden="true" />
                {STACK_KEYCAPS.map((cap) => {
                  const isPressed = selectedKeycap === cap.id
                  return (
                    <button
                      key={cap.id}
                      type="button"
                      className={`anchor-tile ${cap.tone} ${isPressed ? 'is-pressed' : ''}`}
                      aria-pressed={isPressed}
                      onClick={() =>
                        setSelectedKeycap((prev) => (prev === cap.id ? null : cap.id))
                      }
                    >
                      {cap.label}
                    </button>
                  )
                })}
              </div>

              <div>
                <h1
                  id={active ? 'room-heading' : undefined}
                  className="display-title"
                  tabIndex={active ? -1 : undefined}
                >
                  {t(STACK_INTRO.title, lang)}
                </h1>
                <p className="stack-line">{t(STACK_INTRO.line, lang)}</p>
              </div>

              <a
                className="stack-gh-link"
                href={GITHUB_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                <GitHubIcon className="size-4" />
                <span>{GITHUB_HANDLE}</span>
                <span aria-hidden="true">↗</span>
              </a>
            </aside>

            <div className="stack-bento">
              {STACK_CATEGORIES.map((cat, idx) => {
                const isLit =
                  highlightedStackIds.length > 0 &&
                  (highlightedStackIds as readonly string[]).includes(cat.id)
                const isDimmed = highlightedStackIds.length > 0 && !isLit
                return (
                  <article
                    key={cat.id}
                    data-reveal=""
                    style={{ '--stagger': Math.min(idx + 1, 4) } as CSSProperties}
                    className={`studio-card stack-card ${idx < 3 ? 'stack-top' : 'stack-wide'} ${isLit ? 'is-highlighted' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                  >
                    <h2 className="card-k">
                      <span
                        className={`k-dot ${STACK_DOT_CLASSES[idx] ?? 'd-steel'}`}
                        aria-hidden="true"
                      />
                      {t(cat.title, lang)}
                    </h2>

                    <ul className="tag-list" role="list">
                      {cat.items.map((item) => (
                        <li key={item} className="studio-tag">
                          {item}
                        </li>
                      ))}
                    </ul>

                    <div className="stack-used-in">
                      <span className="stack-used-label">{lang === 'zh' ? '应用' : 'In'}</span>
                      <div className="stack-room-links">
                        {cat.relatedRooms.map((rid) => {
                          const targetRoom = getRoomById(rid)
                          return (
                            <button
                              key={rid}
                              type="button"
                              className="stack-room-btn"
                              onClick={() => onSelectRoom(rid)}
                            >
                              {t(targetRoom.label, lang)} ↗
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        )}

        {/* PROJECT CASE STUDY ROOMS — kiabai.me ceramic editorial rhythm + SVG thread rail */}
        {project && (
          <div
            className={`case-layout side-${project.side}`}
            style={{ '--project-accent': project.accentHex } as CSSProperties}
          >
            <nav
              className="case-rail"
              aria-label={lang === 'zh' ? '章节导航' : 'Case study sections'}
            >
              {/* Continuous SVG vertical progress thread + sliding Specimen icon runner */}
              <div className="rail-track-wrap" aria-hidden="true">
                <svg
                  className="rail-thread"
                  viewBox={`0 0 28 ${RAIL_END_Y + RAIL_START_Y}`}
                  fill="none"
                >
                  <defs>
                    <linearGradient
                      id={`${uid}-rail-grad`}
                      x1="14"
                      y1={RAIL_START_Y}
                      x2="14"
                      y2={RAIL_END_Y}
                      gradientUnits="userSpaceOnUse"
                    >
                      <stop offset="0%" stopColor="var(--ink-muted)" stopOpacity="0.45" />
                      <stop offset="100%" stopColor="var(--project-accent)" />
                    </linearGradient>
                  </defs>
                  <line
                    x1="14"
                    y1={RAIL_START_Y}
                    x2="14"
                    y2={RAIL_END_Y}
                    className="rail-track"
                  />
                  <line
                    ref={fillLineRef}
                    x1="14"
                    y1={RAIL_START_Y}
                    x2="14"
                    y2={RAIL_START_Y}
                    stroke={`url(#${uid}-rail-grad)`}
                    className="rail-fill"
                  />
                </svg>
                <span
                  ref={runnerRef}
                  className="rail-runner"
                  style={{ transform: `translate3d(0, ${RAIL_START_Y}px, 0)` }}
                >
                  <Specimen id={project.id} className="rail-specimen" />
                </span>
              </div>

              {CASE_SECTIONS.map((sec) => {
                const isOn = activeSection === sec.id
                return (
                  <button
                    key={sec.id}
                    type="button"
                    className={`rail-jump ${isOn ? 'on' : ''}`}
                    aria-current={isOn ? 'location' : undefined}
                    onClick={() => jumpToSection(sec.id)}
                  >
                    <span className="rail-stop-dot" aria-hidden="true" />
                    <span className="rail-stop-label">{lang === 'zh' ? sec.zh : sec.en}</span>
                  </button>
                )
              })}
            </nav>

            <article className="case-story">
              <div className="case-head" data-sec="overview">
                {/* Zero eyebrow — icon miniature + two-tone wordmark + 1-line tagline */}
                <div
                  className="case-title-lockup"
                  data-reveal=""
                  style={{ '--stagger': 0 } as CSSProperties}
                >
                  <span
                    className="case-icon-badge"
                    style={{ '--badge-accent': project.accentHex } as CSSProperties}
                    aria-hidden="true"
                  >
                    <Specimen id={project.id} className="size-16" />
                  </span>
                  <div className="case-name">
                    <h1
                      id={active ? 'room-heading' : undefined}
                      className="case-wordmark"
                      tabIndex={active ? -1 : undefined}
                    >
                      <span>{t(project.titleLead, lang)}</span>{' '}
                      <em className="case-wordmark-accent">{t(project.titleAccent, lang)}</em>
                    </h1>
                    <p className="case-sub">{t(project.tagline, lang)}</p>
                  </div>
                </div>

                {/* Sculpted borderless colophon metadata bar — zero pill-box clouds */}
                <dl
                  className="case-meta"
                  data-reveal=""
                  style={{ '--stagger': 1 } as CSSProperties}
                >
                  <div>
                    <dt>
                      <span className="meta-dt-icon" aria-hidden="true">
                        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="8" cy="5.5" r="2.6" />
                          <path d="M3.2 13.2a4.8 4.8 0 0 1 9.6 0" />
                        </svg>
                      </span>
                      {lang === 'zh' ? '角色' : 'Role'}
                    </dt>
                    <dd>{t(project.role, lang)}</dd>
                  </div>
                  <div className="meta-stack-col">
                    <dt>
                      <span className="meta-dt-icon" aria-hidden="true">
                        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M8 2.5 2.5 5.5 8 8.5l5.5-3L8 2.5Z" />
                          <path d="M2.5 8.5 8 11.5l5.5-3" />
                          <path d="M2.5 11.2 8 14l5.5-2.8" />
                        </svg>
                      </span>
                      {lang === 'zh' ? '技术栈' : 'Stack'}
                    </dt>
                    <dd className="meta-tags">
                      {project.stack.map((tech) => (
                        <span key={tech} className="meta-stack-item">
                          {tech}
                        </span>
                      ))}
                    </dd>
                  </div>
                  <div>
                    <dt>
                      <span className="meta-dt-icon" aria-hidden="true">
                        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="3.5" y="7" width="9" height="6.5" rx="1.8" />
                          <path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7" />
                        </svg>
                      </span>
                      {lang === 'zh' ? '代码' : 'Code'}
                    </dt>
                    <dd>
                      {lang === 'zh' ? '私有 · 面试演示' : 'Private · Interview demo'}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Display-scale Problem & Solution sculptural ceramic cards */}
              <div
                className="case-ps"
                data-sec="problem"
                data-reveal=""
                style={{ '--stagger': 2 } as CSSProperties}
              >
                <section className="studio-card prob">
                  <h2 className="card-k">
                    <span className="k-dot d-terracotta" aria-hidden="true" />
                    {lang === 'zh' ? '问题' : 'Problem'}
                  </h2>
                  <p className="card-big">{t(project.problem, lang)}</p>
                </section>

                <section className="studio-card sol">
                  <h2 className="card-k">
                    <span className="k-dot d-jade" aria-hidden="true" />
                    {lang === 'zh' ? '方案' : 'Solution'}
                  </h2>
                  <p className="card-big">{t(project.solution, lang)}</p>
                </section>
              </div>

              {/* Calm editorial thesis breath breaking the 2-column rhythm */}
              <p className="case-thesis" data-rise="">
                {t(project.thesis, lang)}
              </p>

              {/* Sculptural What I Built & How It Holds Up cards with quiet display counters */}
              <div className="case-ps case-end" data-sec="details" data-rise="">
                <section className="studio-card case-detail-card">
                  <h2 className="card-k">
                    <span className="k-dot d-project" aria-hidden="true" />
                    {lang === 'zh' ? '核心实现' : 'What I built'}
                  </h2>
                  <ol className="case-ol built-ol">
                    {project.built.map((item, idx) => (
                      <li key={item.lead.en} style={{ '--li-idx': idx } as CSSProperties}>
                        <strong>{t(item.lead, lang)}</strong>
                        <span>{t(item.rest, lang)}</span>
                      </li>
                    ))}
                  </ol>
                </section>

                <section className="studio-card case-detail-card">
                  <h2 className="card-k">
                    <span className="k-dot d-brass" aria-hidden="true" />
                    {lang === 'zh' ? '工程细节' : 'How it holds up'}
                  </h2>
                  <ol className="case-ol craft-ol">
                    {project.craft.map((item, idx) => (
                      <li key={item.lead.en} style={{ '--li-idx': idx } as CSSProperties}>
                        <strong>{t(item.lead, lang)}</strong>
                        <span>{t(item.rest, lang)}</span>
                      </li>
                    ))}
                  </ol>
                </section>
              </div>

              {/* Full-width sculptural Next footer plate (depresses inward on hover like kiabai.me) */}
              <div className="case-footer" data-rise="">
                <button
                  type="button"
                  className="case-next"
                  onClick={() => onSelectRoom(nextRoomId)}
                >
                  <span className="next-copy">
                    <small>{t(UI_COPY.nextRoom, lang)}</small>
                    <strong>{t(nextRoom.label, lang)}</strong>
                  </span>
                  <span
                    className="next-icon-badge"
                    style={{ '--badge-accent': nextRoom.accentHex } as CSSProperties}
                    aria-hidden="true"
                  >
                    <Specimen id={nextRoomId} className="size-12" />
                  </span>
                  <span className="next-arrow-well" aria-hidden="true">
                    <span className="next-arrow">→</span>
                  </span>
                </button>
              </div>
            </article>
          </div>
        )}
      </div>
    </div>
  )
}
