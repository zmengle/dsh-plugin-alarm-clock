/**
 * dsh-plugin-alarm-clock — 闹钟 · Host 半侧
 *
 * 职责：
 *   1. 存：闹钟、铃声库、设置持久化到 `$DSH_HOME/alarm-clock.json`（默认 `~/.dsh/alarm-clock.json`，
 *      可用插件配置 `storePath` 覆盖）；自定义铃声文件放在旁边的 `alarm-clock/sounds/`。
 *   2. 调度：Host 侧每秒检查一次「现在该响哪个闹钟」，进程休眠/改系统时间也能补上；
 *      响铃状态同样持久化，客户端刷新后不会把正在响的闹钟弄丢。
 *   3. 通道：`/api/dsh-alarm-clock/*` 同源 HTTP 端点 + `/events` SSE 推送，
 *      给 Client 半侧读状态、改闹钟、上传/试听铃声、接收响铃事件。
 *   4. 工具：注册 6 个 `alarm_clock_*` 模型工具，让「明早七点叫我」直接变成闹钟。
 *
 * 说明：刻意不 import `@deepseek-ai/*`，只用 Node 内置模块 —— 插件装在 profile 里时
 * 宿主解析第三方包的 ESM 钩子不保证可用，零依赖最稳。
 */

import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { extname, join } from 'node:path'

/** 版本号：跟着 package.json 走（手工同步）。 */
const PACKAGE_VERSION = '0.3.1'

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
const MAX_SOUNDS = 40
const MAX_BACKGROUNDS = 20
const MAX_BACKGROUND_BYTES = 12 * 1024 * 1024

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
        const alarm = sanitizeAlarm(item, soundIds, settings)
        if (alarm !== null) alarms.push(alarm)
      }
    }

    const ringing = sanitizeRinging(src.ringing, alarms, soundIds)

    return {
      version: 1,
      alarms,
      sounds,
      backgrounds,
      settings,
      ringing,
      revision: Number.isFinite(src.revision) ? src.revision : 0,
    }
  }

  function sanitizeAlarm(item, soundIds, settings) {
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
      volume,
      snoozeMinutes: Math.round(clampNumber(item.snoozeMinutes, 1, 60, settings.snoozeMinutes)),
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
    }
    return { ...DEFAULT_BACKGROUND }
  }

  function sanitizeRinging(input, alarms, soundIds) {
    if (input === null || typeof input !== 'object') return null
    if (!Number.isFinite(input.startedAt)) return null
    const alarm = alarms.find((a) => a.id === input.alarmId) || null
    if (!alarm && input.isTest !== true) return null
    const sound = sanitizeSound(input.sound, soundIds) || (alarm !== null ? alarm.sound : { ...DEFAULT_SOUND })
    const quietAt = Number.isFinite(input.quietAt) ? input.quietAt : input.startedAt + 300_000
    return {
      id: typeof input.id === 'string' ? input.id : `r-${Date.now().toString(36)}`,
      alarmId: alarm !== null ? alarm.id : null,
      isTest: input.isTest === true,
      zone: alarm !== null ? alarm.zone : (isValidZone(input.zone) ? input.zone : 'local'),
      label: oneLine(input.label, 80) || (alarm !== null ? alarm.label : '测试响铃'),
      sound,
      volume: clampNumber(input.volume, 0, 1, 0.8),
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
        sounds: state.sounds,
        backgrounds: state.backgrounds,
        settings: state.settings,
        ringing: state.ringing,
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
      volume: alarm.volume,
      snoozeMinutes: alarm.snoozeMinutes,
      nextAt: next,
      snoozedUntil: alarm.enabled && alarm.snoozeUntil !== null && alarm.snoozeUntil > now ? alarm.snoozeUntil : null,
      lastFiredAt: alarm.lastFiredAt,
      missedAt: alarm.missedAt,
      createdAt: alarm.createdAt,
    }
  }

  function ringingView() {
    if (state.ringing === null) return null
    return {
      id: state.ringing.id,
      alarmId: state.ringing.alarmId,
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
    if (sound === null) {
      const names = [...BUILTIN_SOUNDS.map((s) => `${s.id}（${s.name}）`), ...state.sounds.map((s) => `${s.id}（${s.name}）`)].join('、')
      throw new Error(`找不到这个铃声：${JSON.stringify(soundRaw)}。可用：${names}`)
    }
    return {
      label: oneLine(src.label !== undefined ? src.label : base?.label, 80) || '闹钟',
      time,
      zone,
      repeat,
      days,
      date,
      enabled: src.enabled !== undefined ? src.enabled !== false : (base?.enabled ?? true),
      sound,
      volume: src.volume === undefined
        ? (base?.volume ?? null)
        : (src.volume === null ? null : clampNumber(Number(src.volume), 0, 1, state.settings.volume)),
      snoozeMinutes: Math.round(clampNumber(
        src.snoozeMinutes !== undefined ? Number(src.snoozeMinutes) : base?.snoozeMinutes,
        1, 60, state.settings.snoozeMinutes,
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
    Object.assign(alarm, fields, { updatedAt: Date.now() })
    // 时间/重复规则真的变了，贪睡作废；重新启用时也清掉上一次的错过标记。
    if (touched) {
      alarm.snoozeUntil = null
      alarm.lastFiredAt = null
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

  function testRing(input) {
    if (state.ringing !== null) throw new Error('已经有一个闹钟在响，先处理它再试响')
    const src = input !== null && typeof input === 'object' ? input : {}
    const sound = src.sound === undefined ? { ...DEFAULT_SOUND } : normalizeSoundInput(src.sound)
    if (sound === null) throw new Error('找不到这个铃声')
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
    state.ringing = null
    commit({ type: 'dismiss', at: now })
    return true
  }

  function snooze(minutesInput) {
    if (state.ringing === null) throw new Error('现在没有正在响的闹钟')
    if (state.ringing.isTest) throw new Error('测试响铃不能贪睡，直接关闭即可')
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
      state.settings.background = { kind: 'file', id }
      commit()
      sendJson(res, 200, Object.assign({ ok: true, background: backgroundView({ kind: 'file', id }) }, snapshot()))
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
      alarm.missedAt !== null ? '已错过' : null,
    ].filter(Boolean).join('·')
    return `[${alarm.id}] ${alarm.time} ${alarm.label}（${repeatLabel(alarm)}，${zoneText}，${soundName}${flags === '' ? '' : `，${flags}`}）→ ${when}`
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
      description: '列出桌面闹钟插件里的所有闹钟（id、时间、标签、重复规则、铃声、下一次响铃），以及自带的铃声库。用户问「我设了哪些闹钟」时用它。',
      presentCall: (args) => ({ card: 'generic', title: '查看闹钟', kind: 'read', rawInput: args }),
      parameters: {},
      run: () => {
        if (state.alarms.length === 0) {
          return `还没有闹钟。内置铃声：${BUILTIN_SOUNDS.map((s) => `${s.id}（${s.name}）`).join('、')}${state.sounds.length > 0 ? `；自定义：${state.sounds.map((s) => `${s.id}（${s.name}）`).join('、')}` : ''}。`
        }
        const lines = state.alarms.map(toolAlarmText)
        return [`共 ${state.alarms.length} 个闹钟：`, ...lines].join('\n')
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
      description: '让正在响的闹钟贪睡若干分钟（默认用这个闹钟自己的贪睡设置）。',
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
      description: '关闭正在响的闹钟（不贪睡）。',
      presentCall: (args) => ({ card: 'generic', title: '关闭闹钟', kind: 'edit', rawInput: args }),
      parameters: {},
      run: () => {
        if (state.ringing === null) return '现在没有正在响的闹钟。'
        const label = state.ringing.label
        dismiss()
        return `已关闭「${label}」。`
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

  console.log(`[dsh-plugin-alarm-clock] 就绪：${storePath}（${state.alarms.length} 个闹钟，${state.sounds.length} 个自定义铃声）`)
}
