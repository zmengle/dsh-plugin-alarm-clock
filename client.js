window.__ModuleLoader__.load({ id: 'dsh-plugin-alarm-clock', factory: (require) => {
  'use strict'

  // 运行时只依赖 react（平台种子表提供）；不引入别的包，也不假设构建步骤。
  const React = require('react')
  const exports = {}

  exports.name = 'dsh-plugin-alarm-clock'

  /** 主面板 key —— 同时也是侧栏 sidebar.panellist 的 id。 */
  const PANEL_ID = 'alarm-clock'
  /** Host 端点前缀。 */
  const API = '/api/dsh-alarm-clock'
  const PACKAGE = 'dsh-plugin-alarm-clock'
  const STYLE_ID = 'dsh-plugin-alarm-clock/styles'

  const MAX_UPLOAD = 24 * 1024 * 1024
  const WEEK = ['日', '一', '二', '三', '四', '五', '六']
  const WEEK_FULL = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  const REPEATS = [['once', '仅一次'], ['daily', '每天'], ['weekdays', '工作日'], ['custom', '自选']]
  const SNOOZE_CHOICES = [1, 3, 5, 10, 15, 20, 30, 45, 60]
  const TIMER_PRESETS = [1, 3, 5, 10, 15, 25, 45, 60]
  const TIMER_REMIND_CHOICES = [0, 1, 3, 5, 10, 15, 30, 60]
  const AUDIO_EXT_MIME = {
    mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', m4a: 'audio/mp4',
    mp4: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', opus: 'audio/ogg', weba: 'audio/webm', webm: 'audio/webm',
  }

  /** 世界时钟的 localStorage 键；只存 UI 偏好，不碰闹钟数据。 */
  const WORLD_KEY = 'dsh-alarm-clock:world'
  const BACKGROUND_VIEW_KEY = 'dsh-alarm-clock:bg-views'
  const CARD_VIEW_KEY = 'dsh-alarm-clock:cards-view'
  const CARD_ORDER_KEY = 'dsh-alarm-clock:card-order'
  const PAGE_TONE_KEY = 'dsh-alarm-clock:page-tone'
  const PAGE_TONE_VERSION_KEY = 'dsh-alarm-clock:page-tone-version'
  const MC_TAB_KEY = 'dsh-alarm-clock:dashboard-tab'
  const STOPWATCH_KEY = 'dsh-alarm-clock:stopwatch'
  const NOISE_KEY = 'dsh-alarm-clock:noise'
  const MAX_WORLD_CLOCKS = 12
  const LOCAL_ZONE = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'local'
    } catch {
      return 'local'
    }
  })()

  /** 闹钟编辑器的「自定义 IANA」选项值。 */
  const ZONE_CUSTOM = '__custom__'

  const CARD_FILTERS = [
    ['all', '全部'],
    ['alarm', '闹钟'],
    ['timer', '倒计时'],
    ['running', '运行中'],
    ['off', '已关闭'],
    ['missed', '已错过'],
  ]
  const CARD_SIZES = [
    ['s', '小'],
    ['m', '中'],
    ['l', '大'],
  ]

  /** 内置背景（CSS 渐变，不占图片流量）。 */
  const BUILTIN_BACKGROUNDS = [
    { id: 'midnight', name: '午夜', css: 'radial-gradient(120% 160% at 12% -10%, rgba(110,130,255,.28), transparent 60%), linear-gradient(135deg,#0b0d13,#151a26 55%,#0a0c11)' },
    { id: 'aurora', name: '极光', css: 'radial-gradient(100% 140% at 20% 0%, rgba(50,220,190,.35), transparent 55%), linear-gradient(135deg,#061418,#0c3b3a 45%,#241b4a 100%)' },
    { id: 'dusk', name: '暮光', css: 'radial-gradient(100% 140% at 80% 0%, rgba(255,150,110,.28), transparent 55%), linear-gradient(135deg,#1a1024,#4a1f3d 50%,#8a3f3a 100%)' },
    { id: 'ocean', name: '深海', css: 'radial-gradient(100% 140% at 20% 0%, rgba(60,170,255,.25), transparent 55%), linear-gradient(135deg,#04121f,#0a2d4a 55%,#0b4c57 100%)' },
    { id: 'forest', name: '森林', css: 'radial-gradient(100% 140% at 20% 0%, rgba(110,220,140,.22), transparent 55%), linear-gradient(135deg,#07120d,#173d2a 55%,#315f3b 100%)' },
    { id: 'sand', name: '暖砂', css: 'radial-gradient(100% 140% at 20% 0%, rgba(255,200,130,.22), transparent 55%), linear-gradient(135deg,#1c130c,#4b3323 55%,#7a5a3a 100%)' },
  ]
  const DEFAULT_BACKGROUND = { kind: 'builtin', id: 'midnight' }
  const DEFAULT_BACKGROUND_VIEW = { x: 50, y: 50, zoom: 100, fit: 'cover' }

  /** 精选城市；搜索时中文名 / 英文名 / IANA id 都能命中。任意其它 IANA 时区也可以直接搜。 */
  const CITY_CATALOG = [
    { zone: 'Asia/Shanghai', zh: '上海', en: 'Shanghai' },
    { zone: 'Asia/Hong_Kong', zh: '香港', en: 'Hong Kong' },
    { zone: 'Asia/Taipei', zh: '台北', en: 'Taipei' },
    { zone: 'Asia/Tokyo', zh: '东京', en: 'Tokyo' },
    { zone: 'Asia/Seoul', zh: '首尔', en: 'Seoul' },
    { zone: 'Asia/Singapore', zh: '新加坡', en: 'Singapore' },
    { zone: 'Asia/Bangkok', zh: '曼谷', en: 'Bangkok' },
    { zone: 'Asia/Jakarta', zh: '雅加达', en: 'Jakarta' },
    { zone: 'Asia/Manila', zh: '马尼拉', en: 'Manila' },
    { zone: 'Asia/Kuala_Lumpur', zh: '吉隆坡', en: 'Kuala Lumpur' },
    { zone: 'Asia/Ho_Chi_Minh', zh: '胡志明市', en: 'Ho Chi Minh City' },
    { zone: 'Asia/Kolkata', zh: '新德里', en: 'New Delhi' },
    { zone: 'Asia/Karachi', zh: '卡拉奇', en: 'Karachi' },
    { zone: 'Asia/Dhaka', zh: '达卡', en: 'Dhaka' },
    { zone: 'Asia/Dubai', zh: '迪拜', en: 'Dubai' },
    { zone: 'Asia/Riyadh', zh: '利雅得', en: 'Riyadh' },
    { zone: 'Asia/Jerusalem', zh: '耶路撒冷', en: 'Jerusalem' },
    { zone: 'Europe/Istanbul', zh: '伊斯坦布尔', en: 'Istanbul' },
    { zone: 'Europe/Moscow', zh: '莫斯科', en: 'Moscow' },
    { zone: 'Europe/Kyiv', zh: '基辅', en: 'Kyiv' },
    { zone: 'Europe/London', zh: '伦敦', en: 'London' },
    { zone: 'Europe/Paris', zh: '巴黎', en: 'Paris' },
    { zone: 'Europe/Berlin', zh: '柏林', en: 'Berlin' },
    { zone: 'Europe/Rome', zh: '罗马', en: 'Rome' },
    { zone: 'Europe/Madrid', zh: '马德里', en: 'Madrid' },
    { zone: 'Europe/Amsterdam', zh: '阿姆斯特丹', en: 'Amsterdam' },
    { zone: 'Europe/Zurich', zh: '苏黎世', en: 'Zurich' },
    { zone: 'Europe/Stockholm', zh: '斯德哥尔摩', en: 'Stockholm' },
    { zone: 'Europe/Oslo', zh: '奥斯陆', en: 'Oslo' },
    { zone: 'Europe/Copenhagen', zh: '哥本哈根', en: 'Copenhagen' },
    { zone: 'Europe/Helsinki', zh: '赫尔辛基', en: 'Helsinki' },
    { zone: 'Europe/Warsaw', zh: '华沙', en: 'Warsaw' },
    { zone: 'Europe/Prague', zh: '布拉格', en: 'Prague' },
    { zone: 'Europe/Vienna', zh: '维也纳', en: 'Vienna' },
    { zone: 'Europe/Brussels', zh: '布鲁塞尔', en: 'Brussels' },
    { zone: 'Europe/Lisbon', zh: '里斯本', en: 'Lisbon' },
    { zone: 'Europe/Dublin', zh: '都柏林', en: 'Dublin' },
    { zone: 'America/New_York', zh: '纽约', en: 'New York' },
    { zone: 'America/Chicago', zh: '芝加哥', en: 'Chicago' },
    { zone: 'America/Denver', zh: '丹佛', en: 'Denver' },
    { zone: 'America/Los_Angeles', zh: '洛杉矶', en: 'Los Angeles' },
    { zone: 'America/Vancouver', zh: '温哥华', en: 'Vancouver' },
    { zone: 'America/Toronto', zh: '多伦多', en: 'Toronto' },
    { zone: 'America/Mexico_City', zh: '墨西哥城', en: 'Mexico City' },
    { zone: 'America/Sao_Paulo', zh: '圣保罗', en: 'Sao Paulo' },
    { zone: 'America/Argentina/Buenos_Aires', zh: '布宜诺斯艾利斯', en: 'Buenos Aires' },
    { zone: 'America/Lima', zh: '利马', en: 'Lima' },
    { zone: 'America/Santiago', zh: '圣地亚哥', en: 'Santiago' },
    { zone: 'Africa/Cairo', zh: '开罗', en: 'Cairo' },
    { zone: 'Africa/Johannesburg', zh: '约翰内斯堡', en: 'Johannesburg' },
    { zone: 'Africa/Nairobi', zh: '内罗毕', en: 'Nairobi' },
    { zone: 'Africa/Lagos', zh: '拉各斯', en: 'Lagos' },
    { zone: 'Africa/Casablanca', zh: '卡萨布兰卡', en: 'Casablanca' },
    { zone: 'Australia/Sydney', zh: '悉尼', en: 'Sydney' },
    { zone: 'Australia/Melbourne', zh: '墨尔本', en: 'Melbourne' },
    { zone: 'Australia/Brisbane', zh: '布里斯班', en: 'Brisbane' },
    { zone: 'Australia/Perth', zh: '珀斯', en: 'Perth' },
    { zone: 'Pacific/Auckland', zh: '奥克兰', en: 'Auckland' },
    { zone: 'Pacific/Honolulu', zh: '檀香山', en: 'Honolulu' },
    { zone: 'UTC', zh: '协调世界时', en: 'UTC' },
  ]
  const CITY_BY_ZONE = new Map(CITY_CATALOG.map((city) => [city.zone, city]))

  let allZonesCache = null
  const partsFormatterCache = new Map()
  const offsetFormatterCache = new Map()

  function prettifyZone(zone) {
    const last = String(zone).split('/').pop() || String(zone)
    return last.replace(/_/g, ' ')
  }

  function isValidZone(zone) {
    if (typeof zone !== 'string' || zone.trim() === '' || zone === 'local') return false
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: zone }).format(0)
      return true
    } catch {
      return false
    }
  }

  function allZoneIds() {
    if (allZonesCache !== null) return allZonesCache
    let zones = []
    try {
      if (typeof Intl !== 'undefined' && typeof Intl.supportedValuesOf === 'function') {
        zones = Intl.supportedValuesOf('timeZone')
      }
    } catch {
      zones = []
    }
    if (!Array.isArray(zones)) zones = []
    zones = zones.filter((zone) => (
      typeof zone === 'string'
      && !/^(Etc|SystemV|US|Canada|Mexico|Brazil|Chile)\//.test(zone)
    ))
    if (!zones.includes('UTC')) zones.push('UTC')
    zones.sort()
    allZonesCache = zones
    return zones
  }

  function cityInfo(zone) {
    if (zone === 'local') {
      const entry = CITY_BY_ZONE.get(LOCAL_ZONE)
      return {
        zone,
        title: entry ? '本地 · ' + entry.zh : '本地',
        name: entry ? entry.zh : '本地',
        subtitle: LOCAL_ZONE,
        en: 'Local',
      }
    }
    const entry = CITY_BY_ZONE.get(zone)
    if (entry !== undefined) return { zone, title: entry.zh, name: entry.zh, subtitle: zone, en: entry.en }
    const pretty = prettifyZone(zone)
    return { zone, title: pretty, name: pretty, subtitle: zone, en: zone }
  }

  function partsFormatter(zone) {
    if (partsFormatterCache.has(zone)) return partsFormatterCache.get(zone)
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
    partsFormatterCache.set(zone, formatter)
    return formatter
  }

  /** 某一时刻在指定时区的年月日时分秒 / 星期 / 日期键。zone 传 'local' 表示本机。 */
  function zoneParts(zone, now) {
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
        key: d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()),
      }
    }
    const values = {}
    for (const part of partsFormatter(zone).formatToParts(new Date(now))) {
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
      key: y + '-' + pad2(m) + '-' + pad2(d),
    }
  }

  function formatClock(parts, hour12, showSeconds) {
    let hour = parts.h
    let suffix = ''
    if (hour12) {
      suffix = hour < 12 ? 'AM' : 'PM'
      hour %= 12
      if (hour === 0) hour = 12
    }
    return {
      main: (hour12 ? String(hour) : pad2(hour)) + ':' + pad2(parts.min),
      seconds: showSeconds ? ':' + pad2(parts.s) : '',
      suffix,
    }
  }

  function formatOffsetMinutes(minutes) {
    const sign = minutes >= 0 ? '+' : '-'
    const abs = Math.abs(minutes)
    return 'GMT' + sign + pad2(Math.floor(abs / 60)) + ':' + pad2(abs % 60)
  }

  function normalizeOffsetName(name) {
    if (!name || name === 'GMT') return 'GMT+00:00'
    const match = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(name)
    if (match === null) return name
    return 'GMT' + match[1] + pad2(Number(match[2])) + ':' + (match[3] || '00')
  }

  function offsetOf(zone, now) {
    if (zone === 'local') return formatOffsetMinutes(-new Date(now).getTimezoneOffset())
    try {
      let formatter = offsetFormatterCache.get(zone)
      if (formatter === undefined) {
        formatter = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' })
        offsetFormatterCache.set(zone, formatter)
      }
      const part = formatter.formatToParts(new Date(now)).find((item) => item.type === 'timeZoneName')
      return normalizeOffsetName(part?.value)
    } catch {
      return ''
    }
  }

  function dayDiff(targetKey, localKey) {
    const [ty, tm, td] = targetKey.split('-').map(Number)
    const [ly, lm, ld] = localKey.split('-').map(Number)
    return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(ly, lm - 1, ld)) / 86400000)
  }

  function dayDiffLabel(diff) {
    if (diff === 0) return '今天'
    if (diff === 1) return '明天'
    if (diff === -1) return '昨天'
    return diff > 0 ? diff + ' 天后' : (-diff) + ' 天前'
  }

  /** 闹钟行/hero 用的日期：近三天说今天/明天/后天，远的直接写月日。 */
  function zoneDayText(zone, target, now) {
    const targetParts = zoneParts(zone, target)
    const nowParts = zoneParts(zone, now)
    const diff = dayDiff(targetParts.key, nowParts.key)
    if (diff === 0) return '今天'
    if (diff === 1) return '明天'
    if (diff === 2) return '后天'
    if (diff === -1) return '昨天'
    return (targetParts.m) + ' 月 ' + targetParts.d + ' 日'
  }

  function clockAriaLabel(zone, parts, now, hour12) {
    const info = cityInfo(zone)
    const clock = formatClock(parts, hour12, true)
    return info.title + ' 当前时间 ' + clock.main + clock.seconds + (clock.suffix ? ' ' + clock.suffix : '')
      + '，' + parts.y + ' 年 ' + parts.m + ' 月 ' + parts.d + ' 日 周' + WEEK[parts.weekday]
      + '，' + offsetOf(zone, now)
  }

  function buildCityOptions(query, exclude) {
    const q = String(query || '').trim().toLowerCase()
    const excluded = exclude instanceof Set ? exclude : new Set()
    const out = []
    const seen = new Set()
    const push = (zone) => {
      if (seen.has(zone) || excluded.has(zone)) return
      seen.add(zone)
      out.push(zone)
    }
    const matches = (text) => String(text).toLowerCase().includes(q)
    if (q === '') {
      for (const city of CITY_CATALOG) push(city.zone)
      return out
    }
    for (const city of CITY_CATALOG) {
      if (matches(city.zh) || matches(city.en) || matches(city.zone)) push(city.zone)
    }
    for (const zone of allZoneIds()) {
      if (!CITY_BY_ZONE.has(zone) && matches(zone)) push(zone)
    }
    const raw = String(query || '').trim()
    if (out.length === 0 && isValidZone(raw)) out.push(raw)
    return out.slice(0, 80)
  }

  function readWorldPrefs() {
    const fallback = { worldZones: ['Asia/Taipei', 'Asia/Tokyo', 'Asia/Seoul', 'Asia/Singapore'], clockHour12: false, clockSeconds: true, worldZone: 'local' }
    try {
      if (typeof localStorage === 'undefined') return fallback
      const raw = localStorage.getItem(WORLD_KEY)
      if (raw === null) return fallback
      const parsed = JSON.parse(raw)
      const zones = []
      const input = Array.isArray(parsed?.zones) ? parsed.zones : []
      for (const zone of input) {
        if (typeof zone !== 'string' || zone === LOCAL_ZONE || zones.includes(zone) || !isValidZone(zone)) continue
        zones.push(zone)
        if (zones.length >= MAX_WORLD_CLOCKS) break
      }
      let selected = typeof parsed?.selected === 'string' ? parsed.selected : 'local'
      if (selected !== 'local' && !zones.includes(selected)) selected = 'local'
      return {
        worldZones: zones,
        clockHour12: parsed?.hour12 === true,
        clockSeconds: parsed?.showSeconds !== false,
        worldZone: selected,
      }
    } catch {
      return fallback
    }
  }

  function readCardViewPrefs() {
    const fallback = { cardFilter: 'all', cardSize: 'm' }
    try {
      if (typeof localStorage === 'undefined') return fallback
      const raw = localStorage.getItem(CARD_VIEW_KEY)
      if (raw === null) return fallback
      const parsed = JSON.parse(raw)
      const filter = CARD_FILTERS.some(([value]) => value === parsed?.filter) ? parsed.filter : 'all'
      const size = CARD_SIZES.some(([value]) => value === parsed?.size) ? parsed.size : 'm'
      return { cardFilter: filter, cardSize: size }
    } catch {
      return fallback
    }
  }

  function saveCardViewPrefs() {
    try {
      if (typeof localStorage === 'undefined') return
      localStorage.setItem(CARD_VIEW_KEY, JSON.stringify({ filter: ui.cardFilter, size: ui.cardSize }))
    } catch { /* 隐私模式写不了，忽略 */ }
  }

  function readCardOrder() {
    try {
      if (typeof localStorage === 'undefined') return []
      const raw = localStorage.getItem(CARD_ORDER_KEY)
      if (raw === null) return []
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      return parsed.filter((key) => typeof key === 'string' && key !== '').slice(0, 500)
    } catch {
      return []
    }
  }

  function saveCardOrder() {
    try {
      if (typeof localStorage === 'undefined') return
      localStorage.setItem(CARD_ORDER_KEY, JSON.stringify(ui.cardOrder))
    } catch { /* 隐私模式写不了，忽略 */ }
  }

  function readPageTone() {
    const fallback = { opacity: 0.95, brightness: 1.25, clockOpacity: 0.45 }
    try {
      if (typeof localStorage === 'undefined') return fallback
      if (localStorage.getItem(PAGE_TONE_VERSION_KEY) !== '3') return fallback
      const raw = localStorage.getItem(PAGE_TONE_KEY)
      if (raw === null) return fallback
      const parsed = JSON.parse(raw)
      return {
        opacity: clamp(Number(parsed?.opacity) || fallback.opacity, 0.2, 1),
        brightness: clamp(Number(parsed?.brightness) || fallback.brightness, 0.5, 1.5),
        clockOpacity: clamp(Number(parsed?.clockOpacity) || fallback.clockOpacity, 0.2, 1),
      }
    } catch {
      return fallback
    }
  }

  function savePageTone() {
    try {
      if (typeof localStorage === 'undefined') return
      localStorage.setItem(PAGE_TONE_KEY, JSON.stringify(ui.pageTone))
      localStorage.setItem(PAGE_TONE_VERSION_KEY, '3')
    } catch { /* 隐私模式写不了，忽略 */ }
  }

  function readMcTab() {
    try {
      if (typeof localStorage === 'undefined') return 'clock'
      const raw = localStorage.getItem(MC_TAB_KEY)
      return raw === 'local' || raw === 'zones' ? raw : 'clock'
    } catch {
      return 'clock'
    }
  }

  function saveMcTab() {
    try {
      if (typeof localStorage === 'undefined') return
      localStorage.setItem(MC_TAB_KEY, ui.mcTab)
    } catch { /* 忽略 */ }
  }

  function readStopwatch() {
    try {
      if (typeof localStorage === 'undefined') return { running: false, startAt: 0, elapsedMs: 0 }
      const parsed = JSON.parse(localStorage.getItem(STOPWATCH_KEY) || 'null')
      const elapsedMs = Math.max(0, Number(parsed?.elapsedMs) || 0)
      const running = parsed?.running === true
      const startAt = running ? Math.max(0, Number(parsed?.startAt) || Date.now()) : 0
      return { running, startAt, elapsedMs }
    } catch {
      return { running: false, startAt: 0, elapsedMs: 0 }
    }
  }

  function saveStopwatch() {
    try {
      if (typeof localStorage === 'undefined') return
      localStorage.setItem(STOPWATCH_KEY, JSON.stringify(ui.stopwatch))
    } catch { /* 忽略 */ }
  }

  function readNoisePrefs() {
    try {
      if (typeof localStorage === 'undefined') return { type: 'white', volume: 0.35, playing: false }
      const parsed = JSON.parse(localStorage.getItem(NOISE_KEY) || 'null')
      const type = parsed?.type === 'pink' || parsed?.type === 'brown' ? parsed.type : 'white'
      return {
        type,
        volume: clamp(Number(parsed?.volume) || 0.35, 0, 1),
        playing: false,
      }
    } catch {
      return { type: 'white', volume: 0.35, playing: false }
    }
  }

  function saveNoisePrefs() {
    try {
      if (typeof localStorage === 'undefined') return
      localStorage.setItem(NOISE_KEY, JSON.stringify({ type: ui.noise.type, volume: ui.noise.volume }))
    } catch { /* 忽略 */ }
  }

  // -------------------------------------------------------------------------
  // 样式
  // -------------------------------------------------------------------------
  const CSS = `
.ac-root{position:relative;display:flex;flex-direction:column;flex:1 1 auto;width:100%;height:100%;min-height:0;box-sizing:border-box;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.5;contain:layout style}
.ac-head{flex:none;display:flex;align-items:center;gap:10px;padding:12px 18px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.ac-brand{display:flex;align-items:center;gap:8px;min-width:0;color:var(--dsw-alias-label-primary)}
.ac-title{font-size:15px;font-weight:600;letter-spacing:.2px;white-space:nowrap}
.ac-headActions{margin-left:auto;display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.ac-headScope{font-size:10px;font-weight:600;letter-spacing:.6px;color:var(--dsw-alias-label-secondary);white-space:nowrap;margin-right:2px}
.ac-tabs{flex:none;display:flex;align-items:center;gap:2px;padding:0 18px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.ac-tab{position:relative;height:34px;padding:0 10px;border:0;background:none;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
.ac-tab:hover{color:var(--dsw-alias-label-primary)}
.ac-tab[data-active="true"]{color:var(--dsw-alias-label-primary)}
.ac-tab[data-active="true"]::after{content:"";position:absolute;left:8px;right:8px;bottom:-1px;height:2px;border-radius:2px;background:var(--dsw-alias-brand-primary)}
.ac-tab:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px;border-radius:6px}
.ac-scroll{flex:1 1 auto;min-height:0;overflow:auto;padding:18px;display:flex;flex-direction:column;gap:16px}
.ac-hero{position:relative;flex:none;border:1px solid var(--dsw-alias-border-l1);border-radius:18px;padding:22px 24px 20px;overflow:hidden;background:radial-gradient(130% 150% at 10% -20%, color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent), transparent 62%), var(--dsw-alias-bg-layer-1)}
.ac-hero::after{content:"";position:absolute;right:-64px;top:-78px;width:230px;height:230px;border-radius:50%;border:1px solid var(--dsw-alias-border-l2);opacity:.55;pointer-events:none}
.ac-hero::before{content:"";position:absolute;right:-18px;top:-32px;width:140px;height:140px;border-radius:50%;border:1px dashed var(--dsw-alias-border-l2);opacity:.4;pointer-events:none}
.ac-heroRow{display:flex;align-items:center;gap:24px;position:relative;z-index:2}
.ac-heroDial{flex:none;width:168px;height:168px;display:flex;align-items:center;justify-content:center}
.ac-heroInfo{flex:1 1 auto;min-width:0}
.ac-heroBg{position:absolute;inset:0;z-index:0;overflow:hidden;background:var(--dsw-alias-bg-base);pointer-events:none}
.ac-heroBgImg{display:block;width:100%;height:100%;object-fit:cover;object-position:center;will-change:transform}
.ac-heroBgGradient{position:absolute;inset:0;background-size:cover;background-position:center}
.ac-heroScrim{position:absolute;inset:0;background:rgba(5,7,10,.52);pointer-events:none}
.ac-hero::before,.ac-hero::after{z-index:1}
.ac-dial{display:block;overflow:visible;filter:drop-shadow(0 10px 18px rgba(0,0,0,.28))}
.ac-dialBezel{fill:none;stroke:rgba(255,255,255,.2);stroke-width:2}
.ac-dialFace{stroke:rgba(255,255,255,.1);stroke-width:1.2}
.ac-dialInnerRing{fill:none;stroke:rgba(255,255,255,.07);stroke-width:1}
.ac-dialGlass{pointer-events:none}
.ac-dialTick{stroke:rgba(255,255,255,.3);stroke-width:1;opacity:.72}
.ac-dialTick[data-major="true"]{stroke:rgba(255,255,255,.74);stroke-width:2;opacity:1}
.ac-dialNumeral{fill:rgba(255,255,255,.62);font-size:13.5px;font-weight:600;font-family:inherit;text-anchor:middle;dominant-baseline:central}
.ac-dialHour{stroke:#f4f7ff;stroke-width:5.6;stroke-linecap:round;filter:drop-shadow(0 2px 2px rgba(0,0,0,.5))}
.ac-dialMinute{stroke:#f4f7ff;stroke-width:3.4;stroke-linecap:round;filter:drop-shadow(0 2px 2px rgba(0,0,0,.5))}
.ac-dialSecond{stroke:#ff6b6b;stroke-width:1.4;stroke-linecap:round;filter:drop-shadow(0 1px 2px rgba(0,0,0,.5))}
.ac-dialSecondTail{fill:#ff6b6b}
.ac-dialCenterCap{fill:#0b1018;stroke:rgba(255,255,255,.26);stroke-width:1.4}
.ac-dialCenter{fill:#ff6b6b}
.ac-dialCenterHole{fill:#0b1018}
.ac-clockLocalDial{filter:none}
.ac-clockZone .ac-dial{filter:drop-shadow(0 6px 12px rgba(0,0,0,.24))}
.ac-dial[data-mini="true"] .ac-dialNumeral{display:none}
.ac-dial[data-mini="true"] .ac-dialHour{stroke-width:4.5}
.ac-dial[data-mini="true"] .ac-dialMinute{stroke-width:3}
.ac-dial[data-mini="true"] .ac-dialSecond{stroke-width:1.4}
.ac-heroDial svg,.ac-worldDial svg,.ac-cityDial svg{width:100%;height:100%}
.ac-suffix{margin-left:2px;font-size:12px;font-weight:600;letter-spacing:.5px;color:var(--dsw-alias-label-secondary);align-self:flex-end;margin-bottom:10px}
.ac-clockRow{display:flex;align-items:baseline;gap:4px}
.ac-clock{font-size:58px;line-height:.95;font-weight:300;letter-spacing:-2.5px;font-variant-numeric:tabular-nums;font-feature-settings:"tnum"}
.ac-seconds{font-size:21px;font-weight:400;letter-spacing:0;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.ac-date{margin-top:9px;font-size:12px;letter-spacing:.4px;color:var(--dsw-alias-label-secondary)}
.ac-next{margin-top:15px;display:flex;align-items:center;gap:9px;flex-wrap:wrap;font-size:12.5px;color:var(--dsw-alias-label-secondary)}
.ac-nextPill{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;background:color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent);color:var(--dsw-alias-brand-primary);font-weight:600;font-variant-numeric:tabular-nums}
.ac-nextLabel{color:var(--dsw-alias-label-primary);font-weight:500}
.ac-sectionHead{display:flex;align-items:center;gap:8px;padding:2px 2px 0}
.ac-sectionTitle{font-size:12px;font-weight:600;letter-spacing:.5px;color:var(--dsw-alias-label-secondary);text-transform:none}
.ac-sectionHint{margin-left:auto;font-size:11px;color:var(--dsw-alias-label-secondary)}
.ac-list{display:flex;flex-direction:column;gap:8px}
.ac-row{display:flex;align-items:center;gap:10px;padding:11px 13px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1);cursor:pointer;transition:border-color .15s,box-shadow .15s;text-align:left}
.ac-row:hover{border-color:var(--dsw-alias-border-l2)}
.ac-row:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.ac-row[data-enabled="false"]{opacity:.54}
.ac-row[data-ringing="true"]{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 1px color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, transparent),0 8px 24px color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent)}
.ac-time{flex:none;min-width:74px;padding:0;border:0;background:none;color:inherit;font:inherit;font-size:24px;font-weight:500;letter-spacing:-.6px;font-variant-numeric:tabular-nums;text-align:left;cursor:pointer}
.ac-rowMain{flex:1 1 auto;min-width:0}
.ac-rowLabel{display:flex;align-items:center;gap:7px;font-size:13.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ac-rowMeta{margin-top:2px;font-size:11.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ac-badge{flex:none;font-size:10px;line-height:1.6;font-weight:600;padding:0 6px;border-radius:999px;border:1px solid currentColor;color:var(--dsw-alias-brand-primary);opacity:.9}
.ac-badge[data-kind="warn"]{color:var(--dsw-alias-state-warn-primary)}
.ac-badge[data-kind="error"]{color:var(--dsw-alias-state-error-primary)}
.ac-rowActions{flex:none;display:flex;align-items:center;gap:2px}
.ac-iconBtn{width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;padding:0;border-radius:8px;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;transition:background .15s,color .15s}
.ac-iconBtn:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.ac-iconBtn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.ac-toggle{flex:none;width:40px;height:23px;padding:0;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);position:relative;cursor:pointer;transition:background .18s,border-color .18s}
.ac-toggle[data-on="true"]{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}
.ac-toggle[data-on="true"] .ac-toggleKnob{background:var(--dsw-alias-bg-base,#0b0c0e)}
.ac-toggle:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.ac-toggleKnob{position:absolute;top:2px;left:2px;width:17px;height:17px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.3);transition:transform .18s}
.ac-toggle[data-on="true"] .ac-toggleKnob{transform:translateX(17px)}
.ac-primary{height:30px;padding:0 12px;border-radius:8px;border:1px solid var(--dsw-alias-brand-primary);background:var(--dsw-alias-brand-primary);color:#0b0c0e;color:var(--dsw-alias-bg-base,#0b0c0e);font:inherit;font-size:12px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.ac-primary:hover{filter:brightness(1.06)}
.ac-primary:active{transform:translateY(1px)}
.ac-primary:disabled{opacity:.5;cursor:default;transform:none}
.ac-primary:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.ac-ghost{height:28px;padding:0 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.ac-ghost:hover{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}
.ac-ghost:active{transform:translateY(1px)}
.ac-ghost:disabled{opacity:.5;cursor:default;transform:none}
.ac-ghost:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.ac-danger{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent)}
.ac-danger:hover{color:#fff;background:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary)}
.ac-empty{display:flex;flex-direction:column;align-items:center;gap:10px;padding:38px 16px;border:1px dashed var(--dsw-alias-border-l2);border-radius:16px;color:var(--dsw-alias-label-secondary);text-align:center}
.ac-emptyTitle{font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary)}
.ac-emptyHint{font-size:12px;max-width:340px}
.ac-world{display:flex;flex-direction:column;gap:14px}
.ac-worldHead{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ac-worldHeadTitle{font-size:14px;font-weight:600;letter-spacing:.3px;color:var(--dsw-alias-label-primary)}
.ac-worldHead .ac-sectionHint{margin-left:4px}
.ac-worldActions{margin-left:auto;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.ac-worldMain{display:flex;align-items:center;gap:22px;padding:18px 20px;border:1px solid var(--dsw-alias-border-l1);border-radius:18px;background:radial-gradient(120% 160% at 8% -20%, color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent), transparent 60%), var(--dsw-alias-bg-layer-1);position:relative;overflow:hidden}
.ac-worldMain > .ac-worldDial,.ac-worldMain > .ac-worldInfo{position:relative;z-index:2}
.ac-worldMain[data-has-bg="true"]{color:#fff}
.ac-worldMain[data-has-bg="true"] .ac-worldZone,.ac-worldMain[data-has-bg="true"] .ac-worldMeta{color:rgba(255,255,255,.72)}
.ac-worldMain[data-has-bg="true"] .ac-worldTag{border-color:rgba(255,255,255,.24);color:rgba(255,255,255,.8)}
.ac-worldDial{flex:none;width:200px;height:200px;display:flex;align-items:center;justify-content:center}
.ac-worldInfo{min-width:0;flex:1 1 auto}
.ac-worldTitle{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.ac-worldCity{font-size:20px;font-weight:600;letter-spacing:.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ac-worldZone{font-size:10.5px;color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ac-worldTime{display:flex;align-items:baseline;gap:3px;margin-top:4px}
.ac-worldClock{font-size:44px;line-height:1;font-weight:300;letter-spacing:-1.8px;font-variant-numeric:tabular-nums;font-feature-settings:"tnum"}
.ac-worldSeconds{font-size:18px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.ac-worldSuffix{margin-left:3px;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary);letter-spacing:.4px}
.ac-worldMeta{margin-top:8px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;color:var(--dsw-alias-label-secondary)}
.ac-worldTag{padding:1px 7px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);font-size:10px;color:var(--dsw-alias-label-secondary)}
.ac-worldGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(238px,1fr));gap:8px}
.ac-cityCard{position:relative;display:flex;align-items:center;gap:10px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1);cursor:pointer;text-align:left;transition:border-color .15s,box-shadow .15s}
.ac-cityCard:hover{border-color:var(--dsw-alias-border-l2)}
.ac-cityCard:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.ac-cityCard[data-active="true"]{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 1px color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, transparent)}
.ac-cityDial{flex:none;width:58px;height:58px;display:flex;align-items:center;justify-content:center}
.ac-cityMain{flex:1 1 auto;min-width:0}
.ac-cityName{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ac-cityZone{font-size:10px;color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ac-cityTime{margin-top:1px;font-size:19px;font-weight:500;letter-spacing:-.4px;font-variant-numeric:tabular-nums}
.ac-cityTime small{margin-left:3px;font-size:10px;font-weight:500;color:var(--dsw-alias-label-secondary)}
.ac-cityMeta{margin-top:1px;font-size:10.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ac-cityRemove{position:absolute;top:5px;right:5px;width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:1px solid transparent;border-radius:6px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);cursor:pointer;opacity:0;transition:opacity .15s,color .15s}
.ac-cityCard:hover .ac-cityRemove,.ac-cityCard:focus-within .ac-cityRemove,.ac-cityRemove:focus-visible{opacity:1}
.ac-cityRemove:hover{color:var(--dsw-alias-state-error-primary)}
.ac-hero[data-has-bg="true"]{color:#fff}
.ac-hero[data-has-bg="true"] .ac-date,.ac-hero[data-has-bg="true"] .ac-next,.ac-hero[data-has-bg="true"] .ac-seconds,.ac-hero[data-has-bg="true"] .ac-suffix{color:rgba(255,255,255,.72)}
.ac-hero[data-has-bg="true"] .ac-nextLabel{color:#fff}
.ac-hero[data-has-bg="true"] .ac-nextPill{color:#fff;background:rgba(255,255,255,.16)}
.ac-bgGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:8px}
.ac-bgPreview{position:relative;height:132px;border-radius:12px;overflow:hidden;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);margin-bottom:12px}
.ac-bgControls{display:flex;flex-direction:column;gap:8px}
.ac-bgControlRow{display:flex;align-items:center;gap:10px;font-size:11.5px;color:var(--dsw-alias-label-secondary)}
.ac-bgControlLabel{flex:none;width:78px}
.ac-bgControlRow input[type="range"]{flex:1 1 auto;min-width:0;accent-color:var(--dsw-alias-brand-primary)}
.ac-bgControlValue{flex:none;width:40px;text-align:right;font-variant-numeric:tabular-nums}
.ac-bgControlFoot{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:2px}
.ac-fitSwitch{display:inline-flex;align-items:center;gap:2px;padding:2px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1)}
.ac-fitSwitch button{height:24px;min-width:46px;padding:0 9px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;cursor:pointer}
.ac-fitSwitch button:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2)}
.ac-fitSwitch button[data-active="true"]{background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base);font-weight:600}
.ac-bgTile,.ac-bgCard{position:relative;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);padding:6px}
.ac-bgTile{cursor:pointer;text-align:left;font:inherit;color:inherit;display:flex;flex-direction:column;gap:6px}
.ac-bgTile:hover,.ac-bgCard:hover{border-color:var(--dsw-alias-border-l2)}
.ac-bgTile[data-active="true"],.ac-bgCard[data-active="true"]{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 1px color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, transparent)}
.ac-bgTile:focus-visible,.ac-bgPick:focus-visible,.ac-bgRemove:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.ac-bgPick{display:flex;flex-direction:column;gap:6px;width:100%;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.ac-bgThumb{display:block;width:100%;height:72px;border-radius:9px;background-size:cover;background-position:center;border:1px solid rgba(255,255,255,.08)}
.ac-bgName{font-size:11.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 2px}
.ac-bgRemove{position:absolute;top:2px;right:2px;width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:1px solid rgba(255,255,255,.16);border-radius:7px;background:rgba(10,12,16,.62);color:#fff;cursor:pointer;opacity:0;transition:opacity .15s}
.ac-bgCard:hover .ac-bgRemove,.ac-bgRemove:focus-visible{opacity:1}
.ac-bgRemove:hover{color:var(--dsw-alias-state-error-primary)}
.ac-foot{flex:none;display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:2px;padding:10px 2px 2px;border-top:1px solid var(--dsw-alias-border-l1);font-size:11px;color:var(--dsw-alias-label-secondary)}
.ac-footDot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-success-primary);box-shadow:0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-success-primary) 18%, transparent)}
.ac-footDot[data-state="reconnecting"]{background:var(--dsw-alias-state-warn-primary);box-shadow:0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-warn-primary) 18%, transparent)}
.ac-footDot[data-state="down"]{background:var(--dsw-alias-state-error-primary);box-shadow:0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-error-primary) 18%, transparent)}
.ac-footSpacer{flex:1 1 auto}
.ac-kbd{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:10px;padding:1px 5px;border-radius:5px;border:1px solid var(--dsw-alias-border-l2);border-bottom-width:2px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary)}

/* 对话框 */
.ac-scrim{position:fixed;inset:0;z-index:50000;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(8,10,14,.46);backdrop-filter:blur(2px);animation:ac-fade .16s ease}
.ac-dialog{width:min(560px,100%);max-height:min(88vh,780px);overflow:auto;border-radius:18px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-overlay);box-shadow:0 24px 60px rgba(0,0,0,.38);padding:20px;box-sizing:border-box}
.ac-dialogHead{display:flex;align-items:flex-start;gap:10px;margin-bottom:16px}
.ac-dialogTitle{font-size:16px;font-weight:650;letter-spacing:.2px}
.ac-dialogSub{margin-top:3px;font-size:11.5px;color:var(--dsw-alias-label-secondary)}
.ac-dialogClose{margin-left:auto;flex:none}
.ac-field{display:flex;flex-direction:column;gap:6px;margin-bottom:14px}
.ac-fieldLabel{font-size:11.5px;font-weight:600;letter-spacing:.4px;color:var(--dsw-alias-label-secondary)}
.ac-input,.ac-select,.ac-timeInput{height:34px;box-sizing:border-box;padding:0 10px;border-radius:9px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;outline:none}
.ac-input:focus,.ac-select:focus,.ac-timeInput:focus{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent)}
.ac-timeInput{font-size:24px;font-weight:500;height:46px;font-variant-numeric:tabular-nums;letter-spacing:.5px;align-self:flex-start;min-width:132px}
.ac-timeInput::selection{background:color-mix(in srgb, var(--dsw-alias-brand-primary) 26%, transparent);color:var(--dsw-alias-label-primary)}
.ac-timeInput::-webkit-datetime-edit-hour-field:focus,.ac-timeInput::-webkit-datetime-edit-minute-field:focus,.ac-timeInput::-webkit-datetime-edit-ampm-field:focus{background:color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent);color:var(--dsw-alias-label-primary);border-radius:4px}
.ac-chips{display:flex;flex-wrap:wrap;gap:6px}
.ac-chip{height:26px;padding:0 9px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:11.5px;cursor:pointer;transition:all .14s}
.ac-chip:hover{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}
.ac-chip[data-active="true"]{border-color:var(--dsw-alias-brand-primary);background:color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent);color:var(--dsw-alias-brand-primary);font-weight:600}
.ac-chip:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.ac-row2{display:flex;gap:12px}
.ac-row2>*{flex:1 1 0;min-width:0}
.ac-soundPick{display:flex;gap:8px;align-items:center}
.ac-soundPick .ac-select{flex:1 1 auto;min-width:0}
.ac-check{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--dsw-alias-label-secondary);cursor:pointer}
.ac-check input{accent-color:var(--dsw-alias-brand-primary)}
.ac-range{width:100%;accent-color:var(--dsw-alias-brand-primary)}
.ac-dialogFoot{display:flex;align-items:center;gap:8px;margin-top:18px;padding-top:14px;border-top:1px solid var(--dsw-alias-border-l1);flex-wrap:wrap}
.ac-dialogFoot .ac-spacer{flex:1 1 auto}
.ac-pickSearch{margin-bottom:10px}
.ac-pickSearch .ac-input{width:100%}
.ac-pickList{display:flex;flex-direction:column;gap:2px;max-height:min(46vh,340px);overflow:auto;margin:0 -4px;padding:0 4px}
.ac-pickRow{display:flex;align-items:center;gap:10px;width:100%;padding:8px 10px;border:1px solid transparent;border-radius:9px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
.ac-pickRow:hover{background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-border-l1)}
.ac-pickRow:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
.ac-pickMain{flex:1 1 auto;min-width:0}
.ac-pickName{font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ac-pickZone{font-size:10.5px;color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ac-pickTime{flex:none;font-size:12px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.ac-pickEmpty{padding:18px;text-align:center;color:var(--dsw-alias-label-secondary);font-size:12px}
.ac-hint{font-size:11.5px;color:var(--dsw-alias-label-secondary);line-height:1.55}
.ac-errorText{font-size:11.5px;color:var(--dsw-alias-state-error-primary)}
.ac-divider{height:1px;background:var(--dsw-alias-border-l1);margin:16px 0}

/* 铃声库 */
.ac-soundRow{display:flex;align-items:center;gap:10px;padding:9px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:11px;background:var(--dsw-alias-bg-layer-1)}
.ac-soundRow[data-playing="true"]{border-color:var(--dsw-alias-brand-primary)}
.ac-soundIcon{flex:none;width:32px;height:32px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);color:var(--dsw-alias-brand-primary)}
.ac-soundName{font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ac-soundMeta{font-size:11px;color:var(--dsw-alias-label-secondary);margin-top:1px}
.ac-soundMain{flex:1 1 auto;min-width:0}
.ac-soundActions{flex:none;display:flex;align-items:center;gap:2px}
.ac-drop{display:flex;flex-direction:column;align-items:center;gap:6px;padding:18px;border:1px dashed var(--dsw-alias-border-l2);border-radius:12px;color:var(--dsw-alias-label-secondary);font-size:12px;text-align:center}

/* 响铃遮罩 */
.ac-ringScrim{position:fixed;inset:0;z-index:60000;display:flex;align-items:center;justify-content:center;padding:24px;background:radial-gradient(circle at 50% 36%, rgba(28,32,46,.66), rgba(5,6,9,.94));backdrop-filter:blur(6px);animation:ac-fade .22s ease}
.ac-ringCard{position:relative;width:min(540px,100%);text-align:center;color:#fff;padding:34px 28px 26px;border-radius:26px;border:1px solid rgba(255,255,255,.14);background:linear-gradient(180deg, rgba(255,255,255,.09), rgba(255,255,255,.025));box-shadow:0 30px 90px rgba(0,0,0,.55);overflow:hidden}
.ac-ringBell{position:relative;width:76px;height:76px;margin:2px auto 14px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:var(--dsw-alias-bg-base,#0b0c0e);background:var(--dsw-alias-brand-primary);box-shadow:0 0 0 10px color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent),0 14px 40px color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, transparent)}
.ac-ringBell[data-quiet="true"]{animation:none;background:rgba(255,255,255,.16);box-shadow:none;color:rgba(255,255,255,.78)}
.ac-ringBell:not([data-quiet="true"]){animation:ac-shake 1.05s ease-in-out infinite}
.ac-ringPulse{position:absolute;inset:-10px;border-radius:50%;border:1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 60%, transparent);animation:ac-pulse 2.1s ease-out infinite;pointer-events:none}
.ac-ringPulse[data-delay="1"]{animation-delay:.7s}
.ac-ringPulse[data-delay="2"]{animation-delay:1.4s}
.ac-ringTitle{font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:rgba(255,255,255,.62);font-weight:600}
.ac-ringClock{margin-top:8px;font-size:56px;line-height:1;font-weight:300;letter-spacing:-2.5px;font-variant-numeric:tabular-nums;font-feature-settings:"tnum"}
.ac-ringLabel{margin-top:10px;font-size:20px;font-weight:600;letter-spacing:.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ac-ringMeta{margin-top:6px;font-size:12px;color:rgba(255,255,255,.66)}
.ac-ringNotice{margin-top:16px;padding:9px 12px;border-radius:10px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.12);font-size:12px;color:rgba(255,255,255,.82)}
.ac-ringNotice[data-kind="error"]{background:rgba(255,92,92,.14);border-color:rgba(255,92,92,.35);color:#ffd7d7}
.ac-ringNotice button{margin-left:6px;font:inherit;font-size:12px;font-weight:600;color:#fff;background:none;border:0;border-bottom:1px solid rgba(255,255,255,.6);cursor:pointer;padding:0 0 1px}
.ac-ringActions{display:flex;align-items:center;justify-content:center;gap:12px;margin-top:24px;flex-wrap:wrap}
.ac-ringBtn{height:44px;min-width:132px;padding:0 18px;border-radius:12px;font:inherit;font-size:14px;font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;border:1px solid transparent;transition:transform .12s,filter .15s}
.ac-ringBtn:active{transform:scale(.98)}
.ac-ringBtn[data-kind="snooze"]{background:rgba(255,255,255,.1);border-color:rgba(255,255,255,.26);color:#fff}
.ac-ringBtn[data-kind="snooze"]:hover{background:rgba(255,255,255,.17)}
.ac-ringBtn[data-kind="dismiss"]{background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base,#0b0c0e);box-shadow:0 10px 28px color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, transparent)}
.ac-ringBtn[data-kind="dismiss"]:hover{filter:brightness(1.07)}
.ac-ringBtn:focus-visible{outline:2px solid #fff;outline-offset:3px}
.ac-ringHint{margin-top:14px;font-size:11px;color:rgba(255,255,255,.45)}
.ac-ringHint .ac-kbd{background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.22);color:rgba(255,255,255,.7)}

/* 页签级动作 */
.ac-sectionActions{margin-left:auto;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.ac-sectionActions .ac-primary{height:28px;font-size:11.5px;padding:0 10px}

/* 倒计时卡片 */
.ac-timerGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}
.ac-timerCard,.ac-timerTile{position:relative;min-height:186px;border-radius:16px;overflow:hidden;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:#fff}
.ac-timerCard{padding:14px 15px;box-sizing:border-box}
.ac-timerCard[data-paused="true"]{opacity:.78}
.ac-timerCard[data-firing="true"]{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 1px color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, transparent),0 8px 24px color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent)}
.ac-timerCardShade,.ac-timerTileShade{position:absolute;inset:0;z-index:1;background:linear-gradient(180deg,rgba(5,7,10,.16),rgba(5,7,10,.74));pointer-events:none}
.ac-timerCardInner{position:relative;z-index:2;display:flex;flex-direction:column;min-height:158px}
.ac-timerCardTop{display:flex;align-items:center;gap:6px;min-width:0}
.ac-timerCardLabel{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:13.5px;font-weight:600;text-shadow:0 1px 8px rgba(0,0,0,.4);min-width:0}
.ac-timerCard .ac-badge,.ac-timerTile .ac-badge{color:#fff;border-color:rgba(255,255,255,.38);opacity:.92}
.ac-timerCardTime{margin-top:10px;font-size:38px;line-height:1;font-weight:300;letter-spacing:-1.6px;font-variant-numeric:tabular-nums;font-feature-settings:"tnum";white-space:nowrap}
.ac-timerCardMeta{margin-top:5px;font-size:11px;color:rgba(255,255,255,.72)}
.ac-timerBar{margin-top:auto;display:block;height:5px;border-radius:999px;background:rgba(255,255,255,.2);overflow:hidden}
.ac-timerBarFill{display:block;height:100%;border-radius:inherit;background:var(--dsw-alias-brand-primary);transition:width .35s linear}
.ac-timerCardActions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:10px}
.ac-timerCardActions .ac-ghost{height:24px;padding:0 8px;font-size:11px;background:rgba(255,255,255,.1);border-color:rgba(255,255,255,.28);color:#fff}
.ac-timerCardActions .ac-ghost:hover{background:rgba(255,255,255,.18);border-color:rgba(255,255,255,.5);color:#fff}
.ac-timerCardActions .ac-danger{color:#ffd7d7;border-color:rgba(255,110,110,.55)}
.ac-timerCardActions .ac-danger:hover{background:rgba(255,80,80,.28);border-color:rgba(255,120,120,.8);color:#fff}
.ac-timerTile{display:flex;flex-direction:column;cursor:pointer;transition:border-color .15s,transform .15s,box-shadow .15s}
.ac-timerTile:hover{border-color:var(--dsw-alias-brand-primary);transform:translateY(-1px);box-shadow:0 10px 26px rgba(0,0,0,.24)}
.ac-timerTile:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.ac-timerTileInner{position:relative;z-index:2;display:flex;flex-direction:column;justify-content:space-between;flex:1 1 auto;padding:14px 15px;min-height:184px;box-sizing:border-box}
.ac-timerTileTop{display:flex;align-items:flex-start;gap:8px}
.ac-timerTileLabel{flex:1 1 auto;min-width:0;font-size:14px;font-weight:600;text-shadow:0 1px 8px rgba(0,0,0,.45);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ac-timerTileEdit{flex:none;width:26px;height:26px;display:inline-flex;align-items:center;justify-content:center;border-radius:8px;border:1px solid rgba(255,255,255,.26);background:rgba(10,12,16,.42);color:#fff;cursor:pointer;opacity:0;transition:opacity .15s,background .15s}
.ac-timerTile:hover .ac-timerTileEdit,.ac-timerTileEdit:focus-visible{opacity:1}
.ac-timerTileEdit:hover{background:rgba(10,12,16,.72)}
.ac-timerTileTime{font-size:32px;line-height:1;font-weight:300;letter-spacing:-1.3px;font-variant-numeric:tabular-nums;white-space:nowrap}
.ac-timerTileMeta{margin-top:6px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:11px;color:rgba(255,255,255,.76)}
.ac-timerTileBadge{display:inline-flex;align-items:center;gap:3px;padding:1px 6px;border-radius:999px;border:1px solid rgba(255,255,255,.26);background:rgba(10,12,16,.32);font-size:10px}
.ac-timerTilePlay{position:absolute;z-index:3;left:50%;top:48%;transform:translate(-50%,-50%);width:46px;height:46px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.38);color:#fff;opacity:.55;transition:opacity .15s}
.ac-timerTile:hover .ac-timerTilePlay{opacity:1}
.ac-timerNum{width:86px;font-variant-numeric:tabular-nums}
.ac-timerEditor{width:min(620px,100%)}
.ac-timerPill{margin-top:6px;flex-wrap:wrap}
.ac-linkBtn{padding:0;border:0;background:none;color:var(--dsw-alias-brand-primary);font:inherit;font-size:11.5px;font-weight:600;cursor:pointer;border-bottom:1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, transparent)}
.ac-linkBtn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px;border-radius:4px}

/* 提前提醒浮层 */
.ac-reminders{position:fixed;right:18px;bottom:18px;z-index:59000;display:flex;flex-direction:column;gap:8px;width:min(360px,calc(100vw - 36px));pointer-events:none}
.ac-reminder{pointer-events:auto;display:flex;align-items:flex-start;gap:10px;padding:11px 12px;border-radius:14px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-overlay);box-shadow:0 16px 42px rgba(0,0,0,.32);animation:ac-rise .2s ease}
.ac-reminderIcon{flex:none;width:30px;height:30px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent);color:var(--dsw-alias-brand-primary)}
.ac-reminderMain{flex:1 1 auto;min-width:0}
.ac-reminderTitle{font-size:12.5px;font-weight:600;line-height:1.4;overflow-wrap:anywhere}
.ac-reminderMeta{margin-top:2px;font-size:11px;color:var(--dsw-alias-label-secondary)}
.ac-reminderClose{flex:none;width:24px;height:24px}

/* 单页：时钟区 */
.ac-clockHead{flex-wrap:wrap}
.ac-clockHead .ac-sectionActions{margin-left:auto;display:flex;align-items:center;gap:5px;flex-wrap:wrap}
.ac-clockBoard{display:flex;height:248px;border:1px solid var(--dsw-alias-border-l1);border-radius:18px;overflow:hidden;background:radial-gradient(120% 160% at 8% -30%, color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent), transparent 60%), var(--dsw-alias-bg-layer-1)}
.ac-clockLocal{width:clamp(300px,36%,372px);flex:none;display:flex;align-items:center;gap:20px;padding:20px 22px;border-right:1px solid var(--dsw-alias-border-l1);min-width:0}
.ac-clockLocalDial{flex:none;width:158px;height:158px;display:flex;align-items:center;justify-content:center}
.ac-clockLocalDial svg{width:100%;height:100%}
.ac-clockLocalInfo{min-width:0}
.ac-clockLocalCity{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ac-clockLocalTime{margin-top:8px;display:flex;align-items:baseline;gap:1px;white-space:nowrap}
.ac-clockLocalMain{font-size:52px;line-height:.95;font-weight:300;letter-spacing:-2.4px;font-variant-numeric:tabular-nums;font-feature-settings:"tnum"}
.ac-clockLocalSeconds{font-size:19px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.ac-clockLocalSuffix{margin-left:3px;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary);letter-spacing:.4px}
.ac-clockLocalDate{margin-top:9px;font-size:12px;color:var(--dsw-alias-label-secondary)}
.ac-clockLocalGmt{margin-top:4px;font-size:10.5px;color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ac-clockZones{flex:0 1 auto;min-width:0;display:flex;align-items:stretch;padding:14px 0 14px 6px;overflow-x:auto;overflow-y:hidden}
.ac-clockZone{position:relative;width:clamp(110px,10vw,150px);flex:0 0 clamp(110px,10vw,150px);min-width:0;display:flex;flex-direction:column;align-items:center;padding:4px 8px 0;border-left:1px solid var(--dsw-alias-border-l1)}
.ac-clockZone:first-child{border-left:0}
.ac-clockZoneCity{font-size:11.5px;color:var(--dsw-alias-label-primary);opacity:.86;height:18px;display:flex;align-items:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;text-shadow:0 1px 5px rgba(0,0,0,.45)}
.ac-clockZone .ac-dial{margin-top:4px}
.ac-clockZoneTime{margin-top:7px;font-size:22px;line-height:1.1;font-weight:500;letter-spacing:-.6px;font-variant-numeric:tabular-nums;white-space:nowrap}
.ac-clockZoneDate{margin-top:3px;font-size:10px;color:var(--dsw-alias-label-secondary);height:14px;white-space:nowrap}
.ac-clockZoneGmt{margin-top:1px;font-size:9.5px;color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;white-space:nowrap}
.ac-clockZoneRemove{position:absolute;top:2px;right:2px;width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:1px solid transparent;border-radius:6px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);cursor:pointer;opacity:0;transition:opacity .15s,color .15s}
.ac-clockZone:hover .ac-clockZoneRemove,.ac-clockZoneRemove:focus-visible{opacity:1}
.ac-clockZoneRemove:hover{color:var(--dsw-alias-state-error-primary)}
.ac-clockAdd{width:138px;flex:none;margin:4px 0 4px 10px;border:1px dashed var(--dsw-alias-border-l2);border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;background:transparent;cursor:pointer}
.ac-clockAdd:hover{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}
.ac-clockAddPlus{width:26px;height:26px;border-radius:50%;border:1px solid currentColor;display:flex;align-items:center;justify-content:center;font-size:16px}

/* 单页：卡片工具栏 */
.ac-cardsHead{flex-wrap:wrap;row-gap:8px}
.ac-filters{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-left:4px}
.ac-chipCount{font-size:10px;opacity:.72}
.ac-cardTools{margin-left:auto;display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.ac-sizes{display:flex;align-items:center;gap:2px;padding:2px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1)}
.ac-sizeBtn{height:24px;min-width:30px;padding:0 8px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;cursor:pointer}
.ac-sizeBtn[data-active="true"]{background:rgba(238,241,247,.94);color:#0b0d12;font-weight:600}
.ac-sizeBtn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.ac-newWrap{position:relative}
.ac-newMenu{position:absolute;right:0;top:calc(100% + 6px);z-index:52000;min-width:156px;padding:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-overlay);box-shadow:0 16px 40px rgba(0,0,0,.32);display:flex;flex-direction:column;gap:2px}
.ac-newMenu button{height:32px;padding:0 9px;display:flex;align-items:center;gap:8px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;text-align:left;cursor:pointer}
.ac-newMenu button:hover{background:var(--dsw-alias-bg-layer-1)}
.ac-menuScrim{position:fixed;inset:0;z-index:51999;background:transparent}

/* 单页：统一卡片网格与尺寸 */
.ac-cardGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px;align-items:stretch}
.ac-cardGrid[data-size="s"]{grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px}
.ac-cardGrid[data-size="l"]{grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:16px}
.ac-cardGrid[data-size="s"] .ac-alarmCard,
.ac-cardGrid[data-size="s"] .ac-timerTile,
.ac-cardGrid[data-size="s"] .ac-timerCard{height:132px;min-height:132px}
.ac-cardGrid[data-size="m"] .ac-alarmCard,
.ac-cardGrid[data-size="m"] .ac-timerTile,
.ac-cardGrid[data-size="m"] .ac-timerCard{height:218px;min-height:218px}
.ac-cardGrid[data-size="l"] .ac-alarmCard,
.ac-cardGrid[data-size="l"] .ac-timerTile,
.ac-cardGrid[data-size="l"] .ac-timerCard{height:300px;min-height:300px}
.ac-cardGrid[data-size="l"] .ac-alarmTime{font-size:56px}
.ac-cardGrid[data-size="l"] .ac-alarmMeta{font-size:12px}
.ac-cardGrid[data-size="l"] .ac-alarmNext{font-size:12.5px}
.ac-cardGrid[data-size="l"] .ac-timerTileInner{min-height:298px;padding:18px 18px}
.ac-cardGrid[data-size="l"] .ac-timerTileTime{font-size:46px}
.ac-cardGrid[data-size="l"] .ac-timerCard{padding:18px}
.ac-cardGrid[data-size="l"] .ac-timerCardInner{min-height:262px}
.ac-cardGrid[data-size="l"] .ac-timerCardTime{font-size:46px;margin-top:14px}
.ac-cardGrid[data-size="s"] .ac-timerTile .ac-heroBg,
.ac-cardGrid[data-size="s"] .ac-timerCard .ac-heroBg,
.ac-cardGrid[data-size="s"] .ac-timerTileShade,
.ac-cardGrid[data-size="s"] .ac-timerCardShade{display:none}
.ac-cardGrid[data-size="s"] .ac-timerTile,
.ac-cardGrid[data-size="s"] .ac-timerCard{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1)}
.ac-cardGrid[data-size="s"] .ac-timerTileInner{min-height:auto;height:100%;padding:12px 14px;justify-content:center;gap:2px}
.ac-cardGrid[data-size="s"] .ac-timerTilePlay,
.ac-cardGrid[data-size="s"] .ac-timerTileMeta,
.ac-cardGrid[data-size="s"] .ac-timerCardMeta,
.ac-cardGrid[data-size="s"] .ac-timerBar{display:none}
.ac-cardGrid[data-size="s"] .ac-timerTileLabel{font-size:12px}
.ac-cardGrid[data-size="s"] .ac-timerTileTime{font-size:26px;margin-top:2px}
.ac-cardGrid[data-size="s"] .ac-timerTileBottom{margin-top:4px;display:flex;align-items:baseline;gap:8px}
.ac-cardGrid[data-size="s"] .ac-timerCardInner{min-height:auto;height:100%;justify-content:center;gap:2px}
.ac-cardGrid[data-size="s"] .ac-timerCardTime{font-size:27px;margin-top:2px}
.ac-cardGrid[data-size="s"] .ac-timerCardActions{margin-top:6px}
.ac-cardGrid[data-size="s"] .ac-timerCardActions .ac-ghost{height:22px;padding:0 7px;font-size:10px}
.ac-cardGrid[data-size="s"] .ac-alarmCard{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1)}
.ac-cardGrid[data-size="s"] .ac-alarmCard .ac-heroBg,
.ac-cardGrid[data-size="s"] .ac-alarmCard .ac-cardShade{display:none}
.ac-cardGrid[data-size="s"] .ac-alarmMeta,
.ac-cardGrid[data-size="s"] .ac-alarmNext{display:none}
.ac-cardGrid[data-size="s"] .ac-alarmTime{font-size:30px;margin-top:4px}
.ac-cardGrid[data-size="s"] .ac-alarmCard{padding:12px 14px}
.ac-cardGrid[data-size="s"] .ac-alarmTop .ac-badge{display:none}
.ac-cardGrid[data-size="s"] .ac-alarmLabel{font-size:12px}

/* 单页：闹钟卡 */
.ac-alarmCard{position:relative;height:218px;min-height:218px;border-radius:16px;overflow:hidden;border:1px solid var(--dsw-alias-border-l1);background:radial-gradient(100% 140% at 100% 0%, color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent), transparent 55%), var(--dsw-alias-bg-layer-1);padding:14px 15px;box-sizing:border-box;cursor:pointer;color:#fff}
.ac-alarmCard[data-disabled="true"]{opacity:.68}
.ac-alarmCard[data-has-bg="false"]{color:var(--dsw-alias-label-primary)}
.ac-alarmCard:hover{border-color:var(--dsw-alias-border-l2)}
.ac-alarmCard:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.ac-cardInner{position:relative;z-index:2;display:flex;flex-direction:column;height:100%}
.ac-cardShade{position:absolute;inset:0;z-index:1;background:linear-gradient(180deg,rgba(5,7,10,.12),rgba(5,7,10,.74));pointer-events:none}
.ac-cardShade[data-kind="plain"]{display:none}
.ac-alarmTop{display:flex;align-items:center;gap:8px}
.ac-alarmLabel{display:flex;align-items:center;gap:6px;min-width:0;font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 8px rgba(0,0,0,.4)}
.ac-alarmCard[data-has-bg="false"] .ac-alarmLabel{text-shadow:none}
.ac-alarmTop .ac-toggle{margin-left:auto}
.ac-alarmTime{margin-top:9px;font-size:44px;line-height:1;font-weight:300;letter-spacing:-1.8px;font-variant-numeric:tabular-nums;font-feature-settings:"tnum";text-shadow:0 1px 10px rgba(0,0,0,.4)}
.ac-alarmCard[data-has-bg="false"] .ac-alarmTime{text-shadow:none}
.ac-alarmMeta{margin-top:6px;font-size:11px;color:rgba(255,255,255,.74);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ac-alarmCard[data-has-bg="false"] .ac-alarmMeta{color:var(--dsw-alias-label-secondary)}
.ac-alarmNext{margin-top:auto;display:flex;align-items:center;gap:6px;font-size:11px;color:rgba(255,255,255,.82)}
.ac-alarmCard[data-has-bg="false"] .ac-alarmNext{color:var(--dsw-alias-label-secondary)}

.ac-chipCount{font-size:10px;opacity:.72}
.ac-emptyActions{display:flex;align-items:center;gap:7px;flex-wrap:wrap;justify-content:center}

/* 背景选择器（紧凑） */
.ac-bgGridCompact{grid-template-columns:repeat(auto-fill,minmax(96px,1fr));max-height:230px;overflow:auto}
.ac-bgNone{justify-content:center}
.ac-bgNoneThumb{display:flex;width:100%;height:72px;border-radius:9px;border:1px dashed var(--dsw-alias-border-l2);align-items:center;justify-content:center;color:var(--dsw-alias-label-secondary);font-size:12px;background:repeating-linear-gradient(135deg,var(--dsw-alias-bg-layer-1) 0 8px,var(--dsw-alias-bg-layer-2) 8px 16px)}
.ac-bgNone[data-active="true"] .ac-bgNoneThumb{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}

/* 单页响应式 */
@media (max-width:1000px){.ac-clockBoard{height:auto;flex-direction:column}.ac-clockLocal{width:100%;border-right:0;border-bottom:1px solid var(--dsw-alias-border-l1);padding:16px}.ac-clockZones{padding:10px 0 10px 4px}.ac-clockZone{width:142px}.ac-clockAdd{width:124px}.ac-clockLocalMain{font-size:44px}}

/* 页面背景 + 全宽内容 + 半透明渐变卡片 */
.ac-root{background:transparent}
.ac-pageBg{position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;opacity:.7}
.ac-pageBg .ac-heroBg{position:absolute;inset:0;filter:brightness(var(--ac-bg-brightness,1)) saturate(.95);transform:none}
.ac-pageBg .ac-heroScrim{background:rgba(4,7,12,.06)}
.ac-pageScrim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(4,7,12,.35) 0,rgba(4,7,12,.18) 150px,rgba(4,7,12,.2) 100%)}
.ac-head{position:relative;z-index:3;width:100%;max-width:none;min-height:54px;margin:0;box-sizing:border-box;padding:0 24px;background:transparent;backdrop-filter:none;border-bottom:0}
.ac-title{font-size:16px;font-weight:650;letter-spacing:.2px}
.ac-headActions .ac-ghost{height:30px;padding:0 11px;border-color:rgba(255,255,255,.14);background:rgba(9,12,18,.42);color:rgba(255,255,255,.88);border-radius:9px}
.ac-headActions .ac-ghost:hover{border-color:rgba(255,255,255,.34);background:rgba(255,255,255,.1);color:#fff}
.ac-brand,.ac-title{text-shadow:0 1px 6px rgba(0,0,0,.55)}
.ac-scroll{position:relative;z-index:1;width:100%;max-width:none;margin:0;box-sizing:border-box;padding:18px 24px}
.ac-foot{position:relative;z-index:1;width:100%;max-width:none;margin:0;box-sizing:border-box;padding:0 24px;background:linear-gradient(0deg,rgba(6,9,14,.78),rgba(6,9,14,0))}
.ac-clockBoard{flex:none;width:fit-content;max-width:100%;align-self:flex-start;min-height:248px;background:linear-gradient(135deg,rgba(26,32,44,var(--ac-clock-alpha,.88)),rgba(13,18,25,var(--ac-clock-alpha,.88)));backdrop-filter:none;border-color:rgba(255,255,255,.18);box-shadow:0 18px 50px rgba(0,0,0,.32)}
.ac-sectionHead{background:transparent;border:0;border-radius:0;padding:2px 2px;box-shadow:none;backdrop-filter:none}
.ac-sectionTitle{color:rgba(255,255,255,.96);text-shadow:0 1px 7px rgba(0,0,0,.62)}
.ac-sectionHint{color:rgba(255,255,255,.72);text-shadow:0 1px 6px rgba(0,0,0,.55)}
.ac-headScope{color:rgba(255,255,255,.72);text-shadow:0 1px 6px rgba(0,0,0,.55)}
.ac-clockZoneCity{opacity:.96}
.ac-clockZoneDate,.ac-clockZoneGmt{color:rgba(255,255,255,.68)}
.ac-clockBoard{border-color:rgba(255,255,255,.19)}
.ac-livePill{flex:none;display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 9px;border-radius:999px;border:1px solid rgba(255,255,255,.13);background:rgba(255,255,255,.06);color:rgba(255,255,255,.62);font-size:10.5px;letter-spacing:.2px;white-space:nowrap}
.ac-liveDot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-success-primary);box-shadow:0 0 0 3px rgba(61,220,151,.14)}
.ac-livePill[data-state="reconnecting"] .ac-liveDot{background:var(--dsw-alias-state-warn-primary);box-shadow:0 0 0 3px rgba(245,185,66,.14)}
.ac-livePill[data-state="down"] .ac-liveDot{background:var(--dsw-alias-state-error-primary);box-shadow:0 0 0 3px rgba(255,107,107,.14)}
.ac-cardsHead .ac-sectionHint{margin-left:0}
.ac-clockHead .ac-sectionHint{margin-left:8px}
.ac-filters{margin-left:10px}
.ac-filters .ac-chip{height:28px;padding:0 12px;background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.18);color:rgba(255,255,255,.7);font-weight:500;transition:background .14s,border-color .14s,color .14s,transform .14s}
.ac-filters .ac-chip:hover{background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.34);color:#fff}
.ac-filters .ac-chip:active{transform:translateY(1px)}
.ac-filters .ac-chip[data-active="true"]{background:#eef1f7;border-color:#eef1f7;color:#0b0d12;font-weight:600}
.ac-filters .ac-chip[data-active="true"] .ac-chipCount{opacity:.62}
.ac-filters .ac-chip:focus-visible{outline:2px solid rgba(238,241,247,.9);outline-offset:2px}
.ac-formatSwitch{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 8px;border:1px solid rgba(255,255,255,.18);border-radius:999px;background:rgba(255,255,255,.06);color:rgba(255,255,255,.66);font:inherit;font-size:10.5px;cursor:pointer}
.ac-formatSwitch:hover{background:rgba(255,255,255,.12);border-color:rgba(255,255,255,.3)}
.ac-formatSwitch:focus-visible{outline:2px solid rgba(238,241,247,.9);outline-offset:2px}
.ac-formatOption{font-weight:500;transition:color .14s}
.ac-formatOption[data-active="true"]{color:#fff;font-weight:600}
.ac-formatTrack{position:relative;width:26px;height:14px;border-radius:999px;background:rgba(255,255,255,.14);transition:background .16s}
.ac-formatKnob{position:absolute;top:2px;left:2px;width:10px;height:10px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.3);transition:transform .16s}
.ac-formatSwitch[aria-checked="true"] .ac-formatTrack{background:rgba(255,255,255,.28)}
.ac-formatSwitch[aria-checked="true"] .ac-formatKnob{transform:translateX(12px)}
@media (max-width:1180px) and (min-width:1001px){
  .ac-clockLocal{width:300px;gap:14px;padding:16px 18px}
  .ac-clockLocalDial{width:132px;height:132px}
  .ac-clockLocalMain{font-size:44px}
  .ac-clockZone{width:132px;padding:4px 6px 0}
  .ac-clockZoneTime{font-size:19px}
  .ac-clockZoneDate{font-size:9.5px}
  .ac-clockZoneGmt{font-size:8.5px}
  .ac-clockAdd{width:108px;margin-left:8px}
}
.ac-clockEmpty{flex:1;margin:14px 16px 14px 10px;border:1px dashed rgba(255,255,255,.22);border-radius:12px;display:flex;align-items:center;justify-content:center;gap:10px;color:rgba(238,241,247,.62);font:inherit;font-size:12px;background:rgba(8,12,18,.18);cursor:pointer}
.ac-clockEmpty:hover{border-color:rgba(238,241,247,.55);color:#eef1f7}
.ac-cardGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px;align-items:stretch;flex:none}
.ac-cardGrid[data-size="s"]{grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px}
.ac-cardGrid[data-size="m"]{grid-template-columns:repeat(auto-fill,minmax(300px,1fr))}
.ac-cardGrid[data-size="l"]{grid-template-columns:repeat(auto-fill,minmax(350px,1fr));gap:16px}
.ac-newCardWrap{position:relative;min-height:218px;border-radius:16px}
.ac-newCard{width:100%;height:100%;min-height:218px;border:1px dashed rgba(255,255,255,.32);border-radius:16px;background:rgba(8,12,18,.56);color:rgba(255,255,255,.84);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;cursor:pointer;font:inherit;transition:background .15s,border-color .15s,color .15s,transform .15s}
.ac-newCard:hover{background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.5);color:#fff;transform:translateY(-1px)}
.ac-newCard:active{transform:translateY(0)}
.ac-newCard:focus-visible{outline:2px solid rgba(238,241,247,.9);outline-offset:2px}
.ac-newCardPlus{width:30px;height:30px;border-radius:50%;border:1px solid rgba(255,255,255,.34);display:flex;align-items:center;justify-content:center;font-size:18px;line-height:1}
.ac-newCardLabel{font-size:12.5px;font-weight:600}
.ac-newCardHint{font-size:10.5px;color:rgba(255,255,255,.46)}
.ac-newCardMenu{top:auto;bottom:calc(100% + 8px)}
.ac-cardGrid[data-size="s"] .ac-newCardWrap{min-height:132px}
.ac-cardGrid[data-size="s"] .ac-newCard{min-height:132px}
.ac-cardGrid[data-size="l"] .ac-newCardWrap{min-height:300px}
.ac-cardGrid[data-size="l"] .ac-newCard{min-height:300px}
.ac-alarmCard,
.ac-timerTile,
.ac-timerCard{border-color:rgba(255,255,255,.18);box-shadow:0 16px 40px rgba(0,0,0,.34),inset 0 1px 0 rgba(255,255,255,.16);color:#fff}
.ac-alarmCard:hover,
.ac-timerTile:hover,
.ac-timerCard:hover{border-color:rgba(255,255,255,.38)}
.ac-alarmCard[data-has-bg="false"]{background-color:transparent;background-image:radial-gradient(120% 150% at 100% 0%,rgba(108,132,190,.2),transparent 58%),linear-gradient(135deg,rgba(38,44,60,.7),rgba(11,15,23,.54))}
.ac-alarmCard[data-has-bg="false"] .ac-cardShade{display:none}
.ac-alarmCard[data-disabled="true"]{opacity:1 !important}
.ac-alarmCard[data-disabled="true"] .ac-alarmLabel,
.ac-alarmCard[data-disabled="true"] .ac-alarmTime,
.ac-alarmCard[data-disabled="true"] .ac-alarmMeta,
.ac-alarmCard[data-disabled="true"] .ac-alarmNext{opacity:.72}
.ac-timerCardShade,.ac-timerTileShade{background:linear-gradient(180deg,rgba(5,7,10,.14),rgba(5,7,10,.66))}
.ac-cardShade{background:linear-gradient(180deg,rgba(5,7,10,.10),rgba(5,7,10,.62))}
.ac-cardGrid[data-size="s"] .ac-alarmCard,
.ac-cardGrid[data-size="s"] .ac-timerTile,
.ac-cardGrid[data-size="s"] .ac-timerCard{background:linear-gradient(135deg,rgba(42,50,68,.9),rgba(11,15,23,.86));color:#fff}
.ac-cardGrid[data-size="s"] .ac-alarmCard .ac-heroBg,
.ac-cardGrid[data-size="s"] .ac-timerTile .ac-heroBg,
.ac-cardGrid[data-size="s"] .ac-timerCard .ac-heroBg,
.ac-cardGrid[data-size="s"] .ac-timerTileShade,
.ac-cardGrid[data-size="s"] .ac-timerCardShade,
.ac-cardGrid[data-size="s"] .ac-alarmCard .ac-cardShade{display:none}
.ac-cardGrid[data-size="s"] .ac-alarmCard .ac-alarmMeta,
.ac-cardGrid[data-size="s"] .ac-alarmCard .ac-alarmNext{display:none}
.ac-cardGrid[data-size="s"] .ac-alarmCard[data-has-bg="false"]{background:linear-gradient(135deg,rgba(38,46,64,.8),rgba(10,14,22,.62))}
.ac-dragHandle{cursor:grab;color:rgba(255,255,255,.38);font-size:13px;line-height:1;padding:2px 1px;user-select:none;flex:none;touch-action:none}
.ac-dragHandle:active{cursor:grabbing;color:#fff}
.ac-alarmCard[data-dragging="true"],
.ac-timerTile[data-dragging="true"],
.ac-timerCard[data-dragging="true"]{opacity:.5;transform:scale(.99)}
.ac-cleanMissed{flex:none;margin-left:2px}
.ac-toggle[data-on="false"]{background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.24)}
.ac-toggle[data-on="false"] .ac-toggleKnob{background:rgba(238,241,247,.72)}
.ac-timerTilePlay{opacity:.52}
.ac-timerTile:hover .ac-timerTilePlay{opacity:1}
/* ===== 1.0 Moonlit dashboard ===== */
.mc-app{--mc-bg:#070d1d;--mc-surface:#111d36;--mc-text:#f3f6ff;--mc-muted:#b7c5e2;--mc-border:rgba(220,232,255,.2);--mc-blue:#7ea8ff;--mc-violet:#a99bff;--mc-pink:#d9a9e8;--mc-glass:linear-gradient(145deg,rgba(220,234,255,.11),rgba(17,29,54,.62) 45%,rgba(9,18,37,.72));height:100%;overflow:auto;position:relative;z-index:1;color:var(--mc-text);font-family:Inter,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;scrollbar-width:thin;scrollbar-color:rgba(220,232,255,.26) transparent}
.mc-app *{box-sizing:border-box}
.mc-topbar{height:68px;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:0 30px;position:relative;z-index:6;background:linear-gradient(180deg,rgba(4,9,20,.58),rgba(4,9,20,.2) 72%,rgba(4,9,20,0))}
.mc-brand{display:flex;align-items:center;gap:11px;font-size:20px;font-weight:700;letter-spacing:.03em;text-shadow:0 2px 14px rgba(0,5,20,.4)}
.mc-brandMark{width:34px;height:34px;border:1px solid var(--mc-border);border-radius:12px;display:grid;place-items:center;background:rgba(255,255,255,.1);color:#d9e8ff;backdrop-filter:blur(14px)}
.mc-brandMark svg{width:18px;height:18px}
.mc-sync{display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 10px;border-radius:999px;border:1px solid rgba(185,255,218,.22);background:rgba(31,120,86,.18);color:#cfeedd;font-size:11px;font-weight:500}
.mc-sync i{width:6px;height:6px;border-radius:50%;background:#79d9b0;box-shadow:0 0 0 3px rgba(121,217,176,.15)}
.mc-sync[data-state="reconnecting"] i{background:#f2c98a}
.mc-sync[data-state="down"] i{background:#f18b9a}
.mc-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end}
.mc-ghost{height:34px;padding:0 12px;border-radius:12px;border:1px solid var(--mc-border);background:rgba(16,29,58,.34);backdrop-filter:blur(14px);color:#edf3ff;font:inherit;font-size:11.5px;display:inline-flex;align-items:center;gap:6px;cursor:pointer}
.mc-ghost:hover{background:rgba(255,255,255,.16)}
.mc-ghost svg{width:15px;height:15px}
.mc-subnav{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:3px 30px 16px;position:relative;z-index:5;background:linear-gradient(180deg,rgba(4,9,20,.2),rgba(4,9,20,0))}
.mc-tabs{display:flex;gap:7px;align-items:center;flex-wrap:wrap}
.mc-tab{border:1px solid rgba(255,255,255,.1);background:rgba(4,10,24,.28);color:#fff;padding:7px 14px;border-radius:999px;font:inherit;font-size:11.5px;cursor:pointer;text-shadow:0 1px 7px rgba(0,0,0,.55)}
.mc-tab:hover{background:rgba(255,255,255,.08);color:#fff}
.mc-tab[data-active="true"]{background:rgba(245,248,255,.94);color:#26365d;font-weight:700;box-shadow:0 4px 20px rgba(211,224,255,.22)}
.mc-subRight{display:flex;align-items:center;gap:8px}
.mc-segment{display:inline-flex;align-items:center;gap:2px;padding:2px;border:1px solid var(--mc-border);border-radius:999px;background:rgba(12,25,52,.3)}
.mc-segment button{height:26px;min-width:38px;padding:0 9px;border:0;border-radius:999px;background:transparent;color:var(--mc-muted);font:inherit;font-size:10.5px;cursor:pointer}
.mc-segment button:hover{color:#fff;background:rgba(255,255,255,.08)}
.mc-segment button[data-active="true"]{background:rgba(238,244,255,.92);color:#24365d;font-weight:700}
.mc-main{max-width:1800px;margin:0 auto;padding:0 30px 38px;position:relative;z-index:1}
.mc-glass{background-color:rgba(11,24,50,var(--mc-glass-alpha,.25));background-image:linear-gradient(145deg,rgba(220,234,255,.08),rgba(17,29,54,.24) 45%,rgba(9,18,37,.36));border:1px solid var(--mc-border);box-shadow:0 22px 64px rgba(0,5,20,.32),inset 0 1px 0 rgba(255,255,255,.16);backdrop-filter:blur(22px) saturate(125%);-webkit-backdrop-filter:blur(22px) saturate(125%);border-radius:22px}
.mc-world{display:flex;align-items:stretch;min-height:255px;padding:18px 16px;overflow-x:auto;overflow-y:hidden}
.mc-local{flex:0 1 620px;max-width:680px;display:flex;align-items:center;gap:26px;padding:8px 22px 8px 10px;min-width:360px}
.mc-localDial{width:170px;height:170px;flex:none;display:flex;align-items:center;justify-content:center}
.mc-localDial svg{width:100%;height:100%}
.mc-localInfo{min-width:0}
.mc-eyebrow{font-size:11.5px;color:var(--mc-muted);margin-bottom:7px;display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.mc-localTime{font-size:54px;line-height:1.02;font-weight:300;letter-spacing:-.055em;white-space:nowrap;font-variant-numeric:tabular-nums}
.mc-localTime small{font-size:17px;letter-spacing:0;color:var(--mc-muted);margin-left:5px}
.mc-localDate{font-size:13.5px;margin-top:9px}
.mc-localZone{font-size:10.5px;color:var(--mc-muted);margin-top:6px;font-family:ui-monospace,Consolas,monospace}
.mc-city{flex:1 1 150px;max-width:300px;min-width:108px;border-left:1px solid rgba(224,236,255,.12);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:10px 6px;position:relative}
.mc-cityName{font-size:12.5px;font-weight:600;height:19px;display:flex;align-items:center}
.mc-cityDial{width:76px;height:76px;display:flex;align-items:center;justify-content:center}
.mc-cityDial svg{width:100%;height:100%}
.mc-cityTime{font-size:18.5px;font-weight:650;letter-spacing:-.02em;white-space:nowrap}
.mc-cityDate{font-size:10px;color:var(--mc-muted)}
.mc-cityZone{font-size:9.5px;color:var(--mc-muted);font-family:ui-monospace,Consolas,monospace}
.mc-cityRemove{position:absolute;top:3px;right:3px;width:22px;height:22px;display:grid;place-items:center;border:1px solid transparent;border-radius:7px;background:rgba(9,18,37,.5);color:var(--mc-muted);opacity:0;cursor:pointer}
.mc-city:hover .mc-cityRemove{opacity:1}
.mc-cityRemove:hover{color:#fff;border-color:var(--mc-border)}
.mc-addCity{flex:0 0 112px;border-left:1px dashed rgba(224,236,255,.16);display:grid;place-content:center;justify-items:center;gap:8px;color:var(--mc-muted);font:inherit;font-size:10.5px;background:transparent;border-top:0;border-right:0;border-bottom:0;cursor:pointer}
.mc-addCity:hover{color:#fff}
.mc-addCircle{width:34px;height:34px;border:1px solid rgba(230,239,255,.58);border-radius:50%;display:grid;place-items:center;font-size:21px;background:rgba(255,255,255,.06)}
.mc-sectionHead{display:flex;align-items:center;justify-content:space-between;gap:14px;margin:24px 2px 13px;flex-wrap:wrap}
.mc-sectionTitle{font-size:14px;font-weight:650;letter-spacing:.02em;color:#f5f7ff}
.mc-sectionSub{font-size:11px;color:var(--mc-muted);margin-left:8px}
.mc-filters{display:flex;gap:7px;flex-wrap:wrap;align-items:center}
.mc-filter{font:inherit;font-size:11px;padding:7px 12px;border-radius:999px;border:1px solid var(--mc-border);background:rgba(16,29,58,.28);color:var(--mc-muted);cursor:pointer}
.mc-filter:hover{background:rgba(255,255,255,.12);color:#fff}
.mc-filter[data-active="true"]{background:rgba(242,246,255,.92);color:#27385f;font-weight:700}
.mc-cards{display:grid;grid-template-columns:1.05fr 1.05fr .85fr;gap:16px;align-items:stretch}
.mc-cards[data-filter="alarm"]{grid-template-columns:1fr}
.mc-cards[data-filter="alarm"] .mc-panel:not([data-kind="alarm"]),
.mc-cards[data-filter="timer"] .mc-panel:not([data-kind="timer"]),
.mc-cards[data-filter="tools"] .mc-panel:not([data-kind="tools"]){display:none}
.mc-cards[data-filter="timer"],.mc-cards[data-filter="tools"]{grid-template-columns:1fr 1fr}
.mc-cards[data-filter="tools"] .mc-panel[data-kind="tools"]{grid-column:auto}
.mc-cards[data-filter="timer"] .mc-panel[data-kind="timer"],
.mc-cards[data-filter="tools"] .mc-panel[data-kind="tools"]{grid-column:span 2;max-width:760px;width:100%}
.mc-panel{min-height:300px;padding:19px 20px;position:relative;overflow:hidden;display:flex;flex-direction:column}
.mc-panel[data-kind="alarm"]{grid-column:auto}
.mc-panelHead{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;flex:none}
.mc-panelTitle{display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:650}
.mc-panelTitle svg{width:17px;height:17px;color:#d8e7ff}
.mc-count{font-size:10.5px;color:var(--mc-muted);font-weight:400;margin-left:3px}
.mc-iconBtn{width:31px;height:31px;border-radius:10px;border:1px solid var(--mc-border);background:rgba(255,255,255,.06);display:grid;place-items:center;color:#eaf1ff;cursor:pointer}
.mc-iconBtn:hover{background:rgba(255,255,255,.14)}
.mc-alarmList{display:flex;flex-direction:column;gap:8px;overflow-y:auto;max-height:286px;padding-right:2px;scrollbar-width:thin}
.mc-alarmRow{display:grid;grid-template-columns:4px 32px 1fr auto;gap:10px;align-items:center;padding:10px 10px;border:1px solid rgba(229,238,255,.12);background:rgba(11,23,50,.2);border-radius:14px;cursor:pointer;min-width:0}
.mc-alarmRow:hover{border-color:rgba(229,238,255,.28);background:rgba(255,255,255,.06)}
.mc-alarmRow[data-enabled="false"]{opacity:.72}
.mc-accent{height:40px;border-radius:5px;background:linear-gradient(#b8a9ff,#8fc5ff)}
.mc-alarmIcon{font-size:17px;text-align:center;color:#dce8ff}
.mc-alarmMain{min-width:0}
.mc-alarmTime{font-size:23px;font-weight:350;letter-spacing:-.04em;display:flex;align-items:baseline;gap:4px;font-variant-numeric:tabular-nums;white-space:nowrap}
.mc-alarmTime small{font-size:10.5px;color:var(--mc-muted);letter-spacing:0}
.mc-alarmMeta{font-size:10px;color:var(--mc-muted);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mc-badge{font-size:9.5px;line-height:1.7;padding:0 6px;border-radius:999px;border:1px solid rgba(220,232,255,.3);color:#dbe7ff;margin-left:4px;font-weight:500}
.mc-badge[data-kind="warn"]{color:#f2c98a;border-color:rgba(242,201,138,.4)}
.mc-switch{width:42px;height:24px;border-radius:30px;border:1px solid rgba(226,236,255,.25);background:rgba(190,205,236,.2);position:relative;cursor:pointer;flex:none;padding:0}
.mc-switch:after{content:"";position:absolute;width:16px;height:16px;border-radius:50%;left:3px;top:3px;background:#dce5f7;transition:.2s}
.mc-switch[data-on="true"]{background:linear-gradient(90deg,#628ed9,#9b8bff);border-color:rgba(205,219,255,.5)}
.mc-switch[data-on="true"]:after{left:21px;background:#fff}
.mc-addAlarm{width:100%;margin-top:10px;border:1px dashed rgba(227,238,255,.27);background:rgba(255,255,255,.035);padding:9px;border-radius:12px;color:#e8efff;font:inherit;font-size:10.5px;cursor:pointer;flex:none}
.mc-addAlarm:hover{background:rgba(255,255,255,.1)}
.mc-emptyList{padding:26px 8px;text-align:center;font-size:11px;color:var(--mc-muted);border:1px dashed rgba(227,238,255,.18);border-radius:14px}
.mc-timerBody{display:flex;align-items:center;justify-content:center;gap:24px;flex:1 1 auto;min-height:185px;flex-wrap:wrap}
.mc-ring{width:172px;height:172px;position:relative;display:grid;place-items:center;flex:none}
.mc-ring svg{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}
.mc-ring circle{fill:none;stroke-width:6}
.mc-ring .track{stroke:rgba(224,236,255,.13)}
.mc-ring .progress{stroke:#a89aff;stroke-linecap:round;filter:drop-shadow(0 0 7px rgba(167,148,255,.5));transition:stroke-dashoffset .35s linear}
.mc-ringCenter{text-align:center;position:relative;z-index:1}
.mc-timerValue{font-size:33px;font-weight:350;letter-spacing:-.04em;font-variant-numeric:tabular-nums}
.mc-timerState{font-size:10.5px;color:var(--mc-muted);margin-top:4px;text-align:center}
.mc-timerInfo{min-width:140px;max-width:210px}
.mc-timerName{font-size:14px;font-weight:600}
.mc-timerHint{font-size:10.5px;color:var(--mc-muted);margin-top:7px;line-height:1.55}
.mc-timerControls{display:flex;gap:7px;margin-top:15px;flex-wrap:wrap}
.mc-primary,.mc-secondary{height:32px;padding:0 12px;border-radius:11px;border:1px solid var(--mc-border);font:inherit;font-size:11px;cursor:pointer;display:inline-flex;align-items:center;gap:5px}
.mc-primary{background:rgba(204,214,255,.24);border-color:rgba(217,225,255,.3);color:#fff}
.mc-primary:hover{background:rgba(204,214,255,.36)}
.mc-secondary{background:rgba(255,255,255,.04);color:var(--mc-muted)}
.mc-secondary:hover{background:rgba(255,255,255,.12);color:#fff}
.mc-timerCards{margin-top:10px;padding-top:10px;border-top:1px solid rgba(224,236,255,.1);display:flex;gap:6px;flex-wrap:wrap;flex:none}
.mc-timerChip{font:inherit;font-size:10px;padding:5px 8px;border-radius:999px;border:1px solid rgba(224,236,255,.18);background:rgba(255,255,255,.05);color:#e7eeff;cursor:pointer}
.mc-timerChip:hover{background:rgba(255,255,255,.14)}
.mc-quickGrid{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;flex:1 1 auto;align-content:center}
.mc-quick{border:1px solid rgba(228,238,255,.13);background:rgba(11,24,53,.2);border-radius:15px;min-height:78px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;font:inherit;font-size:10.5px;color:#e9efff;cursor:pointer;transition:.2s}
.mc-quick:hover{transform:translateY(-2px);background:rgba(255,255,255,.12);border-color:rgba(218,230,255,.32)}
.mc-quick svg{width:21px;height:21px;color:#d8e6ff}
.mc-quick[data-on="true"]{border-color:rgba(169,155,255,.55);background:rgba(169,155,255,.16)}
.mc-bottom{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:16px}
.mc-decor{position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden}
.mc-petal{position:absolute;width:26px;height:26px;opacity:.42;filter:drop-shadow(0 4px 10px rgba(0,5,20,.25));animation:mcPetalFloat 12s ease-in-out infinite}
.mc-petal1{left:2%;top:92px;transform:rotate(18deg)}
.mc-petal2{right:2.2%;top:46%;width:20px;height:20px;animation-delay:-5s;transform:rotate(-25deg)}
.mc-sparkle{position:absolute;width:18px;height:18px;opacity:.58;filter:drop-shadow(0 0 8px rgba(180,202,255,.45));animation:mcSparkle 5s ease-in-out infinite}
.mc-sparkle1{right:19%;top:126px}
.mc-sparkle2{left:8%;bottom:9%;width:13px;height:13px;animation-delay:-2s}
.mc-ornament{display:flex;justify-content:center;margin:18px 0 2px;opacity:.48;pointer-events:none}
.mc-ornament img{width:min(520px,72%);height:16px;object-fit:contain}
@keyframes mcPetalFloat{0%,100%{transform:translate3d(0,0,0) rotate(12deg)}50%{transform:translate3d(10px,16px,0) rotate(38deg)}}
@keyframes mcSparkle{0%,100%{opacity:.32;transform:scale(.85)}50%{opacity:.75;transform:scale(1.12)}}
@media(prefers-reduced-motion:reduce){.mc-petal,.mc-sparkle{animation:none}}
.mc-mini{padding:17px 19px;min-height:130px}
.mc-stopwatch{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.mc-stopwatchTime{font-size:29px;font-weight:300;letter-spacing:-.04em;font-variant-numeric:tabular-nums}
.mc-tipText{font-size:11px;color:var(--mc-muted);margin:5px 0 12px;line-height:1.6}
.mc-tipNext{font-size:11.5px;color:#dbe7ff;margin:3px 0 8px}
.mc-themeScrim{position:fixed;inset:0;z-index:19;background:transparent}
.mc-themePop{position:fixed;right:26px;top:62px;width:270px;padding:14px;z-index:20;display:flex;flex-direction:column;gap:5px}
.mc-themeChoice{width:100%;display:flex;align-items:center;gap:10px;border:0;background:transparent;color:#fff;padding:7px;border-radius:10px;text-align:left;font:inherit;font-size:11px;cursor:pointer}
.mc-themeChoice:hover{background:rgba(255,255,255,.1)}
.mc-themeChoice[data-active="true"]{background:rgba(255,255,255,.13)}
.mc-swatch{width:42px;height:30px;border-radius:8px;background-size:cover;background-position:center;border:1px solid var(--mc-border);flex:none}
.mc-themeMore{margin-top:5px;border-top:1px solid rgba(224,236,255,.12);padding-top:8px}
.mc-scrim{position:fixed;inset:0;z-index:40;background:rgba(4,10,26,.58);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:18px}
.mc-modal{width:min(460px,100%);max-height:min(86vh,760px);overflow:auto;padding:22px;background:rgba(20,32,62,.94);border:1px solid var(--mc-border);border-radius:20px;box-shadow:0 25px 80px rgba(3,8,23,.7)}
.mc-modal h3{margin:0 0 15px;font-size:16px}
.mc-modalHead{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:14px}
.mc-modalSub{font-size:10.5px;color:var(--mc-muted);margin-top:4px;line-height:1.5}
.mc-modalClose{width:28px;height:28px;border-radius:8px;border:1px solid transparent;background:transparent;color:var(--mc-muted);cursor:pointer}
.mc-modalClose:hover{background:rgba(255,255,255,.1);color:#fff}
.mc-librarySection{margin-top:14px}
.mc-libraryLabel{font-size:10px;letter-spacing:.5px;color:var(--mc-muted);margin-bottom:7px;text-transform:uppercase}
.mc-libraryRow{display:flex;align-items:center;gap:8px;padding:9px 10px;border:1px solid rgba(224,236,255,.12);border-radius:11px;margin-bottom:6px;background:rgba(11,23,50,.2)}
.mc-libraryMain{flex:1;min-width:0}
.mc-libraryTitle{font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mc-libraryMeta{font-size:10px;color:var(--mc-muted);margin-top:2px}
.mc-noiseOptions{display:flex;gap:7px;flex-wrap:wrap;margin:10px 0 14px}
.mc-noiseType{flex:1;min-width:78px;padding:10px 8px;border:1px solid rgba(224,236,255,.16);border-radius:11px;background:rgba(255,255,255,.04);color:var(--mc-muted);font:inherit;font-size:11px;cursor:pointer}
.mc-noiseType[data-active="true"]{background:rgba(169,155,255,.2);border-color:rgba(169,155,255,.5);color:#fff}
.mc-range{width:100%;accent-color:#a99bff;margin:8px 0}
.mc-toggleLine{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:11.5px;color:var(--mc-muted)}
.mc-hint{font-size:10px;color:var(--mc-muted);line-height:1.5}
@media(max-width:1280px){.mc-cards{grid-template-columns:1fr 1fr}.mc-panel[data-kind="tools"]{grid-column:span 2}.mc-quickGrid{grid-template-columns:repeat(6,1fr)}.mc-local{flex-basis:320px}.mc-localDial{width:150px;height:150px}.mc-localTime{font-size:46px}.mc-cards[data-filter="alarm"]{grid-template-columns:1fr}.mc-cards[data-filter="timer"],.mc-cards[data-filter="tools"]{grid-template-columns:1fr}}
@media(max-width:900px){.mc-topbar{height:auto;min-height:60px;padding:10px 16px;flex-wrap:wrap}.mc-brand{font-size:18px}.mc-actions{width:100%;justify-content:flex-start}.mc-subnav{padding:4px 16px 12px;flex-direction:column;align-items:flex-start}.mc-main{padding:0 14px 28px}.mc-world{flex-wrap:wrap;overflow:visible;padding:12px}.mc-local{flex-basis:100%;min-width:0;justify-content:center;padding:8px 0 18px;border-bottom:1px solid rgba(224,236,255,.12)}.mc-city{flex:1 1 30%;max-width:none;min-height:128px;border-left:0;border-top:1px solid rgba(224,236,255,.1)}.mc-addCity{flex:1 1 30%;min-height:128px;border-left:0;border-top:1px solid rgba(224,236,255,.1)}.mc-cards,.mc-bottom{grid-template-columns:1fr}.mc-panel[data-kind="tools"]{grid-column:auto}.mc-quickGrid{grid-template-columns:repeat(3,1fr)}.mc-alarmList{max-height:none}.mc-themePop{right:14px;left:14px;width:auto;top:56px}}
@media(max-width:520px){.mc-localDial{width:118px;height:118px}.mc-localTime{font-size:40px}.mc-city{flex-basis:44%}.mc-addCity{flex-basis:44%}.mc-segment button{min-width:34px;padding:0 7px}.mc-tab{padding:6px 10px}.mc-ghost{padding:0 9px}.mc-ghost span{display:none}}
.ac-scrim{background:rgba(4,10,26,.58);backdrop-filter:blur(8px)}
.ac-dialog{background:rgba(20,32,62,.95);border-color:rgba(220,232,255,.2);border-radius:20px;box-shadow:0 25px 80px rgba(3,8,23,.72)}

.ac-toasts{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:61000;display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:none}
.ac-toast{pointer-events:auto;display:flex;align-items:center;gap:8px;max-width:min(520px,90vw);padding:9px 14px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);font-size:12px;box-shadow:0 10px 30px rgba(0,0,0,.28);animation:ac-rise .18s ease}
.ac-toast[data-kind="error"]{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
.ac-spin{width:14px;height:14px;border-radius:50%;border:2px solid currentColor;border-top-color:transparent;animation:ac-spin .8s linear infinite;display:inline-block}

@keyframes ac-fade{from{opacity:0}to{opacity:1}}
@keyframes ac-rise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
@keyframes ac-spin{to{transform:rotate(360deg)}}
@keyframes ac-shake{0%,100%{transform:rotate(0)}10%{transform:rotate(-9deg)}20%{transform:rotate(8deg)}30%{transform:rotate(-7deg)}40%{transform:rotate(6deg)}50%{transform:rotate(-4deg)}60%{transform:rotate(3deg)}70%{transform:rotate(0)}}
@keyframes ac-pulse{0%{transform:scale(.92);opacity:.7}70%{transform:scale(1.5);opacity:0}100%{transform:scale(1.5);opacity:0}}
@media (prefers-reduced-motion:reduce){.ac-ringBell,.ac-ringPulse,.ac-toast,.ac-scrim{animation:none!important}}
@media (max-width:640px){.ac-scroll{padding:12px}.ac-hero{padding:16px}.ac-heroRow{flex-direction:column;align-items:flex-start;gap:12px}.ac-heroDial{width:140px;height:140px}.ac-clock{font-size:44px}.ac-time{font-size:21px;min-width:64px}.ac-tabs{padding:0 12px}.ac-worldMain{flex-direction:column;align-items:flex-start;gap:12px;padding:16px}.ac-worldDial{width:170px;height:170px}.ac-worldClock{font-size:36px}.ac-worldGrid{grid-template-columns:1fr}.ac-cityRemove{opacity:.7}.ac-ringClock{font-size:44px}.ac-ringBtn{min-width:112px;height:42px}.ac-dialog{padding:16px}.ac-scrim,.ac-ringScrim{padding:12px}.ac-timerGrid{grid-template-columns:1fr}.ac-timerTileEdit{opacity:1}.ac-reminders{right:10px;bottom:10px;width:calc(100vw - 20px)}}
`

  function installStyles() {
    if (typeof document === 'undefined') return
    const existing = document.querySelector('style[data-plugin-css="' + STYLE_ID + '"]')
    if (existing !== null) {
      existing.dataset.plugin = PACKAGE
      if (existing.textContent !== CSS) existing.textContent = CSS
      return
    }
    const tag = document.createElement('style')
    tag.dataset.plugin = PACKAGE
    tag.dataset.pluginCss = STYLE_ID
    tag.textContent = CSS
    document.head.appendChild(tag)
  }

  // -------------------------------------------------------------------------
  // 小工具
  // -------------------------------------------------------------------------

  const pad2 = (n) => String(n).padStart(2, '0')
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

  function hm(ms) {
    const d = new Date(ms)
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes())
  }

  function hms(ms) {
    const d = new Date(ms)
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds())
  }

  function dateText(ms) {
    const d = new Date(ms)
    return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 · 周' + WEEK[d.getDay()]
  }

  function dayText(ms, now) {
    const a = new Date(ms)
    const b = new Date(now)
    const startA = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime()
    const startB = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime()
    const days = Math.round((startA - startB) / 86400000)
    if (days === 0) return '今天'
    if (days === 1) return '明天'
    if (days === 2) return '后天'
    return (a.getMonth() + 1) + ' 月 ' + a.getDate() + ' 日'
  }

  function remainingText(ms) {
    if (!Number.isFinite(ms)) return ''
    if (ms <= 0) return '即将响铃'
    const total = Math.floor(ms / 1000)
    const d = Math.floor(total / 86400)
    const h = Math.floor((total % 86400) / 3600)
    const m = Math.floor((total % 3600) / 60)
    const s = total % 60
    if (d > 0) return '还有 ' + d + ' 天 ' + h + ' 小时'
    if (h > 0) return '还有 ' + h + ' 小时 ' + m + ' 分'
    if (m > 0) return '还有 ' + m + ' 分 ' + s + ' 秒'
    return '还有 ' + s + ' 秒'
  }

  /** 倒计时读数：>=1 小时显示 H:MM:SS，否则 MM:SS。 */
  function durationClock(ms) {
    const total = Math.max(0, Math.ceil((Number(ms) || 0) / 1000))
    const h = Math.floor(total / 3600)
    const m = Math.floor((total % 3600) / 60)
    const s = total % 60
    return h > 0 ? h + ':' + pad2(m) + ':' + pad2(s) : pad2(m) + ':' + pad2(s)
  }

  /** 倒计时剩余毫秒：运行中按 endAt 本地推进，暂停时用 Host 快照里的剩余值。 */
  function timerRemaining(timer, now) {
    if (timer === null || timer === undefined) return 0
    if (timer.paused === true) return Math.max(0, Number(timer.remainingMs) || 0)
    if (timer.fired === true) return 0
    if (typeof timer.endAt !== 'number' || !Number.isFinite(timer.endAt)) {
      return Math.max(0, Number(timer.remainingMs) || 0)
    }
    return Math.max(0, timer.endAt - now)
  }

  /** "25 分钟" / "1 小时 5 分" 这种说法。 */
  function durationShort(ms) {
    const total = Math.max(1, Math.round((Number(ms) || 0) / 1000))
    const h = Math.floor(total / 3600)
    const m = Math.floor((total % 3600) / 60)
    const s = total % 60
    if (h > 0) return h + ' 小时' + (m > 0 ? ' ' + m + ' 分' : '')
    if (m > 0) return m + ' 分钟' + (s > 0 ? ' ' + s + ' 秒' : '')
    return s + ' 秒'
  }

  function bytesText(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return ''
    if (bytes < 1024) return bytes + ' B'
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB'
    return (bytes / 1024 / 1024).toFixed(1) + ' MB'
  }

  function inOneMinute() {
    const d = new Date(Date.now() + 60 * 1000)
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes())
  }

  /** 指定时区「现在 +1 分钟」的墙上时间，用来做新建闹钟的默认值。 */
  function nextTimeInZone(zone) {
    const p = zoneParts(zone, Date.now() + (ui.skew || 0))
    let total = p.h * 60 + p.min + 1
    total %= 1440
    return pad2(Math.floor(total / 60)) + ':' + pad2(total % 60)
  }

  function todayYmdInZone(zone) {
    const p = zoneParts(zone, Date.now() + (ui.skew || 0))
    return p.y + '-' + pad2(p.m) + '-' + pad2(p.d)
  }

  function zoneSelectGroups() {
    const localCity = CITY_BY_ZONE.get(LOCAL_ZONE)
    return [
      {
        name: '本地',
        options: [{ value: 'local', label: localCity ? `本地 · ${localCity.zh}` : `本地 · ${LOCAL_ZONE}` }],
      },
      {
        name: '世界城市',
        options: CITY_CATALOG
          .filter((city) => city.zone !== LOCAL_ZONE)
          .map((city) => ({ value: city.zone, label: `${city.zh} · ${city.zone}` })),
      },
      {
        name: '其它',
        options: [{ value: ZONE_CUSTOM, label: '自定义 IANA 时区…' }],
      },
    ]
  }

  function normalizeBackgroundView(view) {
    const src = view !== null && typeof view === 'object' ? view : {}
    const numberOr = (value, fallback) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback)
    return {
      x: Math.min(100, Math.max(0, numberOr(src.x, 50))),
      y: Math.min(100, Math.max(0, numberOr(src.y, 50))),
      zoom: Math.min(300, Math.max(100, numberOr(src.zoom, 100))),
      fit: src.fit === 'contain' ? 'contain' : 'cover',
    }
  }

  /** 背景取景先存本机 localStorage，保证旧 Host 也能立刻生效；Host 0.3.1 再持久化一份。 */
  let localBackgroundViews = {}

  function backgroundStorageKey(background) {
    if (background === null || background === undefined) return 'builtin:midnight'
    return background.kind + ':' + background.id
  }

  function readLocalBackgroundViews() {
    try {
      if (typeof localStorage === 'undefined') return {}
      const raw = localStorage.getItem(BACKGROUND_VIEW_KEY)
      if (raw === null) return {}
      const parsed = JSON.parse(raw)
      const out = {}
      if (parsed !== null && typeof parsed === 'object') {
        for (const [key, value] of Object.entries(parsed)) {
          out[key] = normalizeBackgroundView(value)
        }
      }
      return out
    } catch {
      return {}
    }
  }

  function saveLocalBackgroundViews() {
    try {
      if (typeof localStorage === 'undefined') return
      localStorage.setItem(BACKGROUND_VIEW_KEY, JSON.stringify(localBackgroundViews))
    } catch { /* 隐私模式写不了，忽略 */ }
  }

  function backgroundViewOf(background) {
    const key = backgroundStorageKey(background)
    const local = localBackgroundViews[key]
    const host = background !== null && background !== undefined && background.view !== null && typeof background.view === 'object'
      ? background.view
      : {}
    return normalizeBackgroundView(local !== undefined ? local : host)
  }

  function BackgroundLayer({ background }) {
    const bg = background || DEFAULT_BACKGROUND
    const view = backgroundViewOf(bg)
    let layer
    if ((bg.kind === 'file' || bg.kind === 'wallpaper') && typeof bg.url === 'string' && bg.url !== '') {
      layer = React.createElement('img', {
        className: 'ac-heroBgImg',
        src: bg.url,
        alt: '',
        draggable: false,
        style: {
          objectFit: view.fit,
          objectPosition: view.x + '% ' + view.y + '%',
          transform: 'scale(' + (view.zoom / 100) + ')',
          transformOrigin: view.x + '% ' + view.y + '%',
        },
      })
    } else {
      const preset = BUILTIN_BACKGROUNDS.find((item) => item.id === bg.id) || BUILTIN_BACKGROUNDS[0]
      layer = React.createElement('span', {
        className: 'ac-heroBgGradient',
        style: { backgroundImage: preset.css },
      })
    }
    return React.createElement('div', { className: 'ac-heroBg', 'aria-hidden': 'true' },
      layer,
      React.createElement('span', { className: 'ac-heroScrim' }))
  }

  function todayYmd() {
    const d = new Date()
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate())
  }

  function soundKey(sound) {
    if (!sound) return 'builtin:chime'
    return sound.kind + ':' + sound.id
  }

  // -------------------------------------------------------------------------
  // 内置铃声：客户端合成短 WAV，离线可用、不占包体
  // -------------------------------------------------------------------------

  const TONE = { classic: 4, chime: 5, radar: 4.4, marimba: 4.2, sunrise: 5 }
  const toneCache = new Map()
  const SR = 22050

  function addTone(buffer, startSec, durationSec, freq, amp, opts) {
    const o = opts || {}
    const start = Math.max(0, Math.floor(startSec * SR))
    const length = Math.floor(durationSec * SR)
    const attack = Math.max(0.002, o.attack ?? 0.006)
    const release = Math.max(0.01, o.release ?? durationSec * 0.6)
    const harmonics = o.harmonics ?? [1, 0.35, 0.12]
    for (let i = 0; i < length; i += 1) {
      const index = start + i
      if (index >= buffer.length) break
      const t = i / SR
      const env = Math.min(1, t / attack) * Math.exp(-t / release)
      const phase = 2 * Math.PI * freq * t
      let sample = 0
      for (let h = 0; h < harmonics.length; h += 1) {
        sample += Math.sin(phase * (h + 1)) * harmonics[h]
      }
      buffer[index] += sample * amp * env
    }
  }

  function addSweep(buffer, startSec, durationSec, fromFreq, toFreq, amp, opts) {
    const o = opts || {}
    const start = Math.max(0, Math.floor(startSec * SR))
    const length = Math.floor(durationSec * SR)
    let phase = 0
    for (let i = 0; i < length; i += 1) {
      const index = start + i
      if (index >= buffer.length) break
      const t = i / SR
      const k = t / durationSec
      const freq = fromFreq + (toFreq - fromFreq) * k
      phase += (2 * Math.PI * freq) / SR
      const env = Math.min(1, t / 0.01) * Math.exp(-t / Math.max(0.05, o.release ?? durationSec * 0.55))
      let sample = Math.sin(phase) + Math.sin(phase * 2) * 0.22
      buffer[index] += sample * amp * env
      if (o.echo === true) {
        const echoIndex = index + Math.floor(0.23 * SR)
        if (echoIndex < buffer.length) {
          buffer[echoIndex] += Math.sin(phase) * amp * env * 0.28
        }
      }
    }
  }

  function renderSamples(kind) {
    const seconds = TONE[kind] || 4
    const buffer = new Float32Array(Math.floor(seconds * SR))
    if (kind === 'classic') {
      const beep = (at, f) => addTone(buffer, at, 0.2, f, 0.3, { harmonics: [1, 0.5, 0.18], release: 0.2 })
      beep(0, 1000); beep(0.24, 1280); beep(0.62, 1000); beep(0.86, 1280)
      beep(1.72, 1000); beep(1.96, 1280); beep(2.34, 1000); beep(2.58, 1280)
    } else if (kind === 'chime') {
      const bell = (at, f, amp) => addTone(buffer, at, 2.4, f, amp, { harmonics: [1, 0.55, 0.3, 0.14, 0.06], attack: 0.004, release: 1.0 })
      const notes = [523.25, 659.25, 783.99, 1046.5]
      notes.forEach((f, i) => bell(i * 0.3, f, 0.18))
      notes.forEach((f, i) => bell(2.55 + i * 0.3, f, 0.14))
    } else if (kind === 'radar') {
      for (let i = 0; i < 3; i += 1) addSweep(buffer, i * 1.35, 0.7, 920, 430, 0.26, { release: 0.32, echo: true })
    } else if (kind === 'marimba') {
      const notes = [392, 523.25, 659.25, 783.99, 659.25]
      const hit = (at, f, amp) => addTone(buffer, at, 1.1, f, amp, { harmonics: [1, 0.28, 0.09], attack: 0.003, release: 0.3 })
      notes.forEach((f, i) => hit(i * 0.26, f, 0.24))
      notes.forEach((f, i) => hit(2.1 + i * 0.26, f, 0.19))
    } else if (kind === 'sunrise') {
      const chord = (at, base, amp) => {
        addTone(buffer, at, 3.4, base, amp, { harmonics: [1, 0.4, 0.18], attack: 0.9, release: 2.0 })
        addTone(buffer, at, 3.4, base * 1.25, amp * 0.6, { harmonics: [1, 0.3, 0.12], attack: 1.1, release: 2.0 })
        addTone(buffer, at, 3.4, base * 1.5, amp * 0.45, { harmonics: [1, 0.25], attack: 1.3, release: 2.0 })
      }
      chord(0, 261.63, 0.16)
      chord(2.4, 293.66, 0.13)
      addTone(buffer, 1.6, 1.2, 1046.5, 0.1, { harmonics: [1, 0.2], attack: 0.05, release: 0.5 })
      addTone(buffer, 3.3, 1.2, 1174.66, 0.09, { harmonics: [1, 0.2], attack: 0.05, release: 0.5 })
    }
    // 归一化 + 首尾短淡入淡出，循环处不爆音
    let peak = 0
    for (let i = 0; i < buffer.length; i += 1) peak = Math.max(peak, Math.abs(buffer[i]))
    const gain = peak > 0 ? 0.9 / peak : 1
    const fadeLen = Math.floor(0.06 * SR)
    for (let i = 0; i < buffer.length; i += 1) {
      let v = buffer[i] * gain
      if (i < fadeLen) v *= i / fadeLen
      if (i > buffer.length - fadeLen) v *= (buffer.length - i) / fadeLen
      buffer[i] = v
    }
    return buffer
  }

  function encodeWav(samples) {
    const n = samples.length
    const buffer = new ArrayBuffer(44 + n * 2)
    const view = new DataView(buffer)
    const writeString = (offset, text) => {
      for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i))
    }
    writeString(0, 'RIFF')
    view.setUint32(4, 36 + n * 2, true)
    writeString(8, 'WAVE')
    writeString(12, 'fmt ')
    view.setUint32(16, 16, true)
    view.setUint16(20, 1, true)
    view.setUint16(22, 1, true)
    view.setUint32(24, SR, true)
    view.setUint32(28, SR * 2, true)
    view.setUint16(32, 2, true)
    view.setUint16(34, 16, true)
    writeString(36, 'data')
    view.setUint32(40, n * 2, true)
    for (let i = 0; i < n; i += 1) {
      const s = Math.max(-1, Math.min(1, samples[i]))
      view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
    }
    return buffer
  }

  function wavDataUrl(samples) {
    const bytes = new Uint8Array(encodeWav(samples))
    let binary = ''
    const chunk = 0x8000
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk))
    }
    return 'data:audio/wav;base64,' + btoa(binary)
  }

  function toneUrl(kind) {
    const key = TONE[kind] ? kind : 'chime'
    if (toneCache.has(key)) return toneCache.get(key)
    const url = wavDataUrl(renderSamples(key))
    toneCache.set(key, url)
    return url
  }

  function soundSrc(sound) {
    if (!sound) return toneUrl('chime')
    if (sound.kind === 'builtin') return toneUrl(sound.id)
    return typeof sound.url === 'string' && sound.url !== '' ? sound.url : toneUrl('chime')
  }

  // -------------------------------------------------------------------------
  // 音频引擎
  // -------------------------------------------------------------------------

  let audioEl = null
  let unlockEl = null
  let unlocked = false
  let previewTimer = 0
  let activeRingId = null
  let fallbackUsed = false
  let cueAudio = null
  let cueTimer = 0

  function ensureAudio() {
    if (audioEl !== null) return audioEl
    const el = new Audio()
    el.preload = 'auto'
    el.loop = true
    el.onended = () => {
      if (ui.previewing !== null) stopPreview()
    }
    el.onerror = () => {
      // 自定义铃声加载失败（文件坏了 / 被删了）：退回内置晨光铃，别让闹钟哑火。
      if (ui.ringing !== null && ui.ringing.sound && ui.ringing.sound.kind === 'file' && !fallbackUsed) {
        fallbackUsed = true
        el.src = toneUrl('chime')
        el.play().catch(() => {})
        toast('自定义铃声加载失败，已改用「晨光铃」', 'error')
      }
    }
    audioEl = el
    return el
  }

  function unlockAudio() {
    if (unlocked || ui.ringing !== null) return
    try {
      // 用一个独立的静音 Audio 领取「用户手势许可」，不碰正在试听/响铃的元素。
      if (unlockEl === null) unlockEl = new Audio()
      unlockEl.src = toneUrl('chime')
      unlockEl.volume = 0
      const attempt = unlockEl.play()
      if (attempt && typeof attempt.then === 'function') {
        attempt.then(() => {
          unlockEl.pause()
          unlocked = true
        }).catch(() => {})
      } else {
        unlockEl.pause()
        unlocked = true
      }
    } catch {
      unlocked = true
    }
  }

  function stopAudio() {
    if (audioEl === null) return
    try {
      audioEl.pause()
      audioEl.currentTime = 0
    } catch { /* 忽略 */ }
  }

  function playRing(ring) {
    stopPreview()
    const el = ensureAudio()
    fallbackUsed = false
    el.loop = true
    el.src = soundSrc(ring.sound)
    el.volume = clamp(Number(ring.volume) || 0, 0, 1)
    el.muted = false
    ui.audioBlocked = false
    const attempt = el.play()
    if (attempt && typeof attempt.then === 'function') {
      attempt.catch(() => {
        ui.audioBlocked = true
        emit()
      })
    }
    notifyRing(ring)
    emit()
  }

  function resumeRingAudio() {
    if (ui.ringing === null) return
    unlocked = true
    playRing(ui.ringing)
  }

  function notifyRing(ring) {
    if (typeof Notification === 'undefined') return
    if (Notification.permission !== 'granted') return
    try {
      const isTimer = ring.kind === 'timer'
      const n = new Notification((isTimer ? '⏳ ' : '⏰ ') + ring.label, {
        body: hms(Date.now()) + (ring.round > 1 ? (isTimer ? ' · 第 ' + ring.round + ' 轮' : ' · 第 ' + ring.round + ' 次响铃') : '') + ' · DSH ' + (isTimer ? '倒计时' : '闹钟'),
        tag: 'dsh-alarm-clock-' + ring.id,
        requireInteraction: true,
        silent: true,
      })
      n.onclick = () => {
        try { window.focus() } catch { /* 忽略 */ }
        actDismiss()
      }
    } catch { /* 通知不可用不影响响铃 */ }
  }

  function previewSound(sound) {
    const key = soundKey(sound)
    if (ui.previewing === key) {
      stopPreview()
      return
    }
    stopPreview()
    stopAudio()
    const el = ensureAudio()
    el.loop = false
    el.src = soundSrc(sound)
    el.volume = clamp(ui.data?.settings?.volume ?? 0.8, 0, 1)
    el.muted = false
    const attempt = el.play()
    if (attempt && typeof attempt.then === 'function') {
      attempt.catch(() => {
        ui.audioBlocked = true
        emit()
      })
    }
    ui.previewing = key
    emit()
    previewTimer = setTimeout(stopPreview, 9000)
  }

  function stopPreview() {
    if (previewTimer !== 0) {
      clearTimeout(previewTimer)
      previewTimer = 0
    }
    if (ui.previewing === null) return
    if (audioEl !== null) {
      try {
        audioEl.pause()
        audioEl.currentTime = 0
      } catch { /* 忽略 */ }
    }
    ui.previewing = null
    emit()
  }

  // -------------------------------------------------------------------------
  // Host RPC
  // -------------------------------------------------------------------------

  async function readJsonResponse(response) {
    const text = await response.text()
    let data
    try {
      data = JSON.parse(text)
    } catch {
      throw new Error('服务响应异常（HTTP ' + response.status + '）')
    }
    if (data === null || typeof data !== 'object') throw new Error('服务响应异常')
    if (data.ok === false) throw new Error(data.error || ('请求失败（HTTP ' + response.status + '）'))
    return data
  }

  async function rpc(action, body) {
    const response = await fetch(API + action, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body || {}),
      cache: 'no-store',
    })
    const data = await readJsonResponse(response)
    if (data.alarms !== undefined && data.settings !== undefined) applySnapshot(data)
    return data
  }

  async function fetchState() {
    const response = await fetch(API + '/state', { cache: 'no-store' })
    const data = await readJsonResponse(response)
    applySnapshot(data)
    return data
  }

  function mimeForFile(file) {
    if (file.type) return file.type
    const ext = String(file.name || '').split('.').pop().toLowerCase()
    return AUDIO_EXT_MIME[ext] || 'application/octet-stream'
  }

  async function uploadSound(file) {
    if (file.size > MAX_UPLOAD) throw new Error('文件太大（上限 24MB）')
    const response = await fetch(API + '/sounds/upload', {
      method: 'POST',
      headers: {
        'content-type': mimeForFile(file),
        'x-file-name': encodeURIComponent(file.name || '自定义铃声'),
      },
      body: file,
      cache: 'no-store',
    })
    const data = await readJsonResponse(response)
    if (data.alarms !== undefined && data.settings !== undefined) applySnapshot(data)
    return data
  }

  async function uploadBackground(file, options) {
    if (file.size > 12 * 1024 * 1024) throw new Error('图片太大（上限 12MB）')
    const select = !(options !== null && options !== undefined && options.select === false)
    const response = await fetch(API + '/backgrounds/upload' + (select ? '' : '?select=0'), {
      method: 'POST',
      headers: {
        'content-type': file.type || 'application/octet-stream',
        'x-file-name': encodeURIComponent(file.name || '背景'),
      },
      body: file,
      cache: 'no-store',
    })
    const data = await readJsonResponse(response)
    if (data.alarms !== undefined && data.settings !== undefined) applySnapshot(data)
    return data
  }

  async function selectBackground(kind, id) {
    return rpc('/background', { kind, id })
  }

  async function deleteBackground(id) {
    return rpc('/backgrounds/delete', { id })
  }

  let backgroundViewTimer = 0
  function setBackgroundView(patch) {
    const current = ui.data?.background
    if (current === null || current === undefined || (current.kind !== 'file' && current.kind !== 'wallpaper')) return
    const view = Object.assign({}, backgroundViewOf(current), patch)
    localBackgroundViews[backgroundStorageKey(current)] = view
    saveLocalBackgroundViews()
    if (ui.data !== null) {
      ui.data = Object.assign({}, ui.data, {
        background: Object.assign({}, current, { view }),
      })
    }
    emit()
    if (backgroundViewTimer !== 0) clearTimeout(backgroundViewTimer)
    backgroundViewTimer = setTimeout(() => {
      backgroundViewTimer = 0
      const latest = ui.data?.background
      if (latest === null || latest === undefined || latest.kind !== 'file') return
      rpc('/background', { kind: latest.kind, id: latest.id, view: backgroundViewOf(latest) })
        .catch((error) => toast(error?.message || String(error), 'error'))
    }, 220)
  }

  // -------------------------------------------------------------------------
  // 极简 store
  // -------------------------------------------------------------------------

  const listeners = new Set()
  let version = 0
  const ui = {
    status: 'loading', // loading | ready | error
    error: '',
    data: null,
    ringing: null,
    editor: null, // { alarm: object|null }
    soundsOpen: false,
    settingsOpen: false,
    uploading: false,
    previewing: null,
    audioBlocked: false,
    toast: null,
    realtime: 'connecting', // live | reconnecting | polling | down
    view: 'alarms', // 兼容旧代码；单页版不再使用
    worldZones: [],
    clockHour12: false,
    clockSeconds: true,
    worldZone: 'local',
    cityPickerOpen: false,
    backgroundOpen: false,
    backgroundUploading: false,
    timerCardEditor: null, // { card: object|null }
    reminders: [],
    cardFilter: 'all',
    cardSize: 'm',
    cardOrder: [],
    draggingKey: null,
    suppressClickUntil: 0,
    pageTone: { opacity: 0.95, brightness: 1.25, clockOpacity: 0.45 },
    newMenuOpen: false,
    skew: 0,
    mcTab: 'clock',
    mcFilter: 'all',
    themeOpen: false,
    timerLibraryOpen: false,
    noiseOpen: false,
    stopwatch: { running: false, startAt: 0, elapsedMs: 0 },
    noise: { type: 'white', volume: 0.35, playing: false },
  }
  Object.assign(ui, readWorldPrefs())
  Object.assign(ui, readCardViewPrefs())
  ui.cardOrder = readCardOrder()
  ui.pageTone = readPageTone()
  savePageTone()
  ui.mcTab = readMcTab()
  ui.stopwatch = readStopwatch()
  ui.noise = readNoisePrefs()
  localBackgroundViews = readLocalBackgroundViews()

  function emit(patch) {
    if (patch !== undefined && patch !== null) Object.assign(ui, patch)
    version += 1
    for (const listener of listeners) listener()
  }

  function subscribe(listener) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }

  function getVersion() {
    return version
  }

  function useStore() {
    return React.useSyncExternalStore(subscribe, getVersion, getVersion)
  }

  function serverNow() {
    return Date.now() + (ui.skew || 0)
  }

  /** 0.3.0 才有的 Host 能力（背景端点 + 跨时区调度）；旧 Host 先禁用，避免按错时区建闹钟。 */
  function hostSupportsZones() {
    return ui.data !== null && ui.data !== undefined && ui.data.background !== undefined
  }

  /** 0.4.0 才有的倒计时；旧 Host 不显示这个页签。 */
  function hostSupportsTimers() {
    return ui.data !== null && ui.data !== undefined && Array.isArray(ui.data.timers)
  }

  /** 0.5.0 才有的倒计时卡片。 */
  function hostSupportsTimerCards() {
    return ui.data !== null && ui.data !== undefined
      && ui.data.capabilities !== undefined && ui.data.capabilities !== null
      && ui.data.capabilities.timerCards === true
  }

  /** 0.5.0 才有的提前提醒。 */
  function hostSupportsReminders() {
    return ui.data !== null && ui.data !== undefined
      && ui.data.capabilities !== undefined && ui.data.capabilities !== null
      && ui.data.capabilities.reminders === true
  }

  // 共享的 1 秒时钟 ticker：只有订阅了 useNow 的组件每秒重渲染，
  // 不会像以前那样把整个闹钟面板（含列表）一起刷新。
  const clockListeners = new Set()
  let clockVersion = 0
  let clockTimer = 0

  function clockSubscribe(listener) {
    clockListeners.add(listener)
    if (clockTimer === 0) {
      clockTimer = setInterval(() => {
        clockVersion += 1
        for (const item of clockListeners) item()
      }, 1000)
    }
    return () => {
      clockListeners.delete(listener)
      if (clockListeners.size === 0 && clockTimer !== 0) {
        clearInterval(clockTimer)
        clockTimer = 0
      }
    }
  }

  function clockGetVersion() {
    return clockVersion
  }

  function useNow() {
    React.useSyncExternalStore(clockSubscribe, clockGetVersion, clockGetVersion)
    return serverNow()
  }

  function saveWorldPrefs() {
    try {
      if (typeof localStorage === 'undefined') return
      localStorage.setItem(WORLD_KEY, JSON.stringify({
        zones: ui.worldZones,
        hour12: ui.clockHour12,
        showSeconds: ui.clockSeconds,
        selected: ui.worldZone,
      }))
    } catch { /* 隐私模式写不了，忽略 */ }
  }

  function setView(view) {
    ui.view = view === 'clocks' ? 'clocks' : (view === 'timer' ? 'timer' : 'alarms')
    ui.cityPickerOpen = false
    emit()
  }

  function setClockPref(patch) {
    Object.assign(ui, patch)
    saveWorldPrefs()
    emit()
  }

  function setMcTab(tab) {
    if (tab !== 'clock' && tab !== 'local' && tab !== 'zones') return
    ui.mcTab = tab
    saveMcTab()
    emit()
  }

  function setMcFilter(filter) {
    if (filter !== 'all' && filter !== 'alarm' && filter !== 'timer' && filter !== 'tools') return
    ui.mcFilter = filter
    emit()
  }

  function stopwatchElapsed(sw = ui.stopwatch) {
    const base = Math.max(0, Number(sw.elapsedMs) || 0)
    return sw.running ? base + Math.max(0, Date.now() - Number(sw.startAt || Date.now())) : base
  }

  function toggleStopwatch() {
    const sw = ui.stopwatch
    if (sw.running) {
      ui.stopwatch = { running: false, startAt: 0, elapsedMs: stopwatchElapsed(sw) }
    } else {
      ui.stopwatch = { running: true, startAt: Date.now(), elapsedMs: Math.max(0, Number(sw.elapsedMs) || 0) }
    }
    saveStopwatch()
    emit()
  }

  function resetStopwatch() {
    ui.stopwatch = { running: false, startAt: 0, elapsedMs: 0 }
    saveStopwatch()
    emit()
  }

  function formatStopwatch(ms) {
    const total = Math.max(0, Math.floor(ms / 10))
    const cs = total % 100
    const sec = Math.floor(total / 100) % 60
    const min = Math.floor(total / 6000)
    return pad2(min) + ':' + pad2(sec) + '.' + pad2(cs)
  }

  let noiseEngine = null
  function stopNoise() {
    if (noiseEngine !== null) {
      try { noiseEngine.source.stop() } catch { /* 已经停止 */ }
      try { noiseEngine.context.close() } catch { /* 已经关闭 */ }
      noiseEngine = null
    }
    ui.noise = { ...ui.noise, playing: false }
    emit()
  }

  function makeNoiseBuffer(context, type) {
    const length = Math.floor(context.sampleRate * 2)
    const buffer = context.createBuffer(1, length, context.sampleRate)
    const data = buffer.getChannelData(0)
    if (type === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1
        b0 = 0.99886 * b0 + white * 0.0555179
        b1 = 0.99332 * b1 + white * 0.0750759
        b2 = 0.969 * b2 + white * 0.153852
        b3 = 0.8665 * b3 + white * 0.3104856
        b4 = 0.55 * b4 + white * 0.5329522
        b5 = -0.7616 * b5 - white * 0.016898
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11
        b6 = white * 0.115926
      }
    } else if (type === 'brown') {
      let last = 0
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1
        last = (last + 0.02 * white) / 1.02
        data[i] = last * 3.5
      }
    } else {
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * 0.35
    }
    return buffer
  }

  function startNoise() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext
      if (!Ctx) {
        toast('当前环境不支持 Web Audio', 'error')
        return
      }
      if (noiseEngine !== null) {
        try { noiseEngine.source.stop() } catch { /* 已经停止 */ }
        try { noiseEngine.context.close() } catch { /* 已经关闭 */ }
        noiseEngine = null
      }
      const context = new Ctx()
      const source = context.createBufferSource()
      source.buffer = makeNoiseBuffer(context, ui.noise.type)
      source.loop = true
      const gain = context.createGain()
      gain.gain.value = ui.noise.volume
      source.connect(gain)
      gain.connect(context.destination)
      source.start()
      noiseEngine = { context, source, gain }
      ui.noise = { ...ui.noise, playing: true }
      emit()
    } catch (error) {
      toast(error?.message || '白噪音启动失败', 'error')
    }
  }

  function setNoiseType(type) {
    ui.noise = { ...ui.noise, type }
    saveNoisePrefs()
    if (ui.noise.playing) {
      const wasPlaying = true
      if (noiseEngine !== null) {
        try { noiseEngine.source.stop() } catch { /* 忽略 */ }
        try { noiseEngine.context.close() } catch { /* 忽略 */ }
        noiseEngine = null
      }
      ui.noise = { ...ui.noise, playing: false }
      if (wasPlaying) startNoise()
    } else emit()
  }

  function setNoiseVolume(volume) {
    ui.noise = { ...ui.noise, volume: clamp(Number(volume), 0, 1) }
    saveNoisePrefs()
    if (noiseEngine !== null) {
      try { noiseEngine.gain.gain.value = ui.noise.volume } catch { /* 忽略 */ }
    }
    emit()
  }

  async function startFocus(minutes = 25) {
    return timerAction('start', {
      minutes,
      label: '专注时段',
      sound: { kind: 'builtin', id: 'chime' },
      remindBeforeMinutes: 0,
    }, '专注计时已开始')
  }

  async function applyTheme(wallpaperId) {
    try {
      await rpc('/background', { kind: 'wallpaper', id: wallpaperId })
      ui.themeOpen = false
      toast('背景主题已切换')
    } catch (error) {
      toast(error?.message || String(error), 'error')
    }
  }

  function setCardFilter(filter) {
    if (!CARD_FILTERS.some(([value]) => value === filter)) return
    ui.cardFilter = filter
    saveCardViewPrefs()
    emit()
  }

  function setCardSize(size) {
    if (!CARD_SIZES.some(([value]) => value === size)) return
    ui.cardSize = size
    saveCardViewPrefs()
    emit()
  }

  function toggleNewMenu() {
    ui.newMenuOpen = !ui.newMenuOpen
    emit()
  }

  /** 把当前卡片 key 合并进手动顺序：未知的新卡片追加到末尾。 */
  function cardOrderFor(keys) {
    const order = []
    for (const key of ui.cardOrder) {
      if (keys.includes(key) && !order.includes(key)) order.push(key)
    }
    for (const key of keys) {
      if (!order.includes(key)) order.push(key)
    }
    return order
  }

  function moveCard(sourceKey, targetKey, keys) {
    if (sourceKey === targetKey) return
    if (!keys.includes(sourceKey) || !keys.includes(targetKey)) return
    const order = cardOrderFor(keys)
    const from = order.indexOf(sourceKey)
    const to = order.indexOf(targetKey)
    if (from === -1 || to === -1) return
    order.splice(from, 1)
    // 向下拖时放到目标之后，向上拖时放到目标之前，符合“跟手”的直觉。
    order.splice(to, 0, sourceKey)
    ui.cardOrder = order
    saveCardOrder()
    emit()
  }

  function selectWorldZone(zone) {
    if (zone !== 'local' && !ui.worldZones.includes(zone)) return
    ui.worldZone = zone
    saveWorldPrefs()
    emit()
  }

  function addWorldClock(zone) {
    const next = String(zone || '').trim()
    if (next === 'local' || next === LOCAL_ZONE) {
      ui.worldZone = 'local'
      ui.cityPickerOpen = false
      saveWorldPrefs()
      emit()
      return
    }
    if (!isValidZone(next)) {
      toast('不是有效的时区：' + next, 'error')
      return
    }
    if (!ui.worldZones.includes(next)) {
      if (ui.worldZones.length >= MAX_WORLD_CLOCKS) {
        toast('最多添加 ' + MAX_WORLD_CLOCKS + ' 个城市，先移除几个', 'error')
        return
      }
      ui.worldZones = ui.worldZones.concat([next])
    }
    ui.worldZone = next
    ui.cityPickerOpen = false
    saveWorldPrefs()
    emit()
    toast('已添加 ' + cityInfo(next).title)
  }

  function removeWorldClock(zone) {
    if (zone === 'local') return
    ui.worldZones = ui.worldZones.filter((item) => item !== zone)
    if (ui.worldZone === zone) ui.worldZone = 'local'
    saveWorldPrefs()
    emit()
    toast('已移除 ' + cityInfo(zone).title)
  }

  function openCityPicker() {
    ui.cityPickerOpen = true
    emit()
  }

  function closeCityPicker() {
    ui.cityPickerOpen = false
    emit()
  }

  let toastTimer = 0
  function toast(text, kind) {
    ui.toast = { text: String(text), kind: kind === 'error' ? 'error' : 'ok', at: Date.now() }
    emit()
    if (toastTimer !== 0) clearTimeout(toastTimer)
    toastTimer = setTimeout(() => {
      ui.toast = null
      emit()
    }, 3600)
  }

  function syncRing(ring) {
    if (ui.status !== 'ready' || ring === null) {
      if (activeRingId !== null) stopAudio()
      activeRingId = null
      return
    }
    if (ring.id !== activeRingId) {
      activeRingId = ring.id
      // 真闹钟优先：响铃时收起编辑/铃声/设置面板，避免快捷键和弹窗打架。
      if (ring.isTest !== true) {
        ui.editor = null
        ui.soundsOpen = false
        ui.settingsOpen = false
        ui.cityPickerOpen = false
        ui.backgroundOpen = false
        ui.timerCardEditor = null
      }
      playRing(ring)
      return
    }
    if (ring.quiet === true && audioEl !== null && !audioEl.paused) stopAudio()
    if (audioEl !== null) audioEl.volume = clamp(Number(ring.volume) || 0, 0, 1)
  }

  function applySnapshot(data) {
    ui.data = data
    ui.status = 'ready'
    ui.error = ''
    ui.skew = Number(data.serverTime) - Date.now()
    ui.ringing = data.ringing || null
    if (data.settings && data.settings.volume !== undefined && audioEl !== null && ui.ringing === null) {
      audioEl.volume = clamp(Number(data.settings.volume), 0, 1)
    }
    syncRing(ui.ringing)
    emit()
  }

  function applyFailure(error) {
    if (ui.data === null) {
      ui.status = 'error'
      ui.error = error?.message || String(error)
    }
    ui.realtime = 'down'
    emit()
  }

  async function refreshState() {
    try {
      await fetchState()
    } catch (error) {
      applyFailure(error)
    }
  }

  function actDismiss() {
    stopPreview()
    stopAudio()
    activeRingId = null
    ui.ringing = null
    if (ui.data !== null) ui.data = Object.assign({}, ui.data, { ringing: null })
    emit()
    rpc('/dismiss').catch((error) => {
      toast(error.message, 'error')
      refreshState()
    })
  }

  function actSnooze(minutes) {
    const wasTimer = ui.ringing !== null && ui.ringing !== undefined && ui.ringing.kind === 'timer'
    stopPreview()
    stopAudio()
    activeRingId = null
    ui.ringing = null
    if (ui.data !== null) ui.data = Object.assign({}, ui.data, { ringing: null })
    emit()
    rpc('/snooze', { minutes }).then((data) => {
      const d = new Date(data.until)
      toast(wasTimer
        ? '已重新倒计时 ' + minutes + ' 分钟，' + hm(d.getTime()) + ' 再响'
        : '已贪睡，' + hm(d.getTime()) + ' 再响')
    }).catch((error) => {
      toast(error.message, 'error')
      refreshState()
    })
  }

  async function toggleAlarm(alarm, enabled) {
    try {
      await rpc('/alarms/toggle', { id: alarm.id, enabled })
      toast(enabled ? '已开启「' + alarm.label + '」' : '已关闭「' + alarm.label + '」')
    } catch (error) {
      toast(error.message, 'error')
    }
  }

  async function deleteAlarm(alarm) {
    try {
      await rpc('/alarms/delete', { id: alarm.id })
      toast('已删除「' + alarm.label + '」')
    } catch (error) {
      toast(error.message, 'error')
    }
  }

  /** 倒计时操作统一入口；成功后 Host 会回快照，rpc 里已经应用。 */
  async function timerAction(action, body, okText) {
    try {
      const data = await rpc('/timer', Object.assign({}, body || {}, { action }))
      if (okText !== undefined && okText !== '') toast(okText)
      return data
    } catch (error) {
      toast(error?.message || String(error), 'error')
      return null
    }
  }

  async function saveTimerCard(body) {
    return rpc('/timer-cards', body)
  }

  async function deleteTimerCard(id) {
    return rpc('/timer-cards/delete', { id })
  }

  async function startTimerCard(card) {
    return timerAction('start', { cardId: card.id }, '已开始「' + card.label + '」')
  }

  // -------------------------------------------------------------------------
  // 提前提醒（浮层 + 通知 + 短提示音）
  // -------------------------------------------------------------------------

  const reminderTimers = new Map()

  function dismissReminder(id) {
    const timer = reminderTimers.get(id)
    if (timer !== undefined) {
      clearTimeout(timer)
      reminderTimers.delete(id)
    }
    const next = ui.reminders.filter((item) => item.id !== id)
    if (next.length !== ui.reminders.length) {
      ui.reminders = next
      emit()
    }
  }

  function pushReminder(remind) {
    if (remind === null || typeof remind !== 'object') return
    const id = String(remind.id || ('rm-' + Date.now().toString(36)))
    if (ui.reminders.some((item) => item.id === id)) return
    const item = Object.assign({}, remind, { id, at: Date.now() })
    ui.reminders = ui.reminders.concat([item]).slice(-4)
    emit()
    playReminderCue(item.sound)
    notifyReminder(item)
    const timer = setTimeout(() => dismissReminder(id), 60000)
    reminderTimers.set(id, timer)
  }

  function playReminderCue(sound) {
    if (typeof Audio === 'undefined') return
    try {
      if (cueAudio === null) cueAudio = new Audio()
      if (cueTimer !== 0) {
        clearTimeout(cueTimer)
        cueTimer = 0
      }
      try { cueAudio.pause() } catch { /* 忽略 */ }
      cueAudio.loop = false
      cueAudio.src = soundSrc(sound || { kind: 'builtin', id: 'chime' })
      cueAudio.volume = clamp(Number(ui.data?.settings?.volume ?? 0.8) * 0.7, 0, 1)
      cueAudio.currentTime = 0
      const attempt = cueAudio.play()
      if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {})
      cueTimer = setTimeout(() => {
        cueTimer = 0
        try { cueAudio.pause() } catch { /* 忽略 */ }
      }, 2500)
    } catch { /* 提示音失败不影响浮层 */ }
  }

  function notifyReminder(remind) {
    if (typeof Notification === 'undefined') return
    if (Notification.permission !== 'granted') return
    try {
      const n = new Notification('还有 ' + remind.minutes + ' 分钟：' + remind.label, {
        body: hm(remind.fireAt) + ' · DSH ' + (remind.kind === 'timer' ? '倒计时' : '闹钟') + '提醒',
        tag: 'dsh-alarm-remind-' + remind.id,
        silent: true,
      })
      n.onclick = () => { try { window.focus() } catch { /* 忽略 */ } }
    } catch { /* 通知不可用不影响提醒浮层 */ }
  }

  // -------------------------------------------------------------------------
  // SSE：Host 是唯一真相，事件只是「现在该做什么」的推送
  // -------------------------------------------------------------------------

  let source = null
  let pollTimer = 0
  let reconnectTimer = 0
  let engineStarted = false

  function handleServerEvent(payload) {
    if (payload === null || typeof payload !== 'object') return
    if (payload.type === 'state' && payload.state) {
      applySnapshot(payload.state)
      return
    }
    if (payload.type === 'remind' && payload.remind) {
      pushReminder(payload.remind)
      return
    }
    if (payload.type === 'ring' && payload.ringing) {
      if (ui.data !== null) ui.data = Object.assign({}, ui.data, { ringing: payload.ringing })
      ui.ringing = payload.ringing
      activeRingId = null
      syncRing(payload.ringing)
      emit()
      // 响铃时把闹钟列表也刷新一下（lastFiredAt 等），失败不影响响铃。
      refreshState()
      return
    }
    if (payload.type === 'quiet' && payload.ringing) {
      if (ui.data !== null) ui.data = Object.assign({}, ui.data, { ringing: payload.ringing })
      ui.ringing = payload.ringing
      syncRing(payload.ringing)
      emit()
      return
    }
    if (payload.type === 'dismiss' || payload.type === 'snooze') {
      ui.ringing = null
      if (ui.data !== null) ui.data = Object.assign({}, ui.data, { ringing: null })
      activeRingId = null
      stopPreview()
      stopAudio()
      emit()
      refreshState()
    }
  }

  /**
   * 兜底轮询只允许存在一条：startRealtime() 会因为 SSE 断线被反复调用，
   * 每次直接 setInterval 都会把上一条的 id 覆盖掉——旧定时器没人清，永远活着。
   */
  function startPolling(intervalMs) {
    if (pollTimer !== 0) clearInterval(pollTimer)
    pollTimer = setInterval(refreshState, intervalMs)
  }

  function startRealtime() {
    if (typeof EventSource === 'undefined') {
      ui.realtime = 'polling'
      startPolling(5000)
      return
    }
    try {
      source = new EventSource(API + '/events')
    } catch {
      ui.realtime = 'polling'
      startPolling(5000)
      return
    }
    source.onopen = () => {
      if (ui.realtime !== 'live') {
        ui.realtime = 'live'
        emit()
      }
    }
    source.onmessage = (event) => {
      let payload
      try { payload = JSON.parse(event.data) } catch { return }
      handleServerEvent(payload)
    }
    source.onerror = () => {
      ui.realtime = 'reconnecting'
      emit()
      if (reconnectTimer !== 0) return
      reconnectTimer = setTimeout(() => {
        reconnectTimer = 0
        if (source !== null && source.readyState === 2) {
          try { source.close() } catch { /* 忽略 */ }
          source = null
          startRealtime()
        }
      }, 3000)
    }
    // 兜底轮询：SSE 正常时也每 15 秒对一次表，SSE 断线时最多晚 15 秒响铃。
    startPolling(15000)
  }

  function startEngine() {
    if (engineStarted) return
    engineStarted = true
    if (typeof window !== 'undefined') {
      const unlock = () => { unlockAudio() }
      window.addEventListener('pointerdown', unlock, true)
      window.addEventListener('keydown', unlock, true)
      // 多窗口同步世界时钟偏好 / 背景取景（localStorage 的 storage 事件只在其它窗口触发）。
      window.addEventListener('storage', (event) => {
        if (event.key === BACKGROUND_VIEW_KEY) {
          localBackgroundViews = readLocalBackgroundViews()
          if (ui.data !== null && ui.data !== undefined && ui.data.background !== null && ui.data.background !== undefined) {
            ui.data = Object.assign({}, ui.data, {
              background: Object.assign({}, ui.data.background, { view: backgroundViewOf(ui.data.background) }),
            })
          }
          emit()
          return
        }
        if (event.key === CARD_VIEW_KEY) {
          const prefs = readCardViewPrefs()
          ui.cardFilter = prefs.cardFilter
          ui.cardSize = prefs.cardSize
          emit()
          return
        }
        if (event.key === CARD_ORDER_KEY) {
          ui.cardOrder = readCardOrder()
          emit()
          return
        }
        if (event.key === PAGE_TONE_KEY) {
          ui.pageTone = readPageTone()
          emit()
          return
        }
        if (event.key === MC_TAB_KEY) {
          ui.mcTab = readMcTab()
          emit()
          return
        }
        if (event.key === STOPWATCH_KEY) {
          ui.stopwatch = readStopwatch()
          emit()
          return
        }
        if (event.key === NOISE_KEY) {
          const prefs = readNoisePrefs()
          ui.noise = { ...ui.noise, type: prefs.type, volume: prefs.volume }
          emit()
          return
        }
        if (event.key !== WORLD_KEY) return
        const prefs = readWorldPrefs()
        ui.worldZones = prefs.worldZones
        ui.clockHour12 = prefs.clockHour12
        ui.clockSeconds = prefs.clockSeconds
        ui.worldZone = prefs.worldZone
        emit()
      })
    }
    refreshState().then(() => {
      startRealtime()
    }).catch((error) => {
      applyFailure(error)
      startRealtime()
    })
  }

  // -------------------------------------------------------------------------
  // 图标
  // -------------------------------------------------------------------------

  function svg(size, children) {
    return React.createElement('svg', {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.7,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': true,
      focusable: false,
    }, children)
  }

  function IconBell({ size = 16, filled = false }) {
    return svg(size,
      React.createElement('path', {
        d: 'M6.2 9.4a5.8 5.8 0 0 1 11.6 0c0 4.2 1.4 5.6 2.2 6.3H4c.8-.7 2.2-2.1 2.2-6.3Z',
        fill: filled ? 'currentColor' : 'none',
        fillOpacity: filled ? 0.16 : 0,
      }),
      React.createElement('path', { d: 'M9.6 19a2.5 2.5 0 0 0 4.8 0' }),
      React.createElement('path', { d: 'M12 1.6v1.7' }))
  }

  function IconPlus({ size = 16 }) {
    return svg(size, React.createElement('path', { d: 'M12 5v14M5 12h14' }))
  }

  function IconTrash({ size = 16 }) {
    return svg(size,
      React.createElement('path', { d: 'M4 6.5h16' }),
      React.createElement('path', { d: 'M9.5 6.5V4.8c0-.7.6-1.3 1.3-1.3h2.4c.7 0 1.3.6 1.3 1.3v1.7' }),
      React.createElement('path', { d: 'M6.3 6.5 7.2 19c.1 1 .9 1.7 1.9 1.7h5.8c1 0 1.8-.7 1.9-1.7l.9-12.5' }),
      React.createElement('path', { d: 'M10 10.5v6M14 10.5v6' }))
  }

  function IconPlay({ size = 16 }) {
    return svg(size, React.createElement('path', { d: 'M8 5.2v13.6L19 12 8 5.2Z', fill: 'currentColor', fillOpacity: 0.18 }))
  }

  function IconPause({ size = 16 }) {
    return svg(size,
      React.createElement('path', { d: 'M9 5v14M15 5v14', strokeWidth: 2.4 }))
  }

  function IconStop({ size = 16 }) {
    return svg(size, React.createElement('rect', { x: 6.5, y: 6.5, width: 11, height: 11, rx: 2, fill: 'currentColor', fillOpacity: 0.2 }))
  }

  function IconSettings({ size = 16 }) {
    return svg(size,
      React.createElement('circle', { cx: 12, cy: 12, r: 3.1 }),
      React.createElement('path', { d: 'M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z' }))
  }

  function IconClose({ size = 16 }) {
    return svg(size, React.createElement('path', { d: 'M6 6l12 12M18 6 6 18' }))
  }

  function IconUpload({ size = 16 }) {
    return svg(size,
      React.createElement('path', { d: 'M12 16V4' }),
      React.createElement('path', { d: 'M7.5 8.5 12 4l4.5 4.5' }),
      React.createElement('path', { d: 'M4.5 15.5v3c0 .8.7 1.5 1.5 1.5h12c.8 0 1.5-.7 1.5-1.5v-3' }))
  }

  function IconSnooze({ size = 16 }) {
    return svg(size,
      React.createElement('circle', { cx: 12, cy: 13, r: 7.5 }),
      React.createElement('path', { d: 'M9.4 10.7h5.2l-5.2 4.6h5.2' }),
      React.createElement('path', { d: 'M4 4.4 6.6 2M20 4.4 17.4 2' }))
  }

  function IconClock({ size = 16 }) {
    return svg(size,
      React.createElement('circle', { cx: 12, cy: 12, r: 8.5 }),
      React.createElement('path', { d: 'M12 7.2V12l3.2 2' }))
  }

  function IconTimer({ size = 16 }) {
    return svg(size,
      React.createElement('circle', { cx: 12, cy: 13.5, r: 7.5 }),
      React.createElement('path', { d: 'M12 9.8v3.8l2.6 1.6' }),
      React.createElement('path', { d: 'M9.2 2.4h5.6' }),
      React.createElement('path', { d: 'M12 2.4v3.2' }))
  }

  function IconEdit({ size = 16 }) {
    return svg(size,
      React.createElement('path', { d: 'M4.5 19.5h4L20 8a2.1 2.1 0 0 0-3-3L5.5 16.5v3Z' }),
      React.createElement('path', { d: 'M14.5 6.5 17.5 9.5' }))
  }

  function IconVolume({ size = 16 }) {
    return svg(size,
      React.createElement('path', { d: 'M4 9.5h3.2L12 5.5v13L7.2 14.5H4z' }),
      React.createElement('path', { d: 'M15.5 8.8a4.6 4.6 0 0 1 0 6.4' }),
      React.createElement('path', { d: 'M18 6.3a8 8 0 0 1 0 11.4' }))
  }

  function IconMusic({ size = 16 }) {
    return svg(size,
      React.createElement('path', { d: 'M9.5 17.5V6.2l9-1.9v11.2' }),
      React.createElement('circle', { cx: 6.6, cy: 17.7, r: 2.9 }),
      React.createElement('circle', { cx: 15.6, cy: 15.7, r: 2.9 }))
  }

  function IconSliders({ size = 16 }) {
    return svg(size,
      React.createElement('path', { d: 'M4 7h16M4 12h16M4 17h16' }),
      React.createElement('circle', { cx: 9.5, cy: 7, r: 2, fill: 'var(--dsw-alias-bg-layer-1)' }),
      React.createElement('circle', { cx: 14.5, cy: 12, r: 2, fill: 'var(--dsw-alias-bg-layer-1)' }),
      React.createElement('circle', { cx: 7.5, cy: 17, r: 2, fill: 'var(--dsw-alias-bg-layer-1)' }))
  }

  function IconImage({ size = 16 }) {
    return svg(size,
      React.createElement('rect', { x: 3.5, y: 4.5, width: 17, height: 15, rx: 2.5 }),
      React.createElement('circle', { cx: 8.6, cy: 9.4, r: 1.6 }),
      React.createElement('path', { d: 'm5.5 17 4.2-4.4 3.1 3.1 2.4-2.6 3.3 3.9' }))
  }

  function IconCheck({ size = 16 }) {
    return svg(size, React.createElement('path', { d: 'M4.5 12.5 9.5 17.5 19.5 6.5' }))
  }

  function IconRestore({ size = 16 }) {
    return svg(size,
      React.createElement('path', { d: 'M4 10a8 8 0 1 1 2.4 5.7' }),
      React.createElement('path', { d: 'M4 4.5V10h5.5' }))
  }

  function IconGlobe({ size = 16 }) {
    return svg(size,
      React.createElement('circle', { cx: 12, cy: 12, r: 9 }),
      React.createElement('path', { d: 'M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18' }))
  }

  function IconStopwatch({ size = 16 }) {
    return svg(size,
      React.createElement('circle', { cx: 12, cy: 13, r: 8 }),
      React.createElement('path', { d: 'M12 5V2M9 2h6M12 13l3-3' }))
  }

  function IconFocus({ size = 16 }) {
    return svg(size,
      React.createElement('path', { d: 'M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M3 16v3a2 2 0 0 0 2 2h3' }),
      React.createElement('path', { d: 'M8 8h8v8H8z' }))
  }

  function IconPalette({ size = 16 }) {
    return svg(size,
      React.createElement('path', { d: 'M12 3a9 9 0 1 0 0 18h1.2a1.8 1.8 0 0 0 1.3-3.1 1.8 1.8 0 0 1 1.3-3.1H18a3 3 0 0 0 3-3c0-4.9-4-8.8-9-8.8Z' }),
      React.createElement('circle', { cx: 7.5, cy: 10, r: 1 }),
      React.createElement('circle', { cx: 10, cy: 6.8, r: 1 }),
      React.createElement('circle', { cx: 15, cy: 7.5, r: 1 }),
      React.createElement('circle', { cx: 17, cy: 11, r: 1 }))
  }

  function IconGrid({ size = 16 }) {
    return svg(size,
      React.createElement('rect', { x: 3, y: 3, width: 7, height: 7, rx: 2 }),
      React.createElement('rect', { x: 14, y: 3, width: 7, height: 7, rx: 2 }),
      React.createElement('rect', { x: 3, y: 14, width: 7, height: 7, rx: 2 }),
      React.createElement('rect', { x: 14, y: 14, width: 7, height: 7, rx: 2 }))
  }

  function IconVolumeX({ size = 16 }) {
    return svg(size,
      React.createElement('path', { d: 'M11 5 6.5 9H3v6h3.5L11 19V5Z' }),
      React.createElement('path', { d: 'm16 9 5 6m0-6-5 6' }))
  }

  // -------------------------------------------------------------------------
  // 小组件
  // -------------------------------------------------------------------------

  function SidebarIcon({ size = 16 }) {
    return svg(size,
      React.createElement('circle', { cx: 12, cy: 13, r: 7.2, fill: 'currentColor', fillOpacity: 0.12 }),
      React.createElement('path', { d: 'M12 9.4v4l2.6 1.7' }),
      React.createElement('path', { d: 'M4.3 5.2 2.6 3.5M19.7 5.2l1.7-1.7' }),
      React.createElement('path', { d: 'M9.6 21a2.6 2.6 0 0 0 4.8 0' }))
  }

  function Toggle({ checked, onChange, label }) {
    return React.createElement('button', {
      type: 'button',
      role: 'switch',
      'aria-checked': checked ? 'true' : 'false',
      'aria-label': label,
      title: label,
      className: 'ac-toggle',
      'data-on': checked ? 'true' : 'false',
      onClick: (event) => {
        event.stopPropagation()
        onChange(!checked)
      },
      onKeyDown: (event) => event.stopPropagation(),
    }, React.createElement('span', { className: 'ac-toggleKnob' }))
  }

  function SoundButton({ sound, size = 13 }) {
    const key = soundKey(sound)
    const playing = ui.previewing === key
    return React.createElement('button', {
      type: 'button',
      className: 'ac-iconBtn',
      title: playing ? '停止试听' : '试听',
      'aria-label': (playing ? '停止试听 ' : '试听 ') + (sound?.name || '铃声'),
      onClick: (event) => {
        event.stopPropagation()
        previewSound(sound)
      },
      onKeyDown: (event) => event.stopPropagation(),
    }, playing ? React.createElement(IconStop, { size }) : React.createElement(IconPlay, { size }))
  }

  function SoundLabel({ sound, sounds }) {
    if (!sound) return '默认铃声'
    if (sound.kind === 'builtin') {
      const preset = (sounds || []).find((s) => s.id === sound.id)
      return sound.name || preset?.name || sound.id
    }
    return sound.name || '自定义铃声'
  }

  function soundOptions(sounds, builtins) {
    const options = []
    for (const preset of builtins || []) {
      options.push({ value: 'builtin:' + preset.id, label: preset.name, group: '内置铃声' })
    }
    for (const sound of sounds || []) {
      options.push({ value: 'file:' + sound.id, label: sound.name, group: '我的铃声' })
    }
    return options
  }

  // -------------------------------------------------------------------------
  // 闹钟编辑器
  // -------------------------------------------------------------------------

  function makeDraft(alarm) {
    const settings = ui.data?.settings || { volume: 0.8, snoozeMinutes: 5 }
    if (alarm) {
      const zone = alarm.zone || 'local'
      const effectiveZone = zone === LOCAL_ZONE ? 'local' : zone
      const known = effectiveZone === 'local' || CITY_BY_ZONE.has(effectiveZone)
      return {
        id: alarm.id,
        time: alarm.time,
        zone: known ? effectiveZone : ZONE_CUSTOM,
        customZone: known ? '' : effectiveZone,
        label: alarm.label || '',
        repeat: alarm.repeat,
        days: Array.isArray(alarm.days) && alarm.days.length > 0 ? alarm.days.slice() : [1, 2, 3, 4, 5],
        date: alarm.date || todayYmdInZone(effectiveZone),
        soundKind: alarm.sound?.kind || 'builtin',
        soundId: alarm.sound?.id || 'chime',
        followGlobal: alarm.volume === null || alarm.volume === undefined,
        volume: alarm.volume === null || alarm.volume === undefined ? settings.volume : alarm.volume,
        snoozeMinutes: alarm.snoozeMinutes || settings.snoozeMinutes,
        ...remindDraftOf(alarm.remindBeforeMinutes),
      }
    }
    return {
      id: null,
      time: nextTimeInZone('local'),
      zone: 'local',
      customZone: '',
      label: '',
      repeat: 'daily',
      days: [1, 2, 3, 4, 5],
      date: todayYmdInZone('local'),
      soundKind: 'builtin',
      soundId: 'chime',
      followGlobal: true,
      volume: settings.volume,
      snoozeMinutes: settings.snoozeMinutes,
      ...remindDraftOf(0),
    }
  }

  function Editor({ alarm }) {
    useStore()
    const now = useNow()
    const data = ui.data
    const settings = data?.settings || { volume: 0.8, snoozeMinutes: 5 }
    const [draft, setDraft] = React.useState(() => makeDraft(alarm))
    const [saving, setSaving] = React.useState(false)
    const [error, setError] = React.useState('')
    const [confirmDelete, setConfirmDelete] = React.useState(false)

    const patch = (next) => setDraft((current) => Object.assign({}, current, next))
    const draftFile = (data?.sounds || []).find((sound) => sound.id === draft.soundId)
    const draftSound = draft.soundKind === 'file'
      ? { kind: 'file', id: draft.soundId, name: draftFile?.name, url: draftFile?.url }
      : { kind: 'builtin', id: draft.soundId }
    const editing = draft.id !== null
    const zoneEnabled = hostSupportsZones()
    const actualZone = zoneEnabled ? (draft.zone === ZONE_CUSTOM ? String(draft.customZone || '').trim() : draft.zone) : 'local'
    const validZone = actualZone === 'local' || isValidZone(actualZone)
    const zoneInfo = validZone ? cityInfo(actualZone) : null
    const zonePartsNow = validZone ? zoneParts(actualZone, now) : null
    const zoneClock = zonePartsNow === null ? null : formatClock(zonePartsNow, ui.clockHour12, false)
    const zoneGroups = zoneSelectGroups()
    const remindMinutes = draftRemindMinutes(draft)

    function onRepeat(next) {
      patch({ repeat: next })
    }

    function onZoneChange(event) {
      const next = event.target.value
      if (next === ZONE_CUSTOM) {
        patch({ zone: next, customZone: draft.customZone || '' })
        return
      }
      patch({
        zone: next,
        customZone: '',
        time: editing ? draft.time : nextTimeInZone(next),
        date: editing ? draft.date : todayYmdInZone(next),
      })
    }

    function onDay(day) {
      const days = draft.days.includes(day)
        ? draft.days.filter((d) => d !== day)
        : draft.days.concat([day]).sort((a, b) => a - b)
      patch({ days })
    }

    async function save() {
      if (draft.time === '') {
        setError('先选一个时间')
        return
      }
      if (draft.repeat === 'custom' && draft.days.length === 0) {
        setError('「自选」至少选一天')
        return
      }
      if (!validZone) {
        setError('请选择有效的地区时区，或填入 IANA 名称，例如 America/New_York')
        return
      }
      setSaving(true)
      setError('')
      try {
        const body = {
          id: draft.id || undefined,
          time: draft.time,
          zone: actualZone,
          label: draft.label.trim(),
          repeat: draft.repeat,
          days: draft.repeat === 'custom' ? draft.days : undefined,
          date: draft.repeat === 'once' ? draft.date : undefined,
          sound: { kind: draft.soundKind, id: draft.soundId },
          volume: draft.followGlobal ? null : clamp(Number(draft.volume), 0, 1),
          snoozeMinutes: draft.snoozeMinutes,
          remindBeforeMinutes: hostSupportsReminders() ? remindMinutes : undefined,
        }
        if (body.id === undefined) delete body.id
        await rpc('/alarms', body)
        ui.editor = null
        emit()
        toast(editing ? '闹钟已更新' : '闹钟已创建')
      } catch (err) {
        setError(err?.message || String(err))
      } finally {
        setSaving(false)
      }
    }

    async function remove() {
      if (!confirmDelete) {
        setConfirmDelete(true)
        setTimeout(() => setConfirmDelete(false), 4000)
        return
      }
      setSaving(true)
      setError('')
      try {
        await rpc('/alarms/delete', { id: draft.id })
        ui.editor = null
        emit()
        toast('已删除这个闹钟')
      } catch (err) {
        setError(err?.message || String(err))
      } finally {
        setSaving(false)
      }
    }

    React.useEffect(() => {
      const onKey = (event) => {
        if (event.key === 'Escape') {
          if (ui.ringing !== null) return
          event.preventDefault()
          ui.editor = null
          emit()
        }
      }
      document.addEventListener('keydown', onKey)
      return () => document.removeEventListener('keydown', onKey)
    }, [])

    const soundList = soundOptions(data?.sounds, data?.builtins)
    const groups = []
    for (const option of soundList) {
      let group = groups.find((g) => g.name === option.group)
      if (group === undefined) {
        group = { name: option.group, options: [] }
        groups.push(group)
      }
      group.options.push(option)
    }

    return React.createElement('div', {
      className: 'ac-scrim',
      onMouseDown: (event) => {
        if (event.target === event.currentTarget) {
          ui.editor = null
          emit()
        }
      },
    }, React.createElement('div', {
      className: 'ac-dialog',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': editing ? '编辑闹钟' : '新建闹钟',
    },
      React.createElement('div', { className: 'ac-dialogHead' },
        React.createElement('div', null,
          React.createElement('div', { className: 'ac-dialogTitle' }, editing ? '编辑闹钟' : '新建闹钟'),
          React.createElement('div', { className: 'ac-dialogSub' }, editing ? '时间、重复、铃声都可以改；改动立即生效。' : '设一个到点会全屏响铃的闹钟。')),
        React.createElement('button', {
          type: 'button',
          className: 'ac-iconBtn ac-dialogClose',
          title: '关闭',
          'aria-label': '关闭',
          onClick: () => { ui.editor = null; emit() },
        }, React.createElement(IconClose, { size: 16 }))),

      React.createElement('div', { className: 'ac-field' },
        React.createElement('label', { className: 'ac-fieldLabel' }, '地区'),
        React.createElement('select', {
          className: 'ac-select',
          value: draft.zone,
          onChange: onZoneChange,
          disabled: !zoneEnabled,
          'aria-label': '闹钟地区',
        },
          zoneGroups.map((group) => React.createElement('optgroup', { key: group.name, label: group.name },
            group.options.map((option) => React.createElement('option', { key: option.value, value: option.value }, option.label))))),
        draft.zone === ZONE_CUSTOM && zoneEnabled ? React.createElement('input', {
          className: 'ac-input',
          style: { marginTop: 2 },
          placeholder: 'Asia/Kathmandu',
          value: draft.customZone,
          onChange: (event) => patch({ customZone: event.target.value }),
          'aria-label': '自定义时区',
        }) : null,
        !zoneEnabled
          ? React.createElement('div', { className: 'ac-hint' }, '当前 DSH 里的 Host 还是旧版；重启 DSH 后可用跨时区，这次按本地时间保存。')
          : validZone
            ? React.createElement('div', { className: 'ac-hint' },
              '当前 ' + zoneInfo.title + ' ' + zoneClock.main + (zoneClock.suffix !== '' ? ' ' + zoneClock.suffix : '')
              + ' · ' + offsetOf(actualZone, now) + '；到点仍由本机响铃。')
            : React.createElement('div', { className: 'ac-errorText' }, '请输入有效的 IANA 时区，例如 America/New_York')),

      React.createElement('div', { className: 'ac-field' },
        React.createElement('label', { className: 'ac-fieldLabel' }, '时间'),
        React.createElement('input', {
          className: 'ac-timeInput',
          type: 'time',
          value: draft.time,
          autoFocus: true,
          onChange: (event) => patch({ time: event.target.value }),
          'aria-label': '响铃时间',
        }),
        React.createElement('div', { className: 'ac-chips' },
          React.createElement('button', { type: 'button', className: 'ac-chip', onClick: () => patch({ time: nextTimeInZone(validZone ? actualZone : 'local') }) }, '+1 分钟（试用）'),
          [7, 8, 9, 12, 18, 22].map((hour) => React.createElement('button', {
            key: 'h' + hour,
            type: 'button',
            className: 'ac-chip',
            onClick: () => patch({ time: pad2(hour) + ':00' }),
          }, pad2(hour) + ':00')))),

      React.createElement('div', { className: 'ac-field' },
        React.createElement('label', { className: 'ac-fieldLabel' }, '标签'),
        React.createElement('input', {
          className: 'ac-input',
          type: 'text',
          maxLength: 80,
          placeholder: '起床 / 吃药 / 开会',
          value: draft.label,
          onChange: (event) => patch({ label: event.target.value }),
        })),

      React.createElement('div', { className: 'ac-field' },
        React.createElement('span', { className: 'ac-fieldLabel' }, '重复'),
        React.createElement('div', { className: 'ac-chips' },
          REPEATS.map(([value, label]) => React.createElement('button', {
            key: value,
            type: 'button',
            className: 'ac-chip',
            'data-active': draft.repeat === value ? 'true' : 'false',
            onClick: () => onRepeat(value),
          }, label))),
        draft.repeat === 'custom' ? React.createElement('div', { className: 'ac-chips', style: { marginTop: 2 } },
          WEEK_FULL.map((label, day) => React.createElement('button', {
            key: 'd' + day,
            type: 'button',
            className: 'ac-chip',
            'data-active': draft.days.includes(day) ? 'true' : 'false',
            onClick: () => onDay(day),
          }, label))) : null,
        draft.repeat === 'once' ? React.createElement('input', {
          className: 'ac-input',
          type: 'date',
          value: draft.date,
          onChange: (event) => patch({ date: event.target.value }),
          style: { marginTop: 2 },
          'aria-label': '日期',
        }) : null),

      React.createElement('div', { className: 'ac-field' },
        React.createElement('span', { className: 'ac-fieldLabel' }, '铃声'),
        React.createElement('div', { className: 'ac-soundPick' },
          React.createElement('select', {
            className: 'ac-select',
            value: draft.soundKind + ':' + draft.soundId,
            onChange: (event) => {
              const parts = event.target.value.split(':')
              patch({ soundKind: parts[0], soundId: parts.slice(1).join(':') })
            },
            'aria-label': '闹钟铃声',
          },
            groups.map((group) => React.createElement('optgroup', { key: group.name, label: group.name },
              group.options.map((option) => React.createElement('option', { key: option.value, value: option.value }, option.label))))),
          React.createElement('button', {
            type: 'button',
            className: 'ac-ghost',
            onClick: () => previewSound(draftSound),
            title: '试听这个铃声',
          },
            ui.previewing === soundKey(draftSound)
              ? React.createElement(IconStop, { size: 13 })
              : React.createElement(IconPlay, { size: 13 }),
            ui.previewing === soundKey(draftSound) ? '停止' : '试听')),
        React.createElement('div', { className: 'ac-hint' }, '想要自己的音乐？先到右上角「铃声库」上传本地音频文件（mp3 / wav / m4a / ogg…），再回来选。')),

      React.createElement('div', { className: 'ac-field' },
        React.createElement('span', { className: 'ac-fieldLabel' }, '音量'),
        React.createElement('label', { className: 'ac-check' },
          React.createElement('input', {
            type: 'checkbox',
            checked: draft.followGlobal,
            onChange: (event) => patch({ followGlobal: event.target.checked }),
          }),
          '跟随全局音量（' + Math.round((settings.volume || 0) * 100) + '%）'),
        draft.followGlobal ? null : React.createElement('input', {
          className: 'ac-range',
          type: 'range',
          min: 0,
          max: 100,
          step: 1,
          value: Math.round((Number(draft.volume) || 0) * 100),
          onChange: (event) => patch({ volume: Number(event.target.value) / 100 }),
          'aria-label': '这个闹钟的音量',
        })),

      React.createElement('div', { className: 'ac-field' },
        React.createElement('label', { className: 'ac-fieldLabel' }, '贪睡时长'),
        React.createElement('select', {
          className: 'ac-select',
          value: draft.snoozeMinutes,
          onChange: (event) => patch({ snoozeMinutes: Number(event.target.value) }),
        }, SNOOZE_CHOICES.map((m) => React.createElement('option', { key: 's' + m, value: m }, m + ' 分钟')))),

      hostSupportsReminders() ? React.createElement('div', { className: 'ac-field' },
        React.createElement('span', { className: 'ac-fieldLabel' }, '提前提醒'),
        React.createElement('select', {
          className: 'ac-select',
          value: draft.remindPreset,
          onChange: (event) => {
            const value = event.target.value
            patch(value === 'custom'
              ? { remindPreset: 'custom', remindCustom: draft.remindCustom || '5' }
              : { remindPreset: value, remindCustom: '' })
          },
          'aria-label': '提前提醒',
        },
          TIMER_REMIND_CHOICES.map((minutes) => React.createElement('option', { key: 'r' + minutes, value: String(minutes) }, minutes === 0 ? '关闭' : minutes + ' 分钟')),
          React.createElement('option', { value: 'custom' }, '自定义…')),
        draft.remindPreset === 'custom' ? React.createElement('input', {
          className: 'ac-input',
          type: 'number',
          min: 1,
          max: 1440,
          placeholder: '提前多少分钟',
          value: draft.remindCustom,
          onChange: (event) => patch({ remindCustom: event.target.value }),
          'aria-label': '自定义提前分钟数',
        }) : null,
        React.createElement('div', { className: 'ac-hint' }, '到点前先弹一条提醒（浮层 + 系统通知 + 短提示音），不占用响铃层。')) : null,

      error === '' ? null : React.createElement('div', { className: 'ac-errorText' }, error),

      React.createElement('div', { className: 'ac-dialogFoot' },
        editing ? React.createElement('button', {
          type: 'button',
          className: 'ac-ghost ac-danger',
          disabled: saving,
          onClick: remove,
        }, confirmDelete ? '再点一次确认删除' : '删除') : null,
        React.createElement('span', { className: 'ac-spacer' }),
        React.createElement('button', {
          type: 'button',
          className: 'ac-ghost',
          disabled: saving,
          onClick: () => { ui.editor = null; emit() },
        }, '取消'),
        React.createElement('button', {
          type: 'button',
          className: 'ac-primary',
          disabled: saving,
          onClick: save,
        }, saving ? React.createElement('span', { className: 'ac-spin' }) : React.createElement(IconCheck, { size: 14 }), editing ? '保存' : '创建闹钟'))))
  }

  // -------------------------------------------------------------------------
  // 铃声库
  // -------------------------------------------------------------------------

  function SoundsDialog() {
    const v = useStore()
    const data = ui.data
    const fileRef = React.useRef(null)
    const [renaming, setRenaming] = React.useState(null)
    const [renameValue, setRenameValue] = React.useState('')

    React.useEffect(() => {
      const onKey = (event) => {
        if (event.key === 'Escape') {
          if (ui.ringing !== null) return
          event.preventDefault()
          if (renaming !== null) {
            setRenaming(null)
            return
          }
          ui.soundsOpen = false
          emit()
        }
      }
      document.addEventListener('keydown', onKey)
      return () => document.removeEventListener('keydown', onKey)
    }, [renaming])

    async function onFile(event) {
      const file = event.target.files && event.target.files[0]
      event.target.value = ''
      if (!file) return
      ui.uploading = true
      emit()
      try {
        await uploadSound(file)
        toast('已添加铃声「' + file.name + '」')
      } catch (err) {
        toast(err?.message || String(err), 'error')
      } finally {
        ui.uploading = false
        emit()
      }
    }

    function beginRename(sound) {
      setRenaming({ id: sound.id, original: sound.name })
      setRenameValue(sound.name)
    }

    async function commitRename() {
      if (renaming === null) return
      const name = renameValue.trim()
      if (name === '') {
        toast('名字不能为空', 'error')
        return
      }
      if (name === renaming.original) {
        setRenaming(null)
        return
      }
      try {
        await rpc('/sounds/rename', { id: renaming.id, name })
        toast('已重命名')
        setRenaming(null)
      } catch (err) {
        toast(err?.message || String(err), 'error')
      }
    }

    async function remove(sound) {
      if (!window.confirm('删除铃声「' + sound.name + '」？用到它的闹钟会改回晨光铃。')) return
      try {
        await rpc('/sounds/delete', { id: sound.id })
        toast('已删除铃声')
      } catch (err) {
        toast(err?.message || String(err), 'error')
      }
    }

    const sounds = data?.sounds || []
    const builtins = data?.builtins || []

    return React.createElement('div', {
      className: 'ac-scrim',
      onMouseDown: (event) => {
        if (event.target === event.currentTarget) {
          ui.soundsOpen = false
          emit()
        }
      },
    }, React.createElement('div', {
      className: 'ac-dialog',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': '铃声库',
    },
      React.createElement('div', { className: 'ac-dialogHead' },
        React.createElement('div', null,
          React.createElement('div', { className: 'ac-dialogTitle' }, '铃声库'),
          React.createElement('div', { className: 'ac-dialogSub' }, '上传本地音频当闹铃；文件只存在这台电脑上。')),
        React.createElement('button', {
          type: 'button',
          className: 'ac-iconBtn ac-dialogClose',
          title: '关闭',
          'aria-label': '关闭',
          onClick: () => { ui.soundsOpen = false; emit() },
        }, React.createElement(IconClose, { size: 16 }))),

      React.createElement('div', { className: 'ac-drop' },
        React.createElement(IconUpload, { size: 20 }),
        React.createElement('div', null, ui.uploading ? '上传中…' : '从电脑里选一个音频文件'),
        React.createElement('div', { className: 'ac-hint' }, '支持 mp3 / wav / m4a / aac / ogg / flac / opus / webm，最大 24MB'),
        React.createElement('button', {
          type: 'button',
          className: 'ac-ghost',
          disabled: ui.uploading,
          onClick: () => fileRef.current?.click(),
        }, ui.uploading ? React.createElement('span', { className: 'ac-spin' }) : React.createElement(IconUpload, { size: 13 }), '选择文件'),
        React.createElement('input', {
          ref: fileRef,
          type: 'file',
          accept: 'audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,.opus,.webm',
          style: { display: 'none' },
          onChange: onFile,
        })),

      React.createElement('div', { style: { height: 14 } }),
      React.createElement('div', { className: 'ac-fieldLabel', style: { marginBottom: 8 } }, '我的铃声'),
      sounds.length === 0
        ? React.createElement('div', { className: 'ac-hint' }, '还没有上传过铃声。上传后就能在新建/编辑闹钟时选它。')
        : React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } },
          sounds.map((sound) => React.createElement('div', {
            key: sound.id,
            className: 'ac-soundRow',
            'data-playing': ui.previewing === 'file:' + sound.id ? 'true' : 'false',
          },
            React.createElement('div', { className: 'ac-soundIcon' }, React.createElement(IconBell, { size: 16, filled: true })),
            React.createElement('div', { className: 'ac-soundMain' },
              renaming !== null && renaming.id === sound.id
                ? React.createElement('div', { className: 'ac-soundPick' },
                  React.createElement('input', {
                    className: 'ac-input',
                    value: renameValue,
                    autoFocus: true,
                    onChange: (event) => setRenameValue(event.target.value),
                    onKeyDown: (event) => {
                      if (event.key === 'Enter') { event.preventDefault(); commitRename() }
                      if (event.key === 'Escape') { event.preventDefault(); setRenaming(null) }
                    },
                    'aria-label': '新的铃声名称',
                  }),
                  React.createElement('button', { type: 'button', className: 'ac-ghost', onClick: commitRename }, '保存'),
                  React.createElement('button', { type: 'button', className: 'ac-ghost', onClick: () => setRenaming(null) }, '取消'))
                : React.createElement(React.Fragment, null,
                  React.createElement('div', { className: 'ac-soundName' }, sound.name),
                  React.createElement('div', { className: 'ac-soundMeta' }, [sound.ext.toUpperCase(), bytesText(sound.bytes)].filter(Boolean).join(' · ')))),
            React.createElement('div', { className: 'ac-soundActions' },
              React.createElement(SoundButton, { sound: { kind: 'file', id: sound.id, name: sound.name, url: sound.url }, size: 14 }),
              renaming !== null && renaming.id === sound.id ? null : React.createElement('button', {
                type: 'button',
                className: 'ac-iconBtn',
                title: '重命名',
                'aria-label': '重命名 ' + sound.name,
                onClick: () => beginRename(sound),
              }, React.createElement(IconEdit, { size: 14 })),
              React.createElement('button', {
                type: 'button',
                className: 'ac-iconBtn',
                title: '删除',
                'aria-label': '删除 ' + sound.name,
                onClick: () => remove(sound),
              }, React.createElement(IconTrash, { size: 14 })))))),

      React.createElement('div', { className: 'ac-divider' }),
      React.createElement('div', { className: 'ac-fieldLabel', style: { marginBottom: 8 } }, '内置铃声'),
      React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } },
        builtins.map((preset) => React.createElement('div', {
          key: preset.id,
          className: 'ac-soundRow',
          'data-playing': ui.previewing === 'builtin:' + preset.id ? 'true' : 'false',
        },
          React.createElement('div', { className: 'ac-soundIcon' }, React.createElement(IconBell, { size: 16 })),
          React.createElement('div', { className: 'ac-soundMain' },
            React.createElement('div', { className: 'ac-soundName' }, preset.name),
            React.createElement('div', { className: 'ac-soundMeta' }, '内置 · 离线合成')),
          React.createElement(SoundButton, { sound: { kind: 'builtin', id: preset.id, name: preset.name }, size: 14 })))),

      React.createElement('div', { className: 'ac-dialogFoot' },
        React.createElement('span', { className: 'ac-spacer' }),
        React.createElement('button', {
          type: 'button',
          className: 'ac-primary',
          onClick: () => { ui.soundsOpen = false; emit() },
        }, '完成'))))
  }

  // -------------------------------------------------------------------------
  // 设置
  // -------------------------------------------------------------------------

  function SettingsDialog() {
    const v = useStore()
    const data = ui.data
    const settings = data?.settings || { volume: 0.8, snoozeMinutes: 5, maxRingSeconds: 300 }
    const [draft, setDraft] = React.useState({
      volume: settings.volume,
      snoozeMinutes: settings.snoozeMinutes,
      maxRingSeconds: settings.maxRingSeconds,
    })
    const [saving, setSaving] = React.useState(false)
    const [permission, setPermission] = React.useState(
      typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
    )

    React.useEffect(() => {
      const onKey = (event) => {
        if (event.key === 'Escape') {
          if (ui.ringing !== null) return
          event.preventDefault()
          ui.settingsOpen = false
          emit()
        }
      }
      document.addEventListener('keydown', onKey)
      return () => document.removeEventListener('keydown', onKey)
    }, [])

    async function save() {
      setSaving(true)
      try {
        await rpc('/settings', draft)
        toast('设置已保存')
        ui.settingsOpen = false
        emit()
      } catch (err) {
        toast(err?.message || String(err), 'error')
      } finally {
        setSaving(false)
      }
    }

    async function askPermission() {
      if (typeof Notification === 'undefined') {
        toast('这个环境不支持系统通知', 'error')
        return
      }
      try {
        const result = await Notification.requestPermission()
        setPermission(result)
        toast(result === 'granted' ? '已允许系统通知' : '没有获得通知权限', result === 'granted' ? 'ok' : 'error')
      } catch (err) {
        toast(err?.message || String(err), 'error')
      }
    }

    async function testRing() {
      try {
        await rpc('/test-ring', { sound: { kind: 'builtin', id: 'chime' }, label: '测试响铃', volume: draft.volume })
      } catch (err) {
        toast(err?.message || String(err), 'error')
      }
    }

    return React.createElement('div', {
      className: 'ac-scrim',
      onMouseDown: (event) => {
        if (event.target === event.currentTarget) {
          ui.settingsOpen = false
          emit()
        }
      },
    }, React.createElement('div', {
      className: 'ac-dialog',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': '闹钟设置',
    },
      React.createElement('div', { className: 'ac-dialogHead' },
        React.createElement('div', null,
          React.createElement('div', { className: 'ac-dialogTitle' }, '闹钟设置'),
          React.createElement('div', { className: 'ac-dialogSub' }, '全局默认值；单个闹钟可以有自己的音量和贪睡时长。')),
        React.createElement('button', {
          type: 'button',
          className: 'ac-iconBtn ac-dialogClose',
          title: '关闭',
          'aria-label': '关闭',
          onClick: () => { ui.settingsOpen = false; emit() },
        }, React.createElement(IconClose, { size: 16 }))),

      React.createElement('div', { className: 'ac-field' },
        React.createElement('label', { className: 'ac-fieldLabel' }, '全局音量 · ' + Math.round(draft.volume * 100) + '%'),
        React.createElement('input', {
          className: 'ac-range',
          type: 'range',
          min: 0,
          max: 100,
          step: 1,
          value: Math.round(draft.volume * 100),
          onChange: (event) => setDraft(Object.assign({}, draft, { volume: Number(event.target.value) / 100 })),
        })),

      React.createElement('div', { className: 'ac-row2' },
        React.createElement('div', { className: 'ac-field' },
          React.createElement('label', { className: 'ac-fieldLabel' }, '默认贪睡'),
          React.createElement('select', {
            className: 'ac-select',
            value: draft.snoozeMinutes,
            onChange: (event) => setDraft(Object.assign({}, draft, { snoozeMinutes: Number(event.target.value) })),
          }, SNOOZE_CHOICES.map((m) => React.createElement('option', { key: 'sm' + m, value: m }, m + ' 分钟')))),
        React.createElement('div', { className: 'ac-field' },
          React.createElement('label', { className: 'ac-fieldLabel' }, '自动静音'),
          React.createElement('select', {
            className: 'ac-select',
            value: draft.maxRingSeconds,
            onChange: (event) => setDraft(Object.assign({}, draft, { maxRingSeconds: Number(event.target.value) })),
          },
            [[60, '1 分钟'], [180, '3 分钟'], [300, '5 分钟'], [600, '10 分钟'], [900, '15 分钟']].map(([value, label]) =>
              React.createElement('option', { key: 'rs' + value, value }, label))))),

      React.createElement('div', { className: 'ac-hint' }, '响铃后超过「自动静音」时长会停止播放声音，但响铃界面会一直留着，等你关闭或贪睡。'),

      React.createElement('div', { className: 'ac-divider' }),

      React.createElement('div', { className: 'ac-field' },
        React.createElement('span', { className: 'ac-fieldLabel' }, '系统通知'),
        React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
          React.createElement('span', { className: 'ac-hint' }, permission === 'granted'
            ? '已开启：响铃时会同时弹一条系统通知（声音仍由 DSH 播放）。'
            : permission === 'denied'
              ? '浏览器/系统拒绝了通知权限，可以在系统设置里改。'
              : permission === 'unsupported'
                ? '这个环境不支持系统通知。'
                : '还没授权；响铃时只会在 DSH 窗口里响。'),
          permission === 'granted' || permission === 'unsupported' ? null : React.createElement('button', {
            type: 'button',
            className: 'ac-ghost',
            onClick: askPermission,
          }, '开启通知'))),

      React.createElement('div', { className: 'ac-field' },
        React.createElement('span', { className: 'ac-fieldLabel' }, '测试'),
        React.createElement('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
          React.createElement('button', {
            type: 'button',
            className: 'ac-ghost',
            onClick: testRing,
          }, React.createElement(IconBell, { size: 13 }), '立即试响一次'))),

      React.createElement('div', { className: 'ac-divider' }),
      React.createElement('div', { className: 'ac-hint' },
        '时区：' + (data?.timezone || '本机') + ' · 数据：' + (data?.storePath || '~/.dsh/alarm-clock.json'),
        React.createElement('br'),
        '闹钟由 DSH 桌面端调度：窗口最小化也会响，退出 DSH 后就不会响。'),

      React.createElement('div', { className: 'ac-dialogFoot' },
        React.createElement('span', { className: 'ac-spacer' }),
        React.createElement('button', {
          type: 'button',
          className: 'ac-ghost',
          disabled: saving,
          onClick: () => { ui.settingsOpen = false; emit() },
        }, '取消'),
        React.createElement('button', {
          type: 'button',
          className: 'ac-primary',
          disabled: saving,
          onClick: save,
        }, saving ? React.createElement('span', { className: 'ac-spin' }) : null, '保存设置'))))
  }

  // -------------------------------------------------------------------------
  // 响铃遮罩
  // -------------------------------------------------------------------------

  function RingOverlayHost() {
    const v = useStore()
    const ring = ui.ringing
    const data = ui.data
    const settings = data?.settings || { snoozeMinutes: 5 }
    const [now, setNow] = React.useState(() => serverNow())

    React.useEffect(() => {
      if (ring === null) return undefined
      setNow(serverNow())
      const timer = setInterval(() => setNow(serverNow()), 1000)
      return () => clearInterval(timer)
    }, [ring === null ? '' : ring.id])

    React.useEffect(() => {
      if (ring === null) return undefined
      const onKey = (event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          actDismiss()
        } else if (event.key === 's' || event.key === 'S') {
          event.preventDefault()
          if (ring.isTest !== true) actSnooze(ring.alarmId !== null ? (data?.alarms || []).find((a) => a.id === ring.alarmId)?.snoozeMinutes || settings.snoozeMinutes : settings.snoozeMinutes)
        }
      }
      document.addEventListener('keydown', onKey)
      return () => document.removeEventListener('keydown', onKey)
    }, [ring === null ? '' : ring.id])

    if (ring === null) return null

    const alarm = ring.alarmId === null ? null : (data?.alarms || []).find((a) => a.id === ring.alarmId)
    const isTimer = ring.kind === 'timer'
    const snoozeMinutes = (isTimer ? null : (alarm?.snoozeMinutes || settings.snoozeMinutes)) || settings.snoozeMinutes || 5
    const quiet = ring.quiet === true

    return React.createElement('div', { className: 'ac-ringScrim' },
      React.createElement('div', {
        className: 'ac-ringCard',
        role: 'alertdialog',
        'aria-modal': 'true',
        'aria-label': (isTimer ? '倒计时结束：' : '闹钟响铃：') + ring.label,
      },
        React.createElement('div', { className: 'ac-ringBell', 'data-quiet': quiet ? 'true' : 'false' },
          quiet ? null : React.createElement('span', { className: 'ac-ringPulse' }),
          quiet ? null : React.createElement('span', { className: 'ac-ringPulse', 'data-delay': '1' }),
          quiet ? null : React.createElement('span', { className: 'ac-ringPulse', 'data-delay': '2' }),
          isTimer ? React.createElement(IconTimer, { size: 36 }) : React.createElement(IconBell, { size: 36, filled: true })),
        React.createElement('div', { className: 'ac-ringTitle' }, isTimer ? '倒计时' : (ring.isTest === true ? '测试响铃' : '闹钟')),
        React.createElement('div', { className: 'ac-ringClock' }, hms(now)),
        React.createElement('div', { className: 'ac-ringLabel' }, ring.label),
        React.createElement('div', { className: 'ac-ringMeta' },
          isTimer
            ? '倒计时结束' + (ring.round > 1 ? ' · 第 ' + ring.round + ' 轮' : '') + ' · 再来 ' + snoozeMinutes + ' 分钟'
            : ring.isTest === true
              ? '这是一次测试，不会影响你的闹钟'
              : (ring.zone !== undefined && ring.zone !== null && ring.zone !== 'local' && isValidZone(ring.zone) ? cityInfo(ring.zone).name + '时间 · ' : '')
                + (ring.round > 1 ? '第 ' + ring.round + ' 次响铃 · ' : '') + '贪睡 ' + snoozeMinutes + ' 分钟'),
        ui.audioBlocked
          ? React.createElement('div', { className: 'ac-ringNotice', 'data-kind': 'error' },
            '浏览器拦住了自动播放。',
            React.createElement('button', { type: 'button', onClick: resumeRingAudio }, '点此恢复声音'))
          : quiet
            ? React.createElement('div', { className: 'ac-ringNotice' },
              '已自动静音（超过设置时长），' + (isTimer ? '倒计时' : '闹钟') + '仍在等待你处理。')
            : null,
        React.createElement('div', { className: 'ac-ringActions' },
          ring.isTest === true ? null : React.createElement('button', {
            type: 'button',
            className: 'ac-ringBtn',
            'data-kind': 'snooze',
            onClick: () => actSnooze(snoozeMinutes),
          }, React.createElement(IconSnooze, { size: 17 }), isTimer ? '再来 ' + snoozeMinutes + ' 分钟' : '贪睡 ' + snoozeMinutes + ' 分钟'),
          React.createElement('button', {
            type: 'button',
            className: 'ac-ringBtn',
            'data-kind': 'dismiss',
            autoFocus: true,
            onClick: actDismiss,
          }, React.createElement(IconCheck, { size: 18 }), isTimer ? '关闭响铃' : '关闭闹钟')),
        React.createElement('div', { className: 'ac-ringHint' },
          React.createElement('span', { className: 'ac-kbd' }, 'Esc'),
          ' 关闭',
          ring.isTest === true ? null : React.createElement('span', null, ' · ', React.createElement('span', { className: 'ac-kbd' }, 'S'), isTimer ? ' 再倒计时' : ' 贪睡'))))
  }

  // -------------------------------------------------------------------------
  // 提前提醒浮层（全局，不阻塞）
  // -------------------------------------------------------------------------

  function ReminderHost() {
    useStore()
    const reminders = ui.reminders
    if (reminders.length === 0) return null
    return React.createElement('div', {
      className: 'ac-reminders',
      role: 'region',
      'aria-label': '提前提醒',
    },
      reminders.map((remind) => React.createElement('div', {
        key: remind.id,
        className: 'ac-reminder',
        role: 'status',
      },
        React.createElement('div', { className: 'ac-reminderIcon' },
          remind.kind === 'timer' ? React.createElement(IconTimer, { size: 17 }) : React.createElement(IconBell, { size: 17, filled: true })),
        React.createElement('div', { className: 'ac-reminderMain' },
          React.createElement('div', { className: 'ac-reminderTitle' }, '还有 ' + remind.minutes + ' 分钟：' + remind.label),
          React.createElement('div', { className: 'ac-reminderMeta' },
            hm(remind.fireAt) + ' · ' + (remind.kind === 'timer' ? '倒计时' : '闹钟') + ' · 提前 ' + remind.minutes + ' 分钟')),
        React.createElement('button', {
          type: 'button',
          className: 'ac-iconBtn ac-reminderClose',
          title: '关闭提醒',
          'aria-label': '关闭提醒 ' + remind.label,
          onClick: () => dismissReminder(remind.id),
        }, React.createElement(IconClose, { size: 14 })))))
  }

  // -------------------------------------------------------------------------
  // 主面板
  // -------------------------------------------------------------------------

  // -------------------------------------------------------------------------
  // 表盘 / 世界时钟
  // -------------------------------------------------------------------------

  function ClockFace({ now, zone = 'local', size = 168, hour12 = false, showSeconds = true, mini = false }) {
    const parts = zoneParts(zone, now)
    const point = (angle, radius) => {
      const rad = (angle * Math.PI) / 180
      return { x: 100 + Math.sin(rad) * radius, y: 100 - Math.cos(rad) * radius }
    }
    const hourAngle = ((parts.h % 12) + parts.min / 60 + parts.s / 3600) * 30
    const minuteAngle = (parts.min + parts.s / 60) * 6
    const secondAngle = parts.s * 6
    const dialId = 'acdial-' + String(zone).replace(/[^a-zA-Z0-9_-]/g, '_') + '-' + (mini ? 'm' : 'l')
    const faceId = dialId + '-face'
    const shineId = dialId + '-shine'

    const ticks = []
    for (let i = 0; i < 60; i += mini ? 5 : 1) {
      const angle = i * 6
      const major = i % 5 === 0
      const inner = point(angle, major ? 82 : 87)
      const outer = point(angle, 94)
      ticks.push(React.createElement('line', {
        key: 't' + i,
        className: 'ac-dialTick',
        'data-major': major ? 'true' : 'false',
        x1: inner.x,
        y1: inner.y,
        x2: outer.x,
        y2: outer.y,
      }))
    }

    const numerals = mini ? [] : [
      { value: 12, x: 100, y: 27 },
      { value: 3, x: 173, y: 100 },
      { value: 6, x: 100, y: 173 },
      { value: 9, x: 27, y: 100 },
    ].map((item) => React.createElement('text', {
      key: 'n' + item.value,
      className: 'ac-dialNumeral',
      x: item.x,
      y: item.y,
    }, item.value))

    const hour = point(hourAngle, 48)
    const minute = point(minuteAngle, 68)
    const second = point(secondAngle, 80)
    const secondTail = point(secondAngle + 180, 18)

    const dialDefs = React.createElement('defs', null,
      React.createElement('radialGradient', {
        id: faceId,
        cx: '50%',
        cy: '36%',
        r: '72%',
      },
        React.createElement('stop', { offset: '0%', stopColor: '#2c3a52', stopOpacity: '1' }),
        React.createElement('stop', { offset: '58%', stopColor: '#141e2d', stopOpacity: '1' }),
        React.createElement('stop', { offset: '100%', stopColor: '#070b11', stopOpacity: '1' })),
      React.createElement('linearGradient', {
        id: shineId,
        x1: '0%',
        y1: '0%',
        x2: '0%',
        y2: '100%',
      },
        React.createElement('stop', { offset: '0%', stopColor: '#ffffff', stopOpacity: '.15' }),
        React.createElement('stop', { offset: '55%', stopColor: '#ffffff', stopOpacity: '.025' }),
        React.createElement('stop', { offset: '100%', stopColor: '#ffffff', stopOpacity: '0' })))

    return React.createElement('svg', {
      className: 'ac-dial',
      width: size,
      height: size,
      viewBox: '0 0 200 200',
      role: mini ? undefined : 'img',
      'aria-label': mini ? undefined : clockAriaLabel(zone, parts, now, hour12),
      'aria-hidden': mini ? 'true' : undefined,
      'data-mini': mini ? 'true' : 'false',
      focusable: false,
    },
      dialDefs,
      React.createElement('circle', { className: 'ac-dialBezel', cx: 100, cy: 100, r: 98 }),
      React.createElement('circle', {
        className: 'ac-dialFace',
        cx: 100,
        cy: 100,
        r: 94,
        fill: 'url(#' + faceId + ')',
      }),
      React.createElement('circle', { className: 'ac-dialInnerRing', cx: 100, cy: 100, r: 86 }),
      React.createElement('ellipse', {
        className: 'ac-dialGlass',
        cx: 100,
        cy: 50,
        rx: 67,
        ry: 36,
        fill: 'url(#' + shineId + ')',
      }),
      ticks,
      numerals,
      React.createElement('line', { className: 'ac-dialHour', x1: 100, y1: 100, x2: hour.x, y2: hour.y }),
      React.createElement('line', { className: 'ac-dialMinute', x1: 100, y1: 100, x2: minute.x, y2: minute.y }),
      showSeconds ? React.createElement('line', { className: 'ac-dialSecond', x1: secondTail.x, y1: secondTail.y, x2: second.x, y2: second.y }) : null,
      showSeconds ? React.createElement('circle', { className: 'ac-dialSecondTail', cx: secondTail.x, cy: secondTail.y, r: 2.2 }) : null,
      React.createElement('circle', { className: 'ac-dialCenterCap', cx: 100, cy: 100, r: 6.4 }),
      React.createElement('circle', { className: 'ac-dialCenter', cx: 100, cy: 100, r: 3.4 }),
      React.createElement('circle', { className: 'ac-dialCenterHole', cx: 100, cy: 100, r: 1.2 }))
  }

  function WorldClockView() {
    useStore()
    const now = useNow()
    const localParts = zoneParts('local', now)
    const zones = ['local'].concat(ui.worldZones)
    const selected = zones.includes(ui.worldZone) ? ui.worldZone : 'local'
    const info = cityInfo(selected)
    const parts = zoneParts(selected, now)
    const clock = formatClock(parts, ui.clockHour12, ui.clockSeconds)
    const diff = dayDiff(parts.key, localParts.key)

    const cards = zones.map((zone) => {
      const zoneInfo = cityInfo(zone)
      const zonePartsValue = zoneParts(zone, now)
      const zoneClock = formatClock(zonePartsValue, ui.clockHour12, false)
      const zoneDiff = dayDiff(zonePartsValue.key, localParts.key)
      return React.createElement('div', {
        key: zone,
        className: 'ac-cityCard',
        role: 'button',
        tabIndex: 0,
        'data-active': zone === selected ? 'true' : 'false',
        'aria-label': '查看 ' + zoneInfo.title + ' 时间',
        title: '设为上方表盘：' + zoneInfo.title,
        onClick: () => selectWorldZone(zone),
        onKeyDown: (event) => {
          if (event.target !== event.currentTarget) return
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            selectWorldZone(zone)
          }
        },
      },
        React.createElement('div', { className: 'ac-cityDial' },
          React.createElement(ClockFace, { now, zone, size: 58, hour12: ui.clockHour12, showSeconds: false, mini: true })),
        React.createElement('div', { className: 'ac-cityMain' },
          React.createElement('div', { className: 'ac-cityName' },
            zoneInfo.name,
            zone === 'local' && zoneInfo.name !== '本地' ? React.createElement('span', { className: 'ac-badge' }, '本地') : null),
          React.createElement('div', { className: 'ac-cityZone' }, zoneInfo.subtitle),
          React.createElement('div', { className: 'ac-cityTime' },
            zoneClock.main,
            zoneClock.suffix !== '' ? React.createElement('small', null, zoneClock.suffix) : null),
          React.createElement('div', { className: 'ac-cityMeta' }, dayDiffLabel(zoneDiff) + ' 周' + WEEK[zonePartsValue.weekday] + ' · ' + offsetOf(zone, now))),
        zone === 'local' ? null : React.createElement('button', {
          type: 'button',
          className: 'ac-cityRemove',
          title: '移除 ' + zoneInfo.title,
          'aria-label': '移除 ' + zoneInfo.title,
          onClick: (event) => {
            event.stopPropagation()
            removeWorldClock(zone)
          },
        }, React.createElement(IconClose, { size: 11 })))
    })

    return React.createElement('div', { className: 'ac-world' },
      React.createElement('div', { className: 'ac-worldHead' },
        React.createElement('div', null,
          React.createElement('div', { className: 'ac-worldHeadTitle' }, '世界时钟'),
          React.createElement('div', { className: 'ac-sectionHint' }, zones.length + ' 个城市 · 仅显示，不参与闹钟调度')),
        React.createElement('div', { className: 'ac-worldActions' },
          React.createElement('button', {
            type: 'button',
            className: 'ac-chip',
            'data-active': ui.clockHour12 ? 'false' : 'true',
            'aria-pressed': ui.clockHour12 ? 'false' : 'true',
            onClick: () => setClockPref({ clockHour12: false }),
          }, '24H'),
          React.createElement('button', {
            type: 'button',
            className: 'ac-chip',
            'data-active': ui.clockHour12 ? 'true' : 'false',
            'aria-pressed': ui.clockHour12 ? 'true' : 'false',
            onClick: () => setClockPref({ clockHour12: true }),
          }, '12H'),
          React.createElement('button', {
            type: 'button',
            className: 'ac-chip',
            'data-active': ui.clockSeconds ? 'true' : 'false',
            'aria-pressed': ui.clockSeconds ? 'true' : 'false',
            onClick: () => setClockPref({ clockSeconds: !ui.clockSeconds }),
          }, '秒'),
          React.createElement('button', {
            type: 'button',
            className: 'ac-primary',
            onClick: openCityPicker,
          }, React.createElement(IconPlus, { size: 14 }), '添加城市'))),
      React.createElement('div', { className: 'ac-worldMain', 'data-has-bg': 'true' },
        React.createElement(BackgroundLayer, { background: ui.data?.background || DEFAULT_BACKGROUND }),
        React.createElement('div', { className: 'ac-worldDial' },
          React.createElement(ClockFace, { now, zone: selected, size: 200, hour12: ui.clockHour12, showSeconds: ui.clockSeconds })),
        React.createElement('div', { className: 'ac-worldInfo' },
          React.createElement('div', { className: 'ac-worldTitle' },
            React.createElement('span', { className: 'ac-worldCity' }, info.title),
            React.createElement('span', { className: 'ac-worldZone' }, info.subtitle)),
          React.createElement('div', { className: 'ac-worldTime' },
            React.createElement('span', { className: 'ac-worldClock' }, clock.main),
            clock.seconds !== '' ? React.createElement('span', { className: 'ac-worldSeconds' }, clock.seconds) : null,
            clock.suffix !== '' ? React.createElement('span', { className: 'ac-worldSuffix' }, clock.suffix) : null),
          React.createElement('div', { className: 'ac-worldMeta' },
            React.createElement('span', null, dayDiffLabel(diff) + ' · 周' + WEEK[parts.weekday]),
            React.createElement('span', null, offsetOf(selected, now)),
            React.createElement('span', { className: 'ac-worldTag' }, '仅显示')))),
      React.createElement('div', { className: 'ac-worldGrid' }, cards))
  }

  function CityPicker() {
    useStore()
    const now = useNow()
    const [query, setQuery] = React.useState('')
    const localKey = zoneParts('local', now).key

    React.useEffect(() => {
      const onKey = (event) => {
        if (event.key !== 'Escape') return
        if (ui.ringing !== null) return
        event.preventDefault()
        closeCityPicker()
      }
      document.addEventListener('keydown', onKey)
      return () => document.removeEventListener('keydown', onKey)
    }, [])

    const exclude = new Set([LOCAL_ZONE].concat(ui.worldZones))
    const options = buildCityOptions(query, exclude)

    const rows = options.map((zone) => {
      const info = cityInfo(zone)
      const parts = zoneParts(zone, now)
      const clock = formatClock(parts, ui.clockHour12, false)
      return React.createElement('button', {
        key: zone,
        type: 'button',
        className: 'ac-pickRow',
        onClick: () => addWorldClock(zone),
      },
        React.createElement('div', { className: 'ac-pickMain' },
          React.createElement('div', { className: 'ac-pickName' }, info.title),
          React.createElement('div', { className: 'ac-pickZone' }, info.subtitle)),
        React.createElement('div', { className: 'ac-pickTime' },
          clock.main + (clock.suffix !== '' ? ' ' + clock.suffix : '') + ' · ' + dayDiffLabel(dayDiff(parts.key, localKey))))
    })

    return React.createElement('div', {
      className: 'ac-scrim',
      onMouseDown: (event) => {
        if (event.target === event.currentTarget) closeCityPicker()
      },
    }, React.createElement('div', {
      className: 'ac-dialog',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': '添加城市',
    },
      React.createElement('div', { className: 'ac-dialogHead' },
        React.createElement('div', null,
          React.createElement('div', { className: 'ac-dialogTitle' }, '添加城市'),
          React.createElement('div', { className: 'ac-dialogSub' }, '最多 ' + MAX_WORLD_CLOCKS + ' 个世界城市（本地固定第一）；世界时钟只显示，不参与闹钟调度。')),
        React.createElement('button', {
          type: 'button',
          className: 'ac-iconBtn ac-dialogClose',
          title: '关闭',
          'aria-label': '关闭',
          onClick: closeCityPicker,
        }, React.createElement(IconClose, { size: 16 }))),
      React.createElement('div', { className: 'ac-pickSearch' },
        React.createElement('input', {
          className: 'ac-input',
          type: 'search',
          value: query,
          autoFocus: true,
          placeholder: '搜索城市或时区，例如 纽约 / London / Asia/Tokyo',
          'aria-label': '搜索城市或时区',
          onChange: (event) => setQuery(event.target.value),
          onKeyDown: (event) => {
            if (event.key === 'Enter' && options.length === 1) addWorldClock(options[0])
          },
        })),
      options.length === 0
        ? React.createElement('div', { className: 'ac-pickEmpty' }, '没有匹配的城市或时区')
        : React.createElement('div', { className: 'ac-pickList' }, rows),
      React.createElement('div', { className: 'ac-dialogFoot' },
        React.createElement('span', { className: 'ac-spacer' }),
        React.createElement('button', {
          type: 'button',
          className: 'ac-primary',
          onClick: closeCityPicker,
        }, '完成'))))
  }

  // -------------------------------------------------------------------------
  // 倒计时卡片
  // -------------------------------------------------------------------------

  function remindDraftOf(minutes) {
    const value = Math.round(clamp(Number(minutes) || 0, 0, 1440))
    if (TIMER_REMIND_CHOICES.includes(value)) return { remindPreset: String(value), remindCustom: '' }
    return { remindPreset: 'custom', remindCustom: String(value) }
  }

  function draftRemindMinutes(draft) {
    if (draft.remindPreset !== 'custom') return Math.round(clamp(Number(draft.remindPreset) || 0, 0, 1440))
    return Math.round(clamp(Number(draft.remindCustom) || 0, 0, 1440))
  }

  function makeTimerCardDraft(card) {
    if (card) {
      return {
        id: card.id,
        label: card.label || '',
        minutes: Math.max(0, Math.floor(Number(card.totalMs) / 60000)),
        seconds: Math.max(0, Math.round((Number(card.totalMs) % 60000) / 1000)),
        soundKind: card.sound?.kind || 'builtin',
        soundId: card.sound?.id || 'chime',
        ...remindDraftOf(card.remindBeforeMinutes),
      }
    }
    return {
      id: null,
      label: '',
      minutes: 25,
      seconds: 0,
      soundKind: 'builtin',
      soundId: 'chime',
      ...remindDraftOf(0),
    }
  }

  function ActiveTimerCard({ timer, now, size = 'm', dragKey = '', dragProps = null }) {
    const background = timer.background || DEFAULT_BACKGROUND
    const remaining = timerRemaining(timer, now)
    const total = Number(timer.totalMs) > 0 ? Number(timer.totalMs) : 1000
    const fired = timer.fired === true
    const paused = timer.paused === true
    const progress = fired ? 0 : clamp(remaining / total, 0, 1)
    const endText = paused || fired || !Number.isFinite(timer.endAt)
      ? ''
      : '预计 ' + hm(timer.endAt) + ' 结束'
    return React.createElement('div', {
      className: 'ac-timerCard',
      'data-size': size,
      'data-paused': paused ? 'true' : 'false',
      'data-firing': fired ? 'true' : 'false',
      'data-dragging': ui.draggingKey === dragKey ? 'true' : 'false',
      draggable: true,
      'aria-label': timer.label + ' 倒计时 ' + durationClock(remaining),
      onDragStart: (event) => { if (dragProps) dragProps.onDragStart(event, dragKey) },
      onDragOver: (event) => { if (dragProps) dragProps.onDragOver(event) },
      onDrop: (event) => { if (dragProps) dragProps.onDrop(event, dragKey) },
      onDragEnd: () => { if (dragProps) dragProps.onDragEnd() },
    },
      React.createElement(BackgroundLayer, { background }),
      React.createElement('span', { className: 'ac-timerCardShade' }),
      React.createElement('div', { className: 'ac-timerCardInner' },
        React.createElement('div', { className: 'ac-timerCardTop' },
          React.createElement('span', {
            className: 'ac-dragHandle',
            title: '拖动排序',
            'aria-hidden': 'true',
            draggable: true,
          }, '⠿'),
          React.createElement('div', { className: 'ac-timerCardLabel' },
            timer.label,
            fired ? React.createElement('span', { className: 'ac-badge' }, '响铃中')
              : paused ? React.createElement('span', { className: 'ac-badge' }, '已暂停')
                : React.createElement('span', { className: 'ac-badge' }, '运行中'),
            timer.remindBeforeMinutes > 0
              ? React.createElement('span', { className: 'ac-badge' }, '提前 ' + timer.remindBeforeMinutes + ' 分钟')
              : null)),
        React.createElement('div', { className: 'ac-timerCardTime' }, durationClock(remaining)),
        React.createElement('div', { className: 'ac-timerCardMeta' },
          durationShort(total) + (endText === '' ? '' : ' · ' + endText)),
        React.createElement('span', { className: 'ac-timerBar' },
          React.createElement('span', { className: 'ac-timerBarFill', style: { width: (progress * 100).toFixed(1) + '%' } })),
        fired ? null : React.createElement('div', { className: 'ac-timerCardActions' },
          React.createElement('button', {
            type: 'button',
            className: 'ac-ghost',
            onClick: () => timerAction(paused ? 'resume' : 'pause', { id: timer.id }, paused ? '已继续倒计时' : '已暂停倒计时'),
          }, paused ? React.createElement(IconPlay, { size: 12 }) : React.createElement(IconPause, { size: 12 }), paused ? '继续' : '暂停'),
          React.createElement('button', {
            type: 'button',
            className: 'ac-ghost',
            onClick: () => timerAction('extend', { id: timer.id, minutes: 1 }, '已加 1 分钟'),
          }, '+1 分钟'),
          React.createElement('button', {
            type: 'button',
            className: 'ac-ghost ac-danger',
            onClick: () => timerAction('cancel', { id: timer.id }, '已取消倒计时'),
          }, '取消'))))
  }

  function TimerCardTile({ card, onStart, onEdit, size = 'm', dragKey = '', dragProps = null }) {
    const background = card.background || DEFAULT_BACKGROUND
    return React.createElement('div', {
      className: 'ac-timerTile',
      'data-size': size,
      'data-dragging': ui.draggingKey === dragKey ? 'true' : 'false',
      role: 'button',
      tabIndex: 0,
      draggable: true,
      title: '点击开始「' + card.label + '」',
      'aria-label': '开始倒计时：' + card.label + '，' + durationShort(card.totalMs),
      onClick: () => { if (ui.draggingKey !== null || Date.now() < ui.suppressClickUntil) return; onStart() },
      onKeyDown: (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onStart()
        }
      },
      onDragStart: (event) => { if (dragProps) dragProps.onDragStart(event, dragKey) },
      onDragOver: (event) => { if (dragProps) dragProps.onDragOver(event) },
      onDrop: (event) => { if (dragProps) dragProps.onDrop(event, dragKey) },
      onDragEnd: () => { if (dragProps) dragProps.onDragEnd() },
    },
      React.createElement(BackgroundLayer, { background }),
      React.createElement('span', { className: 'ac-timerTileShade' }),
      React.createElement('span', { className: 'ac-timerTilePlay' }, React.createElement(IconPlay, { size: 24 })),
      React.createElement('div', { className: 'ac-timerTileInner' },
        React.createElement('div', { className: 'ac-timerTileTop' },
          React.createElement('span', {
            className: 'ac-dragHandle',
            title: '拖动排序',
            'aria-hidden': 'true',
            draggable: true,
          }, '⠿'),
          React.createElement('div', { className: 'ac-timerTileLabel' }, card.label),
          React.createElement('button', {
            type: 'button',
            className: 'ac-timerTileEdit',
            title: '编辑卡片',
            'aria-label': '编辑卡片 ' + card.label,
            onClick: (event) => { event.stopPropagation(); onEdit() },
            onKeyDown: (event) => event.stopPropagation(),
          }, React.createElement(IconEdit, { size: 14 }))),
        React.createElement('div', { className: 'ac-timerTileBottom' },
          React.createElement('div', { className: 'ac-timerTileTime' }, durationClock(card.totalMs)),
          React.createElement('div', { className: 'ac-timerTileMeta' },
            React.createElement('span', null, durationShort(card.totalMs)),
            card.remindBeforeMinutes > 0
              ? React.createElement('span', { className: 'ac-timerTileBadge' }, '提前 ' + card.remindBeforeMinutes + ' 分钟')
              : null,
            React.createElement('span', { className: 'ac-timerTileBadge' },
              React.createElement(IconMusic, { size: 10 }), ' ' + (card.sound?.name || '铃声'))))))
  }

  function TimerCardEditor({ card }) {
    useStore()
    const data = ui.data
    const editing = card !== null
    const [draft, setDraft] = React.useState(() => makeTimerCardDraft(card))
    const [saving, setSaving] = React.useState(false)
    const [error, setError] = React.useState('')
    const [confirmDelete, setConfirmDelete] = React.useState(false)
    const [uploadingSound, setUploadingSound] = React.useState(false)
    const soundRef = React.useRef(null)
    const patch = (next) => setDraft((current) => Object.assign({}, current, next))
    const totalSeconds = Math.max(0, Number(draft.minutes) * 60 + Number(draft.seconds))
    const previewClock = totalSeconds >= 1 ? durationClock(totalSeconds * 1000) : '--:--'
    const soundList = soundOptions(data?.sounds, data?.builtins)
    const soundGroups = []
    for (const option of soundList) {
      let group = soundGroups.find((item) => item.name === option.group)
      if (group === undefined) {
        group = { name: option.group, options: [] }
        soundGroups.push(group)
      }
      group.options.push(option)
    }
    const draftFile = (data?.sounds || []).find((sound) => sound.id === draft.soundId)
    const draftSound = draft.soundKind === 'file'
      ? { kind: 'file', id: draft.soundId, name: draftFile?.name, url: draftFile?.url }
      : { kind: 'builtin', id: draft.soundId }
    const remindMinutes = draftRemindMinutes(draft)

    React.useEffect(() => {
      const onKey = (event) => {
        if (event.key !== 'Escape') return
        if (ui.ringing !== null) return
        event.preventDefault()
        ui.timerCardEditor = null
        emit()
      }
      document.addEventListener('keydown', onKey)
      return () => document.removeEventListener('keydown', onKey)
    }, [])

    async function onSoundFile(event) {
      const file = event.target.files && event.target.files[0]
      event.target.value = ''
      if (!file) return
      setUploadingSound(true)
      try {
        const result = await uploadSound(file)
        const sound = (result.sounds || [])[result.sounds.length - 1]
        if (sound) patch({ soundKind: 'file', soundId: sound.id })
        toast('音频已上传')
      } catch (err) {
        toast(err?.message || String(err), 'error')
      } finally {
        setUploadingSound(false)
      }
    }

    async function save() {
      if (!(totalSeconds >= 1)) {
        setError('倒计时至少 1 秒')
        return
      }
      if (draft.soundKind === 'file' && !draftFile) {
        setError('这个铃声文件不见了，请重新选择')
        return
      }
      setSaving(true)
      setError('')
      try {
        const body = {
          id: draft.id || undefined,
          label: draft.label.trim(),
          minutes: Number(draft.minutes) || 0,
          seconds: Number(draft.seconds) || 0,
          sound: { kind: draft.soundKind, id: draft.soundId },
          remindBeforeMinutes: remindMinutes,
        }
        if (body.id === undefined) delete body.id
        await saveTimerCard(body)
        ui.timerCardEditor = null
        emit()
        toast(editing ? '卡片已更新' : '卡片已创建')
      } catch (err) {
        setError(err?.message || String(err))
      } finally {
        setSaving(false)
      }
    }

    async function remove() {
      if (!editing) return
      if (!confirmDelete) {
        setConfirmDelete(true)
        setTimeout(() => setConfirmDelete(false), 4000)
        return
      }
      setSaving(true)
      setError('')
      try {
        await deleteTimerCard(draft.id)
        ui.timerCardEditor = null
        emit()
        toast('已删除卡片')
      } catch (err) {
        setError(err?.message || String(err))
      } finally {
        setSaving(false)
      }
    }

    return React.createElement('div', {
      className: 'ac-scrim',
      onMouseDown: (event) => {
        if (event.target === event.currentTarget) {
          ui.timerCardEditor = null
          emit()
        }
      },
    }, React.createElement('div', {
      className: 'ac-dialog ac-timerEditor',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': editing ? '编辑倒计时卡片' : '新建倒计时卡片',
    },
      React.createElement('div', { className: 'ac-dialogHead' },
        React.createElement('div', null,
          React.createElement('div', { className: 'ac-dialogTitle' }, editing ? '编辑倒计时卡片' : '新建倒计时卡片'),
          React.createElement('div', { className: 'ac-dialogSub' }, '卡片是可复用的：点一次就开始，改这里只影响以后启动的实例。')),
        React.createElement('button', {
          type: 'button',
          className: 'ac-iconBtn ac-dialogClose',
          title: '关闭',
          'aria-label': '关闭',
          onClick: () => { ui.timerCardEditor = null; emit() },
        }, React.createElement(IconClose, { size: 16 }))),

      React.createElement('div', { className: 'ac-field' },
        React.createElement('label', { className: 'ac-fieldLabel' }, '名称 / 事项'),
        React.createElement('input', {
          className: 'ac-input',
          type: 'text',
          maxLength: 80,
          placeholder: '番茄钟 / 泡面 / 午休',
          value: draft.label,
          autoFocus: true,
          onChange: (event) => patch({ label: event.target.value }),
        })),

      React.createElement('div', { className: 'ac-field' },
        React.createElement('span', { className: 'ac-fieldLabel' }, '时长 · ' + previewClock),
        React.createElement('div', { className: 'ac-chips' },
          TIMER_PRESETS.map((preset) => React.createElement('button', {
            key: 'p' + preset,
            type: 'button',
            className: 'ac-chip',
            'data-active': Number(draft.minutes) === preset && Number(draft.seconds) === 0 ? 'true' : 'false',
            onClick: () => patch({ minutes: preset, seconds: 0 }),
          }, preset + ' 分钟'))),
        React.createElement('div', { className: 'ac-row2', style: { marginTop: 2 } },
          React.createElement('div', { className: 'ac-field' },
            React.createElement('label', { className: 'ac-fieldLabel' }, '分钟'),
            React.createElement('input', {
              className: 'ac-input ac-timerNum',
              type: 'number',
              min: 0,
              max: 1440,
              value: draft.minutes,
              onChange: (event) => patch({ minutes: Number(event.target.value) || 0 }),
            })),
          React.createElement('div', { className: 'ac-field' },
            React.createElement('label', { className: 'ac-fieldLabel' }, '秒'),
            React.createElement('input', {
              className: 'ac-input ac-timerNum',
              type: 'number',
              min: 0,
              max: 59,
              value: draft.seconds,
              onChange: (event) => patch({ seconds: Number(event.target.value) || 0 }),
            })))),

      hostSupportsReminders() ? React.createElement('div', { className: 'ac-field' },
        React.createElement('span', { className: 'ac-fieldLabel' }, '提前提醒'),
        React.createElement('select', {
          className: 'ac-select',
          value: draft.remindPreset,
          onChange: (event) => {
            const value = event.target.value
            patch(value === 'custom'
              ? { remindPreset: 'custom', remindCustom: draft.remindCustom || '5' }
              : { remindPreset: value, remindCustom: '' })
          },
          'aria-label': '卡片提前提醒',
        },
          TIMER_REMIND_CHOICES.map((minutes) => React.createElement('option', { key: 'r' + minutes, value: String(minutes) }, minutes === 0 ? '关闭' : minutes + ' 分钟')),
          React.createElement('option', { value: 'custom' }, '自定义…')),
        draft.remindPreset === 'custom' ? React.createElement('input', {
          className: 'ac-input',
          type: 'number',
          min: 1,
          max: 1440,
          placeholder: '提前多少分钟',
          value: draft.remindCustom,
          onChange: (event) => patch({ remindCustom: event.target.value }),
          'aria-label': '自定义提前分钟数',
        }) : null,
        React.createElement('div', { className: 'ac-hint' }, '到点前先弹一条提醒，不占用响铃层；默认关闭。')) : null,

      React.createElement('div', { className: 'ac-field' },
        React.createElement('span', { className: 'ac-fieldLabel' }, '铃声'),
        React.createElement('div', { className: 'ac-soundPick' },
          React.createElement('select', {
            className: 'ac-select',
            value: draft.soundKind + ':' + draft.soundId,
            onChange: (event) => {
              const parts = event.target.value.split(':')
              patch({ soundKind: parts[0], soundId: parts.slice(1).join(':') })
            },
            'aria-label': '卡片铃声',
          },
            soundGroups.map((group) => React.createElement('optgroup', { key: group.name, label: group.name },
              group.options.map((option) => React.createElement('option', { key: option.value, value: option.value }, option.label))))),
          React.createElement('button', {
            type: 'button',
            className: 'ac-ghost',
            onClick: () => previewSound(draftSound),
            title: '试听这个铃声',
          },
            ui.previewing === soundKey(draftSound) ? React.createElement(IconStop, { size: 13 }) : React.createElement(IconPlay, { size: 13 }),
            ui.previewing === soundKey(draftSound) ? '停止' : '试听')),
        React.createElement('div', { className: 'ac-bgControlFoot' },
          React.createElement('input', {
            ref: soundRef,
            type: 'file',
            accept: 'audio/*',
            style: { display: 'none' },
            onChange: onSoundFile,
          }),
          React.createElement('button', {
            type: 'button',
            className: 'ac-ghost',
            disabled: uploadingSound,
            onClick: () => { if (soundRef.current) soundRef.current.click() },
          }, uploadingSound ? React.createElement('span', { className: 'ac-spin' }) : React.createElement(IconUpload, { size: 13 }), '上传音频'),
          React.createElement('span', { className: 'ac-hint' }, 'mp3 / wav / m4a / ogg / flac 等，最大 24MB。'))),

      error === '' ? null : React.createElement('div', { className: 'ac-errorText' }, error),

      React.createElement('div', { className: 'ac-dialogFoot' },
        editing ? React.createElement('button', {
          type: 'button',
          className: 'ac-ghost ac-danger',
          disabled: saving,
          onClick: remove,
        }, confirmDelete ? '再点一次确认删除' : '删除卡片') : null,
        React.createElement('span', { className: 'ac-spacer' }),
        React.createElement('button', {
          type: 'button',
          className: 'ac-ghost',
          disabled: saving,
          onClick: () => { ui.timerCardEditor = null; emit() },
        }, '取消'),
        React.createElement('button', {
          type: 'button',
          className: 'ac-primary',
          disabled: saving,
          onClick: save,
        }, saving ? React.createElement('span', { className: 'ac-spin' }) : React.createElement(IconCheck, { size: 14 }), editing ? '保存卡片' : '创建卡片'))))
  }

  function TimerView() {
    useStore()
    const now = useNow()
    const data = ui.data
    const timers = Array.isArray(data?.timers) ? data.timers : []
    const cards = Array.isArray(data?.timerCards) ? data.timerCards : []
    const limit = data?.limits?.timers || 12
    const cardLimit = data?.limits?.timerCards || 24
    const supportsCards = hostSupportsTimerCards()

    const openEditor = (card) => {
      ui.timerCardEditor = { card: card || null }
      emit()
    }

    const active = timers.length === 0
      ? null
      : React.createElement(React.Fragment, null,
        React.createElement('div', { className: 'ac-sectionHead' },
          React.createElement('span', { className: 'ac-sectionTitle' }, '进行中的倒计时'),
          React.createElement('span', { className: 'ac-sectionHint' }, timers.length + ' / ' + limit + ' 个')),
        React.createElement('div', { className: 'ac-timerGrid' },
          timers.map((timer) => React.createElement(ActiveTimerCard, { key: timer.id, timer, now }))))

    if (!supportsCards) {
      return React.createElement(React.Fragment, null,
        active,
        React.createElement('div', { className: 'ac-empty' },
          React.createElement(IconTimer, { size: 26 }),
          React.createElement('div', { className: 'ac-emptyTitle' }, '倒计时卡片需要新版 Host'),
          React.createElement('div', { className: 'ac-emptyHint' }, '重启 DSH 后即可使用卡片。')))
    }

    const head = React.createElement('div', { className: 'ac-sectionHead' },
      React.createElement('span', { className: 'ac-sectionTitle' }, '倒计时卡片'),
      React.createElement('span', { className: 'ac-sectionHint' }, cards.length === 0 ? '点卡片开始' : cards.length + ' / ' + cardLimit + ' 张'),
      React.createElement('div', { className: 'ac-sectionActions' },
        React.createElement('button', {
          type: 'button',
          className: 'ac-primary',
          onClick: () => openEditor(null),
        }, React.createElement(IconPlus, { size: 14 }), '新建卡片')))

    const grid = cards.length === 0
      ? React.createElement('div', { className: 'ac-empty' },
        React.createElement(IconTimer, { size: 26 }),
        React.createElement('div', { className: 'ac-emptyTitle' }, '还没有倒计时卡片'),
        React.createElement('div', { className: 'ac-emptyHint' }, '把常用时长做成卡片：番茄钟、泡面、午休……点卡片就能开始。'),
        React.createElement('button', {
          type: 'button',
          className: 'ac-primary',
          onClick: () => openEditor(null),
        }, React.createElement(IconPlus, { size: 14 }), '新建第一张卡片'))
      : React.createElement('div', { className: 'ac-timerGrid' },
        cards.map((card) => React.createElement(TimerCardTile, {
          key: card.id,
          card,
          onStart: () => startTimerCard(card),
          onEdit: () => openEditor(card),
        })))

    return React.createElement(React.Fragment, null, active, head, grid)
  }

  function AlarmRow({ alarm, now }) {
    const ringing = ui.ringing !== null && ui.ringing.alarmId === alarm.id
    const zone = alarm.zone || 'local'
    const zoneInfo = cityInfo(zone)
    let meta
    if (alarm.missedAt !== null && alarm.missedAt !== undefined && !alarm.enabled) {
      meta = '已错过（一次性闹钟）'
    } else if (!alarm.enabled) {
      meta = '已关闭 · ' + alarm.repeatLabel
    } else if (alarm.snoozedUntil !== null && alarm.snoozedUntil !== undefined) {
      const snoozeClock = formatClock(zoneParts(zone, alarm.snoozedUntil), ui.clockHour12, false)
      meta = '贪睡中 · ' + snoozeClock.main + ' 再响'
    } else if (alarm.nextAt !== null && alarm.nextAt !== undefined) {
      const nextParts = zoneParts(zone, alarm.nextAt)
      const nextClock = formatClock(nextParts, ui.clockHour12, false)
      meta = alarm.repeatLabel + ' · ' + zoneDayText(zone, alarm.nextAt, now) + ' ' + nextClock.main + ' · ' + remainingText(alarm.nextAt - now)
    } else {
      meta = alarm.repeatLabel
    }
    return React.createElement('div', {
      className: 'ac-row',
      role: 'button',
      tabIndex: 0,
      'data-enabled': alarm.enabled ? 'true' : 'false',
      'data-ringing': ringing ? 'true' : 'false',
      'aria-label': alarm.time + ' ' + alarm.label + (zone === 'local' ? '' : '（' + zoneInfo.title + '）'),
      onClick: () => { ui.editor = { alarm }; emit() },
      onKeyDown: (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          ui.editor = { alarm }
          emit()
        }
      },
    },
      React.createElement('button', {
        type: 'button',
        className: 'ac-time',
        onClick: (event) => { event.stopPropagation(); ui.editor = { alarm }; emit() },
        title: '编辑时间' + (zone === 'local' ? '' : '（' + zoneInfo.name + '）'),
      }, alarm.time),
      React.createElement('div', { className: 'ac-rowMain' },
        React.createElement('div', { className: 'ac-rowLabel' },
          alarm.label,
          zone === 'local' ? null : React.createElement('span', { className: 'ac-badge' }, zoneInfo.name),
          alarm.snoozedUntil !== null && alarm.snoozedUntil !== undefined ? React.createElement('span', { className: 'ac-badge' }, '贪睡中') : null,
          alarm.remindBeforeMinutes > 0 ? React.createElement('span', { className: 'ac-badge' }, '提前 ' + alarm.remindBeforeMinutes + ' 分钟') : null,
          alarm.missedAt !== null && alarm.missedAt !== undefined && !alarm.enabled ? React.createElement('span', { className: 'ac-badge', 'data-kind': 'warn' }, '已错过') : null,
          ringing ? React.createElement('span', { className: 'ac-badge' }, '响铃中') : null),
        React.createElement('div', { className: 'ac-rowMeta' }, meta)),
      React.createElement('div', { className: 'ac-rowActions' },
        React.createElement(SoundButton, { sound: alarm.sound, size: 14 }),
        React.createElement(Toggle, {
          checked: alarm.enabled,
          label: (alarm.enabled ? '关闭' : '开启') + '「' + alarm.label + '」',
          onChange: (next) => toggleAlarm(alarm, next),
        })))
  }

  function BackgroundDialog() {
    useStore()
    const data = ui.data
    const pageTone = ui.pageTone
    const fileRef = React.useRef(null)
    const current = data?.background || DEFAULT_BACKGROUND
    const currentView = backgroundViewOf(current)
    const custom = data?.backgrounds || []

    React.useEffect(() => {
      const onKey = (event) => {
        if (event.key !== 'Escape') return
        if (ui.ringing !== null) return
        event.preventDefault()
        ui.backgroundOpen = false
        emit()
      }
      document.addEventListener('keydown', onKey)
      return () => document.removeEventListener('keydown', onKey)
    }, [])

    async function choose(kind, id) {
      try {
        await selectBackground(kind, id)
      } catch (err) {
        toast(err?.message || String(err), 'error')
      }
    }

    async function onFile(event) {
      const file = event.target.files && event.target.files[0]
      event.target.value = ''
      if (!file) return
      ui.backgroundUploading = true
      emit()
      try {
        await uploadBackground(file)
        toast('背景已上传并应用')
      } catch (err) {
        toast(err?.message || String(err), 'error')
      } finally {
        ui.backgroundUploading = false
        emit()
      }
    }

    async function remove(bg) {
      if (!window.confirm('删除背景「' + bg.name + '」？如果正在使用会恢复默认背景。')) return
      try {
        delete localBackgroundViews[backgroundStorageKey({ kind: 'file', id: bg.id })]
        saveLocalBackgroundViews()
        await deleteBackground(bg.id)
        toast('已删除背景')
      } catch (err) {
        toast(err?.message || String(err), 'error')
      }
    }

    const builtinTiles = BUILTIN_BACKGROUNDS.map((preset) => React.createElement('button', {
      key: preset.id,
      type: 'button',
      className: 'ac-bgTile',
      'data-active': current.kind === 'builtin' && current.id === preset.id ? 'true' : 'false',
      onClick: () => choose('builtin', preset.id),
      title: '使用「' + preset.name + '」背景',
    },
      React.createElement('span', { className: 'ac-bgThumb', style: { backgroundImage: preset.css } }),
      React.createElement('span', { className: 'ac-bgName' }, preset.name)))

    const customTiles = custom.map((bg) => React.createElement('div', {
      key: bg.id,
      className: 'ac-bgCard',
      'data-active': current.kind === 'file' && current.id === bg.id ? 'true' : 'false',
    },
      React.createElement('button', {
        type: 'button',
        className: 'ac-bgPick',
        onClick: () => choose('file', bg.id),
        title: '使用「' + bg.name + '」背景',
      },
        React.createElement('span', { className: 'ac-bgThumb', style: { backgroundImage: 'url("' + bg.url + '")' } }),
        React.createElement('span', { className: 'ac-bgName' }, bg.name)),
      React.createElement('button', {
        type: 'button',
        className: 'ac-bgRemove',
        title: '删除背景',
        'aria-label': '删除背景 ' + bg.name,
        onClick: () => remove(bg),
      }, React.createElement(IconTrash, { size: 12 }))))

    return React.createElement('div', {
      className: 'ac-scrim',
      onMouseDown: (event) => {
        if (event.target === event.currentTarget) {
          ui.backgroundOpen = false
          emit()
        }
      },
    }, React.createElement('div', {
      className: 'ac-dialog',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': '页面背景与图片素材',
    },
      React.createElement('div', { className: 'ac-dialogHead' },
        React.createElement('div', null,
          React.createElement('div', { className: 'ac-dialogTitle' }, '页面背景与图片素材'),
          React.createElement('div', { className: 'ac-dialogSub' }, '管理图片并调整整页背景：铺满/适应、亮度、不透明度都在这里；卡片保留自己的渐变/图片。')),
        React.createElement('button', {
          type: 'button',
          className: 'ac-iconBtn ac-dialogClose',
          title: '关闭',
          'aria-label': '关闭',
          onClick: () => { ui.backgroundOpen = false; emit() },
        }, React.createElement(IconClose, { size: 16 }))),

      React.createElement('div', { className: 'ac-bgPreview' },
        React.createElement(BackgroundLayer, { background: current })),
      React.createElement('div', { className: 'ac-bgControls', style: { marginTop: 10 } },
        React.createElement('div', { className: 'ac-bgControlRow' },
          React.createElement('span', { className: 'ac-bgControlLabel' }, '背景亮度'),
          React.createElement('input', {
            type: 'range', min: 50, max: 140, step: 1,
            value: Math.round(pageTone.brightness * 100),
            'aria-label': '背景亮度',
            onChange: (event) => {
              ui.pageTone = { ...ui.pageTone, brightness: Number(event.target.value) / 100 }
              savePageTone()
              emit()
            },
          }),
          React.createElement('span', { className: 'ac-bgControlValue' }, Math.round(pageTone.brightness * 100) + '%')),
        React.createElement('div', { className: 'ac-bgControlRow' },
          React.createElement('span', { className: 'ac-bgControlLabel' }, '不透明度'),
          React.createElement('input', {
            type: 'range', min: 20, max: 100, step: 1,
            value: Math.round(pageTone.opacity * 100),
            'aria-label': '背景不透明度',
            onChange: (event) => {
              ui.pageTone = { ...ui.pageTone, opacity: Number(event.target.value) / 100 }
              savePageTone()
              emit()
            },
          }),
          React.createElement('span', { className: 'ac-bgControlValue' }, Math.round(pageTone.opacity * 100) + '%')),
        React.createElement('div', { className: 'ac-bgControlRow' },
          React.createElement('span', { className: 'ac-bgControlLabel' }, '主内容玻璃不透明度'),
          React.createElement('input', {
            type: 'range', min: 20, max: 100, step: 1,
            value: Math.round(pageTone.clockOpacity * 100),
            'aria-label': '主内容玻璃不透明度',
            onChange: (event) => {
              ui.pageTone = { ...ui.pageTone, clockOpacity: Number(event.target.value) / 100 }
              savePageTone()
              emit()
            },
          }),
          React.createElement('span', { className: 'ac-bgControlValue' }, Math.round(pageTone.clockOpacity * 100) + '%')),
        React.createElement('div', { className: 'ac-bgControlFoot' },
          React.createElement('span', { className: 'ac-hint' }, '背景不模糊，只调整明暗；玻璃不透明度作用于世界钟、闹钟、倒计时、工具和底部卡片。'),
          React.createElement('button', {
            type: 'button',
            className: 'ac-ghost',
            onClick: () => {
              ui.pageTone = { opacity: 0.95, brightness: 1.25, clockOpacity: 0.45 }
              savePageTone()
              emit()
            },
          }, '重置亮度/透明度'))),
      (current.kind === 'file' || current.kind === 'wallpaper')
        ? React.createElement('div', { className: 'ac-bgControls' },
          React.createElement('div', { className: 'ac-bgControlRow' },
            React.createElement('span', { className: 'ac-bgControlLabel' }, '水平位置'),
            React.createElement('input', {
              type: 'range', min: 0, max: 100, step: 1,
              value: Math.round(currentView.x),
              'aria-label': '背景水平位置',
              onChange: (event) => setBackgroundView({ x: Number(event.target.value) }),
            }),
            React.createElement('span', { className: 'ac-bgControlValue' }, Math.round(currentView.x) + '%')),
          React.createElement('div', { className: 'ac-bgControlRow' },
            React.createElement('span', { className: 'ac-bgControlLabel' }, '垂直位置'),
            React.createElement('input', {
              type: 'range', min: 0, max: 100, step: 1,
              value: Math.round(currentView.y),
              'aria-label': '背景垂直位置',
              onChange: (event) => setBackgroundView({ y: Number(event.target.value) }),
            }),
            React.createElement('span', { className: 'ac-bgControlValue' }, Math.round(currentView.y) + '%')),
          React.createElement('div', { className: 'ac-bgControlRow' },
            React.createElement('span', { className: 'ac-bgControlLabel' }, '缩放'),
            React.createElement('input', {
              type: 'range', min: 100, max: 300, step: 5,
              value: Math.round(currentView.zoom),
              'aria-label': '背景缩放',
              onChange: (event) => setBackgroundView({ zoom: Number(event.target.value) }),
            }),
            React.createElement('span', { className: 'ac-bgControlValue' }, Math.round(currentView.zoom) + '%')),
          React.createElement('div', { className: 'ac-bgControlFoot' },
            React.createElement('div', { className: 'ac-fitSwitch', role: 'group', 'aria-label': '背景铺法' },
              React.createElement('button', {
                type: 'button',
                'data-active': currentView.fit === 'cover' ? 'true' : 'false',
                onClick: () => setBackgroundView({ fit: 'cover' }),
              }, '铺满'),
              React.createElement('button', {
                type: 'button',
                'data-active': currentView.fit === 'contain' ? 'true' : 'false',
                onClick: () => setBackgroundView({ fit: 'contain' }),
              }, '适应')),
            React.createElement('span', { className: 'ac-hint' }, '铺满会裁切填满；适应可能留白。'),
            React.createElement('button', {
              type: 'button',
              className: 'ac-ghost',
              onClick: () => setBackgroundView({ x: 50, y: 50, zoom: 100, fit: 'cover' }),
            }, '重置构图')))
        : React.createElement('div', { className: 'ac-hint' }, '默认渐变背景不需要调整取景；上传图片后可以调位置、缩放和铺满/适应。'),

      React.createElement('div', { className: 'ac-divider' }),
      React.createElement('div', { className: 'ac-fieldLabel', style: { marginBottom: 8 } }, '内置渐变'),
      React.createElement('div', { className: 'ac-bgGrid' }, builtinTiles),

      React.createElement('div', { className: 'ac-divider' }),
      React.createElement('div', { className: 'ac-fieldLabel', style: { marginBottom: 8 } }, '我的图片'),
      custom.length === 0
        ? React.createElement('div', { className: 'ac-hint' }, '还没有上传过背景图片。支持 jpg / png / webp / gif / avif，最大 12MB。')
        : React.createElement('div', { className: 'ac-bgGrid' }, customTiles),

      React.createElement('div', { style: { marginTop: 10 } },
        React.createElement('button', {
          type: 'button',
          className: 'ac-ghost',
          disabled: ui.backgroundUploading,
          onClick: () => fileRef.current?.click(),
        }, ui.backgroundUploading ? React.createElement('span', { className: 'ac-spin' }) : React.createElement(IconUpload, { size: 13 }), '上传背景图片'),
        React.createElement('input', {
          ref: fileRef,
          type: 'file',
          accept: 'image/jpeg,image/png,image/webp,image/gif,image/avif',
          style: { display: 'none' },
          onChange: onFile,
        })),

      React.createElement('div', { className: 'ac-dialogFoot' },
        React.createElement('button', {
          type: 'button',
          className: 'ac-ghost',
          onClick: () => choose('builtin', 'midnight'),
        }, React.createElement(IconRestore, { size: 13 }), '恢复默认'),
        React.createElement('span', { className: 'ac-spacer' }),
        React.createElement('button', {
          type: 'button',
          className: 'ac-primary',
          onClick: () => { ui.backgroundOpen = false; emit() },
        }, '完成'))))
  }

  function AlarmsView() {
    useStore()
    const now = useNow()
    const data = ui.data
    const alarms = data?.alarms || []
    const localParts = zoneParts('local', now)
    const clock = formatClock(localParts, ui.clockHour12, ui.clockSeconds)

    const next = alarms.reduce((best, alarm) => {
      if (!alarm.enabled || alarm.nextAt === null || alarm.nextAt === undefined) return best
      if (alarm.nextAt <= now - 2000) return best
      if (best === null || alarm.nextAt < best.nextAt) return alarm
      return best
    }, null)

    const timers = Array.isArray(data?.timers) ? data.timers : []
    const activeTimer = timers.reduce((best, timer) => {
      if (timer.fired === true) return best
      const remaining = timerRemaining(timer, now)
      if (remaining <= 0) return best
      if (best === null || remaining < timerRemaining(best, now)) return timer
      return best
    }, null)

    let nextPill = null
    if (next !== null) {
      const nextZone = next.zone || 'local'
      const nextParts = zoneParts(nextZone, next.nextAt)
      const nextClock = formatClock(nextParts, ui.clockHour12, false)
      const nextZoneName = nextZone === 'local' ? '' : cityInfo(nextZone).name + ' · '
      nextPill = nextZoneName + zoneDayText(nextZone, next.nextAt, now) + ' ' + nextClock.main
    }

    const hero = React.createElement('section', {
      className: 'ac-hero',
      'data-has-bg': 'true',
    },
      React.createElement(BackgroundLayer, { background: data?.background || DEFAULT_BACKGROUND }),
      React.createElement('div', { className: 'ac-heroRow' },
        React.createElement('div', { className: 'ac-heroDial' },
          React.createElement(ClockFace, {
            now,
            zone: 'local',
            size: 168,
            hour12: ui.clockHour12,
            showSeconds: ui.clockSeconds,
          })),
        React.createElement('div', { className: 'ac-heroInfo' },
          React.createElement('div', { className: 'ac-clockRow' },
            React.createElement('div', { className: 'ac-clock' }, clock.main),
            clock.seconds !== '' ? React.createElement('div', { className: 'ac-seconds' }, clock.seconds) : null,
            clock.suffix !== '' ? React.createElement('div', { className: 'ac-suffix' }, clock.suffix) : null),
          React.createElement('div', { className: 'ac-date' }, dateText(now) + ' · ' + offsetOf('local', now)),
          next === null
            ? React.createElement('div', { className: 'ac-next' }, React.createElement(IconClock, { size: 13 }), '还没有开启的闹钟')
            : React.createElement('div', { className: 'ac-next' },
              React.createElement(IconBell, { size: 13 }),
              React.createElement('span', { className: 'ac-nextPill' }, nextPill),
              React.createElement('span', { className: 'ac-nextLabel' }, next.label),
              React.createElement('span', null, remainingText(next.nextAt - now))),
          activeTimer === null ? null : React.createElement('div', { className: 'ac-next ac-timerPill' },
            React.createElement(IconTimer, { size: 13 }),
            React.createElement('span', { className: 'ac-nextPill' }, '倒计时 ' + durationClock(timerRemaining(activeTimer, now))),
            React.createElement('span', { className: 'ac-nextLabel' }, activeTimer.label),
            React.createElement('button', {
              type: 'button',
              className: 'ac-linkBtn',
              onClick: () => setView('timer'),
            }, activeTimer.paused === true ? '已暂停 · 查看' : '查看')))))

    const rows = alarms.length === 0
      ? React.createElement('div', { className: 'ac-empty' },
        React.createElement(IconBell, { size: 26 }),
        React.createElement('div', { className: 'ac-emptyTitle' }, '还没有闹钟'),
        React.createElement('div', { className: 'ac-emptyHint' }, '点「新建闹钟」，或者直接跟模型说「明早七点叫我」。'),
        React.createElement('button', {
          type: 'button',
          className: 'ac-primary',
          onClick: () => { ui.editor = { alarm: null }; emit() },
        }, React.createElement(IconPlus, { size: 14 }), '新建第一个闹钟'))
      : alarms.map((alarm) => React.createElement(AlarmRow, { key: alarm.id, alarm, now }))

    return React.createElement(React.Fragment, null,
      hero,
      React.createElement('div', { className: 'ac-sectionHead' },
        React.createElement('span', { className: 'ac-sectionTitle' }, '我的闹钟'),
        React.createElement('span', { className: 'ac-sectionHint' }, alarms.length + ' 个'),
        React.createElement('div', { className: 'ac-sectionActions' },
          React.createElement('button', {
            type: 'button',
            className: 'ac-primary',
            onClick: () => { ui.editor = { alarm: null }; emit() },
          }, React.createElement(IconPlus, { size: 14 }), '新建闹钟'))),
      React.createElement('div', { className: 'ac-list' }, rows))
  }

  // -------------------------------------------------------------------------
  // 单页：时钟区 + 统一卡片区
  // -------------------------------------------------------------------------

  function AlarmCard({ alarm, now, size = 'm', dragKey = '', dragProps = null }) {
    const zone = alarm.zone || 'local'
    const zoneInfo = cityInfo(zone)
    const background = alarm.background || null
    const ringing = ui.ringing !== null && ui.ringing.alarmId === alarm.id
    let nextText = '已关闭'
    if (alarm.missedAt !== null && alarm.missedAt !== undefined && !alarm.enabled) {
      nextText = '已错过'
    } else if (!alarm.enabled) {
      nextText = '已关闭'
    } else if (alarm.snoozedUntil !== null && alarm.snoozedUntil !== undefined) {
      nextText = '贪睡中 · ' + hm(alarm.snoozedUntil) + ' 再响'
    } else if (alarm.nextAt !== null && alarm.nextAt !== undefined) {
      nextText = remainingText(alarm.nextAt - now)
    }
    const meta = [
      alarm.repeatLabel,
      zone === 'local' ? null : zoneInfo.name,
      alarm.remindBeforeMinutes > 0 ? '提前 ' + alarm.remindBeforeMinutes + ' 分钟' : null,
    ].filter(Boolean).join(' · ')

    return React.createElement('div', {
      className: 'ac-card ac-alarmCard',
      'data-size': size,
      'data-disabled': alarm.enabled ? 'false' : 'true',
      'data-has-bg': background === null ? 'false' : 'true',
      role: 'button',
      tabIndex: 0,
      draggable: true,
      'data-dragging': ui.draggingKey === dragKey ? 'true' : 'false',
      'aria-label': '闹钟 ' + alarm.time + ' ' + alarm.label + (alarm.enabled ? '' : '（已关闭）'),
      onClick: () => { if (ui.draggingKey !== null || Date.now() < ui.suppressClickUntil) return; ui.editor = { alarm }; emit() },
      onKeyDown: (event) => {
        if (event.target !== event.currentTarget) return
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          ui.editor = { alarm }
          emit()
        }
      },
      onDragStart: (event) => { if (dragProps) dragProps.onDragStart(event, dragKey) },
      onDragOver: (event) => { if (dragProps) dragProps.onDragOver(event) },
      onDrop: (event) => { if (dragProps) dragProps.onDrop(event, dragKey) },
      onDragEnd: () => { if (dragProps) dragProps.onDragEnd() },
    },
      background === null ? null : React.createElement(BackgroundLayer, { background }),
      React.createElement('span', { className: 'ac-cardShade', 'data-kind': background === null ? 'plain' : 'image' }),
      React.createElement('div', { className: 'ac-cardInner' },
        React.createElement('div', { className: 'ac-alarmTop' },
          React.createElement('span', {
            className: 'ac-dragHandle',
            title: '拖动排序',
            'aria-hidden': 'true',
            draggable: true,
          }, '⠿'),
          React.createElement('div', { className: 'ac-alarmLabel' },
            React.createElement(IconBell, { size: 14, filled: true }),
            alarm.label,
            zone === 'local' ? null : React.createElement('span', { className: 'ac-badge' }, zoneInfo.name),
            ringing ? React.createElement('span', { className: 'ac-badge' }, '响铃中') : null),
          React.createElement(Toggle, {
            checked: alarm.enabled,
            label: (alarm.enabled ? '关闭' : '开启') + '「' + alarm.label + '」',
            onChange: (next) => toggleAlarm(alarm, next),
          })),
        React.createElement('div', { className: 'ac-alarmTime' }, alarm.time),
        React.createElement('div', { className: 'ac-alarmMeta' }, meta),
        React.createElement('div', { className: 'ac-alarmNext' },
          React.createElement(IconClock, { size: 12 }),
          React.createElement('span', null, nextText))))
  }

  function ClockSection() {
    useStore()
    const now = useNow()
    const localParts = zoneParts('local', now)
    const localInfo = cityInfo('local')
    const localClock = formatClock(localParts, ui.clockHour12, ui.clockSeconds)
    const zones = ui.worldZones

    const zoneCards = zones.map((zone) => {
      const info = cityInfo(zone)
      const parts = zoneParts(zone, now)
      const clock = formatClock(parts, ui.clockHour12, false)
      return React.createElement('div', { key: zone, className: 'ac-clockZone' },
        React.createElement('div', { className: 'ac-clockZoneCity' }, info.name),
        React.createElement(ClockFace, {
          now,
          zone,
          size: 76,
          mini: true,
          hour12: ui.clockHour12,
          showSeconds: false,
        }),
        React.createElement('div', { className: 'ac-clockZoneTime' }, clock.main + (clock.suffix === '' ? '' : ' ' + clock.suffix)),
        React.createElement('div', { className: 'ac-clockZoneDate' }, parts.m + ' 月 ' + parts.d + ' 日 · 周' + WEEK[parts.weekday]),
        React.createElement('div', { className: 'ac-clockZoneGmt' }, offsetOf(zone, now)),
        React.createElement('button', {
          type: 'button',
          className: 'ac-clockZoneRemove',
          title: '移除 ' + info.title,
          'aria-label': '移除 ' + info.title,
          onClick: () => removeWorldClock(zone),
        }, React.createElement(IconClose, { size: 11 })))
    })

    return React.createElement(React.Fragment, null,
      React.createElement('div', { className: 'ac-sectionHead ac-clockHead' },
        React.createElement('span', { className: 'ac-sectionTitle' }, '时钟'),
        React.createElement('span', { className: 'ac-sectionHint' }, '本地大表盘 + 其他时区并排对比'),
        React.createElement('div', { className: 'ac-sectionActions' },
          React.createElement('button', {
            type: 'button',
            className: 'ac-formatSwitch',
            role: 'switch',
            'aria-checked': ui.clockHour12 ? 'true' : 'false',
            title: '切换 24 / 12 小时制',
            onClick: () => setClockPref({ clockHour12: !ui.clockHour12 }),
          },
            React.createElement('span', { className: 'ac-formatOption', 'data-active': ui.clockHour12 ? 'false' : 'true' }, '24H'),
            React.createElement('span', { className: 'ac-formatTrack' },
              React.createElement('span', { className: 'ac-formatKnob' })),
            React.createElement('span', { className: 'ac-formatOption', 'data-active': ui.clockHour12 ? 'true' : 'false' }, '12H')),
          React.createElement('button', {
            type: 'button',
            className: 'ac-chip',
            'data-active': ui.clockSeconds ? 'true' : 'false',
            'aria-pressed': ui.clockSeconds ? 'true' : 'false',
            onClick: () => setClockPref({ clockSeconds: !ui.clockSeconds }),
          }, '秒'))),
      React.createElement('section', {
        className: 'ac-clockBoard',
        style: { '--ac-clock-alpha': String(ui.pageTone.clockOpacity) },
      },
        React.createElement('div', { className: 'ac-clockLocal' },
          React.createElement('div', { className: 'ac-clockLocalDial' },
            React.createElement(ClockFace, {
              now,
              zone: 'local',
              size: 158,
              hour12: ui.clockHour12,
              showSeconds: ui.clockSeconds,
            })),
          React.createElement('div', { className: 'ac-clockLocalInfo' },
            React.createElement('div', { className: 'ac-clockLocalCity' },
              localInfo.title,
              React.createElement('span', { className: 'ac-badge' }, '默认')),
            React.createElement('div', { className: 'ac-clockLocalTime' },
              React.createElement('span', { className: 'ac-clockLocalMain' }, localClock.main),
              localClock.seconds !== '' ? React.createElement('span', { className: 'ac-clockLocalSeconds' }, localClock.seconds) : null,
              localClock.suffix !== '' ? React.createElement('span', { className: 'ac-clockLocalSuffix' }, localClock.suffix) : null),
            React.createElement('div', { className: 'ac-clockLocalDate' },
              localParts.m + ' 月 ' + localParts.d + ' 日 · 周' + WEEK[localParts.weekday]),
            React.createElement('div', { className: 'ac-clockLocalGmt' }, offsetOf('local', now) + ' · ' + LOCAL_ZONE))),
        React.createElement('div', { className: 'ac-clockZones' }, zoneCards),
        React.createElement('button', {
          type: 'button',
          className: 'ac-clockAdd',
          onClick: openCityPicker,
        },
          React.createElement('span', { className: 'ac-clockAddPlus' }, '+'),
          React.createElement('span', null, '添加时区'))))
  }

  function HomeView() {
    useStore()
    const now = useNow()
    const data = ui.data
    const alarms = Array.isArray(data?.alarms) ? data.alarms : []
    const timers = Array.isArray(data?.timers) ? data.timers : []
    const timerCards = Array.isArray(data?.timerCards) ? data.timerCards : []
    const activeTimers = timers.filter((timer) => timer.fired !== true)
    const size = ui.cardSize
    const filter = ui.cardFilter

    const alarmsOn = alarms.filter((alarm) => alarm.enabled !== false)
      .sort((a, b) => (a.nextAt === null || a.nextAt === undefined ? Number.MAX_SAFE_INTEGER : a.nextAt)
        - (b.nextAt === null || b.nextAt === undefined ? Number.MAX_SAFE_INTEGER : b.nextAt))
    const alarmsOff = alarms.filter((alarm) => alarm.enabled === false)
    const running = activeTimers.slice().sort((a, b) => timerRemaining(a, now) - timerRemaining(b, now))
    const cards = timerCards.slice().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
    const missedAlarms = alarms.filter((alarm) => alarm.missedAt !== null && alarm.missedAt !== undefined)

    const counts = {
      all: alarms.length + activeTimers.length + timerCards.length,
      alarm: alarms.length,
      timer: timerCards.length + activeTimers.length,
      running: activeTimers.length,
      off: alarmsOff.length,
      missed: missedAlarms.length,
    }

    const openAlarm = () => { ui.newMenuOpen = false; ui.editor = { alarm: null }; emit() }
    const openCard = () => { ui.newMenuOpen = false; ui.timerCardEditor = { card: null }; emit() }

    async function addSamples() {
      const cardsToAdd = [
        { label: '番茄钟', minutes: 25, sound: { kind: 'builtin', id: 'chime' }, remindBeforeMinutes: 5 },
        { label: '泡面', minutes: 5, sound: { kind: 'builtin', id: 'marimba' }, remindBeforeMinutes: 0 },
        { label: '午休', minutes: 20, sound: { kind: 'builtin', id: 'sunrise' }, remindBeforeMinutes: 5 },
      ]
      try {
        for (const card of cardsToAdd) await rpc('/timer-cards', card)
        await rpc('/alarms', {
          time: '07:30',
          label: '早起',
          repeat: 'weekdays',
          sound: { kind: 'builtin', id: 'chime' },
          remindBeforeMinutes: 10,
          enabled: false,
        })
        toast('示例卡片已添加')
      } catch (error) {
        toast(error?.message || String(error), 'error')
      }
    }

    async function clearMissed() {
      if (missedAlarms.length === 0) return
      if (typeof window !== 'undefined' && typeof window.confirm === 'function'
        && !window.confirm('清理 ' + missedAlarms.length + ' 个已错过的一次性闹钟？')) return
      try {
        for (const alarm of missedAlarms) await rpc('/alarms/delete', { id: alarm.id })
        toast('已清理 ' + missedAlarms.length + ' 个已错过闹钟')
      } catch (error) {
        toast(error?.message || String(error), 'error')
      }
    }

    const items = []
    for (const timer of running) {
      items.push({ key: 'timer:' + timer.id, kind: 'timer', timer, enabled: true, missed: false })
    }
    for (const alarm of alarmsOn) {
      items.push({ key: 'alarm:' + alarm.id, kind: 'alarm', alarm, enabled: true, missed: false })
    }
    for (const card of cards) {
      items.push({ key: 'card:' + card.id, kind: 'card', card, enabled: true, missed: false })
    }
    for (const alarm of alarmsOff) {
      const missed = alarm.missedAt !== null && alarm.missedAt !== undefined
      items.push({ key: 'alarm:' + alarm.id, kind: 'alarm', alarm, enabled: false, missed })
    }

    const allKeys = items.map((item) => item.key)
    const order = cardOrderFor(allKeys)
    items.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))

    const matchesFilter = (item) => {
      if (filter === 'all') return true
      if (filter === 'alarm') return item.kind === 'alarm'
      if (filter === 'timer') return item.kind === 'timer' || item.kind === 'card'
      if (filter === 'running') return item.kind === 'timer'
      if (filter === 'off') return item.kind === 'alarm' && item.enabled === false
      if (filter === 'missed') return item.kind === 'alarm' && item.missed === true
      return true
    }

    function onDragStart(event, key) {
      const target = event.target
      const handle = target && typeof target.closest === 'function' ? target.closest('.ac-dragHandle') : null
      if (handle === null) {
        event.preventDefault()
        return
      }
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move'
        try { event.dataTransfer.setData('text/plain', key) } catch { /* 忽略 */ }
      }
      ui.draggingKey = key
      emit()
    }
    function onDragOver(event) {
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
    }
    function onDrop(event, targetKey) {
      event.preventDefault()
      let sourceKey = ui.draggingKey
      if (event.dataTransfer) {
        try { sourceKey = event.dataTransfer.getData('text/plain') || sourceKey } catch { /* 忽略 */ }
      }
      ui.draggingKey = null
      if (sourceKey) {
        ui.suppressClickUntil = Date.now() + 220
        moveCard(sourceKey, targetKey, allKeys)
      } else emit()
    }
    function onDragEnd() {
      if (ui.draggingKey !== null) {
        ui.draggingKey = null
        emit()
      }
    }
    const dragProps = { onDragStart, onDragOver, onDrop, onDragEnd }

    const visibleItems = items.filter(matchesFilter)
    const nodes = visibleItems.map((item) => {
      if (item.kind === 'timer') {
        return React.createElement(ActiveTimerCard, {
          key: item.key,
          timer: item.timer,
          now,
          size,
          dragKey: item.key,
          dragProps,
        })
      }
      if (item.kind === 'alarm') {
        return React.createElement(AlarmCard, {
          key: item.key,
          alarm: item.alarm,
          now,
          size,
          dragKey: item.key,
          dragProps,
        })
      }
      return React.createElement(TimerCardTile, {
        key: item.key,
        card: item.card,
        size,
        dragKey: item.key,
        dragProps,
        onStart: () => startTimerCard(item.card),
        onEdit: () => { ui.timerCardEditor = { card: item.card }; emit() },
      })
    })

    const emptyAll = counts.all === 0
    const emptyNode = emptyAll
      ? React.createElement('div', { className: 'ac-empty' },
        React.createElement(IconTimer, { size: 26 }),
        React.createElement('div', { className: 'ac-emptyTitle' }, '还没有卡片'),
        React.createElement('div', { className: 'ac-emptyHint' }, '先建一个闹钟或倒计时卡片；也可以一键添加一组示例数据。'),
        React.createElement('div', { className: 'ac-emptyActions' },
          React.createElement('button', {
            type: 'button',
            className: 'ac-primary',
            onClick: addSamples,
          }, React.createElement(IconPlus, { size: 14 }), '添加示例数据'),
          React.createElement('button', {
            type: 'button',
            className: 'ac-ghost',
            onClick: openAlarm,
          }, '新建闹钟'),
          React.createElement('button', {
            type: 'button',
            className: 'ac-ghost',
            onClick: openCard,
          }, '新建卡片')))
      : React.createElement('div', { className: 'ac-empty' },
        React.createElement(IconTimer, { size: 26 }),
        React.createElement('div', { className: 'ac-emptyTitle' }, '这个筛选下没有内容'),
        React.createElement('div', { className: 'ac-emptyHint' }, '切换上面的筛选看看，或者新建一个。'))

    const newCardTile = React.createElement('div', { className: 'ac-newCardWrap', key: 'new-card' },
      React.createElement('button', {
        type: 'button',
        className: 'ac-newCard',
        onClick: toggleNewMenu,
        'aria-haspopup': 'menu',
        'aria-expanded': ui.newMenuOpen ? 'true' : 'false',
      },
        React.createElement('span', { className: 'ac-newCardPlus' }, '+'),
        React.createElement('span', { className: 'ac-newCardLabel' }, '新建'),
        React.createElement('span', { className: 'ac-newCardHint' }, '闹钟 / 倒计时')),
      ui.newMenuOpen ? React.createElement('div', {
        className: 'ac-newMenu ac-newCardMenu',
        role: 'menu',
      },
        React.createElement('button', {
          type: 'button',
          role: 'menuitem',
          onClick: openAlarm,
        }, React.createElement(IconBell, { size: 14 }), '新建闹钟'),
        React.createElement('button', {
          type: 'button',
          role: 'menuitem',
          onClick: openCard,
        }, React.createElement(IconTimer, { size: 14 }), '新建倒计时卡片')) : null)

    return React.createElement(React.Fragment, null,
      React.createElement(ClockSection),
      React.createElement('div', { className: 'ac-sectionHead ac-cardsHead' },
        React.createElement('span', { className: 'ac-sectionTitle' }, '卡片时刻'),
        React.createElement('span', { className: 'ac-sectionHint' }, counts.all + ' 个'),
        React.createElement('div', { className: 'ac-filters' },
          CARD_FILTERS.map(([value, label]) => React.createElement('button', {
            key: value,
            type: 'button',
            className: 'ac-chip',
            'data-active': filter === value ? 'true' : 'false',
            'aria-pressed': filter === value ? 'true' : 'false',
            onClick: () => setCardFilter(value),
          }, label, React.createElement('span', { className: 'ac-chipCount' }, counts[value])))),
        missedAlarms.length > 0 ? React.createElement('button', {
          type: 'button',
          className: 'ac-linkBtn ac-cleanMissed',
          onClick: clearMissed,
        }, '清理已错过') : null,
        React.createElement('div', { className: 'ac-cardTools' },
          React.createElement('div', { className: 'ac-sizes', role: 'group', 'aria-label': '卡片大小' },
            CARD_SIZES.map(([value, label]) => React.createElement('button', {
              key: value,
              type: 'button',
              className: 'ac-sizeBtn',
              'data-active': size === value ? 'true' : 'false',
              'aria-pressed': size === value ? 'true' : 'false',
              onClick: () => setCardSize(value),
            }, label))))),
      nodes.length === 0
        ? emptyNode
        : React.createElement('div', { className: 'ac-cardGrid', 'data-size': size }, nodes.concat(newCardTile)),
      ui.newMenuOpen ? React.createElement('div', {
        className: 'ac-menuScrim',
        onClick: () => { ui.newMenuOpen = false; emit() },
      }) : null)
  }

  // =========================================================================
  // 1.0 Moonlit dashboard
  // =========================================================================

  const MC_FILTERS = [['all', '全部'], ['alarm', '闹钟'], ['timer', '倒计时'], ['tools', '工具']]
  const MC_TABS = [['clock', '时钟'], ['local', '本地大表盘'], ['zones', '其他时区对照']]
  const MC_NOISE_TYPES = [['white', '白噪音'], ['pink', '粉噪音'], ['brown', '棕噪音']]

  function mcAlarmTime(value, hour12) {
    const [h, m] = String(value || '00:00').split(':').map(Number)
    if (!hour12) return { main: String(value || '00:00'), suffix: '' }
    return { main: pad2(h % 12 || 12) + ':' + pad2(m), suffix: h >= 12 ? 'PM' : 'AM' }
  }

  function mcScroll(id) {
    try {
      const node = typeof document !== 'undefined' ? document.getElementById(id) : null
      if (node && typeof node.scrollIntoView === 'function') node.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } catch { /* 忽略 */ }
  }

  function McSwitch({ checked, label, onChange }) {
    return React.createElement('button', {
      type: 'button',
      className: 'mc-switch',
      role: 'switch',
      'aria-checked': checked ? 'true' : 'false',
      'aria-label': label,
      'data-on': checked ? 'true' : 'false',
      onClick: (event) => { event.stopPropagation(); onChange(!checked) },
    })
  }

  function McAlarmRow({ alarm, now, hour12, onOpen, onToggle }) {
    const zone = alarm.zone || 'local'
    const zoneInfo = cityInfo(zone)
    const time = mcAlarmTime(alarm.time, hour12)
    const meta = [
      alarm.label,
      alarm.repeatLabel,
      zone === 'local' ? null : zoneInfo.name,
      alarm.remindBeforeMinutes > 0 ? '提前 ' + alarm.remindBeforeMinutes + ' 分钟' : null,
    ].filter(Boolean).join(' · ')
    const missed = alarm.missedAt !== null && alarm.missedAt !== undefined
    const next = alarm.enabled && alarm.nextAt !== null && alarm.nextAt !== undefined
      ? remainingText(alarm.nextAt - now)
      : null
    return React.createElement('div', {
      className: 'mc-alarmRow',
      'data-enabled': alarm.enabled ? 'true' : 'false',
      role: 'button',
      tabIndex: 0,
      'aria-label': '闹钟 ' + alarm.time + ' ' + alarm.label,
      onClick: onOpen,
      onKeyDown: (event) => {
        if (event.target !== event.currentTarget) return
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpen() }
      },
    },
      React.createElement('span', {
        className: 'mc-accent',
        style: { background: alarm.enabled ? 'linear-gradient(#b8a9ff,#8fc5ff)' : 'rgba(166,182,214,.5)' },
      }),
      React.createElement('span', { className: 'mc-alarmIcon' }, alarm.enabled ? '☀' : '☾'),
      React.createElement('div', { className: 'mc-alarmMain' },
        React.createElement('div', { className: 'mc-alarmTime' },
          time.main,
          time.suffix === '' ? null : React.createElement('small', null, time.suffix),
          missed ? React.createElement('span', { className: 'mc-badge', 'data-kind': 'warn' }, '已错过') : null,
          next !== null ? React.createElement('span', { className: 'mc-badge' }, next) : null),
        React.createElement('div', { className: 'mc-alarmMeta' }, meta)),
      React.createElement(McSwitch, {
        checked: alarm.enabled,
        label: (alarm.enabled ? '关闭' : '开启') + '「' + alarm.label + '」',
        onChange: (nextValue) => onToggle(nextValue),
      }))
  }

  function McWorldPanel({ data, now }) {
    useStore()
    const zones = ui.worldZones
    const localParts = zoneParts('local', now)
    const localClock = formatClock(localParts, ui.clockHour12, ui.clockSeconds)
    const localInfo = cityInfo('local')
    return React.createElement('section', { className: 'mc-world mc-glass', id: 'mc-world', 'aria-label': '世界时钟' },
      React.createElement('div', { className: 'mc-local' },
        React.createElement('div', { className: 'mc-localDial' },
          React.createElement(ClockFace, {
            now, zone: 'local', size: 170, hour12: ui.clockHour12, showSeconds: ui.clockSeconds,
          })),
        React.createElement('div', { className: 'mc-localInfo' },
          React.createElement('div', { className: 'mc-eyebrow' },
            '⌖ 本地 · ' + localInfo.name,
            React.createElement('span', { className: 'mc-badge' }, '默认')),
          React.createElement('div', { className: 'mc-localTime' },
            localClock.main,
            localClock.seconds !== '' ? React.createElement('small', null, localClock.seconds) : null,
            localClock.suffix !== '' ? React.createElement('small', null, localClock.suffix) : null),
          React.createElement('div', { className: 'mc-localDate' },
            localParts.m + '月' + localParts.d + '日 · 周' + WEEK[localParts.weekday]),
          React.createElement('div', { className: 'mc-localZone' },
            offsetOf('local', now) + ' · ' + LOCAL_ZONE))),
      zones.map((zone) => {
        const info = cityInfo(zone)
        const parts = zoneParts(zone, now)
        const clock = formatClock(parts, ui.clockHour12, false)
        return React.createElement('div', { className: 'mc-city', key: zone },
          React.createElement('div', { className: 'mc-cityName' }, info.name),
          React.createElement('div', { className: 'mc-cityDial' },
            React.createElement(ClockFace, {
              now, zone, size: 74, mini: true, hour12: ui.clockHour12, showSeconds: false,
            })),
          React.createElement('div', { className: 'mc-cityTime' },
            clock.main,
            clock.suffix === '' ? null : React.createElement('small', { style: { fontSize: 10, marginLeft: 3 } }, clock.suffix)),
          React.createElement('div', { className: 'mc-cityDate' }, parts.m + '/' + parts.d + ' 周' + WEEK[parts.weekday]),
          React.createElement('div', { className: 'mc-cityZone' }, offsetOf(zone, now)),
          React.createElement('button', {
            type: 'button',
            className: 'mc-cityRemove',
            title: '移除 ' + info.name,
            'aria-label': '移除 ' + info.name,
            onClick: (event) => { event.stopPropagation(); removeWorldClock(zone) },
          }, React.createElement(IconClose, { size: 11 })))
      }),
      React.createElement('button', {
        type: 'button',
        className: 'mc-addCity',
        onClick: openCityPicker,
      },
        React.createElement('span', { className: 'mc-addCircle' }, '+'),
        React.createElement('span', null, '添加时区')))
  }

  function McStopwatchCard() {
    useStore()
    const [, force] = React.useState(0)
    React.useEffect(() => {
      if (!ui.stopwatch.running) return undefined
      const timer = setInterval(() => force((n) => n + 1), 40)
      return () => clearInterval(timer)
    }, [ui.stopwatch.running, ui.stopwatch.startAt])
    return React.createElement('article', { className: 'mc-mini mc-glass', id: 'mc-stopwatch' },
      React.createElement('div', { className: 'mc-panelHead' },
        React.createElement('div', { className: 'mc-panelTitle' },
          React.createElement(IconStopwatch, { size: 17 }),
          '秒表'),
        React.createElement('span', { className: 'mc-count' }, '精确计时')),
      React.createElement('div', { className: 'mc-stopwatch' },
        React.createElement('div', { className: 'mc-stopwatchTime' }, formatStopwatch(stopwatchElapsed())),
        React.createElement('div', { className: 'mc-timerControls' },
          React.createElement('button', {
            type: 'button', className: 'mc-primary', onClick: toggleStopwatch,
          }, ui.stopwatch.running ? React.createElement(IconPause, { size: 12 }) : React.createElement(IconPlay, { size: 12 }),
            ui.stopwatch.running ? '暂停' : (ui.stopwatch.elapsedMs > 0 ? '继续' : '开始')),
          React.createElement('button', {
            type: 'button', className: 'mc-secondary', onClick: resetStopwatch,
          }, React.createElement(IconRestore, { size: 12 }), '重置'))))
  }

  function McTipCard({ alarms, now }) {
    const next = alarms.filter((alarm) => alarm.enabled && alarm.nextAt !== null && alarm.nextAt !== undefined)
      .sort((a, b) => a.nextAt - b.nextAt)[0] || null
    return React.createElement('article', { className: 'mc-mini mc-glass' },
      React.createElement('div', { className: 'mc-panelHead' },
        React.createElement('div', { className: 'mc-panelTitle' },
          React.createElement(IconClock, { size: 17 }),
          '今日提示'),
        React.createElement('span', { className: 'mc-count' }, '轻量提醒')),
      React.createElement('p', { className: 'mc-tipText' }, '把重要的时间留给重要的事。'),
      next === null
        ? null
        : React.createElement('div', { className: 'mc-tipNext' },
            '下一个：' + hm(next.nextAt) + ' · ' + next.label),
      React.createElement('button', {
        type: 'button',
        className: 'mc-secondary',
        onClick: () => { startFocus(25) },
      }, '开启 25 分钟专注'))
  }

  function McThemePopover({ data }) {
    const wallpapers = Array.isArray(data?.wallpapers) ? data.wallpapers : []
    const current = data?.background
    return React.createElement(React.Fragment, null,
      React.createElement('div', {
        className: 'mc-themeScrim',
        onClick: () => { ui.themeOpen = false; emit() },
      }),
      React.createElement('div', { className: 'mc-themePop mc-glass', role: 'dialog', 'aria-label': '背景主题' },
        React.createElement('div', { className: 'mc-panelTitle', style: { padding: '3px 6px 9px' } },
          React.createElement(IconPalette, { size: 16 }), '选择背景主题'),
        wallpapers.length === 0
          ? React.createElement('div', { className: 'mc-hint', style: { padding: '2px 6px 8px' } }, '内置壁纸需要重启 DSH 更新 Host 后可用。')
          : null,
        wallpapers.map((paper) => React.createElement('button', {
          key: paper.id,
          type: 'button',
          className: 'mc-themeChoice',
          'data-active': current?.kind === 'wallpaper' && current.id === paper.id ? 'true' : 'false',
          onClick: () => { applyTheme(paper.id) },
        },
          React.createElement('span', { className: 'mc-swatch', style: { backgroundImage: 'url("' + paper.thumb + '")' } }),
          React.createElement('span', null, paper.name))),
        React.createElement('button', {
          type: 'button',
          className: 'mc-themeChoice mc-themeMore',
          onClick: () => { ui.themeOpen = false; ui.backgroundOpen = true; emit() },
        }, React.createElement(IconImage, { size: 15 }), '更多图片 / 上传')))
  }

  function McLibraryDialog({ data, now }) {
    useStore()
    const timers = Array.isArray(data?.timers) ? data.timers.filter((timer) => timer.fired !== true) : []
    const cards = Array.isArray(data?.timerCards) ? data.timerCards : []
    return React.createElement('div', {
      className: 'mc-scrim',
      onMouseDown: (event) => {
        if (event.target === event.currentTarget) { ui.timerLibraryOpen = false; emit() }
      },
    }, React.createElement('div', { className: 'mc-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': '计时器' },
      React.createElement('div', { className: 'mc-modalHead' },
        React.createElement('div', null,
          React.createElement('h3', { style: { margin: 0 } }, '计时器'),
          React.createElement('div', { className: 'mc-modalSub' }, '进行中的倒计时与可复用计时卡。')),
        React.createElement('button', {
          type: 'button', className: 'mc-modalClose', 'aria-label': '关闭',
          onClick: () => { ui.timerLibraryOpen = false; emit() },
        }, React.createElement(IconClose, { size: 15 }))),
      React.createElement('div', { className: 'mc-librarySection' },
        React.createElement('div', { className: 'mc-libraryLabel' }, '进行中'),
        timers.length === 0
          ? React.createElement('div', { className: 'mc-hint' }, '目前没有运行中的倒计时。')
          : timers.map((timer) => React.createElement('div', { className: 'mc-libraryRow', key: timer.id },
            React.createElement('div', { className: 'mc-libraryMain' },
              React.createElement('div', { className: 'mc-libraryTitle' }, timer.label),
              React.createElement('div', { className: 'mc-libraryMeta' },
                durationClock(timerRemaining(timer, now)) + (timer.paused ? ' · 已暂停' : ' · 进行中'))),
            React.createElement('button', {
              type: 'button', className: 'mc-secondary',
              onClick: () => timerAction(timer.paused ? 'resume' : 'pause', { id: timer.id }, timer.paused ? '已继续' : '已暂停'),
            }, timer.paused ? '继续' : '暂停'),
            React.createElement('button', {
              type: 'button', className: 'mc-secondary',
              onClick: () => timerAction('cancel', { id: timer.id }, '已取消倒计时'),
            }, '取消')))),
      React.createElement('div', { className: 'mc-librarySection' },
        React.createElement('div', { className: 'mc-libraryLabel' }, '计时卡片'),
        cards.length === 0
          ? React.createElement('div', { className: 'mc-hint' }, '还没有计时卡片。')
          : cards.map((card) => React.createElement('div', { className: 'mc-libraryRow', key: card.id },
            React.createElement('div', { className: 'mc-libraryMain' },
              React.createElement('div', { className: 'mc-libraryTitle' }, card.label),
              React.createElement('div', { className: 'mc-libraryMeta' }, durationShort(card.totalMs))),
            React.createElement('button', {
              type: 'button', className: 'mc-primary',
              onClick: () => { startTimerCard(card); ui.timerLibraryOpen = false; emit() },
            }, React.createElement(IconPlay, { size: 11 }), '开始'),
            React.createElement('button', {
              type: 'button', className: 'mc-secondary',
              onClick: () => { ui.timerLibraryOpen = false; ui.timerCardEditor = { card }; emit() },
            }, '编辑')))),
      React.createElement('button', {
        type: 'button', className: 'mc-addAlarm', style: { marginTop: 14, maxWidth: 180 },
        onClick: () => { ui.timerLibraryOpen = false; ui.timerCardEditor = { card: null }; emit() },
      }, '＋ 新建计时卡片')))
  }

  function McNoiseDialog() {
    useStore()
    const noise = ui.noise
    return React.createElement('div', {
      className: 'mc-scrim',
      onMouseDown: (event) => {
        if (event.target === event.currentTarget) { ui.noiseOpen = false; emit() }
      },
    }, React.createElement('div', { className: 'mc-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': '白噪音' },
      React.createElement('div', { className: 'mc-modalHead' },
        React.createElement('div', null,
          React.createElement('h3', { style: { margin: 0 } }, '白噪音'),
          React.createElement('div', { className: 'mc-modalSub' }, '用 Web Audio 生成，不依赖音频文件；离开页面会停止。')),
        React.createElement('button', {
          type: 'button', className: 'mc-modalClose', 'aria-label': '关闭',
          onClick: () => { ui.noiseOpen = false; emit() },
        }, React.createElement(IconClose, { size: 15 }))),
      React.createElement('div', { className: 'mc-noiseOptions' },
        MC_NOISE_TYPES.map(([value, label]) => React.createElement('button', {
          key: value,
          type: 'button',
          className: 'mc-noiseType',
          'data-active': noise.type === value ? 'true' : 'false',
          onClick: () => setNoiseType(value),
        }, label))),
      React.createElement('div', { className: 'mc-toggleLine' },
        React.createElement('span', null, '音量'),
        React.createElement('span', null, Math.round(noise.volume * 100) + '%')),
      React.createElement('input', {
        type: 'range', className: 'mc-range', min: 0, max: 100, step: 1,
        value: Math.round(noise.volume * 100),
        'aria-label': '白噪音音量',
        onChange: (event) => setNoiseVolume(Number(event.target.value) / 100),
      }),
      React.createElement('div', { className: 'mc-timerControls', style: { marginTop: 12 } },
        React.createElement('button', {
          type: 'button', className: 'mc-primary',
          onClick: () => { if (noise.playing) stopNoise(); else startNoise() },
        }, noise.playing ? React.createElement(IconPause, { size: 12 }) : React.createElement(IconPlay, { size: 12 }),
          noise.playing ? '停止播放' : '开始播放'),
        React.createElement('span', { className: 'mc-hint' }, noise.playing ? '正在播放 ' + (MC_NOISE_TYPES.find(([v]) => v === noise.type) || ['', ''])[1] : '选择噪音类型后开始'))))
  }

  function McAlarmPanel({ alarms, now, hour12, onOpen, onAdd, onToggle, onToggleAll }) {
    const anyEnabled = alarms.some((alarm) => alarm.enabled)
    const list = alarms.slice().sort((a, b) => {
      if (a.enabled !== b.enabled) return a.enabled ? -1 : 1
      const an = a.nextAt === null || a.nextAt === undefined ? Number.MAX_SAFE_INTEGER : a.nextAt
      const bn = b.nextAt === null || b.nextAt === undefined ? Number.MAX_SAFE_INTEGER : b.nextAt
      return an - bn
    })
    return React.createElement('article', { className: 'mc-panel mc-glass', 'data-kind': 'alarm' },
      React.createElement('div', { className: 'mc-panelHead' },
        React.createElement('div', { className: 'mc-panelTitle' },
          React.createElement(IconBell, { size: 17 }),
          '闹钟',
          React.createElement('span', { className: 'mc-count' }, alarms.length + ' 个')),
        React.createElement('button', {
          type: 'button', className: 'mc-iconBtn', title: anyEnabled ? '关闭全部闹钟' : '启用全部闹钟',
          'aria-label': anyEnabled ? '关闭全部闹钟' : '启用全部闹钟',
          onClick: onToggleAll,
        }, React.createElement(IconCheck, { size: 15 }))),
      list.length === 0
        ? React.createElement('div', { className: 'mc-emptyList' }, '还没有闹钟')
        : React.createElement('div', { className: 'mc-alarmList' },
            list.map((alarm) => React.createElement(McAlarmRow, {
              key: alarm.id,
              alarm,
              now,
              hour12,
              onOpen: () => onOpen(alarm),
              onToggle: (next) => onToggle(alarm, next),
            }))),
      React.createElement('button', {
        type: 'button', className: 'mc-addAlarm', onClick: onAdd,
      }, '＋ 添加闹钟'))
  }

  function McTimerPanel({ data, now, onOpenLibrary }) {
    useStore()
    const active = Array.isArray(data?.timers) ? data.timers.filter((timer) => timer.fired !== true) : []
    const timer = active[0] || null
    const cards = Array.isArray(data?.timerCards) ? data.timerCards : []
    const total = timer ? Math.max(1, Number(timer.totalMs) || 1) : 25 * 60_000
    const remain = timer ? timerRemaining(timer, now) : total
    const progress = timer ? clamp(remain / total, 0, 1) : 1
    const circumference = 2 * Math.PI * 70
    const paused = timer?.paused === true
    const hint = timer
      ? (paused ? '已暂停' : (Number.isFinite(timer.endAt) ? '预计 ' + hm(timer.endAt) + ' 结束' : durationShort(total)))
      : '默认 25 分钟'
    return React.createElement('article', { className: 'mc-panel mc-glass', 'data-kind': 'timer' },
      React.createElement('div', { className: 'mc-panelHead' },
        React.createElement('div', { className: 'mc-panelTitle' },
          React.createElement(IconTimer, { size: 17 }),
          '倒计时',
          active.length > 1 ? React.createElement('span', { className: 'mc-count' }, active.length + ' 个进行中') : null),
        React.createElement('button', {
          type: 'button', className: 'mc-iconBtn', title: '管理计时器', 'aria-label': '管理计时器',
          onClick: onOpenLibrary,
        }, React.createElement(IconTimer, { size: 15 }))),
      React.createElement('div', { className: 'mc-timerBody' },
        React.createElement('div', { className: 'mc-ring' },
          React.createElement('svg', { viewBox: '0 0 160 160' },
            React.createElement('circle', { className: 'track', cx: 80, cy: 80, r: 70 }),
            React.createElement('circle', {
              className: 'progress', cx: 80, cy: 80, r: 70,
              strokeDasharray: circumference,
              strokeDashoffset: circumference * (1 - progress),
            })),
          React.createElement('div', { className: 'mc-ringCenter' },
            React.createElement('div', { className: 'mc-timerValue' }, durationClock(remain)),
            React.createElement('div', { className: 'mc-timerState' }, timer ? (paused ? '已暂停' : '正在计时') : '准备就绪'))),
        React.createElement('div', { className: 'mc-timerInfo' },
          React.createElement('div', { className: 'mc-timerName' }, timer?.label || '专注时段'),
          React.createElement('div', { className: 'mc-timerHint' }, hint),
          timer === null
            ? React.createElement('div', { className: 'mc-timerControls' },
                React.createElement('button', {
                  type: 'button', className: 'mc-primary', onClick: () => startFocus(25),
                }, React.createElement(IconPlay, { size: 12 }), '开始'),
                React.createElement('button', {
                  type: 'button', className: 'mc-secondary', onClick: () => toast('已准备 25 分钟专注'),
                }, React.createElement(IconRestore, { size: 12 }), '重置'))
            : React.createElement('div', { className: 'mc-timerControls' },
                React.createElement('button', {
                  type: 'button', className: 'mc-primary',
                  onClick: () => timerAction(paused ? 'resume' : 'pause', { id: timer.id }, paused ? '已继续' : '已暂停'),
                }, paused ? React.createElement(IconPlay, { size: 12 }) : React.createElement(IconPause, { size: 12 }), paused ? '继续' : '暂停'),
                React.createElement('button', {
                  type: 'button', className: 'mc-secondary',
                  onClick: () => timerAction('extend', { id: timer.id, minutes: 1 }, '已加 1 分钟'),
                }, '+1 分钟'),
                React.createElement('button', {
                  type: 'button', className: 'mc-secondary',
                  onClick: () => timerAction('cancel', { id: timer.id }, '已取消倒计时'),
                }, '取消')))),
      React.createElement('div', { className: 'mc-timerCards' },
        cards.slice(0, 3).map((card) => React.createElement('button', {
          key: card.id,
          type: 'button',
          className: 'mc-timerChip',
          title: '开始「' + card.label + '」',
          onClick: () => startTimerCard(card),
        }, card.label + ' · ' + durationShort(card.totalMs))),
        cards.length > 3 ? React.createElement('button', {
          type: 'button', className: 'mc-timerChip', onClick: onOpenLibrary,
        }, '更多…') : null))
  }

  function McToolsPanel({ onOpenLibrary }) {
    useStore()
    return React.createElement('article', { className: 'mc-panel mc-glass', 'data-kind': 'tools' },
      React.createElement('div', { className: 'mc-panelHead' },
        React.createElement('div', { className: 'mc-panelTitle' },
          React.createElement(IconGrid, { size: 17 }),
          '快捷工具'),
        React.createElement('button', {
          type: 'button', className: 'mc-iconBtn', title: '更多工具', 'aria-label': '更多工具',
          onClick: () => toast('更多工具将在后续版本扩展'),
        }, React.createElement(IconPlus, { size: 15 }))),
      React.createElement('div', { className: 'mc-quickGrid' },
        React.createElement('button', {
          type: 'button', className: 'mc-quick', onClick: () => { setMcTab('clock'); mcScroll('mc-world') },
        }, React.createElement(IconGlobe, { size: 21 }), '世界时钟'),
        React.createElement('button', {
          type: 'button', className: 'mc-quick', onClick: () => mcScroll('mc-stopwatch'),
        }, React.createElement(IconStopwatch, { size: 21 }), '秒表'),
        React.createElement('button', {
          type: 'button', className: 'mc-quick', onClick: onOpenLibrary,
        }, React.createElement(IconTimer, { size: 21 }), '计时器'),
        React.createElement('button', {
          type: 'button', className: 'mc-quick', onClick: () => startFocus(25),
        }, React.createElement(IconFocus, { size: 21 }), '专注模式'),
        React.createElement('button', {
          type: 'button', className: 'mc-quick', 'data-on': ui.noise.playing ? 'true' : 'false',
          onClick: () => { ui.noiseOpen = true; emit() },
        }, React.createElement(IconMusic, { size: 21 }), ui.noise.playing ? '白噪音 · 开' : '白噪音'),
        React.createElement('button', {
          type: 'button', className: 'mc-quick', onClick: () => { ui.settingsOpen = true; emit() },
        }, React.createElement(IconSettings, { size: 21 }), '偏好设置')))
  }

  function McDecor() {
    return React.createElement('div', { className: 'mc-decor', 'aria-hidden': 'true' },
      React.createElement('img', { className: 'mc-petal mc-petal1', src: API + '/decorations/petal.svg', alt: '' }),
      React.createElement('img', { className: 'mc-petal mc-petal2', src: API + '/decorations/petal.svg', alt: '' }),
      React.createElement('img', { className: 'mc-sparkle mc-sparkle1', src: API + '/decorations/sparkle.svg', alt: '' }),
      React.createElement('img', { className: 'mc-sparkle mc-sparkle2', src: API + '/decorations/sparkle.svg', alt: '' }))
  }

  function McDashboard() {
    useStore()
    const now = useNow()
    const data = ui.data
    const alarms = Array.isArray(data?.alarms) ? data.alarms : []
    const timers = Array.isArray(data?.timers) ? data.timers : []
    const timerCards = Array.isArray(data?.timerCards) ? data.timerCards : []
    const realtime = ui.realtime
    const filter = ui.mcFilter
    const activeCount = timers.filter((timer) => timer.fired !== true).length

    async function toggleAllAlarms() {
      const target = !alarms.some((alarm) => alarm.enabled)
      try {
        for (const alarm of alarms) {
          if (alarm.enabled !== target) await rpc('/alarms/toggle', { id: alarm.id, enabled: target })
        }
        toast(target ? '已启用全部闹钟' : '已关闭全部闹钟')
      } catch (error) {
        toast(error?.message || String(error), 'error')
      }
    }

    function jump(tab) {
      setMcTab(tab)
      if (tab === 'clock') mcScroll('mc-top')
      else mcScroll('mc-world')
    }

    return React.createElement('div', {
      className: 'mc-app',
      id: 'mc-app',
      style: { '--mc-glass-alpha': String(Math.round(ui.pageTone.clockOpacity * 55) / 100) },
    },
      React.createElement(McDecor),
      React.createElement('header', { className: 'mc-topbar', id: 'mc-top' },
        React.createElement('div', { className: 'mc-brand' },
          React.createElement('span', { className: 'mc-brandMark' }, React.createElement(IconBell, { size: 18, filled: true })),
          React.createElement('span', null, '时钟'),
          React.createElement('span', {
            className: 'mc-sync',
            'data-state': realtime === 'live' ? 'live' : (realtime === 'reconnecting' || realtime === 'polling' ? 'reconnecting' : 'down'),
            title: '需要 DSH 桌面端保持运行',
          }, React.createElement('i'), realtime === 'live' ? '已同步' : realtime === 'polling' ? '轮询中' : realtime === 'reconnecting' ? '重连中' : '连接中断')),
        React.createElement('div', { className: 'mc-actions' },
          React.createElement('button', {
            type: 'button', className: 'mc-ghost',
            onClick: () => { ui.themeOpen = !ui.themeOpen; emit() },
          }, React.createElement(IconPalette, { size: 15 }), '背景主题'),
          React.createElement('button', {
            type: 'button', className: 'mc-ghost',
            onClick: () => { ui.backgroundOpen = true; emit() },
          }, React.createElement(IconImage, { size: 15 }), '图片素材'),
          React.createElement('button', {
            type: 'button', className: 'mc-ghost',
            onClick: () => { ui.soundsOpen = true; emit() },
          }, React.createElement(IconMusic, { size: 15 }), '铃声库'),
          React.createElement('button', {
            type: 'button', className: 'mc-ghost',
            onClick: () => { ui.settingsOpen = true; emit() },
          }, React.createElement(IconSettings, { size: 15 }), '设置'))),
      React.createElement('div', { className: 'mc-subnav' },
        React.createElement('div', { className: 'mc-tabs' },
          MC_TABS.map(([value, label]) => React.createElement('button', {
            key: value,
            type: 'button',
            className: 'mc-tab',
            'data-active': ui.mcTab === value ? 'true' : 'false',
            onClick: () => jump(value),
          }, label))),
        React.createElement('div', { className: 'mc-subRight' },
          React.createElement('div', { className: 'mc-segment', role: 'group', 'aria-label': '时间格式' },
            React.createElement('button', {
              type: 'button', 'data-active': ui.clockHour12 ? 'false' : 'true',
              onClick: () => setClockPref({ clockHour12: false }),
            }, '24H'),
            React.createElement('button', {
              type: 'button', 'data-active': ui.clockHour12 ? 'true' : 'false',
              onClick: () => setClockPref({ clockHour12: true }),
            }, '12H'),
            React.createElement('button', {
              type: 'button', 'data-active': ui.clockSeconds ? 'true' : 'false',
              title: '显示秒',
              onClick: () => setClockPref({ clockSeconds: !ui.clockSeconds }),
            }, '秒')))),
      React.createElement('main', { className: 'mc-main' },
        React.createElement(McWorldPanel, { data, now }),
        React.createElement('div', { className: 'mc-sectionHead' },
          React.createElement('div', null,
            React.createElement('span', { className: 'mc-sectionTitle' }, '卡片面板'),
            React.createElement('span', { className: 'mc-sectionSub' }, '闹钟、倒计时与快捷工具')),
          React.createElement('div', { className: 'mc-filters' },
            MC_FILTERS.map(([value, label]) => React.createElement('button', {
              key: value,
              type: 'button',
              className: 'mc-filter',
              'data-active': filter === value ? 'true' : 'false',
              onClick: () => setMcFilter(value),
            }, label)))),
        React.createElement('section', { className: 'mc-cards', 'data-filter': filter },
          React.createElement(McAlarmPanel, {
            alarms,
            now,
            hour12: ui.clockHour12,
            onOpen: (alarm) => { ui.editor = { alarm }; emit() },
            onAdd: () => { ui.editor = { alarm: null }; emit() },
            onToggle: (alarm, enabled) => toggleAlarm(alarm, enabled),
            onToggleAll: toggleAllAlarms,
          }),
          React.createElement(McTimerPanel, {
            data,
            now,
            onOpenLibrary: () => { ui.timerLibraryOpen = true; emit() },
          }),
          React.createElement(McToolsPanel, {
            onOpenLibrary: () => { ui.timerLibraryOpen = true; emit() },
          })),
        React.createElement('div', { className: 'mc-ornament', 'aria-hidden': 'true' },
          React.createElement('img', { src: API + '/decorations/ornament-divider.svg', alt: '' })),
        React.createElement('section', { className: 'mc-bottom' },
          React.createElement(McStopwatchCard),
          React.createElement(McTipCard, { alarms, now }))),
      ui.themeOpen ? React.createElement(McThemePopover, { data }) : null,
      ui.timerLibraryOpen ? React.createElement(McLibraryDialog, { data, now }) : null,
      ui.noiseOpen ? React.createElement(McNoiseDialog) : null)
  }

  function Panel() {
    useStore()
    const data = ui.data
    const realtime = ui.realtime

    React.useEffect(() => {
      if (ui.data === null) refreshState()
    }, [])

    const pageBackground = React.createElement('div', {
      className: 'ac-pageBg',
      'aria-hidden': 'true',
      style: {
        opacity: ui.pageTone.opacity,
        '--ac-bg-brightness': String(ui.pageTone.brightness),
      },
    },
      React.createElement(BackgroundLayer, { background: data?.background || DEFAULT_BACKGROUND }),
      React.createElement('span', { className: 'ac-pageScrim' }))

    if (data === null) {
      const body = ui.status === 'error'
        ? React.createElement('div', { className: 'mc-emptyList' },
          React.createElement('div', { className: 'mc-timerName' }, '读不到闹钟数据'),
          React.createElement('div', { className: 'mc-hint', style: { marginTop: 8 } }, ui.error || 'Host 端点没有响应。'),
          React.createElement('button', {
            type: 'button', className: 'mc-primary', style: { marginTop: 14 },
            onClick: () => refreshState(),
          }, '重试'))
        : React.createElement('div', { className: 'mc-emptyList' },
          React.createElement('span', { className: 'ac-spin' }),
          React.createElement('div', { className: 'mc-hint', style: { marginTop: 10 } }, '正在读取时钟…'))
      return React.createElement('div', {
        className: 'ac-root',
        role: 'region',
        'aria-label': '时钟',
      }, pageBackground,
        React.createElement('div', { className: 'mc-app' },
          React.createElement('header', { className: 'mc-topbar' },
            React.createElement('div', { className: 'mc-brand' },
              React.createElement('span', { className: 'mc-brandMark' }, React.createElement(IconBell, { size: 18, filled: true })),
              React.createElement('span', null, '时钟'))),
          React.createElement('main', { className: 'mc-main' },
            React.createElement('div', { className: 'mc-panel mc-glass', style: { marginTop: 30 } }, body))))
    }

    return React.createElement('div', {
      className: 'ac-root',
      role: 'region',
      'aria-label': '时钟',
    },
      pageBackground,
      React.createElement(McDashboard),
      ui.editor !== null ? React.createElement(Editor, { key: ui.editor.alarm === null ? 'new' : ui.editor.alarm.id, alarm: ui.editor.alarm }) : null,
      ui.timerCardEditor !== null ? React.createElement(TimerCardEditor, {
        key: ui.timerCardEditor.card === null ? 'new-card' : ui.timerCardEditor.card.id,
        card: ui.timerCardEditor.card,
      }) : null,
      ui.soundsOpen ? React.createElement(SoundsDialog) : null,
      ui.settingsOpen ? React.createElement(SettingsDialog) : null,
      ui.backgroundOpen && hostSupportsZones() ? React.createElement(BackgroundDialog) : null,
      ui.cityPickerOpen ? React.createElement(CityPicker) : null)
  }
  // -------------------------------------------------------------------------
  // 注册
  // -------------------------------------------------------------------------

  function registerUi(scope) {
    const slots = (scope === null || scope === undefined)
      ? undefined
      : ((scope.slots !== undefined) ? scope.slots : (typeof scope.get === 'function' ? scope.get('slots') : undefined))
    if (slots === undefined || slots === null) {
      console.error('[dsh-plugin-alarm-clock] 缺少 slots 服务，UI 半侧不注册')
      return
    }
    slots.inject('sidebar.panellist', () => slots.register({
      name: 'sidebar.panellist',
      id: PANEL_ID,
      order: 22,
      label: '闹钟',
    }, SidebarIcon))

    slots.inject('main', () => slots.register({
      name: 'main',
      key: PANEL_ID,
    }, Panel))

    slots.inject('shell.overlay', () => slots.register({
      name: 'shell.overlay',
      id: 'alarm-clock-ring',
      order: 60,
      label: '闹钟响铃',
    }, RingOverlayHost))

    slots.inject('shell.overlay', () => slots.register({
      name: 'shell.overlay',
      id: 'alarm-clock-remind',
      order: 59,
      label: '提前提醒',
    }, ReminderHost))
  }

  exports.apply = function apply(ctx) {
    installStyles()
    startEngine()
    if (typeof ctx.inject === 'function') {
      ctx.inject(['slots'], registerUi)
      return
    }
    registerUi(ctx)
  }

  return exports
}})
