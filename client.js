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
  const AUDIO_EXT_MIME = {
    mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', m4a: 'audio/mp4',
    mp4: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', opus: 'audio/ogg', weba: 'audio/webm', webm: 'audio/webm',
  }

  /** 世界时钟的 localStorage 键；只存 UI 偏好，不碰闹钟数据。 */
  const WORLD_KEY = 'dsh-alarm-clock:world'
  const BACKGROUND_VIEW_KEY = 'dsh-alarm-clock:bg-views'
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
    const fallback = { worldZones: [], clockHour12: false, clockSeconds: true, worldZone: 'local' }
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

  // -------------------------------------------------------------------------
  // 样式
  // -------------------------------------------------------------------------

  const CSS = `
.ac-root{position:relative;display:flex;flex-direction:column;flex:1 1 auto;width:100%;height:100%;min-height:0;box-sizing:border-box;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.5;contain:layout style}
.ac-head{flex:none;display:flex;align-items:center;gap:10px;padding:12px 18px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.ac-brand{display:flex;align-items:center;gap:8px;min-width:0;color:var(--dsw-alias-label-primary)}
.ac-title{font-size:15px;font-weight:600;letter-spacing:.2px;white-space:nowrap}
.ac-headActions{margin-left:auto;display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end}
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
.ac-dial{display:block;overflow:visible}
.ac-dialFace{fill:var(--dsw-alias-bg-base);stroke:var(--dsw-alias-border-l2);stroke-width:1.5}
.ac-dialTick{stroke:var(--dsw-alias-border-l2);stroke-width:1;opacity:.75}
.ac-dialTick[data-major="true"]{stroke:var(--dsw-alias-label-secondary);stroke-width:2;opacity:1}
.ac-dialNumeral{fill:var(--dsw-alias-label-secondary);font-size:14px;font-weight:500;font-family:inherit;text-anchor:middle;dominant-baseline:central}
.ac-dialHour{stroke:var(--dsw-alias-label-primary);stroke-width:6;stroke-linecap:round}
.ac-dialMinute{stroke:var(--dsw-alias-label-primary);stroke-width:3.8;stroke-linecap:round}
.ac-dialSecond{stroke:var(--dsw-alias-state-error-primary);stroke-width:1.7;stroke-linecap:round}
.ac-dialCenter{fill:var(--dsw-alias-state-error-primary)}
.ac-dialCenterHole{fill:var(--dsw-alias-bg-base)}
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
.ac-bgControlLabel{flex:none;width:56px}
.ac-bgControlRow input[type="range"]{flex:1 1 auto;min-width:0;accent-color:var(--dsw-alias-brand-primary)}
.ac-bgControlValue{flex:none;width:40px;text-align:right;font-variant-numeric:tabular-nums}
.ac-bgControlFoot{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:2px}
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

/* toast */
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
@media (max-width:640px){.ac-scroll{padding:12px}.ac-hero{padding:16px}.ac-heroRow{flex-direction:column;align-items:flex-start;gap:12px}.ac-heroDial{width:140px;height:140px}.ac-clock{font-size:44px}.ac-time{font-size:21px;min-width:64px}.ac-tabs{padding:0 12px}.ac-worldMain{flex-direction:column;align-items:flex-start;gap:12px;padding:16px}.ac-worldDial{width:170px;height:170px}.ac-worldClock{font-size:36px}.ac-worldGrid{grid-template-columns:1fr}.ac-cityRemove{opacity:.7}.ac-ringClock{font-size:44px}.ac-ringBtn{min-width:112px;height:42px}.ac-dialog{padding:16px}.ac-scrim,.ac-ringScrim{padding:12px}}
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
    if (bg.kind === 'file' && typeof bg.url === 'string' && bg.url !== '') {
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
      const n = new Notification('⏰ ' + ring.label, {
        body: hms(Date.now()) + (ring.round > 1 ? ' · 第 ' + ring.round + ' 次响铃' : '') + ' · DSH 闹钟',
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

  async function uploadBackground(file) {
    if (file.size > 12 * 1024 * 1024) throw new Error('图片太大（上限 12MB）')
    const response = await fetch(API + '/backgrounds/upload', {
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
    if (current === null || current === undefined || current.kind !== 'file') return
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
    view: 'alarms', // alarms | clocks
    worldZones: [],
    clockHour12: false,
    clockSeconds: true,
    worldZone: 'local',
    cityPickerOpen: false,
    backgroundOpen: false,
    backgroundUploading: false,
    skew: 0,
  }
  Object.assign(ui, readWorldPrefs())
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
    ui.view = view === 'clocks' ? 'clocks' : 'alarms'
    ui.cityPickerOpen = false
    emit()
  }

  function setClockPref(patch) {
    Object.assign(ui, patch)
    saveWorldPrefs()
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
    stopPreview()
    stopAudio()
    activeRingId = null
    ui.ringing = null
    if (ui.data !== null) ui.data = Object.assign({}, ui.data, { ringing: null })
    emit()
    rpc('/snooze', { minutes }).then((data) => {
      const d = new Date(data.until)
      toast('已贪睡，' + hm(d.getTime()) + ' 再响')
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

  function startRealtime() {
    if (typeof EventSource === 'undefined') {
      ui.realtime = 'polling'
      pollTimer = setInterval(refreshState, 5000)
      return
    }
    try {
      source = new EventSource(API + '/events')
    } catch {
      ui.realtime = 'polling'
      pollTimer = setInterval(refreshState, 5000)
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
    pollTimer = setInterval(refreshState, 15000)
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
    const snoozeMinutes = alarm?.snoozeMinutes || settings.snoozeMinutes || 5
    const quiet = ring.quiet === true

    return React.createElement('div', { className: 'ac-ringScrim' },
      React.createElement('div', {
        className: 'ac-ringCard',
        role: 'alertdialog',
        'aria-modal': 'true',
        'aria-label': '闹钟响铃：' + ring.label,
      },
        React.createElement('div', { className: 'ac-ringBell', 'data-quiet': quiet ? 'true' : 'false' },
          quiet ? null : React.createElement('span', { className: 'ac-ringPulse' }),
          quiet ? null : React.createElement('span', { className: 'ac-ringPulse', 'data-delay': '1' }),
          quiet ? null : React.createElement('span', { className: 'ac-ringPulse', 'data-delay': '2' }),
          React.createElement(IconBell, { size: 36, filled: true })),
        React.createElement('div', { className: 'ac-ringTitle' }, ring.isTest === true ? '测试响铃' : '闹钟'),
        React.createElement('div', { className: 'ac-ringClock' }, hms(now)),
        React.createElement('div', { className: 'ac-ringLabel' }, ring.label),
        React.createElement('div', { className: 'ac-ringMeta' },
          ring.isTest === true
            ? '这是一次测试，不会影响你的闹钟'
            : (ring.zone !== undefined && ring.zone !== null && ring.zone !== 'local' && isValidZone(ring.zone) ? cityInfo(ring.zone).name + '时间 · ' : '')
              + (ring.round > 1 ? '第 ' + ring.round + ' 次响铃 · ' : '') + '贪睡 ' + snoozeMinutes + ' 分钟'),
        ui.audioBlocked
          ? React.createElement('div', { className: 'ac-ringNotice', 'data-kind': 'error' },
            '浏览器拦住了自动播放。',
            React.createElement('button', { type: 'button', onClick: resumeRingAudio }, '点此恢复声音'))
          : quiet
            ? React.createElement('div', { className: 'ac-ringNotice' },
              '已自动静音（超过设置时长），闹钟仍在等待你处理。')
            : null,
        React.createElement('div', { className: 'ac-ringActions' },
          ring.isTest === true ? null : React.createElement('button', {
            type: 'button',
            className: 'ac-ringBtn',
            'data-kind': 'snooze',
            onClick: () => actSnooze(snoozeMinutes),
          }, React.createElement(IconSnooze, { size: 17 }), '贪睡 ' + snoozeMinutes + ' 分钟'),
          React.createElement('button', {
            type: 'button',
            className: 'ac-ringBtn',
            'data-kind': 'dismiss',
            autoFocus: true,
            onClick: actDismiss,
          }, React.createElement(IconCheck, { size: 18 }), '关闭闹钟')),
        React.createElement('div', { className: 'ac-ringHint' },
          React.createElement('span', { className: 'ac-kbd' }, 'Esc'),
          ' 关闭',
          ring.isTest === true ? null : React.createElement('span', null, ' · ', React.createElement('span', { className: 'ac-kbd' }, 'S'), ' 贪睡'))))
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

    const ticks = []
    for (let i = 0; i < 60; i += mini ? 5 : 1) {
      const angle = i * 6
      const major = i % 5 === 0
      const inner = point(angle, major ? 83 : 87)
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

    const hour = point(hourAngle, 46)
    const minute = point(minuteAngle, 66)
    const second = point(secondAngle, 78)
    const secondTail = point(secondAngle + 180, 16)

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
      React.createElement('circle', { className: 'ac-dialFace', cx: 100, cy: 100, r: 96 }),
      ticks,
      numerals,
      React.createElement('line', { className: 'ac-dialHour', x1: 100, y1: 100, x2: hour.x, y2: hour.y }),
      React.createElement('line', { className: 'ac-dialMinute', x1: 100, y1: 100, x2: minute.x, y2: minute.y }),
      showSeconds ? React.createElement('line', { className: 'ac-dialSecond', x1: secondTail.x, y1: secondTail.y, x2: second.x, y2: second.y }) : null,
      React.createElement('circle', { className: 'ac-dialCenter', cx: 100, cy: 100, r: 4.6 }),
      React.createElement('circle', { className: 'ac-dialCenterHole', cx: 100, cy: 100, r: 1.9 }))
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
      'aria-label': '闹钟背景',
    },
      React.createElement('div', { className: 'ac-dialogHead' },
        React.createElement('div', null,
          React.createElement('div', { className: 'ac-dialogTitle' }, '闹钟背景'),
          React.createElement('div', { className: 'ac-dialogSub' }, '只影响闹钟页的大字卡；可以选默认渐变，也可以上传自己的图片。')),
        React.createElement('button', {
          type: 'button',
          className: 'ac-iconBtn ac-dialogClose',
          title: '关闭',
          'aria-label': '关闭',
          onClick: () => { ui.backgroundOpen = false; emit() },
        }, React.createElement(IconClose, { size: 16 }))),

      React.createElement('div', { className: 'ac-bgPreview' },
        React.createElement(BackgroundLayer, { background: current })),
      current.kind === 'file'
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
            React.createElement('label', { className: 'ac-check' },
              React.createElement('input', {
                type: 'checkbox',
                checked: currentView.fit === 'contain',
                onChange: (event) => setBackgroundView({ fit: event.target.checked ? 'contain' : 'cover' }),
              }),
              '完整显示整张图（可能留白）'),
            React.createElement('button', {
              type: 'button',
              className: 'ac-ghost',
              onClick: () => setBackgroundView({ x: 50, y: 50, zoom: 100, fit: 'cover' }),
            }, '重置构图')))
        : React.createElement('div', { className: 'ac-hint' }, '默认渐变背景不需要调整取景；上传图片后可以调位置、缩放和完整显示。'),

      React.createElement('div', { className: 'ac-divider' }),
      React.createElement('div', { className: 'ac-fieldLabel', style: { marginBottom: 8 } }, '默认背景'),
      React.createElement('div', { className: 'ac-bgGrid' }, builtinTiles),

      React.createElement('div', { className: 'ac-divider' }),
      React.createElement('div', { className: 'ac-fieldLabel', style: { marginBottom: 8 } }, '我的背景'),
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
              React.createElement('span', null, remainingText(next.nextAt - now))))))

    const rows = alarms.length === 0
      ? React.createElement('div', { className: 'ac-empty' },
        React.createElement(IconBell, { size: 26 }),
        React.createElement('div', { className: 'ac-emptyTitle' }, '还没有闹钟'),
        React.createElement('div', { className: 'ac-emptyHint' }, '点右上角「新建闹钟」，或者直接跟模型说「明早七点叫我」。'),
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
        React.createElement('span', { className: 'ac-sectionHint' }, alarms.length + ' 个')),
      React.createElement('div', { className: 'ac-list' }, rows))
  }

  function Panel() {
    useStore()
    const data = ui.data

    React.useEffect(() => {
      if (ui.data === null) refreshState()
    }, [])

    const header = React.createElement('div', { className: 'ac-head' },
      React.createElement('div', { className: 'ac-brand' },
        React.createElement(IconBell, { size: 17, filled: true }),
        React.createElement('span', { className: 'ac-title' }, '闹钟')),
      React.createElement('div', { className: 'ac-headActions' },
        React.createElement('button', {
          type: 'button',
          className: 'ac-ghost',
          title: '管理自定义铃声',
          onClick: () => { ui.soundsOpen = true; emit() },
        }, React.createElement(IconMusic, { size: 14 }), '铃声库'),
        React.createElement('button', {
          type: 'button',
          className: 'ac-ghost',
          title: '全局设置',
          onClick: () => { ui.settingsOpen = true; emit() },
        }, React.createElement(IconSliders, { size: 14 }), '设置'),
        hostSupportsZones() ? React.createElement('button', {
          type: 'button',
          className: 'ac-ghost',
          title: '切换闹钟背景',
          onClick: () => { ui.backgroundOpen = true; emit() },
        }, React.createElement(IconImage, { size: 14 }), '背景') : null,
        React.createElement('button', {
          type: 'button',
          className: 'ac-primary',
          onClick: () => { ui.editor = { alarm: null }; emit() },
        }, React.createElement(IconPlus, { size: 14 }), '新建闹钟')))

    if (data === null) {
      const body = ui.status === 'error'
        ? React.createElement('div', { className: 'ac-empty' },
          React.createElement('div', { className: 'ac-emptyTitle' }, '读不到闹钟数据'),
          React.createElement('div', { className: 'ac-emptyHint' }, ui.error || 'Host 端点没有响应。'),
          React.createElement('button', {
            type: 'button',
            className: 'ac-ghost',
            onClick: () => refreshState(),
          }, '重试'))
        : React.createElement('div', { className: 'ac-empty' },
          React.createElement('span', { className: 'ac-spin' }),
          React.createElement('div', { className: 'ac-emptyHint' }, '正在读取闹钟…'))
      return React.createElement('div', {
        className: 'ac-root',
        role: 'region',
        'aria-label': '闹钟',
      }, header, React.createElement('div', { className: 'ac-scroll' }, body))
    }

    const tabs = React.createElement('div', {
      className: 'ac-tabs',
      role: 'tablist',
      'aria-label': '视图',
    },
      React.createElement('button', {
        type: 'button',
        role: 'tab',
        className: 'ac-tab',
        'aria-selected': ui.view === 'alarms' ? 'true' : 'false',
        'data-active': ui.view === 'alarms' ? 'true' : 'false',
        onClick: () => setView('alarms'),
      }, '闹钟'),
      React.createElement('button', {
        type: 'button',
        role: 'tab',
        className: 'ac-tab',
        'aria-selected': ui.view === 'clocks' ? 'true' : 'false',
        'data-active': ui.view === 'clocks' ? 'true' : 'false',
        onClick: () => setView('clocks'),
      }, '世界时钟'))

    const viewNode = ui.view === 'clocks'
      ? React.createElement(WorldClockView)
      : React.createElement(AlarmsView)

    const realtime = ui.realtime
    const foot = React.createElement('div', { className: 'ac-foot' },
      React.createElement('span', { className: 'ac-footDot', 'data-state': realtime === 'live' ? 'live' : (realtime === 'reconnecting' || realtime === 'polling' ? 'reconnecting' : 'down') }),
      React.createElement('span', null, realtime === 'live' ? '实时同步已连接' : realtime === 'polling' ? '轮询同步中' : realtime === 'reconnecting' ? '正在重连…' : '连接中断'),
      React.createElement('span', { className: 'ac-footSpacer' }),
      React.createElement('span', null, '需要 DSH 桌面端保持运行'))

    return React.createElement('div', {
      className: 'ac-root',
      role: 'region',
      'aria-label': '闹钟',
    },
      header,
      tabs,
      React.createElement('div', { className: 'ac-scroll' },
        viewNode,
        foot),
      ui.editor !== null ? React.createElement(Editor, { key: ui.editor.alarm === null ? 'new' : ui.editor.alarm.id, alarm: ui.editor.alarm }) : null,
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
