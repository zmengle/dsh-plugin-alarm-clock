/**
 * dsh-plugin-alarm-clock — 闹钟 · Host 半侧
 *
 * 职责：
 *   1. 存：闹钟、倒计时（计时器）、铃声库、设置持久化到 `$DSH_HOME/alarm-clock.json`
 *      （默认 `~/.dsh/alarm-clock.json`，可用插件配置 `storePath` 覆盖）；自定义铃声文件
 *      放在旁边的 `alarm-clock/sounds/`。
 *   2. 调度：Host 侧每秒检查一次「现在该响哪个闹钟/倒计时」，进程休眠/改系统时间也能补上；
 *      响铃状态同样持久化，客户端刷新后不会把正在响的闹钟弄丢。
 *   3. 通道：`/api/dsh-alarm-clock/*` 同源 HTTP 端点 + `/events` SSE 推送，
 *      给 Client 半侧读状态、改闹钟/倒计时、上传/试听铃声、接收响铃事件。
 *   4. 工具：注册 `alarm_clock_*` 模型工具，让「明早七点叫我」「倒计时 25 分钟」直接生效。
 *
 * 说明：刻意不 import `@deepseek-ai/*`，只用 Node 内置模块 —— 插件装在 profile 里时
 * 宿主解析第三方包的 ESM 钩子不保证可用，零依赖最稳。
 */

import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PLUGIN_DIR = dirname(fileURLToPath(import.meta.url))

/** 版本号：跟着 package.json 走（手工同步）。 */
const PACKAGE_VERSION = '1.0.2'

/** Cordis 插件名 —— 与 package.json 的 name、cordis.patch.yml 的行 name 保持一致。 */
export const name = 'dsh-plugin-alarm-clock'

/** Host 硬依赖：HTTP 通道。 */
export const inject = ['webServer']

/** 端点前缀（Client 半侧同一常量）。 */
const API_PREFIX = '/api/dsh-alarm-clock'

/** JSON 请求体上限；上传铃声单独放宽到 24MB（flac/wav 也够用）。 */
const MAX_BODY_BYTES = 512 * 1024
const MAX_UPLOAD_BYTES = 24 * 1024 * 1024

/** 数量上限，防止误操作把面板撑爆。 */
const MAX_ALARMS = 60
const MAX_TIMERS = 12
const MAX_TIMER_CARDS = 24
const MAX_SOUNDS = 40
const MAX_BACKGROUNDS = 20
const MAX_BACKGROUND_BYTES = 12 * 1024 * 1024

/** 倒计时时长范围：至少 1 秒，最长 24 小时。 */
const MIN_TIMER_MS = 1000
const MAX_TIMER_MS = 24 * 60 * 60 * 1000

/** 到点后仍然补响的窗口：进程刚醒/客户端刚连上时不至于错过；超过就当作错过了。 */
const FIRE_GRACE_MS = 5 * 60 * 1000

/** 调度器节拍。500ms 足够准，又不至于太耗。 */
const TICK_MS = 500
const HEARTBEAT_MS = 20 * 1000

/** 内置铃声（真正的音频由 Client 半侧合成，这里只存 id / 名字给两端对齐）。 */
const BUILTIN_SOUNDS = [
  { id: 'classic', name: '经典闹铃' },
  { id: 'chime', name: '晨光铃' },
  { id: 'radar', name: '雷达' },
  { id: 'marimba', name: '木琴' },
  { id: 'sunrise', name: '日出' },
]
const BUILTIN_IDS = new Set(BUILTIN_SOUNDS.map((s) => s.id))
const DEFAULT_SOUND = { kind: 'builtin', id: 'chime' }

/** 支持的音频扩展名 / MIME。 */
const AUDIO_EXT = new Set(['mp3', 'wav', 'ogg', 'oga', 'm4a', 'mp4', 'aac', 'flac', 'opus', 'weba', 'webm'])
const MIME_EXT = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/ogg': 'ogg',
  'audio/vorbis': 'ogg',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/flac': 'flac',
  'audio/x-flac': 'flac',
  'audio/opus': 'opus',
  'audio/webm': 'weba',
}
const EXT_MIME = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  aac: 'audio/aac',
  flac: 'audio/flac',
  opus: 'audio/ogg',
  weba: 'audio/webm',
  webm: 'audio/webm',
}

const REPEATS = ['once', 'daily', 'weekdays', 'custom']
const REPEAT_LABEL = { once: '仅一次', daily: '每天', weekdays: '工作日', custom: '自选' }
const WEEK_LABEL = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

/** 内置背景（真正的 CSS 渐变在 Client 半侧；这里只对齐 id / 名字）。 */
const BUILTIN_BACKGROUNDS = [
  { id: 'midnight', name: '午夜' },
  { id: 'aurora', name: '极光' },
  { id: 'dusk', name: '暮光' },
  { id: 'ocean', name: '深海' },
  { id: 'forest', name: '森林' },
  { id: 'sand', name: '暖砂' },
]
const BUILTIN_BACKGROUND_IDS = new Set(BUILTIN_BACKGROUNDS.map((bg) => bg.id))
const DEFAULT_BACKGROUND = { kind: 'builtin', id: 'midnight' }

/** 1.0 Moonlit 内置壁纸（随插件发布，不在用户数据里重复占空间）。 */
const WALLPAPERS = [
  { id: '01-moonlit-temple-lake', name: '月夜樱花', file: '01-moonlit-temple-lake.png', thumb: '01-moonlit-temple-lake-thumb.webp' },
  { id: '02-dreamy-cherry-blossom-lake', name: '樱湖幻境', file: '02-dreamy-cherry-blossom-lake.webp', thumb: '02-dreamy-cherry-blossom-lake-thumb.webp' },
  { id: '03-moonfall-waterfall', name: '樱花瀑布', file: '03-moonfall-waterfall.png', thumb: '03-moonfall-waterfall-thumb.webp' },
  { id: '04-moonlit-mountain-valley', name: '月光山境', file: '04-moonlit-mountain-valley.webp', thumb: '04-moonlit-mountain-valley-thumb.webp' },
  { id: '05-moonlit-temple-lights', name: '灯火古寺', file: '05-moonlit-temple-lights.png', thumb: '05-moonlit-temple-lights-thumb.webp' },
]
const WALLPAPER_IDS = new Set(WALLPAPERS.map((item) => item.id))
const DEFAULT_WALLPAPER = { kind: 'wallpaper', id: WALLPAPERS[0].id }
const DECORATIONS = new Set(['petal.svg', 'sparkle.svg', 'ornament-divider.svg'])

/** 支持的背景图片扩展名 / MIME。 */
const IMAGE_EXT = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'])
const IMAGE_MIME_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
}
const EXT_IMAGE_MIME = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
}

// ---------------------------------------------------------------------------
// 小工具
// ---------------------------------------------------------------------------

const clampNumber = (value, lo, hi, fallback) => (
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(hi, Math.max(lo, value))
    : fallback
)

const oneLine = (text, max = 60) => {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max)}…` : flat
}

const pad2 = (n) => String(n).padStart(2, '0')

const ymd = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`

const clockLabel = (ms) => {
  const d = new Date(ms)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

/** 把毫秒说成人话（倒计时工具输出用）。 */
const durationWords = (ms) => {
  const total = Math.max(0, Math.round(Number(ms) || 0) / 1000)
  if (total < 60) return `${Math.max(1, Math.round(total))} 秒`
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = Math.floor(total % 60)
  const parts = []
  if (days > 0) parts.push(`${days} 天`)
  if (hours > 0) parts.push(`${hours} 小时`)
  if (minutes > 0) parts.push(`${minutes} 分`)
  if (seconds > 0 && days === 0) parts.push(`${seconds} 秒`)
  return parts.join(' ') || '0 秒'
}

const dayLabel = (ms, now = Date.now()) => {
  const a = new Date(ms)
  const b = new Date(now)
  const startA = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime()
  const startB = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime()
  const days = Math.round((startA - startB) / 86_400_000)
  if (days === 0) return '今天'
  if (days === 1) return '明天'
  if (days === 2) return '后天'
  return `${a.getMonth() + 1} 月 ${a.getDate()} 日`
}

const newAlarmId = () => `a-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const newTimerId = () => `t-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const newTimerCardId = () => `c-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** 合法时间 "HH:MM"（24 小时制），否则 null。 */
const parseTime = (value) => {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(value ?? '').trim())
  return match === null ? null : `${pad2(Number(match[1]))}:${match[2]}`
}

const parseDate = (value) => (
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null
)

/** "1,3,5" / [1,3,5] → [1,3,5]（0=周日）。 */
const parseDays = (value) => {
  const raw = Array.isArray(value)
    ? value
    : String(value ?? '').split(/[\s,，、]+/).filter((part) => part !== '')
  const days = new Set()
  for (const item of raw) {
    const n = Number(item)
    if (Number.isInteger(n) && n >= 0 && n <= 6) days.add(n)
  }
  return [...days].sort((a, b) => a - b)
}

/** 某天是否匹配这个闹钟的重复规则（星期 / 日期都由调用方按闹钟所在时区算好）。 */
function dayMatches(alarm, weekday, dateKey) {
  if (alarm.repeat === 'once') return alarm.date === dateKey
  if (alarm.repeat === 'daily') return true
  if (alarm.repeat === 'weekdays') return weekday >= 1 && weekday <= 5
  return Array.isArray(alarm.days) && alarm.days.includes(weekday)
}

// ----- 时区：Host 侧按闹钟所在地区计算墙上时间 → UTC -----

const DAY_MS = 86_400_000
const hostZoneFormatterCache = new Map()

function hostZoneFormatter(zone) {
  let formatter = hostZoneFormatterCache.get(zone)
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
    hostZoneFormatterCache.set(zone, formatter)
  }
  return formatter
}

function isValidZone(zone) {
  if (zone === 'local') return true
  if (typeof zone !== 'string' || zone.trim() === '') return false
  try {
    hostZoneFormatter(zone).format(0)
    return true
  } catch {
    return false
  }
}

/** 某一时刻在指定时区的墙上时间。zone='local' 表示 Host 本机。 */
function hostZoneParts(zone, now) {
  if (zone === 'local') {
    const d = new Date(now)
    return {
      y: d.getFullYear(),
      m: d.getMonth() + 1,
      d: d.getDate(),
      h: d.getHours(),
      min: d.getMinutes(),
      s: d.getSeconds(),
      weekday: d.getDay(),
      key: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
    }
  }
  const values = {}
  for (const part of hostZoneFormatter(zone).formatToParts(new Date(now))) {
    if (part.type !== 'literal') values[part.type] = part.value
  }
  const y = Number(values.year)
  const m = Number(values.month)
  const d = Number(values.day)
  return {
    y,
    m,
    d,
    h: Number(values.hour),
    min: Number(values.minute),
    s: Number(values.second),
    weekday: new Date(Date.UTC(y, m - 1, d)).getUTCDay(),
    key: `${y}-${pad2(m)}-${pad2(d)}`,
  }
}

/** 某 UTC 时刻在 zone 的偏移（毫秒，东八区 +8h）。 */
function hostZoneOffsetAt(zone, ts) {
  if (zone === 'local') return -new Date(ts).getTimezoneOffset() * 60_000
  const p = hostZoneParts(zone, ts)
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s) - ts
}

function wallDateAdd(y, m, d, delta) {
  const t = new Date(Date.UTC(y, m - 1, d + delta))
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }
}

/**
 * 把一个「地区墙上时间」换成所有可能的 UTC 时间戳（处理夏令时重叠/跳过）。
 * 春季拨快不存在的时刻返回空数组；秋季拨回重叠的时刻返回两个，按时间升序。
 */
function wallToUtcCandidates(zone, y, m, d, h, min) {
  if (zone === 'local') {
    const t = new Date(y, m - 1, d, h, min, 0, 0).getTime()
    const p = hostZoneParts('local', t)
    return p.y === y && p.m === m && p.d === d && p.h === h && p.min === min ? [t] : []
  }
  try {
    const wall = Date.UTC(y, m - 1, d, h, min, 0, 0)
    const offsets = new Set()
    for (const delta of [-3 * DAY_MS, -2 * DAY_MS, -DAY_MS, 0, DAY_MS, 2 * DAY_MS, 3 * DAY_MS]) {
      offsets.add(hostZoneOffsetAt(zone, wall + delta))
    }
    const out = []
    for (const offset of offsets) {
      const t = wall - offset
      if (out.includes(t)) continue
      const p = hostZoneParts(zone, t)
      if (p.y === y && p.m === m && p.d === d && p.h === h && p.min === min) out.push(t)
    }
    out.sort((a, b) => a - b)
    return out
  } catch {
    return []
  }
}

/** 从 now 往后找最近一次响铃时间（毫秒）；找不到返回 null。 */
function nextOccurrence(alarm, now = Date.now()) {
  const time = parseTime(alarm.time)
  if (time === null) return null
  if (alarm.repeat === 'once') {
    const at = onceAt(alarm)
    return at !== null && at > now ? at : null
  }
  const zone = alarm.zone || 'local'
  const [h, m] = time.split(':').map(Number)
  const start = hostZoneParts(zone, now)
  for (let i = 0; i < 370; i += 1) {
    const day = wallDateAdd(start.y, start.m, start.d, i)
    const weekday = new Date(Date.UTC(day.y, day.m - 1, day.d)).getUTCDay()
    const key = `${day.y}-${pad2(day.m)}-${pad2(day.d)}`
    if (!dayMatches(alarm, weekday, key)) continue
    const candidates = wallToUtcCandidates(zone, day.y, day.m, day.d, h, m)
    const found = candidates.find((t) => t > now)
    if (found !== undefined) return found
  }
  return null
}

/** 从 now 往前找最近一次「本该响」的时间；找不到返回 null。 */
function previousOccurrence(alarm, now = Date.now()) {
  const time = parseTime(alarm.time)
  if (time === null) return null
  const zone = alarm.zone || 'local'
  const [h, m] = time.split(':').map(Number)
  const start = hostZoneParts(zone, now)
  for (let i = 0; i < 370; i += 1) {
    const day = wallDateAdd(start.y, start.m, start.d, -i)
    const weekday = new Date(Date.UTC(day.y, day.m - 1, day.d)).getUTCDay()
    const key = `${day.y}-${pad2(day.m)}-${pad2(day.d)}`
    if (!dayMatches(alarm, weekday, key)) continue
    const candidates = wallToUtcCandidates(zone, day.y, day.m, day.d, h, m)
    for (let j = candidates.length - 1; j >= 0; j -= 1) {
      if (candidates[j] <= now) return candidates[j]
    }
  }
  return null
}

/** 「仅一次」闹钟的绝对时间戳（按闹钟所在地区）。 */
function onceAt(alarm) {
  const time = parseTime(alarm.time)
  const date = parseDate(alarm.date)
  if (time === null || date === null) return null
  const [y, mo, d] = date.split('-').map(Number)
  const [h, m] = time.split(':').map(Number)
  const candidates = wallToUtcCandidates(alarm.zone || 'local', y, mo, d, h, m)
  return candidates.length > 0 ? candidates[0] : null
}

/** 仅一次闹钟的默认日期（按闹钟所在地区的今天/明天）。 */
function defaultOnceDate(time, zone = 'local') {
  const now = Date.now()
  const [h, m] = (parseTime(time) || '07:00').split(':').map(Number)
  const parts = hostZoneParts(isValidZone(zone) ? zone : 'local', now)
  const candidates = wallToUtcCandidates(zone, parts.y, parts.m, parts.d, h, m)
  if (candidates.some((t) => t > now)) {
    return `${parts.y}-${pad2(parts.m)}-${pad2(parts.d)}`
  }
  const next = wallDateAdd(parts.y, parts.m, parts.d, 1)
  return `${next.y}-${pad2(next.m)}-${pad2(next.d)}`
}

function dayKeyDiff(targetKey, baseKey) {
  const [ty, tm, td] = targetKey.split('-').map(Number)
  const [by, bm, bd] = baseKey.split('-').map(Number)
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(by, bm - 1, bd)) / DAY_MS)
}

function dayDiffLabel(diff) {
  if (diff === 0) return '今天'
  if (diff === 1) return '明天'
  if (diff === -1) return '昨天'
  return diff > 0 ? `${diff} 天后` : `${-diff} 天前`
}

/** 把重复规则写成人话。 */
function repeatLabel(alarm) {
  if (alarm.repeat === 'once') return '仅一次'
  if (alarm.repeat === 'daily') return '每天'
  if (alarm.repeat === 'weekdays') return '工作日'
  const days = Array.isArray(alarm.days) ? alarm.days : []
  if (days.length === 7) return '每天'
  if (days.length === 0) return '自选（未选）'
  return days.map((d) => WEEK_LABEL[d]).join('、')
}

/** 默认设置。 */
function defaultSettings() {
  return {
    volume: 0.8,
    snoozeMinutes: 5,
    maxRingSeconds: 300,
    background: { ...DEFAULT_BACKGROUND },
    backgroundViews: {},
  }
}

function sanitizeSettings(raw) {
  const src = raw !== null && typeof raw === 'object' ? raw : {}
  return {
    volume: clampNumber(src.volume, 0, 1, 0.8),
    snoozeMinutes: Math.round(clampNumber(src.snoozeMinutes, 1, 60, 5)),
    maxRingSeconds: Math.round(clampNumber(src.maxRingSeconds, 30, 1800, 300)),
    background: { ...DEFAULT_BACKGROUND },
    backgroundViews: {},
  }
}

function defaultBackgroundView() {
  return { x: 50, y: 50, zoom: 100, fit: 'cover' }
}

function sanitizeBackgroundView(raw) {
  const src = raw !== null && typeof raw === 'object' ? raw : {}
  return {
    x: Math.round(clampNumber(Number(src.x), 0, 100, 50)),
    y: Math.round(clampNumber(Number(src.y), 0, 100, 50)),
    zoom: Math.round(clampNumber(Number(src.zoom), 100, 300, 100)),
    fit: src.fit === 'contain' ? 'contain' : 'cover',
  }
}

function backgroundKey(background) {
  if (background === null || background === undefined) return 'builtin:midnight'
  return `${background.kind}:${background.id}`
}

function sanitizeBackgroundViews(raw, backgroundIds) {
  const out = {}
  if (raw === null || typeof raw !== 'object') return out
  for (const [key, value] of Object.entries(raw)) {
    const [kind, id] = String(key).split(':')
    if (kind === 'builtin' && BUILTIN_BACKGROUND_IDS.has(id)) {
      out[key] = sanitizeBackgroundView(value)
    } else if (kind === 'wallpaper' && WALLPAPER_IDS.has(id)) {
      out[key] = sanitizeBackgroundView(value)
    } else if (kind === 'file' && backgroundIds.has(id)) {
      out[key] = sanitizeBackgroundView(value)
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// 插件入口
// ---------------------------------------------------------------------------

export function apply(ctx, config) {
  const cfg = config !== null && typeof config === 'object' ? config : {}
  const home = String(process.env.DSH_HOME || '').trim() || join(homedir(), '.dsh')
  const storePath = typeof cfg.storePath === 'string' && cfg.storePath.trim() !== ''
    ? cfg.storePath.trim()
    : join(home, 'alarm-clock.json')
  const soundsDir = join(storePath.replace(/\.json$/i, ''), 'sounds')
  const backgroundsDir = join(storePath.replace(/\.json$/i, ''), 'backgrounds')

  /** 进程内唯一状态。 */
  let state = load()
  /** 只增的修订号：客户端据此判断要不要重绘。 */
  let revision = Number.isFinite(state.revision) ? state.revision : 0
  delete state.revision
  /** SSE 连接。 */
  const clients = new Set()
  /** 上一次写盘失败时的提示（避免每秒刷屏）。 */
  let lastSaveError = ''

  applySeedsIfNeeded()

  // -------------------------------------------------------------------
  // 读写
  // -------------------------------------------------------------------

  function load() {
    try {
      if (!existsSync(storePath)) return sanitizeState({})
      const text = readFileSync(storePath, 'utf8')
      if (text.trim() === '') return sanitizeState({})
      return sanitizeState(JSON.parse(text))
    } catch (error) {
      // 坏文件先备份再当空状态，别让下一次保存把用户原来的闹钟永远覆盖掉。
      try {
        if (existsSync(storePath)) renameSync(storePath, `${storePath}.corrupt-${Date.now()}`)
      } catch { /* 备份失败也不阻塞启动 */ }
      console.error(`[dsh-plugin-alarm-clock] 读取 ${storePath} 失败，已备份坏文件并使用空状态：${error?.message || error}`)
      return sanitizeState({})
    }
  }

  function soundFileOf(sound) {
    return join(soundsDir, `${sound.id}.${sound.ext}`)
  }

  function backgroundFileOf(background) {
    return join(backgroundsDir, `${background.id}.${background.ext}`)
  }

  /** 首次使用时给 3 张倒计时卡片 + 1 张关闭的示例闹钟；已有数据只补 seed 标记。 */
  function applySeedsIfNeeded() {
    if (cfg.seed === false) return
    if (state.seededAt !== null) return
    const empty = state.alarms.length === 0 && state.timers.length === 0 && state.timerCards.length === 0
    if (!empty) {
      // 老用户已经有内容，不插入示例；打标后即使以后删空也不重复生成。
      state.seededAt = Date.now()
      return
    }
    const now = Date.now()
    state.settings.background = { ...DEFAULT_WALLPAPER }
    const cards = [
      { label: '番茄钟', totalMs: 25 * 60_000, sound: { kind: 'builtin', id: 'chime' }, background: { kind: 'builtin', id: 'aurora' }, remindBeforeMinutes: 5 },
      { label: '泡面', totalMs: 5 * 60_000, sound: { kind: 'builtin', id: 'marimba' }, background: { kind: 'builtin', id: 'dusk' }, remindBeforeMinutes: 0 },
      { label: '午休', totalMs: 20 * 60_000, sound: { kind: 'builtin', id: 'sunrise' }, background: { kind: 'builtin', id: 'forest' }, remindBeforeMinutes: 5 },
    ]
    for (const card of cards) {
      state.timerCards.push({
        id: newTimerCardId(),
        label: card.label,
        totalMs: card.totalMs,
        sound: card.sound,
        background: card.background,
        remindBeforeMinutes: card.remindBeforeMinutes,
        createdAt: now,
        updatedAt: now,
      })
    }
    state.alarms.push({
      id: newAlarmId(),
      label: '早起',
      time: '07:30',
      zone: 'local',
      repeat: 'weekdays',
      days: [1, 2, 3, 4, 5],
      date: null,
      enabled: false,
      sound: { kind: 'builtin', id: 'chime' },
      background: { kind: 'builtin', id: 'ocean' },
      volume: null,
      snoozeMinutes: 5,
      remindBeforeMinutes: 10,
      lastRemindFor: null,
      createdAt: now,
      updatedAt: now,
      scheduleChangedAt: now,
      lastFiredAt: null,
      snoozeUntil: null,
      snoozeRound: 0,
      missedAt: null,
      firedDate: null,
    })
    state.seededAt = now
    save()
  }

  function sanitizeState(raw) {
    const src = raw !== null && typeof raw === 'object' ? raw : {}
    const settings = sanitizeSettings(src.settings)

    // 先收铃声：自定义闹钟引用的文件必须真实存在，否则回退到内置铃。
    const sounds = []
    if (Array.isArray(src.sounds)) {
      for (const item of src.sounds) {
        if (sounds.length >= MAX_SOUNDS) break
        if (item === null || typeof item !== 'object') continue
        const id = typeof item.id === 'string' && /^s-[a-z0-9]+$/.test(item.id) ? item.id : null
        const ext = typeof item.ext === 'string' && AUDIO_EXT.has(item.ext) ? item.ext : null
        if (id === null || ext === null) continue
        const file = join(soundsDir, `${id}.${ext}`)
        if (!existsSync(file)) continue
        let bytes = 0
        try { bytes = statSync(file).size } catch { continue }
        sounds.push({
          id,
          name: oneLine(item.name, 60) || `铃声 ${id.slice(-4)}`,
          ext,
          mime: typeof item.mime === 'string' && item.mime !== '' ? item.mime : (EXT_MIME[ext] || 'application/octet-stream'),
          bytes,
          createdAt: Number.isFinite(item.createdAt) ? item.createdAt : Date.now(),
        })
      }
    }
    const soundIds = new Set(sounds.map((s) => s.id))

    // 自定义背景图片。
    const backgrounds = []
    if (Array.isArray(src.backgrounds)) {
      for (const item of src.backgrounds) {
        if (backgrounds.length >= MAX_BACKGROUNDS) break
        if (item === null || typeof item !== 'object') continue
        const id = typeof item.id === 'string' && /^bg-[a-z0-9]+$/.test(item.id) ? item.id : null
        const ext = typeof item.ext === 'string' && IMAGE_EXT.has(item.ext) ? item.ext : null
        if (id === null || ext === null) continue
        const file = join(backgroundsDir, `${id}.${ext}`)
        if (!existsSync(file)) continue
        let bytes = 0
        try { bytes = statSync(file).size } catch { continue }
        backgrounds.push({
          id,
          name: oneLine(item.name, 60) || `背景 ${id.slice(-4)}`,
          ext,
          mime: typeof item.mime === 'string' && item.mime !== '' ? item.mime : (EXT_IMAGE_MIME[ext] || 'application/octet-stream'),
          bytes,
          createdAt: Number.isFinite(item.createdAt) ? item.createdAt : Date.now(),
        })
      }
    }
    const backgroundIds = new Set(backgrounds.map((bg) => bg.id))
    settings.background = sanitizeBackground(src.settings?.background, backgroundIds)
    settings.backgroundViews = sanitizeBackgroundViews(src.settings?.backgroundViews, backgroundIds)

    // 再收闹钟。
    const alarms = []
    if (Array.isArray(src.alarms)) {
      for (const item of src.alarms) {
        if (alarms.length >= MAX_ALARMS) break
        const alarm = sanitizeAlarm(item, soundIds, settings, backgroundIds)
        if (alarm !== null) alarms.push(alarm)
      }
    }

    // 倒计时（可同时多个）。
    const timers = []
    if (Array.isArray(src.timers)) {
      for (const item of src.timers) {
        if (timers.length >= MAX_TIMERS) break
        const timer = sanitizeTimer(item, soundIds, settings, backgroundIds)
        if (timer !== null) timers.push(timer)
      }
    }

    // 可复用的倒计时卡片。
    const timerCards = []
    if (Array.isArray(src.timerCards)) {
      for (const item of src.timerCards) {
        if (timerCards.length >= MAX_TIMER_CARDS) break
        const card = sanitizeTimerCard(item, soundIds, backgroundIds)
        if (card !== null) timerCards.push(card)
      }
    }

    const ringing = sanitizeRinging(src.ringing, alarms, soundIds, timers, settings)
    // 已经响过、又没挂在响铃状态上的倒计时不保留（避免越积越多）。
    const keptTimers = timers.filter((timer) => (
      timer.firedAt === null || (ringing !== null && ringing.timerId === timer.id)
    ))

    return {
      version: 1,
      alarms,
      timers: keptTimers,
      timerCards,
      sounds,
      backgrounds,
      settings,
      ringing,
      seededAt: Number.isFinite(src.seededAt) ? src.seededAt : null,
      revision: Number.isFinite(src.revision) ? src.revision : 0,
    }
  }

  function sanitizeAlarm(item, soundIds, settings, backgroundIds) {
    if (item === null || typeof item !== 'object') return null
    const time = parseTime(item.time)
    if (time === null) return null
    let repeat = REPEATS.includes(item.repeat) ? item.repeat : 'daily'
    let days = parseDays(item.days)
    if (repeat === 'custom' && days.length === 0) days = [1, 2, 3, 4, 5]
    const zone = isValidZone(item.zone) ? item.zone : 'local'
    let date = repeat === 'once' ? (parseDate(item.date) || defaultOnceDate(time, zone)) : null

    const sound = sanitizeSound(item.sound, soundIds) || { ...DEFAULT_SOUND }
    const volume = item.volume === null || item.volume === undefined ? null : clampNumber(item.volume, 0, 1, settings.volume)

    return {
      id: typeof item.id === 'string' && /^a-[a-z0-9]{3,40}$/.test(item.id) ? item.id : newAlarmId(),
      label: oneLine(item.label, 80) || '闹钟',
      time,
      zone,
      repeat,
      days,
      date,
      enabled: item.enabled !== false,
      sound,
      background: sanitizeOptionalBackground(item.background, backgroundIds),
      volume,
      snoozeMinutes: Math.round(clampNumber(item.snoozeMinutes, 1, 60, settings.snoozeMinutes)),
      remindBeforeMinutes: Math.round(clampNumber(item.remindBeforeMinutes, 0, 1440, 0)),
      lastRemindFor: Number.isFinite(item.lastRemindFor) ? item.lastRemindFor : null,
      createdAt: Number.isFinite(item.createdAt) ? item.createdAt : Date.now(),
      updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : Date.now(),
      scheduleChangedAt: Number.isFinite(item.scheduleChangedAt)
        ? item.scheduleChangedAt
        : (Number.isFinite(item.createdAt) ? item.createdAt : Date.now()),
      lastFiredAt: Number.isFinite(item.lastFiredAt) ? item.lastFiredAt : null,
      snoozeUntil: Number.isFinite(item.snoozeUntil) ? item.snoozeUntil : null,
      snoozeRound: Math.round(clampNumber(item.snoozeRound, 0, 99, 0)),
      missedAt: Number.isFinite(item.missedAt) ? item.missedAt : null,
      firedDate: typeof item.firedDate === 'string' ? item.firedDate : null,
    }
  }

  /** 倒计时（计时器）：到点由 tick() 触发响铃；暂停时用 pausedRemainingMs 记剩余。 */
  function sanitizeTimer(item, soundIds, settings, backgroundIds) {
    if (item === null || typeof item !== 'object') return null
    const totalMs = Math.round(clampNumber(Number(item.totalMs), MIN_TIMER_MS, MAX_TIMER_MS, 0))
    if (totalMs < MIN_TIMER_MS) return null
    const paused = item.paused === true
    const firedAt = Number.isFinite(item.firedAt) ? item.firedAt : null
    let endAt = Number.isFinite(item.endAt) ? item.endAt : null
    let pausedRemainingMs = Number.isFinite(item.pausedRemainingMs)
      ? Math.round(clampNumber(Number(item.pausedRemainingMs), 0, totalMs, totalMs))
      : null
    if (paused) {
      if (pausedRemainingMs === null) pausedRemainingMs = totalMs
      endAt = null
    } else {
      if (endAt === null) return null
      // 过期太久又没响过：多半是 DSH 关了很久，直接丢掉，别一启动就炸响。
      if (firedAt === null && endAt < Date.now() - FIRE_GRACE_MS) return null
    }
    const sound = sanitizeSound(item.sound, soundIds) || { ...DEFAULT_SOUND }
    const volume = item.volume === null || item.volume === undefined
      ? null
      : clampNumber(item.volume, 0, 1, settings.volume)
    return {
      id: typeof item.id === 'string' && /^t-[a-z0-9]{3,40}$/.test(item.id) ? item.id : newTimerId(),
      cardId: typeof item.cardId === 'string' && /^c-[a-z0-9]{3,40}$/.test(item.cardId) ? item.cardId : null,
      label: oneLine(item.label, 80) || '倒计时',
      sound,
      background: sanitizeBackground(item.background, backgroundIds),
      volume,
      totalMs,
      endAt,
      pausedRemainingMs,
      paused,
      firedAt,
      remindBeforeMinutes: Math.round(clampNumber(item.remindBeforeMinutes, 0, 1440, 0)),
      remindedFor: Number.isFinite(item.remindedFor) ? item.remindedFor : null,
      round: Math.round(clampNumber(item.round, 1, 99, 1)),
      createdAt: Number.isFinite(item.createdAt) ? item.createdAt : Date.now(),
      updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : Date.now(),
    }
  }

  /** 可复用倒计时卡片：只存配置，点一次才生成一个 running timer。 */
  function sanitizeTimerCard(item, soundIds, backgroundIds) {
    if (item === null || typeof item !== 'object') return null
    const totalMs = Math.round(clampNumber(Number(item.totalMs), MIN_TIMER_MS, MAX_TIMER_MS, 0))
    if (totalMs < MIN_TIMER_MS) return null
    return {
      id: typeof item.id === 'string' && /^c-[a-z0-9]{3,40}$/.test(item.id) ? item.id : newTimerCardId(),
      label: oneLine(item.label, 80) || '倒计时',
      totalMs,
      sound: sanitizeSound(item.sound, soundIds) || { ...DEFAULT_SOUND },
      background: sanitizeBackground(item.background, backgroundIds),
      remindBeforeMinutes: Math.round(clampNumber(item.remindBeforeMinutes, 0, 1440, 0)),
      createdAt: Number.isFinite(item.createdAt) ? item.createdAt : Date.now(),
      updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : Date.now(),
    }
  }

  function sanitizeSound(input, soundIds) {
    if (input === null || typeof input !== 'object') return null
    if (input.kind === 'file') {
      return typeof input.id === 'string' && soundIds.has(input.id) ? { kind: 'file', id: input.id } : null
    }
    if (input.kind === 'builtin' && BUILTIN_IDS.has(input.id)) return { kind: 'builtin', id: input.id }
    return null
  }

  function sanitizeBackground(input, backgroundIds) {
    if (input !== null && typeof input === 'object') {
      if (input.kind === 'file' && typeof input.id === 'string' && backgroundIds.has(input.id)) {
        return { kind: 'file', id: input.id }
      }
      if (input.kind === 'builtin' && BUILTIN_BACKGROUND_IDS.has(input.id)) {
        return { kind: 'builtin', id: input.id }
      }
      if (input.kind === 'wallpaper' && WALLPAPER_IDS.has(input.id)) {
        return { kind: 'wallpaper', id: input.id }
      }
    }
    return { ...DEFAULT_BACKGROUND }
  }

  /** 可选背景：闹钟不设背景时返回 null，卡片显示主题渐变。 */
  function sanitizeOptionalBackground(input, backgroundIds) {
    if (input === null || input === undefined) return null
    if (typeof input !== 'object') return null
    if (input.kind === 'file' && typeof input.id === 'string' && backgroundIds.has(input.id)) {
      return { kind: 'file', id: input.id }
    }
    if (input.kind === 'builtin' && BUILTIN_BACKGROUND_IDS.has(input.id)) {
      return { kind: 'builtin', id: input.id }
    }
    if (input.kind === 'wallpaper' && WALLPAPER_IDS.has(input.id)) {
      return { kind: 'wallpaper', id: input.id }
    }
    return null
  }

  function sanitizeRinging(input, alarms, soundIds, timers, settings) {
    if (input === null || typeof input !== 'object') return null
    if (!Number.isFinite(input.startedAt)) return null
    const alarm = alarms.find((a) => a.id === input.alarmId) || null
    const timer = typeof input.timerId === 'string'
      ? (timers.find((t) => t.id === input.timerId) || null)
      : null
    const isTest = input.isTest === true
    if (alarm === null && timer === null && !isTest) return null
    const kind = timer !== null ? 'timer' : (isTest ? 'test' : 'alarm')
    const fallbackSound = timer !== null ? timer.sound : (alarm !== null ? alarm.sound : { ...DEFAULT_SOUND })
    const sound = sanitizeSound(input.sound, soundIds) || fallbackSound
    const quietAt = Number.isFinite(input.quietAt) ? input.quietAt : input.startedAt + 300_000
    const volumeFallback = timer !== null && timer.volume !== null
      ? timer.volume
      : (settings !== null && settings !== undefined ? settings.volume : 0.8)
    return {
      id: typeof input.id === 'string' ? input.id : `r-${Date.now().toString(36)}`,
      alarmId: alarm !== null ? alarm.id : null,
      timerId: timer !== null ? timer.id : null,
      kind,
      isTest,
      zone: alarm !== null ? alarm.zone : 'local',
      label: oneLine(input.label, 80) || (timer !== null ? timer.label : (alarm !== null ? alarm.label : '测试响铃')),
      sound,
      volume: clampNumber(input.volume, 0, 1, volumeFallback),
      scheduledAt: Number.isFinite(input.scheduledAt) ? input.scheduledAt : input.startedAt,
      startedAt: input.startedAt,
      quietAt,
      quiet: input.quiet === true || Date.now() >= quietAt,
      round: Math.round(clampNumber(input.round, 1, 99, 1)),
    }
  }

  /** 落盘：先写 tmp 再 rename，进程被强杀也不会留下半截 JSON。 */
  function save() {
    try {
      mkdirSync(join(storePath.replace(/\.json$/i, '')), { recursive: true })
      revision += 1
      const payload = JSON.stringify({
        version: 1,
        app: 'dsh-plugin-alarm-clock',
        packageVersion: PACKAGE_VERSION,
        savedAt: Date.now(),
        revision,
        alarms: state.alarms,
        timers: state.timers,
        timerCards: state.timerCards,
        sounds: state.sounds,
        backgrounds: state.backgrounds,
        settings: state.settings,
        ringing: state.ringing,
        seededAt: state.seededAt || null,
      })
      const tmp = `${storePath}.tmp`
      writeFileSync(tmp, payload, 'utf8')
      renameSync(tmp, storePath)
      lastSaveError = ''
    } catch (error) {
      const message = error?.message || String(error)
      if (message !== lastSaveError) {
        lastSaveError = message
        console.error(`[dsh-plugin-alarm-clock] 写盘失败（${storePath}）：${message}`)
      }
    }
  }

  // -------------------------------------------------------------------
  // 视图
  // -------------------------------------------------------------------

  function soundView(sound) {
    if (sound.kind === 'builtin') {
      const preset = BUILTIN_SOUNDS.find((s) => s.id === sound.id) || BUILTIN_SOUNDS[0]
      return { kind: 'builtin', id: preset.id, name: preset.name }
    }
    const file = state.sounds.find((s) => s.id === sound.id)
    if (file === undefined) {
      const preset = BUILTIN_SOUNDS.find((s) => s.id === 'chime')
      return { kind: 'builtin', id: preset.id, name: preset.name }
    }
    return {
      kind: 'file',
      id: file.id,
      name: file.name,
      url: `${API_PREFIX}/sounds/${file.id}?v=${file.createdAt}`,
      mime: file.mime,
      bytes: file.bytes,
    }
  }

  function backgroundView(background) {
    const view = state.settings.backgroundViews[backgroundKey(background)] || defaultBackgroundView()
    if (background !== null && background !== undefined && background.kind === 'wallpaper' && WALLPAPER_IDS.has(background.id)) {
      const paper = WALLPAPERS.find((item) => item.id === background.id) || WALLPAPERS[0]
      return {
        kind: 'wallpaper',
        id: paper.id,
        name: paper.name,
        url: `${API_PREFIX}/wallpapers/${paper.file}`,
        thumb: `${API_PREFIX}/wallpapers/${paper.thumb}`,
        view,
      }
    }
    if (background !== null && background !== undefined && background.kind === 'builtin') {
      const preset = BUILTIN_BACKGROUNDS.find((bg) => bg.id === background.id) || BUILTIN_BACKGROUNDS[0]
      return { kind: 'builtin', id: preset.id, name: preset.name, view }
    }
    const file = background !== null && background !== undefined
      ? state.backgrounds.find((bg) => bg.id === background.id)
      : undefined
    if (file === undefined) {
      const preset = BUILTIN_BACKGROUNDS[0]
      return { kind: 'builtin', id: preset.id, name: preset.name, view }
    }
    return {
      kind: 'file',
      id: file.id,
      name: file.name,
      url: `${API_PREFIX}/backgrounds/${file.id}?v=${file.createdAt}`,
      mime: file.mime,
      bytes: file.bytes,
      view,
    }
  }

  function alarmView(alarm, now = Date.now()) {
    const next = alarm.enabled
      ? (alarm.snoozeUntil !== null && alarm.snoozeUntil > now ? alarm.snoozeUntil : nextOccurrence(alarm, now))
      : null
    return {
      id: alarm.id,
      label: alarm.label,
      time: alarm.time,
      zone: alarm.zone,
      repeat: alarm.repeat,
      repeatLabel: repeatLabel(alarm),
      days: alarm.days,
      date: alarm.date,
      enabled: alarm.enabled,
      sound: soundView(alarm.sound),
      background: alarm.background === null ? null : backgroundView(alarm.background),
      volume: alarm.volume,
      snoozeMinutes: alarm.snoozeMinutes,
      remindBeforeMinutes: alarm.remindBeforeMinutes,
      nextAt: next,
      snoozedUntil: alarm.enabled && alarm.snoozeUntil !== null && alarm.snoozeUntil > now ? alarm.snoozeUntil : null,
      lastFiredAt: alarm.lastFiredAt,
      missedAt: alarm.missedAt,
      createdAt: alarm.createdAt,
    }
  }

  function timerView(timer, now = Date.now()) {
    let remainingMs
    if (timer.paused) remainingMs = timer.pausedRemainingMs === null ? timer.totalMs : timer.pausedRemainingMs
    else if (timer.firedAt !== null) remainingMs = 0
    else remainingMs = Math.max(0, (timer.endAt === null ? now : timer.endAt) - now)
    return {
      id: timer.id,
      cardId: timer.cardId,
      label: timer.label,
      totalMs: timer.totalMs,
      remainingMs,
      endAt: timer.paused || timer.firedAt !== null ? null : timer.endAt,
      paused: timer.paused,
      fired: timer.firedAt !== null,
      round: timer.round,
      sound: soundView(timer.sound),
      background: backgroundView(timer.background),
      volume: timer.volume,
      remindBeforeMinutes: timer.remindBeforeMinutes,
      createdAt: timer.createdAt,
      updatedAt: timer.updatedAt,
    }
  }

  function timerCardView(card) {
    return {
      id: card.id,
      label: card.label,
      totalMs: card.totalMs,
      sound: soundView(card.sound),
      background: backgroundView(card.background),
      remindBeforeMinutes: card.remindBeforeMinutes,
      createdAt: card.createdAt,
      updatedAt: card.updatedAt,
    }
  }

  function ringingView() {
    if (state.ringing === null) return null
    return {
      id: state.ringing.id,
      alarmId: state.ringing.alarmId,
      timerId: state.ringing.timerId === undefined ? null : state.ringing.timerId,
      kind: state.ringing.kind || (state.ringing.isTest === true ? 'test' : 'alarm'),
      isTest: state.ringing.isTest,
      zone: state.ringing.zone || 'local',
      label: state.ringing.label,
      sound: soundView(state.ringing.sound),
      volume: state.ringing.volume,
      scheduledAt: state.ringing.scheduledAt,
      startedAt: state.ringing.startedAt,
      quiet: state.ringing.quiet,
      quietAt: state.ringing.quietAt,
      round: state.ringing.round,
    }
  }

  function snapshot() {
    const now = Date.now()
    return {
      version: 1,
      packageVersion: PACKAGE_VERSION,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'local',
      storePath,
      soundsDir,
      backgroundsDir,
      serverTime: now,
      revision,
      alarms: state.alarms
        .slice()
        .sort((a, b) => a.time.localeCompare(b.time))
        .map((alarm) => alarmView(alarm, now)),
      timers: state.timers
        .slice()
        .sort((a, b) => timerView(a, now).remainingMs - timerView(b, now).remainingMs)
        .map((timer) => timerView(timer, now)),
      timerCards: state.timerCards.map(timerCardView),
      capabilities: { timerCards: true, reminders: true, alarmBackground: true, wallpapers: true },
      wallpapers: WALLPAPERS.map((item) => ({
        id: item.id,
        name: item.name,
        url: `${API_PREFIX}/wallpapers/${item.file}`,
        thumb: `${API_PREFIX}/wallpapers/${item.thumb}`,
      })),
      sounds: state.sounds.map((sound) => ({
        id: sound.id,
        name: sound.name,
        ext: sound.ext,
        mime: sound.mime,
        bytes: sound.bytes,
        createdAt: sound.createdAt,
        url: `${API_PREFIX}/sounds/${sound.id}?v=${sound.createdAt}`,
      })),
      backgrounds: state.backgrounds.map((bg) => ({
        id: bg.id,
        name: bg.name,
        ext: bg.ext,
        mime: bg.mime,
        bytes: bg.bytes,
        createdAt: bg.createdAt,
        url: `${API_PREFIX}/backgrounds/${bg.id}?v=${bg.createdAt}`,
      })),
      background: backgroundView(state.settings.background),
      builtinBackgrounds: BUILTIN_BACKGROUNDS,
      settings: {
        volume: state.settings.volume,
        snoozeMinutes: state.settings.snoozeMinutes,
        maxRingSeconds: state.settings.maxRingSeconds,
      },
      ringing: ringingView(),
      builtins: BUILTIN_SOUNDS,
      limits: {
        alarms: MAX_ALARMS,
        timers: MAX_TIMERS,
        timerCards: MAX_TIMER_CARDS,
        sounds: MAX_SOUNDS,
        backgrounds: MAX_BACKGROUNDS,
        uploadBytes: MAX_UPLOAD_BYTES,
        backgroundUploadBytes: MAX_BACKGROUND_BYTES,
      },
    }
  }

  // -------------------------------------------------------------------
  // 变更
  // -------------------------------------------------------------------

  function commit(event) {
    save()
    broadcast(event !== undefined ? event : { type: 'state', state: snapshot() })
  }

  function findAlarm(id) {
    return state.alarms.find((alarm) => alarm.id === id) || null
  }

  function normalizeSoundInput(input) {
    if (input === undefined || input === null) return undefined
    if (typeof input === 'string') {
      const text = input.trim()
      if (BUILTIN_IDS.has(text)) return { kind: 'builtin', id: text }
      const file = state.sounds.find((s) => s.id === text || s.name === text)
      if (file !== undefined) return { kind: 'file', id: file.id }
      return null
    }
    return sanitizeSound(input, new Set(state.sounds.map((s) => s.id)))
  }

  /** 只改标签/音量时不要重置 lastFiredAt 或顺延「仅一次」的日期。 */
  function scheduleTouched(input, base) {
    if (base === null || base === undefined) return true
    const src = input !== null && typeof input === 'object' ? input : {}
    if (src.zone !== undefined && src.zone !== base.zone) return true
    if (src.time !== undefined && parseTime(src.time) !== base.time) return true
    if (src.repeat !== undefined && REPEATS.includes(src.repeat) && src.repeat !== base.repeat) return true
    if (src.days !== undefined && parseDays(src.days).join(',') !== (Array.isArray(base.days) ? base.days : []).join(',')) return true
    if (src.date !== undefined && parseDate(src.date) !== base.date) return true
    return false
  }

  function alarmFromInput(input, base) {
    const src = input !== null && typeof input === 'object' ? input : {}
    const time = parseTime(src.time !== undefined ? src.time : base?.time)
    if (time === null) throw new Error('时间格式应为 HH:MM（24 小时制）')
    const zoneRaw = src.zone !== undefined ? src.zone : (base?.zone || 'local')
    const zone = String(zoneRaw || 'local')
    if (!isValidZone(zone)) throw new Error(`不认识的时区：${zone}。请用 local 或 IANA 名称，例如 America/New_York`)
    const repeat = REPEATS.includes(src.repeat) ? src.repeat : (base?.repeat || 'daily')
    let days = src.days !== undefined ? parseDays(src.days) : (base?.days ? [...base.days] : [1, 2, 3, 4, 5])
    if (repeat === 'custom' && days.length === 0) days = [1, 2, 3, 4, 5]
    let date = repeat === 'once'
      ? (parseDate(src.date !== undefined ? src.date : base?.date) || defaultOnceDate(time, zone))
      : null
    // 改时区/时间/日期/重复时若「仅一次」已经过期，自动顺延到下一次；只改标签不要偷偷改日期。
    if (repeat === 'once' && scheduleTouched(src, base)) {
      const at = onceAt({ time, date, zone })
      if (at !== null && at <= Date.now()) date = defaultOnceDate(time, zone)
    }
    const soundRaw = src.sound !== undefined ? src.sound : base?.sound
    const sound = soundRaw === undefined ? { ...DEFAULT_SOUND } : normalizeSoundInput(soundRaw)
    if (sound === null || sound === undefined) {
      const names = [...BUILTIN_SOUNDS.map((s) => `${s.id}（${s.name}）`), ...state.sounds.map((s) => `${s.id}（${s.name}）`)].join('、')
      throw new Error(`找不到这个铃声：${JSON.stringify(soundRaw)}。可用：${names}`)
    }
    const backgroundIds = new Set(state.backgrounds.map((bg) => bg.id))
    return {
      label: oneLine(src.label !== undefined ? src.label : base?.label, 80) || '闹钟',
      time,
      zone,
      repeat,
      days,
      date,
      enabled: src.enabled !== undefined ? src.enabled !== false : (base?.enabled ?? true),
      sound,
      background: src.background === undefined
        ? (base?.background ?? null)
        : sanitizeOptionalBackground(src.background, backgroundIds),
      volume: src.volume === undefined
        ? (base?.volume ?? null)
        : (src.volume === null ? null : clampNumber(Number(src.volume), 0, 1, state.settings.volume)),
      snoozeMinutes: Math.round(clampNumber(
        src.snoozeMinutes !== undefined ? Number(src.snoozeMinutes) : base?.snoozeMinutes,
        1, 60, state.settings.snoozeMinutes,
      )),
      remindBeforeMinutes: Math.round(clampNumber(
        src.remindBeforeMinutes !== undefined ? Number(src.remindBeforeMinutes) : base?.remindBeforeMinutes,
        0, 1440, 0,
      )),
    }
  }

  function createAlarm(input) {
    if (state.alarms.length >= MAX_ALARMS) throw new Error(`最多 ${MAX_ALARMS} 个闹钟，先删掉一个吧`)
    const now = Date.now()
    const fields = alarmFromInput(input, null)
    const alarm = {
      id: newAlarmId(),
      ...fields,
      createdAt: now,
      updatedAt: now,
      scheduleChangedAt: now,
      lastFiredAt: null,
      snoozeUntil: null,
      snoozeRound: 0,
      missedAt: null,
      firedDate: null,
      lastRemindFor: null,
    }
    state.alarms.push(alarm)
    commit()
    return alarm
  }

  function updateAlarm(id, input) {
    const alarm = findAlarm(id)
    if (alarm === null) throw new Error(`没有 id 为 ${id} 的闹钟`)
    const fields = alarmFromInput(input, alarm)
    const touched = scheduleTouched(input, alarm)
    const prevRemind = alarm.remindBeforeMinutes
    Object.assign(alarm, fields, { updatedAt: Date.now() })
    if (alarm.remindBeforeMinutes !== prevRemind) alarm.lastRemindFor = null
    // 时间/重复规则真的变了，贪睡作废；重新启用时也清掉上一次的错过标记。
    if (touched) {
      alarm.snoozeUntil = null
      alarm.lastFiredAt = null
      alarm.lastRemindFor = null
      alarm.scheduleChangedAt = Date.now()
    }
    if (input?.enabled !== undefined && input.enabled !== false) alarm.missedAt = null
    commit()
    return alarm
  }

  function removeAlarm(id) {
    const index = state.alarms.findIndex((alarm) => alarm.id === id)
    if (index === -1) throw new Error(`没有 id 为 ${id} 的闹钟`)
    state.alarms.splice(index, 1)
    if (state.ringing !== null && state.ringing.alarmId === id) state.ringing = null
    commit()
  }

  function toggleAlarm(id, enabled) {
    const alarm = findAlarm(id)
    if (alarm === null) throw new Error(`没有 id 为 ${id} 的闹钟`)
    alarm.enabled = enabled !== false
    alarm.snoozeUntil = null
    alarm.lastFiredAt = null
    alarm.lastRemindFor = null
    alarm.scheduleChangedAt = Date.now()
    if (alarm.enabled) alarm.missedAt = null
    if (alarm.enabled && alarm.repeat === 'once') {
      const at = onceAt(alarm)
      if (at !== null && at <= Date.now()) alarm.date = defaultOnceDate(alarm.time, alarm.zone)
    }
    alarm.updatedAt = Date.now()
    commit()
    return alarm
  }

  // ----- 倒计时（计时器） -----

  function findTimer(id) {
    return state.timers.find((timer) => timer.id === id) || null
  }

  function requireTimer(id) {
    const timer = findTimer(String(id || ''))
    if (timer === null) throw new Error(`没有 id 为 ${id} 的倒计时`)
    return timer
  }

  /** 支持 minutes + seconds，或直接 durationMs；夹在 1 秒到 24 小时之间。 */
  function timerDurationMs(input) {
    const src = input !== null && typeof input === 'object' ? input : {}
    const seconds = Number(src.seconds)
    const minutes = Number(src.minutes)
    const durationMs = Number(src.durationMs)
    let total = 0
    if (Number.isFinite(durationMs) && durationMs > 0) total = durationMs
    else total = (Number.isFinite(minutes) ? minutes : 0) * 60_000 + (Number.isFinite(seconds) ? seconds : 0) * 1000
    if (!(total >= MIN_TIMER_MS)) throw new Error('倒计时要至少 1 秒')
    if (total > MAX_TIMER_MS) throw new Error('倒计时最长 24 小时')
    return Math.round(total)
  }

  function startTimer(input) {
    if (state.timers.length >= MAX_TIMERS) throw new Error(`最多同时 ${MAX_TIMERS} 个倒计时，先取消一个`)
    const src = input !== null && typeof input === 'object' ? input : {}
    const cardId = typeof src.cardId === 'string' && src.cardId !== '' ? src.cardId : ''
    const card = cardId === '' ? null : (state.timerCards.find((item) => item.id === cardId) || null)
    if (cardId !== '' && card === null) throw new Error('没有这张倒计时卡片')
    const hasOwnDuration = src.minutes !== undefined || src.seconds !== undefined || src.durationMs !== undefined
    const totalMs = card !== null && !hasOwnDuration ? card.totalMs : timerDurationMs(src)
    const soundInput = src.sound !== undefined ? src.sound : (card !== null ? card.sound : undefined)
    const sound = soundInput === undefined ? { ...DEFAULT_SOUND } : normalizeSoundInput(soundInput)
    if (sound === null || sound === undefined) throw new Error('找不到这个铃声')
    const backgroundIds = new Set(state.backgrounds.map((bg) => bg.id))
    const background = src.background !== undefined
      ? sanitizeBackground(src.background, backgroundIds)
      : (card !== null ? { ...card.background } : { ...DEFAULT_BACKGROUND })
    const remindBeforeMinutes = Math.round(clampNumber(
      src.remindBeforeMinutes !== undefined
        ? Number(src.remindBeforeMinutes)
        : (card !== null ? card.remindBeforeMinutes : 0),
      0, 1440, 0,
    ))
    const now = Date.now()
    const timer = {
      id: newTimerId(),
      cardId: card !== null ? card.id : null,
      label: oneLine(src.label, 80) || (card !== null ? card.label : '倒计时'),
      sound,
      background,
      volume: src.volume === undefined || src.volume === null
        ? null
        : clampNumber(Number(src.volume), 0, 1, state.settings.volume),
      totalMs,
      endAt: now + totalMs,
      pausedRemainingMs: null,
      paused: false,
      firedAt: null,
      remindBeforeMinutes,
      remindedFor: null,
      round: 1,
      createdAt: now,
      updatedAt: now,
    }
    state.timers.push(timer)
    commit()
    return timer
  }

  function pauseTimer(id) {
    const timer = requireTimer(id)
    if (timer.firedAt !== null) throw new Error('这个倒计时已经结束')
    if (timer.paused) return timer
    const remaining = Math.max(0, (timer.endAt === null ? 0 : timer.endAt) - Date.now())
    if (remaining <= 0) throw new Error('这个倒计时已经结束')
    timer.pausedRemainingMs = remaining
    timer.paused = true
    timer.endAt = null
    timer.updatedAt = Date.now()
    commit()
    return timer
  }

  function resumeTimer(id) {
    const timer = requireTimer(id)
    if (timer.firedAt !== null) throw new Error('这个倒计时已经结束')
    if (!timer.paused) return timer
    const remaining = Math.max(MIN_TIMER_MS, timer.pausedRemainingMs === null ? timer.totalMs : timer.pausedRemainingMs)
    const alreadyReminded = timer.remindedFor !== null
    timer.endAt = Date.now() + remaining
    timer.paused = false
    timer.pausedRemainingMs = null
    // 已经提醒过的这一轮，继续/加时后不再重复提醒。
    if (alreadyReminded) timer.remindedFor = timer.endAt
    timer.updatedAt = Date.now()
    commit()
    return timer
  }

  function cancelTimer(id) {
    const timer = requireTimer(id)
    const index = state.timers.indexOf(timer)
    if (index !== -1) state.timers.splice(index, 1)
    if (state.ringing !== null && state.ringing.timerId === timer.id) state.ringing = null
    commit()
    return timer
  }

  function extendTimer(id, minutesInput) {
    const timer = requireTimer(id)
    if (timer.firedAt !== null) throw new Error('这个倒计时已经结束')
    const minutes = Math.round(clampNumber(Number(minutesInput), 1, 180, 1))
    const extra = minutes * 60_000
    if (timer.totalMs + extra > MAX_TIMER_MS) throw new Error('倒计时最长 24 小时')
    const currentRemaining = timer.paused
      ? (timer.pausedRemainingMs === null ? timer.totalMs : timer.pausedRemainingMs)
      : null
    const alreadyReminded = timer.remindedFor !== null
    timer.totalMs += extra
    if (timer.paused) timer.pausedRemainingMs = currentRemaining + extra
    else timer.endAt = (timer.endAt === null ? Date.now() : timer.endAt) + extra
    // 运行中已经提醒过就把标记平移到新的 endAt，避免加时后重复提醒；暂停中的留到 resume 处理。
    if (!timer.paused && alreadyReminded) timer.remindedFor = timer.endAt
    timer.updatedAt = Date.now()
    commit()
    return timer
  }

  // ----- 倒计时卡片（可复用模板） -----

  function findTimerCard(id) {
    return state.timerCards.find((card) => card.id === id) || null
  }

  function timerCardFromInput(input, base) {
    const src = input !== null && typeof input === 'object' ? input : {}
    const hasDuration = src.minutes !== undefined || src.seconds !== undefined || src.durationMs !== undefined
    const totalMs = base !== null && base !== undefined && !hasDuration ? base.totalMs : timerDurationMs(src)
    const backgroundIds = new Set(state.backgrounds.map((bg) => bg.id))
    const soundInput = src.sound !== undefined ? src.sound : base?.sound
    const sound = soundInput === undefined ? { ...DEFAULT_SOUND } : normalizeSoundInput(soundInput)
    if (sound === null || sound === undefined) throw new Error('找不到这个铃声')
    return {
      label: oneLine(src.label !== undefined ? src.label : base?.label, 80) || '倒计时',
      totalMs,
      sound,
      background: src.background !== undefined
        ? sanitizeBackground(src.background, backgroundIds)
        : (base?.background !== undefined ? { ...base.background } : { ...DEFAULT_BACKGROUND }),
      remindBeforeMinutes: Math.round(clampNumber(
        src.remindBeforeMinutes !== undefined ? Number(src.remindBeforeMinutes) : base?.remindBeforeMinutes,
        0, 1440, 0,
      )),
    }
  }

  function createTimerCard(input) {
    if (state.timerCards.length >= MAX_TIMER_CARDS) throw new Error(`最多 ${MAX_TIMER_CARDS} 张倒计时卡片，先删掉一张`)
    const now = Date.now()
    const card = {
      id: newTimerCardId(),
      ...timerCardFromInput(input, null),
      createdAt: now,
      updatedAt: now,
    }
    state.timerCards.push(card)
    commit()
    return card
  }

  function updateTimerCard(id, input) {
    const card = findTimerCard(id)
    if (card === null) throw new Error(`没有 id 为 ${id} 的倒计时卡片`)
    Object.assign(card, timerCardFromInput(input, card), { updatedAt: Date.now() })
    commit()
    return card
  }

  function removeTimerCard(id) {
    const index = state.timerCards.findIndex((card) => card.id === id)
    if (index === -1) throw new Error(`没有 id 为 ${id} 的倒计时卡片`)
    const [card] = state.timerCards.splice(index, 1)
    commit()
    return card
  }

  function handleTimerAction(input) {
    const src = input !== null && typeof input === 'object' ? input : {}
    const action = String(src.action || '').trim()
    if (action === 'start') return { timer: startTimer(src) }
    if (action === 'pause') return { timer: pauseTimer(src.id) }
    if (action === 'resume') return { timer: resumeTimer(src.id) }
    if (action === 'cancel') return { timer: null, cancelled: cancelTimer(src.id).id }
    if (action === 'extend') return { timer: extendTimer(src.id, src.minutes) }
    if (action === 'list') return { timer: null }
    throw new Error(`不认识的倒计时操作：${action === '' ? '（空）' : action}`)
  }

  function testRing(input) {
    if (state.ringing !== null) throw new Error('已经有一个闹钟在响，先处理它再试响')
    const src = input !== null && typeof input === 'object' ? input : {}
    const sound = src.sound === undefined ? { ...DEFAULT_SOUND } : normalizeSoundInput(src.sound)
    if (sound === null || sound === undefined) throw new Error('找不到这个铃声')
    const now = Date.now()
    state.ringing = {
      id: `r-${now.toString(36)}`,
      alarmId: null,
      isTest: true,
      zone: 'local',
      label: oneLine(src.label, 80) || '测试响铃',
      sound,
      volume: clampNumber(Number(src.volume), 0, 1, state.settings.volume),
      scheduledAt: now,
      startedAt: now,
      quietAt: now + Math.min(state.settings.maxRingSeconds, 30) * 1000,
      quiet: false,
      round: 1,
    }
    commit({ type: 'ring', ringing: ringingView() })
    return state.ringing
  }

  // -------------------------------------------------------------------
  // 响铃
  // -------------------------------------------------------------------

  function fire(alarm, scheduledAt, options = {}) {
    if (state.ringing !== null) return false
    const now = Date.now()
    const round = options.snoozed === true ? Math.max(1, (alarm.snoozeRound || 1)) + 1 : 1
    alarm.lastFiredAt = now
    alarm.snoozeUntil = null
    alarm.snoozeRound = round
    alarm.missedAt = null
    state.ringing = {
      id: `r-${now.toString(36)}`,
      alarmId: alarm.id,
      timerId: null,
      kind: 'alarm',
      isTest: false,
      zone: alarm.zone || 'local',
      label: alarm.label,
      sound: { ...alarm.sound },
      volume: alarm.volume === null ? state.settings.volume : alarm.volume,
      scheduledAt,
      startedAt: now,
      quietAt: now + state.settings.maxRingSeconds * 1000,
      quiet: false,
      round,
    }
    save()
    broadcast({ type: 'ring', ringing: ringingView() })
    return true
  }

  function fireTimer(timer) {
    if (state.ringing !== null) return false
    const now = Date.now()
    timer.firedAt = now
    timer.paused = false
    timer.pausedRemainingMs = null
    state.ringing = {
      id: `r-${now.toString(36)}`,
      alarmId: null,
      timerId: timer.id,
      kind: 'timer',
      isTest: false,
      zone: 'local',
      label: timer.label,
      sound: { ...timer.sound },
      volume: timer.volume === null ? state.settings.volume : timer.volume,
      scheduledAt: timer.endAt === null ? now : timer.endAt,
      startedAt: now,
      quietAt: now + state.settings.maxRingSeconds * 1000,
      quiet: false,
      round: Math.max(1, timer.round || 1),
    }
    save()
    broadcast({ type: 'ring', ringing: ringingView() })
    return true
  }

  function dismiss() {
    if (state.ringing === null) return false
    const alarm = state.ringing.alarmId === null ? null : findAlarm(state.ringing.alarmId)
    const now = Date.now()
    if (alarm !== null) {
      alarm.lastFiredAt = now
      alarm.snoozeUntil = null
      alarm.snoozeRound = 0
      if (alarm.repeat === 'once') {
        alarm.enabled = false
        alarm.firedDate = alarm.date
      }
    }
    // 倒计时结束后关闭响铃，就把这条倒计时从列表里移除。
    const timerId = state.ringing.timerId === undefined ? null : state.ringing.timerId
    if (timerId !== null) {
      const index = state.timers.findIndex((timer) => timer.id === timerId)
      if (index !== -1) state.timers.splice(index, 1)
    }
    state.ringing = null
    commit({ type: 'dismiss', at: now })
    return true
  }

  function snooze(minutesInput) {
    if (state.ringing === null) throw new Error('现在没有正在响的闹钟')
    if (state.ringing.isTest) throw new Error('测试响铃不能贪睡，直接关闭即可')
    // 倒计时响铃的「贪睡」= 按贪睡分钟数重开一轮倒计时。
    const ringingTimerId = state.ringing.timerId === undefined ? null : state.ringing.timerId
    if (state.ringing.kind === 'timer' || ringingTimerId !== null) {
      const timer = ringingTimerId === null ? null : findTimer(ringingTimerId)
      if (timer === null) throw new Error('这个倒计时已经结束了')
      const minutes = Math.round(clampNumber(
        Number(minutesInput),
        1, 60,
        state.settings.snoozeMinutes,
      ))
      const now = Date.now()
      timer.endAt = now + minutes * 60 * 1000
      timer.totalMs = minutes * 60 * 1000
      timer.pausedRemainingMs = null
      timer.paused = false
      timer.firedAt = null
      // 贪睡重开的这一轮不再提前提醒（和闹钟一致）。
      timer.remindedFor = timer.endAt
      timer.round = Math.max(1, state.ringing.round || 1) + 1
      timer.updatedAt = now
      state.ringing = null
      commit({ type: 'snooze', timerId: timer.id, until: timer.endAt, minutes })
      return timer.endAt
    }
    const alarm = state.ringing.alarmId === null ? null : findAlarm(state.ringing.alarmId)
    if (alarm === null) throw new Error('这个闹钟已经被删除了')
    const minutes = Math.round(clampNumber(
      Number(minutesInput),
      1, 60,
      alarm.snoozeMinutes || state.settings.snoozeMinutes,
    ))
    const until = Date.now() + minutes * 60 * 1000
    alarm.snoozeUntil = until
    alarm.lastFiredAt = Date.now()
    alarm.snoozeRound = Math.max(1, state.ringing.round || 1)
    state.ringing = null
    commit({ type: 'snooze', alarmId: alarm.id, until, minutes })
    return until
  }

  /** 提前提醒：不进响铃层，只推一条 SSE 事件，客户端弹浮层/通知/短提示音。 */
  function sendReminder(kind, target, fireAt, minutes, now) {
    const remind = {
      id: `rm-${now.toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      kind,
      targetId: target.id,
      label: target.label,
      fireAt,
      minutes,
      sound: soundView(target.sound),
      at: now,
    }
    save()
    broadcast({ type: 'remind', remind })
    return remind
  }

  /**
   * 每秒的调度检查。
   * - 只补响「刚刚到点」的（90 秒窗口），不会因为 App 关了三天就清早炸响。
   * - 「仅一次」过点太久则标成 missed 并停用，而不是永远卡着。
   */
  function tick() {
    try {
      const now = Date.now()
      let changed = false

      if (state.ringing !== null) {
        if (!state.ringing.quiet && now >= state.ringing.quietAt) {
          state.ringing.quiet = true
          changed = true
          save()
          broadcast({ type: 'quiet', ringing: ringingView() })
        }
        return
      }

      // 提前提醒（闹钟）：每个 occurrence 只提醒一次；响铃期间不提醒。
      for (const alarm of state.alarms) {
        if (!alarm.enabled || alarm.remindBeforeMinutes <= 0) continue
        if (alarm.snoozeUntil !== null && alarm.snoozeUntil > now) continue
        const next = nextOccurrence(alarm, now)
        if (next === null) continue
        const remindAt = next - alarm.remindBeforeMinutes * 60_000
        if (now < remindAt || now >= next) continue
        if (alarm.lastRemindFor === next) continue
        // 刚创建/刚改时间时已经进入提醒窗口，不补提醒。
        const changedAt = alarm.scheduleChangedAt === null ? alarm.createdAt : alarm.scheduleChangedAt
        if (changedAt > remindAt) continue
        alarm.lastRemindFor = next
        sendReminder('alarm', alarm, next, alarm.remindBeforeMinutes, now)
      }

      // 倒计时先于闹钟处理：精确到秒的计时器优先。
      const expiredTimers = []
      for (const timer of state.timers) {
        if (timer.paused || timer.firedAt !== null) continue
        if (timer.endAt === null) continue
        if (now < timer.endAt) {
          const remindMs = timer.remindBeforeMinutes * 60_000
          if (remindMs > 0 && timer.totalMs > remindMs) {
            const remindAt = timer.endAt - remindMs
            if (now >= remindAt && timer.remindedFor !== timer.endAt) {
              timer.remindedFor = timer.endAt
              sendReminder('timer', timer, timer.endAt, timer.remindBeforeMinutes, now)
            }
          }
          continue
        }
        if (now - timer.endAt > FIRE_GRACE_MS) {
          expiredTimers.push(timer)
          continue
        }
        if (fireTimer(timer)) return
      }
      if (expiredTimers.length > 0) {
        // 被别的响铃挡太久 / 进程睡了很久：这条倒计时已经没意义了。
        state.timers = state.timers.filter((timer) => !expiredTimers.includes(timer))
        changed = true
      }

      for (const alarm of state.alarms) {
        if (!alarm.enabled) continue

        // 贪睡到点：优先于正常时间检查。
        if (alarm.snoozeUntil !== null && now >= alarm.snoozeUntil) {
          const scheduled = alarm.snoozeUntil
          alarm.snoozeUntil = null
          fire(alarm, scheduled, { snoozed: true })
          return
        }

        // 仅一次：用绝对时间判断，既不会因为搜索窗口漏掉很远的日期，也能正确处理补响/错过。
        if (alarm.repeat === 'once') {
          const at = onceAt(alarm)
          if (at === null) continue
          const last = alarm.lastFiredAt === null ? 0 : alarm.lastFiredAt
          if (now - at > FIRE_GRACE_MS) {
            if (last < at) {
              alarm.enabled = false
              alarm.missedAt = now
              changed = true
            }
            continue
          }
          if (now >= at && last < at) {
            if (fire(alarm, at)) return
          }
          continue
        }

        const previous = previousOccurrence(alarm, now)
        if (previous === null) continue
        if (now - previous > FIRE_GRACE_MS) continue
        // 刚刚才设成过去的时间（超过 1 分钟）就别立刻炸响，等下一次。
        const changedAt = alarm.scheduleChangedAt === null ? alarm.createdAt : alarm.scheduleChangedAt
        if (changedAt > previous + 60_000) continue
        if (alarm.lastFiredAt !== null && alarm.lastFiredAt >= previous) continue
        if (fire(alarm, previous)) return
      }

      if (changed) commit({ type: 'state', state: snapshot() })
    } catch (error) {
      console.error(`[dsh-plugin-alarm-clock] 调度出错：${error?.message || error}`)
    }
  }

  // -------------------------------------------------------------------
  // SSE
  // -------------------------------------------------------------------

  function writeEvent(client, payload) {
    try {
      client.res.write(`data: ${JSON.stringify(payload)}\n\n`)
    } catch {
      clients.delete(client)
    }
  }

  function broadcast(payload) {
    for (const client of clients) writeEvent(client, payload)
  }

  // -------------------------------------------------------------------
  // HTTP
  // -------------------------------------------------------------------

  function sendJson(res, status, body) {
    const payload = JSON.stringify(body)
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'content-length': Buffer.byteLength(payload),
      'cache-control': 'no-store',
    })
    res.end(payload)
  }

  /** 同源校验：挡住本机其它页面用简单请求偷偷改闹钟。非浏览器请求放行。 */
  function rejectReason(req) {
    const site = String(req.headers['sec-fetch-site'] || '')
    if (site === 'cross-site' || site === 'same-site') return '拒绝跨站请求'
    const origin = String(req.headers.origin || '')
    if (origin !== '' && origin !== 'null') {
      let host = ''
      try { host = new URL(origin).host } catch { return '来源不合法' }
      if (host !== String(req.headers.host || '')) return '拒绝跨站请求'
    }
    return ''
  }

  async function readBody(req, limit) {
    const chunks = []
    let total = 0
    for await (const chunk of req) {
      total += chunk.length
      if (total > limit) throw new Error(`请求体太大（上限 ${Math.round(limit / 1024 / 1024)}MB）`)
      chunks.push(chunk)
    }
    return Buffer.concat(chunks)
  }

  async function readJson(req, limit = MAX_BODY_BYTES) {
    const buffer = await readBody(req, limit)
    const text = buffer.toString('utf8')
    if (text.trim() === '') return {}
    try {
      return JSON.parse(text)
    } catch {
      throw new Error('请求体不是合法 JSON')
    }
  }

  function serveAudio(req, res, sound) {
    const file = soundFileOf(sound)
    let size = 0
    try { size = statSync(file).size } catch {
      sendJson(res, 404, { ok: false, error: '铃声文件不见了' })
      return
    }
    const mime = sound.mime || EXT_MIME[sound.ext] || 'application/octet-stream'
    const headers = {
      'content-type': mime,
      'accept-ranges': 'bytes',
      'cache-control': 'private, max-age=86400, immutable',
      'content-length': String(size),
    }
    const range = String(req.headers.range || '')
    const match = /^bytes=(\d*)-(\d*)$/.exec(range)
    if (match !== null && (match[1] !== '' || match[2] !== '')) {
      let start = match[1] === '' ? Math.max(0, size - Number(match[2])) : Number(match[1])
      let end = match[1] !== '' && match[2] !== '' ? Number(match[2]) : size - 1
      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
        res.writeHead(416, { 'content-range': `bytes */${size}` })
        res.end()
        return
      }
      end = Math.min(end, size - 1)
      headers['content-length'] = String(end - start + 1)
      headers['content-range'] = `bytes ${start}-${end}/${size}`
      res.writeHead(206, headers)
      if (req.method === 'HEAD') { res.end(); return }
      const stream = createReadStream(file, { start, end })
      stream.on('error', () => { try { res.destroy() } catch { /* 已经断开 */ } })
      stream.pipe(res)
      return
    }
    res.writeHead(200, headers)
    if (req.method === 'HEAD') { res.end(); return }
    const stream = createReadStream(file)
    stream.on('error', () => { try { res.destroy() } catch { /* 已经断开 */ } })
    stream.pipe(res)
  }

  function serveImage(req, res, background) {
    const file = backgroundFileOf(background)
    let size = 0
    try { size = statSync(file).size } catch {
      sendJson(res, 404, { ok: false, error: '背景图片不见了' })
      return
    }
    res.writeHead(200, {
      'content-type': background.mime || EXT_IMAGE_MIME[background.ext] || 'application/octet-stream',
      'cache-control': 'private, max-age=86400, immutable',
      'content-length': String(size),
    })
    if (req.method === 'HEAD') { res.end(); return }
    const stream = createReadStream(file)
    stream.on('error', () => { try { res.destroy() } catch { /* 已经断开 */ } })
    stream.pipe(res)
  }

  function openEventStream(req, res) {
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    })
    if (typeof req.socket?.setKeepAlive === 'function') req.socket.setKeepAlive(true)
    if (typeof req.socket?.setTimeout === 'function') req.socket.setTimeout(0)
    res.write('retry: 2000\n\n')
    const client = { res }
    clients.add(client)
    writeEvent(client, { type: 'state', state: snapshot() })
    const close = () => { clients.delete(client) }
    req.on('close', close)
    res.on('close', close)
  }

  async function handle(req, res) {
    const rawUrl = req.url || ''
    const route = rawUrl.split('?')[0]
    const action = route.startsWith(API_PREFIX) ? route.slice(API_PREFIX.length) : route
    const queryStart = rawUrl.indexOf('?')
    const query = queryStart === -1 ? new URLSearchParams() : new URLSearchParams(rawUrl.slice(queryStart + 1))

    const denied = rejectReason(req)
    if (denied !== '') {
      sendJson(res, 403, { ok: false, error: denied })
      return
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
      if (action === '/events') {
        if (req.method === 'HEAD') { res.writeHead(200); res.end(); return }
        openEventStream(req, res)
        return
      }
      if (action === '/state' || action === '' || action === '/') {
        sendJson(res, 200, Object.assign({ ok: true }, snapshot()))
        return
      }
      if (action.startsWith('/sounds/')) {
        const id = decodeURIComponent(action.slice('/sounds/'.length))
        const sound = state.sounds.find((s) => s.id === id)
        if (sound === undefined) {
          sendJson(res, 404, { ok: false, error: '没有这个铃声' })
          return
        }
        serveAudio(req, res, sound)
        return
      }
      if (action.startsWith('/decorations/')) {
        const name = decodeURIComponent(action.slice('/decorations/'.length))
        if (!DECORATIONS.has(name)) {
          sendJson(res, 404, { ok: false, error: '没有这个装饰' })
          return
        }
        const file = join(PLUGIN_DIR, 'assets', 'decorations', name)
        let size = 0
        try { size = statSync(file).size } catch {
          sendJson(res, 404, { ok: false, error: '装饰文件缺失' })
          return
        }
        res.writeHead(200, {
          'content-type': 'image/svg+xml',
          'cache-control': 'public, max-age=604800, immutable',
          'content-length': String(size),
        })
        if (req.method === 'HEAD') { res.end(); return }
        const stream = createReadStream(file)
        stream.on('error', () => { try { res.destroy() } catch { /* 已经断开 */ } })
        stream.pipe(res)
        return
      }
      if (action.startsWith('/wallpapers/')) {
        const name = decodeURIComponent(action.slice('/wallpapers/'.length))
        const paper = WALLPAPERS.find((item) => item.file === name || item.thumb === name)
        if (paper === undefined) {
          sendJson(res, 404, { ok: false, error: '没有这个壁纸' })
          return
        }
        const file = join(PLUGIN_DIR, 'assets', 'wallpapers', name)
        let size = 0
        try { size = statSync(file).size } catch {
          sendJson(res, 404, { ok: false, error: '壁纸文件缺失' })
          return
        }
        res.writeHead(200, {
          'content-type': name.endsWith('.png') ? 'image/png' : 'image/webp',
          'cache-control': 'public, max-age=604800, immutable',
          'content-length': String(size),
        })
        if (req.method === 'HEAD') { res.end(); return }
        const stream = createReadStream(file)
        stream.on('error', () => { try { res.destroy() } catch { /* 已经断开 */ } })
        stream.pipe(res)
        return
      }
      if (action.startsWith('/backgrounds/')) {
        const id = decodeURIComponent(action.slice('/backgrounds/'.length))
        const background = state.backgrounds.find((bg) => bg.id === id)
        if (background === undefined) {
          sendJson(res, 404, { ok: false, error: '没有这个背景' })
          return
        }
        serveImage(req, res, background)
        return
      }
      sendJson(res, 404, { ok: false, error: `未知端点 ${action || '/'}` })
      return
    }

    if (req.method !== 'POST') {
      res.writeHead(405, { allow: 'GET, HEAD, POST' })
      res.end('method not allowed')
      return
    }

    // 上传铃声：原始音频字节，文件名/类型走请求头或 query。
    if (action === '/sounds/upload') {
      const buffer = await readBody(req, MAX_UPLOAD_BYTES)
      if (buffer.length === 0) {
        sendJson(res, 400, { ok: false, error: '空文件' })
        return
      }
      if (state.sounds.length >= MAX_SOUNDS) {
        sendJson(res, 409, { ok: false, error: `铃声库最多 ${MAX_SOUNDS} 个，先删掉几个` })
        return
      }
      const rawName = String(req.headers['x-file-name'] || query.get('name') || '')
      let name = ''
      try { name = decodeURIComponent(rawName) } catch { name = rawName }
      name = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 60)
      const contentType = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase()
      let ext = extname(name).replace(/^\./, '').toLowerCase()
      if (!AUDIO_EXT.has(ext)) ext = MIME_EXT[contentType] || ''
      if (!AUDIO_EXT.has(ext)) {
        sendJson(res, 415, { ok: false, error: '只支持 mp3 / wav / ogg / m4a / aac / flac / opus / webm 音频' })
        return
      }
      const id = `s-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
      const sound = {
        id,
        name: name || `自定义铃声 ${state.sounds.length + 1}`,
        ext,
        mime: contentType.startsWith('audio/') ? contentType : (EXT_MIME[ext] || 'application/octet-stream'),
        bytes: buffer.length,
        createdAt: Date.now(),
      }
      try {
        mkdirSync(soundsDir, { recursive: true })
        writeFileSync(soundFileOf(sound), buffer)
      } catch (error) {
        sendJson(res, 500, { ok: false, error: `保存铃声失败：${error?.message || error}` })
        return
      }
      state.sounds.push(sound)
      commit()
      sendJson(res, 200, Object.assign({ ok: true, sound: soundView({ kind: 'file', id }) }, snapshot()))
      return
    }

    // 上传背景图片：原始图片字节，文件名/类型走请求头或 query；上传后自动选中。
    if (action === '/backgrounds/upload') {
      const buffer = await readBody(req, MAX_BACKGROUND_BYTES)
      if (buffer.length === 0) {
        sendJson(res, 400, { ok: false, error: '空文件' })
        return
      }
      if (state.backgrounds.length >= MAX_BACKGROUNDS) {
        sendJson(res, 409, { ok: false, error: `自定义背景最多 ${MAX_BACKGROUNDS} 个，先删掉几个` })
        return
      }
      const rawName = String(req.headers['x-file-name'] || query.get('name') || '')
      let name = ''
      try { name = decodeURIComponent(rawName) } catch { name = rawName }
      name = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 60)
      const contentType = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase()
      let ext = extname(name).replace(/^\./, '').toLowerCase()
      if (!IMAGE_EXT.has(ext)) ext = IMAGE_MIME_EXT[contentType] || ''
      if (!IMAGE_EXT.has(ext)) {
        sendJson(res, 415, { ok: false, error: '只支持 jpg / png / webp / gif / avif 图片' })
        return
      }
      const id = `bg-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
      const background = {
        id,
        name: name || `自定义背景 ${state.backgrounds.length + 1}`,
        ext,
        mime: contentType.startsWith('image/') ? contentType : (EXT_IMAGE_MIME[ext] || 'application/octet-stream'),
        bytes: buffer.length,
        createdAt: Date.now(),
      }
      try {
        mkdirSync(backgroundsDir, { recursive: true })
        writeFileSync(backgroundFileOf(background), buffer)
      } catch (error) {
        sendJson(res, 500, { ok: false, error: `保存背景失败：${error?.message || error}` })
        return
      }
      state.backgrounds.push(background)
      // 卡片编辑器上传图片时用 ?select=0：只进图库，不抢全局大字卡背景。
      const applySelection = query.get('select') !== '0'
      if (applySelection) state.settings.background = { kind: 'file', id }
      commit()
      sendJson(res, 200, Object.assign({
        ok: true,
        uploadedBackgroundId: id,
        background: applySelection ? backgroundView({ kind: 'file', id }) : backgroundView(state.settings.background),
      }, snapshot()))
      return
    }

    const contentType = String(req.headers['content-type'] || '').toLowerCase()
    if (!contentType.startsWith('application/json')) {
      sendJson(res, 415, { ok: false, error: '只接受 application/json' })
      return
    }
    const body = await readJson(req)

    if (action === '/alarms') {
      const alarm = body?.id ? updateAlarm(String(body.id), body) : createAlarm(body)
      sendJson(res, 200, Object.assign({ ok: true, alarm: alarmView(alarm) }, snapshot()))
      return
    }
    if (action === '/alarms/delete') {
      removeAlarm(String(body?.id || ''))
      sendJson(res, 200, Object.assign({ ok: true }, snapshot()))
      return
    }
    if (action === '/alarms/toggle') {
      const alarm = toggleAlarm(String(body?.id || ''), body?.enabled !== false)
      sendJson(res, 200, Object.assign({ ok: true, alarm: alarmView(alarm) }, snapshot()))
      return
    }
    if (action === '/timer') {
      const result = handleTimerAction(body)
      const payload = Object.assign({
        ok: true,
        timer: result.timer === null || result.timer === undefined ? null : timerView(result.timer),
      }, snapshot())
      if (result.cancelled !== undefined) payload.cancelled = result.cancelled
      sendJson(res, 200, payload)
      return
    }
    if (action === '/timer-cards') {
      const card = body?.id ? updateTimerCard(String(body.id), body) : createTimerCard(body)
      sendJson(res, 200, Object.assign({ ok: true, card: timerCardView(card) }, snapshot()))
      return
    }
    if (action === '/timer-cards/delete') {
      const card = removeTimerCard(String(body?.id || ''))
      sendJson(res, 200, Object.assign({ ok: true, deleted: card.id }, snapshot()))
      return
    }
    if (action === '/dismiss') {
      const had = dismiss()
      sendJson(res, 200, Object.assign({ ok: true, dismissed: had }, snapshot()))
      return
    }
    if (action === '/snooze') {
      const until = snooze(body?.minutes)
      sendJson(res, 200, Object.assign({ ok: true, until }, snapshot()))
      return
    }
    if (action === '/settings') {
      const next = sanitizeSettings({ ...state.settings, ...body })
      next.background = state.settings.background
      next.backgroundViews = state.settings.backgroundViews
      state.settings = next
      commit()
      sendJson(res, 200, Object.assign({ ok: true }, snapshot()))
      return
    }
    if (action === '/background') {
      const selected = sanitizeBackground(
        { kind: body?.kind, id: body?.id },
        new Set(state.backgrounds.map((bg) => bg.id)),
      )
      if (body?.kind === 'file' && selected.kind !== 'file') {
        sendJson(res, 404, { ok: false, error: '没有这个背景' })
        return
      }
      if (body?.kind === 'builtin' && selected.id !== body?.id) {
        sendJson(res, 400, { ok: false, error: '没有这个内置背景' })
        return
      }
      if (body?.kind === 'wallpaper' && selected.id !== body?.id) {
        sendJson(res, 400, { ok: false, error: '没有这个内置壁纸' })
        return
      }
      if (body?.view !== undefined) {
        state.settings.backgroundViews[backgroundKey(selected)] = sanitizeBackgroundView(body.view)
      }
      state.settings.background = selected
      commit()
      sendJson(res, 200, Object.assign({ ok: true }, snapshot()))
      return
    }
    if (action === '/backgrounds/delete') {
      const id = String(body?.id || '')
      const index = state.backgrounds.findIndex((bg) => bg.id === id)
      if (index === -1) {
        sendJson(res, 404, { ok: false, error: '没有这个背景' })
        return
      }
      const [background] = state.backgrounds.splice(index, 1)
      try { rmSync(backgroundFileOf(background), { force: true }) } catch { /* 删不掉文件不影响记录 */ }
      delete state.settings.backgroundViews[backgroundKey(background)]
      if (state.settings.background.kind === 'file' && state.settings.background.id === id) {
        state.settings.background = { ...DEFAULT_BACKGROUND }
      }
      commit()
      sendJson(res, 200, Object.assign({ ok: true }, snapshot()))
      return
    }
    if (action === '/test-ring') {
      testRing(body)
      sendJson(res, 200, Object.assign({ ok: true }, snapshot()))
      return
    }
    if (action === '/sounds/delete') {
      const id = String(body?.id || '')
      const index = state.sounds.findIndex((s) => s.id === id)
      if (index === -1) {
        sendJson(res, 404, { ok: false, error: '没有这个铃声' })
        return
      }
      const [sound] = state.sounds.splice(index, 1)
      try { rmSync(soundFileOf(sound), { force: true }) } catch { /* 删不掉文件不影响删记录 */ }
      for (const alarm of state.alarms) {
        if (alarm.sound.kind === 'file' && alarm.sound.id === id) alarm.sound = { ...DEFAULT_SOUND }
      }
      if (state.ringing !== null && state.ringing.sound.kind === 'file' && state.ringing.sound.id === id) {
        state.ringing.sound = { ...DEFAULT_SOUND }
      }
      commit()
      sendJson(res, 200, Object.assign({ ok: true }, snapshot()))
      return
    }
    if (action === '/sounds/rename') {
      const id = String(body?.id || '')
      const sound = state.sounds.find((s) => s.id === id)
      if (sound === undefined) {
        sendJson(res, 404, { ok: false, error: '没有这个铃声' })
        return
      }
      const name = oneLine(body?.name, 60)
      if (name === '') {
        sendJson(res, 400, { ok: false, error: '名字不能为空' })
        return
      }
      sound.name = name
      commit()
      sendJson(res, 200, Object.assign({ ok: true }, snapshot()))
      return
    }

    sendJson(res, 404, { ok: false, error: `未知端点 ${action || '/'}` })
  }

  // -------------------------------------------------------------------
  // 模型工具
  // -------------------------------------------------------------------

  function resolveToolSound(sound) {
    if (sound === undefined || sound === null || String(sound).trim() === '') return { ...DEFAULT_SOUND }
    const input = String(sound).trim()
    if (BUILTIN_IDS.has(input)) return { kind: 'builtin', id: input }
    const preset = BUILTIN_SOUNDS.find((s) => s.name === input)
    if (preset !== undefined) return { kind: 'builtin', id: preset.id }
    const file = state.sounds.find((s) => s.id === input || s.name === input)
    if (file !== undefined) return { kind: 'file', id: file.id }
    throw new Error(`找不到铃声「${input}」。内置：${BUILTIN_SOUNDS.map((s) => `${s.id}/${s.name}`).join('、')}${state.sounds.length > 0 ? `；自定义：${state.sounds.map((s) => `${s.id}/${s.name}`).join('、')}` : ''}`)
  }

  function toolAlarmText(alarm) {
    const now = Date.now()
    const zone = alarm.zone || 'local'
    const zoneText = zone === 'local' ? '本地' : zone
    const next = alarm.enabled
      ? (alarm.snoozeUntil !== null && alarm.snoozeUntil > now ? alarm.snoozeUntil : nextOccurrence(alarm, now))
      : null
    let when = '未启用'
    if (next !== null) {
      const nowParts = hostZoneParts(zone, now)
      const nextParts = hostZoneParts(zone, next)
      const diff = dayKeyDiff(nextParts.key, nowParts.key)
      const dayText = diff > 2 ? `${nextParts.m} 月 ${nextParts.d} 日` : dayDiffLabel(diff)
      when = `${dayText} ${pad2(nextParts.h)}:${pad2(nextParts.min)}`
      if (zone !== 'local') when += `（${zoneText}）`
    }
    const soundName = soundView(alarm.sound).name
    const flags = [
      alarm.enabled ? null : '已关闭',
      alarm.snoozeUntil !== null && alarm.snoozeUntil > now ? '贪睡中' : null,
      alarm.remindBeforeMinutes > 0 ? `提前 ${alarm.remindBeforeMinutes} 分钟提醒` : null,
      alarm.missedAt !== null ? '已错过' : null,
    ].filter(Boolean).join('·')
    return `[${alarm.id}] ${alarm.time} ${alarm.label}（${repeatLabel(alarm)}，${zoneText}，${soundName}${flags === '' ? '' : `，${flags}`}）→ ${when}`
  }

  function toolTimerText(timer) {
    const now = Date.now()
    let remainingMs
    if (timer.paused) remainingMs = timer.pausedRemainingMs === null ? timer.totalMs : timer.pausedRemainingMs
    else if (timer.firedAt !== null) remainingMs = 0
    else remainingMs = Math.max(0, (timer.endAt === null ? now : timer.endAt) - now)
    const stateText = remainingMs <= 0
      ? '已结束，正在响铃'
      : (timer.paused ? `已暂停，还剩 ${durationWords(remainingMs)}` : `还剩 ${durationWords(remainingMs)}`)
    const endText = timer.paused || remainingMs <= 0 || timer.endAt === null
      ? ''
      : `（预计 ${clockLabel(timer.endAt)} 结束）`
    const remindText = timer.remindBeforeMinutes > 0 ? ` · 提前 ${timer.remindBeforeMinutes} 分钟提醒` : ''
    return `[${timer.id}] ${timer.label} · ${stateText}${endText}${remindText}`
  }

  function toolTimerCardText(card) {
    const remindText = card.remindBeforeMinutes > 0 ? ` · 提前 ${card.remindBeforeMinutes} 分钟提醒` : ''
    return `[${card.id}] ${card.label} · ${durationWords(card.totalMs)}${remindText}`
  }

  const toolOutput = {
    schema: {
      type: 'object',
      additionalProperties: false,
      properties: { content: { type: 'string' } },
      required: ['content'],
    },
    render: (_args, value) => [{ type: 'text', text: String(value?.content ?? '') }],
  }

  function defineTool(spec) {
    const properties = {}
    const required = []
    for (const [key, param] of Object.entries(spec.parameters || {})) {
      const node = { type: param.type }
      if (param.description) node.description = param.description
      if (Array.isArray(param.enum)) node.enum = param.enum
      properties[key] = node
      if (param.required) required.push(key)
    }
    return {
      name: spec.name,
      description: spec.description,
      parameters: { type: 'object', properties, required, additionalProperties: false },
      output: toolOutput,
      presentCall: spec.presentCall,
      async execute(args) {
        const input = args !== null && typeof args === 'object' ? args : {}
        return { content: String(await spec.run(input)) }
      },
    }
  }

  const tools = [
    defineTool({
      name: 'alarm_clock_list',
      description: '列出桌面闹钟插件里的所有闹钟（id、时间、标签、重复规则、铃声、下一次响铃、提前提醒）、进行中的倒计时、可复用倒计时卡片，以及自带的铃声库。用户问「我设了哪些闹钟」时用它。',
      presentCall: (args) => ({ card: 'generic', title: '查看闹钟', kind: 'read', rawInput: args }),
      parameters: {},
      run: () => {
        const soundInfo = `内置铃声：${BUILTIN_SOUNDS.map((s) => `${s.id}（${s.name}）`).join('、')}${state.sounds.length > 0 ? `；自定义：${state.sounds.map((s) => `${s.id}（${s.name}）`).join('、')}` : ''}`
        if (state.alarms.length === 0 && state.timers.length === 0 && state.timerCards.length === 0) {
          return `还没有闹钟、倒计时或卡片。${soundInfo}。`
        }
        const out = []
        if (state.alarms.length > 0) {
          out.push(`共 ${state.alarms.length} 个闹钟：`, ...state.alarms.map(toolAlarmText))
        } else {
          out.push('还没有闹钟。')
        }
        if (state.timers.length > 0) {
          out.push(`共 ${state.timers.length} 个倒计时：`, ...state.timers.map(toolTimerText))
        }
        if (state.timerCards.length > 0) {
          out.push(`可复用倒计时卡片：`, ...state.timerCards.map(toolTimerCardText))
        }
        out.push(soundInfo)
        return out.join('\n')
      },
    }),
    defineTool({
      name: 'alarm_clock_create',
      description: '新建一个桌面闹钟。用户说「明早 7 点叫我」「每天 8 点半提醒我」时用它；时间是 24 小时制 HH:MM。默认每天重复、按本地时区；zone 可指定地区。',
      presentCall: (args) => ({ card: 'generic', title: `设闹钟：${args?.time ?? ''} ${oneLine(args?.label, 24)}`, kind: 'edit', rawInput: args }),
      parameters: {
        time: { type: 'string', required: true, description: '响铃时间，24 小时制 HH:MM，例如 07:30' },
        label: { type: 'string', description: '闹钟标签，例如「起床」「吃药」，默认「闹钟」' },
        zone: { type: 'string', description: '地区时区：local（默认）或 IANA 名称，例如 America/New_York、Asia/Tokyo' },
        repeat: { type: 'string', enum: REPEATS, description: '重复规则：once=仅一次，daily=每天，weekdays=工作日，custom=自选星期；默认 daily' },
        days: { type: 'string', description: 'repeat=custom 时的星期，逗号分隔，0=周日 … 6=周六，例如 "1,3,5"' },
        date: { type: 'string', description: 'repeat=once 时的日期 YYYY-MM-DD；省略则今天/明天最近一次' },
        sound: { type: 'string', description: '铃声：内置 id（classic/chime/radar/marimba/sunrise）或自定义铃声 id/名字；默认 chime' },
        volume: { type: 'number', description: '音量 0–1；省略则跟随全局设置' },
        snoozeMinutes: { type: 'number', description: '贪睡分钟数 1–60；省略用全局设置' },
        remindBeforeMinutes: { type: 'number', description: '提前多少分钟提醒（0=关闭，最多 1440）；默认关闭' },
      },
      run: (input) => {
        const alarm = createAlarm({
          ...input,
          sound: resolveToolSound(input.sound),
          date: input.date,
          days: input.days,
        })
        return `已建好闹钟：${toolAlarmText(alarm)}`
      },
    }),
    defineTool({
      name: 'alarm_clock_update',
      description: '修改已有闹钟的时间、地区、标签、重复规则、铃声、音量、贪睡分钟数或开关。id 从 alarm_clock_list 返回里取。',
      presentCall: (args) => ({ card: 'generic', title: `改闹钟：${args?.id ?? ''}`, kind: 'edit', rawInput: args }),
      parameters: {
        id: { type: 'string', required: true, description: '闹钟 id（形如 a-xxxxxx）' },
        time: { type: 'string', description: '新的 HH:MM 时间（按该闹钟的地区计算）' },
        zone: { type: 'string', description: '新的地区时区：local 或 IANA 名称' },
        label: { type: 'string', description: '新的标签' },
        repeat: { type: 'string', enum: REPEATS, description: '新的重复规则' },
        days: { type: 'string', description: 'repeat=custom 时的星期，逗号分隔' },
        date: { type: 'string', description: 'repeat=once 时的日期 YYYY-MM-DD' },
        sound: { type: 'string', description: '新的铃声（内置 id 或自定义 id/名字）' },
        volume: { type: 'number', description: '音量 0–1' },
        snoozeMinutes: { type: 'number', description: '贪睡分钟数 1–60' },
        remindBeforeMinutes: { type: 'number', description: '提前多少分钟提醒（0=关闭，最多 1440）' },
        enabled: { type: 'boolean', description: '是否启用' },
      },
      run: (input) => {
        const { id, ...rest } = input
        if (typeof id !== 'string' || id === '') throw new Error('必须提供闹钟 id')
        if (rest.sound !== undefined) rest.sound = resolveToolSound(rest.sound)
        else delete rest.sound
        const alarm = updateAlarm(id, rest)
        return `已更新：${toolAlarmText(alarm)}`
      },
    }),
    defineTool({
      name: 'alarm_clock_remove',
      description: '删除一个闹钟。id 从 alarm_clock_list 返回里取。',
      presentCall: (args) => ({ card: 'generic', title: `删闹钟：${args?.id ?? ''}`, kind: 'edit', rawInput: args }),
      parameters: {
        id: { type: 'string', required: true, description: '闹钟 id' },
      },
      run: ({ id }) => {
        const alarm = findAlarm(String(id ?? ''))
        if (alarm === null) throw new Error(`没有 id 为 ${id} 的闹钟`)
        const text = `已删除闹钟：[${alarm.id}] ${alarm.time} ${alarm.label}`
        removeAlarm(alarm.id)
        return text
      },
    }),
    defineTool({
      name: 'alarm_clock_snooze',
      description: '让正在响的闹钟（或倒计时）贪睡若干分钟；倒计时会按这个分钟数重新开始一轮。',
      presentCall: (args) => ({ card: 'generic', title: '闹钟贪睡', kind: 'edit', rawInput: args }),
      parameters: {
        minutes: { type: 'number', description: '贪睡分钟数 1–60；省略用闹钟自己的设置' },
      },
      run: ({ minutes }) => {
        if (state.ringing === null) throw new Error('现在没有正在响的闹钟')
        const until = snooze(minutes)
        const d = new Date(until)
        return `已贪睡到 ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
      },
    }),
    defineTool({
      name: 'alarm_clock_dismiss',
      description: '关闭正在响的闹钟或倒计时（不贪睡）。',
      presentCall: (args) => ({ card: 'generic', title: '关闭闹钟', kind: 'edit', rawInput: args }),
      parameters: {},
      run: () => {
        if (state.ringing === null) return '现在没有正在响的闹钟。'
        const label = state.ringing.label
        dismiss()
        return `已关闭「${label}」。`
      },
    }),
    defineTool({
      name: 'alarm_clock_timer',
      description: '管理桌面倒计时（计时器）。用户说「倒计时 25 分钟」「番茄钟 25 分钟」「10 分钟后提醒我」时用它；到点会全屏响铃。action=start 开始（可用 card 直接启动保存过的卡片）；pause/resume/cancel/extend 需要 id（先用 list 查）；list 查看倒计时和卡片。',
      presentCall: (args) => ({ card: 'generic', title: `倒计时：${args?.action ?? ''}`, kind: 'edit', rawInput: args }),
      parameters: {
        action: { type: 'string', required: true, enum: ['start', 'pause', 'resume', 'cancel', 'extend', 'list'], description: 'start 开始 / pause 暂停 / resume 继续 / cancel 取消 / extend 加时 / list 查看' },
        id: { type: 'string', description: '倒计时 id（形如 t-xxxxxx），pause/resume/cancel/extend 时必填' },
        card: { type: 'string', description: '倒计时卡片 id 或名字；start 时用它启动保存过的卡片' },
        minutes: { type: 'number', description: '分钟数：start 时作为时长（与 seconds 相加）；extend 时默认 1' },
        seconds: { type: 'number', description: 'start 时额外的秒数' },
        label: { type: 'string', description: '标签，例如「泡面」「番茄钟」' },
        sound: { type: 'string', description: '铃声：内置 id（classic/chime/radar/marimba/sunrise）或自定义铃声 id/名字；默认 chime' },
        volume: { type: 'number', description: '音量 0–1；省略跟随全局' },
        remindBeforeMinutes: { type: 'number', description: '提前多少分钟提醒（0=关闭，最多 1440）；默认关闭' },
      },
      run: (input) => {
        const action = String(input.action || '')
        if (action === 'start') {
          const cardKey = String(input.card || '').trim()
          if (cardKey !== '') {
            const card = findTimerCard(cardKey) || state.timerCards.find((item) => item.label === cardKey) || null
            if (card === null) throw new Error(`找不到倒计时卡片「${cardKey}」`)
            const timer = startTimer({
              cardId: card.id,
              remindBeforeMinutes: input.remindBeforeMinutes,
            })
            return `已开始卡片「${card.label}」：${toolTimerText(timer)}`
          }
          const minutes = Number(input.minutes)
          const seconds = Number(input.seconds)
          if (!(minutes > 0) && !(seconds > 0)) throw new Error('start 需要 minutes、seconds 或 card，例如「25 分钟」')
          const timer = startTimer({
            minutes: Number.isFinite(minutes) ? minutes : 0,
            seconds: Number.isFinite(seconds) ? seconds : 0,
            label: input.label,
            volume: input.volume,
            remindBeforeMinutes: input.remindBeforeMinutes,
            sound: input.sound === undefined ? undefined : resolveToolSound(input.sound),
          })
          return `已开始倒计时：${toolTimerText(timer)}`
        }
        if (action === 'list') {
          const lines = []
          if (state.timers.length > 0) {
            lines.push(`共 ${state.timers.length} 个倒计时：`, ...state.timers.map(toolTimerText))
          } else {
            lines.push('现在没有进行中的倒计时。')
          }
          if (state.timerCards.length > 0) {
            lines.push(`可复用卡片：`, ...state.timerCards.map(toolTimerCardText))
          }
          return lines.join('\n')
        }
        const id = String(input.id || '')
        if (id === '') throw new Error('需要 id；先用 alarm_clock_timer action=list 查看')
        if (action === 'pause') { const timer = pauseTimer(id); return `已暂停：${toolTimerText(timer)}` }
        if (action === 'resume') { const timer = resumeTimer(id); return `已继续：${toolTimerText(timer)}` }
        if (action === 'cancel') { const timer = cancelTimer(id); return `已取消倒计时：[${timer.id}] ${timer.label}` }
        if (action === 'extend') {
          const timer = extendTimer(id, input.minutes === undefined ? 1 : input.minutes)
          return `已加时：${toolTimerText(timer)}`
        }
        throw new Error(`不认识的倒计时操作：${action}`)
      },
    }),
  ]

  // -------------------------------------------------------------------
  // 组装
  // -------------------------------------------------------------------

  // 启动时整理一次：清掉不存在的铃声引用、处理过期的仅一次闹钟。
  {
    const now = Date.now()
    for (const alarm of state.alarms) {
      if (alarm.repeat !== 'once' || !alarm.enabled) continue
      const at = onceAt(alarm)
      if (at !== null && (alarm.lastFiredAt === null || alarm.lastFiredAt < at) && now - at > FIRE_GRACE_MS) {
        if (state.ringing !== null && state.ringing.alarmId === alarm.id) continue
        alarm.enabled = false
        alarm.missedAt = now
      }
    }
    save()
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: API_PREFIX,
    handler: async (req, res) => {
      try {
        await handle(req, res)
      } catch (error) {
        if (!res.headersSent) sendJson(res, 400, { ok: false, error: error?.message || String(error) })
        else res.end()
      }
    },
  }), 'dsh-plugin-alarm-clock: http')

  ctx.effect(() => {
    const timer = setInterval(tick, TICK_MS)
    return () => clearInterval(timer)
  }, 'dsh-plugin-alarm-clock: ticker')

  ctx.effect(() => {
    const timer = setInterval(() => {
      for (const client of clients) {
        try { client.res.write(': ping\n\n') } catch { clients.delete(client) }
      }
    }, HEARTBEAT_MS)
    return () => clearInterval(timer)
  }, 'dsh-plugin-alarm-clock: heartbeat')

  ctx.effect(() => () => {
    for (const client of clients) {
      try { client.res.end() } catch { /* 已经断开 */ }
    }
    clients.clear()
  }, 'dsh-plugin-alarm-clock: sse cleanup')

  ctx.inject(['tools'], (toolCtx) => {
    for (const tool of tools) toolCtx.tools.register(tool)
  })

  console.log(`[dsh-plugin-alarm-clock] 就绪：${storePath}（${state.alarms.length} 个闹钟，${state.timers.length} 个倒计时，${state.timerCards.length} 张卡片，${state.sounds.length} 个自定义铃声）`)
}
