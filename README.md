# 时钟 · DSH 插件

DSH 左侧栏一级入口的 **Moonlit 沉浸式桌面**（1.0）。整页月夜壁纸 + 强玻璃面板：顶部是世界时钟，下面是「闹钟列表 / 专注倒计时 / 快捷工具」三栏仪表盘，底部是秒表和今日提示。闹钟、倒计时仍然由 DSH 桌面端调度，最小化会响，退出 DSH 不响。

> 适合「明早七点叫我」「每天 8 点半提醒吃药」「纽约时间 9 点开会」「倒计时 25 分钟」这类本机提醒。新的 1.0 还带秒表、专注模式、Web Audio 白噪音和 5 套内置壁纸。

## 功能

- **Moonlit 视觉**：5 套内置月夜壁纸（月夜樱花 / 樱湖幻境 / 樱花瀑布 / 月光山境 / 灯火古寺）+ 强玻璃面板；花瓣、星芒和装饰分隔线来自素材包，实际用于页面。
- **统一玻璃**：所有主面板共享一个暗底，避免同一套玻璃压在明暗不同壁纸上造成“有的透有的实”；「主内容玻璃不透明度」滑杆可直接调所有主面板。
- **世界时钟**：本地大表盘 + 台北/东京/首尔/新加坡默认时区；支持添加、移除、横向扩展；24H/12H/秒切换。
- **顶部导航**：保留原型三 tabs「时钟 / 本地大表盘 / 其他时区对照」（滚动锚点与 active 状态），右侧 24H / 12H / 秒分段。单页滚动，不做页面切换。
- **闹钟列表**：逐条开关、编辑、已错过标记、下一次响铃/提前提醒、总开关；「添加闹钟」直接打开编辑器。Host 侧调度、响铃、贪睡、提前提醒、跨时区全部保留。
- **专注倒计时**：环形进度 + 专注/当前计时；开始、暂停/继续、+1 分钟、取消。底部列出计时卡片快捷启动。
- **计时器管理**：弹窗查看进行中倒计时和可复用计时卡，支持开始/暂停/取消/编辑/新建。原多计时数据保留。
- **快捷工具**：世界时钟、秒表、计时器、专注模式、白噪音、偏好设置。
- **秒表**：开始/暂停/继续/重置，`00:00.00` 精度；状态存本机 `localStorage`，刷新页面继续计时。
- **专注模式**：一键启动 25 分钟 Host 倒计时（标题「专注时段」），复用正式响铃/暂停/加时逻辑。
- **白噪音**：Web Audio 生成白/粉/棕噪音，可调音量；不需要额外音频文件。离开页面会停止。
- **今日提示**：显示下一个已开启闹钟；按钮一键开始 25 分钟专注。
- **页面背景**：5 套内置壁纸 + 自定义上传；背景亮度（50–140%）、不透明度（20–100%）、主内容玻璃不透明度（20–100%）均可调，存本机。
- **自定义铃声**：铃声库仍在；上传本地音频，闹钟/计时卡共用。
- **初始数据**：首次使用生成 3 张计时卡 + 1 张默认关闭的早起示例闹钟；新装默认壁纸「月夜樱花」。已有数据不插入示例。
- **Host 能力不变**：JSON 持久化、SSE、贪睡、提前提醒、跨时区、seed、7 个 `alarm_clock_*` 工具。

### 1.0 的取舍

按你确认的「完全替换成原型布局」：

- 原「卡片墙」、拖拽排序、小/中/大三档、单卡背景编辑入口从 UI 移除。
- 计时卡片数据保留，可在「计时器管理」里启动/编辑/新建。
- 旧背景、单卡背景字段仍在 JSON 中，不丢数据；新 UI 用页面壁纸 + 统一玻璃。

## 安装

```bash
dsh plugin --profile desktop add dsh-plugin-alarm-clock
```

本地开发 link：

```jsonc
// ~/.dsh/profiles/<profile>/package.json
{
  "dependencies": {
    "dsh-plugin-alarm-clock": "link:D:/workspace/dsh/dsh-plugin-alarm-clock"
  },
  "dsh": {
    "profile": {
      "bundles": ["...", "dsh-plugin-alarm-clock"]
    }
  }
}
```

装好后左侧栏出现「时钟」图标。**1.0.2 需要重启一次 DSH** 才能加载 Host 的 `/wallpapers/*`、`/decorations/*` 路由、05 新主题与 wallpaper 背景类型；之后只改客户端刷新页面即可。

## 使用

1. 点左侧栏的「时钟」。
2. 顶部右上角「背景主题」切换 5 套内置壁纸；「图片素材」上传/管理自定义背景、调「主内容玻璃不透明度」；「铃声库」管理音频；「设置」调全局音量/贪睡/自动静音。
3. 世界时钟面板：本地大表盘 + 时区；「添加时区」搜索城市或输入 IANA 时区；城市右上角 × 移除。
4. 卡片面板筛选 `全部 / 闹钟 / 倒计时 / 工具`。
5. 闹钟面板：点行编辑、点开关切换、总开关按钮一次全开/全关、底部添加闹钟。
6. 倒计时面板：专注环开始/暂停/继续/+1/取消；底部计时卡片点一下启动；右上角管理全部计时。
7. 快捷工具：世界时钟/秒表/计时器/专注/白噪音/偏好；底部秒表和今日提示。
8. 到点后全屏响铃，`Esc` 关闭、`S` 贪睡（倒计时是「再来 N 分钟」）。

### 背景主题

- 内置壁纸：5 套 16:9 壁纸（月夜樱花、樱花瀑布、灯火古寺为高清 PNG，其余 WebP），随插件发布；Host 路由 `/api/dsh-alarm-clock/wallpapers/<file>`。03「樱花瀑布」使用亮色版本，旧选中会自动变亮。
- 装饰素材：`/decorations/petal.svg`、`sparkle.svg`、`ornament-divider.svg` 已实际用于页面角落和分隔线。
- 自定义背景：`图片素材` 上传，仍写入 `$DSH_HOME/alarm-clock/backgrounds/`。
- 页面背景默认 95% 不透明度 / 125% 亮度；「主内容玻璃不透明度」默认 45%，作用于所有主玻璃面板（实际底 alpha 0.2475，可调 20–100%）。三者都存 `localStorage` 的 `dsh-alarm-clock:page-tone`，1.0.2 用 `page-tone-version=3` 重置一次旧设置。
- 背景默认铺满（cover）；可切「适应（contain）」完整显示，可能留白。
- 壁纸只影响页面，不写入用户数据文件；切换壁纸是 Host `settings.background` 的一项。

### 世界时钟

- 本地固定第一位；默认台北/东京/首尔/新加坡；最多 12 个时区。
- 每个城市显示城市名、迷你表盘、时间、日期、GMT；日期在时间下方。
- `24H / 12H / 秒` 分段在 subnav 右侧；tabs 是滚动锚点，不是新页面。
- 时区只用于查看；按某城市设闹钟用闹钟编辑器的「地区」。

### 闹钟 / 倒计时

- 闹钟行显示时间（12H 带 AM/PM）、标签、重复、地区、提前提醒、下一次响铃/已错过。
- 总开关：任意闹钟关闭时 → 全部启用；全部开启时 → 全部关闭。
- 计时器管理弹窗：进行中倒计时（暂停/继续/取消）+ 计时卡片（开始/编辑）+ 新建。
- 专注模式 = 25 分钟 Host 倒计时；不是独立计时器。
- 提前提醒、贪睡、自动静音、跨时区、响铃队列规则与 0.8 相同。

### 秒表 / 白噪音

- 秒表状态在 `localStorage` 的 `dsh-alarm-clock:stopwatch`；刷新/重开页面继续。关闭 DSH 不继续后台计时。
- 白噪音使用 Web Audio 实时生成，不下载音频；类型/音量存 `dsh-alarm-clock:noise`，播放状态不持久化。刷新/关闭页面会停。
- 白噪音不进入响铃层，不影响闹钟。

## 数据与隐私

| 内容 | 位置 |
|---|---|
| 闹钟 / 倒计时 / 计时卡片 / 设置 / 页面背景 / 响铃状态 / seededAt | `$DSH_HOME/alarm-clock.json` |
| 自定义铃声 | `$DSH_HOME/alarm-clock/sounds/` |
| 自定义背景 | `$DSH_HOME/alarm-clock/backgrounds/` |
| 内置壁纸 | 插件目录 `assets/wallpapers/`（只读） |
| 页面背景亮度/透明度/主玻璃不透明度 | `localStorage` 的 `dsh-alarm-clock:page-tone`（版本 key：`page-tone-version`） |
| 世界时钟/显示格式 | `localStorage` 的 `dsh-alarm-clock:world` |
| 仪表盘 tab / 筛选 | `localStorage` 的 `dsh-alarm-clock:dashboard-tab`（tab）；筛选为会话状态 |
| 秒表 | `localStorage` 的 `dsh-alarm-clock:stopwatch` |
| 白噪音偏好 | `localStorage` 的 `dsh-alarm-clock:noise` |

- 所有数据只在本机；无远端上传。
- HTTP 端点同源校验，只接受 JSON（上传除外）。
- 插件配置 `storePath` 可改 JSON 位置，`seed:false` 可关闭首次 seed。

## HTTP 端点

前缀 `/api/dsh-alarm-clock`：

| 方法 | 路径 | 作用 |
|---|---|---|
| GET | `/state` | 快照（闹钟、倒计时、计时卡、铃声、图片、壁纸、设置、响铃、能力） |
| GET | `/events` | SSE：`state` / `ring` / `quiet` / `dismiss` / `snooze` / `remind` |
| GET | `/wallpapers/<file>` | 内置壁纸（只读、长缓存） |
| GET | `/decorations/<file>` | 花瓣/星芒/分隔线 SVG |
| GET | `/backgrounds/<id>` | 用户上传背景 |
| GET | `/sounds/<id>` | 音频（Range） |
| POST | `/background` | `{kind:'wallpaper'\|'builtin'\|'file', id, view?}` |
| POST | `/backgrounds/upload` | 原始图片；`?select=0` 只进图库 |
| POST | `/backgrounds/delete` | `{id}` |
| POST | `/alarms` / `/alarms/delete` / `/alarms/toggle` | 闹钟 CRUD/开关 |
| POST | `/timer` | start / pause / resume / cancel / extend / list |
| POST | `/timer-cards` / `/timer-cards/delete` | 计时卡片 |
| POST | `/snooze` / `/dismiss` / `/test-ring` / `/settings` | 响铃与全局设置 |
| POST | `/sounds/upload` / `/sounds/delete` / `/sounds/rename` | 铃声库 |

## 模型工具

`alarm_clock_list` / `create` / `update` / `remove` / `timer` / `snooze` / `dismiss`，与 0.8 相同。秒表/白噪音/主题是客户端交互，不暴露模型工具。

## 已知限制

- 必须开着 DSH 桌面端；退出 DSH 不响。
- 1.0 按确认移除了卡片墙/拖拽/卡片尺寸；旧计时卡数据可在「计时器管理」使用。
- 内置壁纸/主题要重启 DSH 后 Host 才有 `/wallpapers` 路由；旧 Host 上主题列表为空但不影响闹钟。
- 秒表刷新可继续，但关闭 DSH 后不会后台走；白噪音关闭页面即停止。
- 白噪音用 Web Audio，个别环境可能被自动播放策略拦截；点一次播放即可解锁。
- 页面背景/时钟透明度存本机 `localStorage`；换电脑会回默认。
- 闹钟总开关会启用所有闹钟（含已错过的一次性闹钟会重新按规则计算下一次）。
- 提前提醒仍只在 DSH 客户端展示；贪睡后的那一轮不重复提醒。
- 跨时区/夏令时/补响规则与 0.8 相同：春季不存在的时刻当天跳过，过期超过 5 分钟不补。
- 只支持本机单用户，无跨设备同步。

## 开发

零构建、零依赖：`index.js` Host ESM，`client.js` 通过 `window.__ModuleLoader__` 注册，只 `require('react')`。

```bash
node --check index.js
node --check client.js
node sessions/2026-11-22-alarm-countdown/host-smoke.mjs
node sessions/2026-11-22-alarm-countdown/client-smoke.mjs
```

Host 冒烟覆盖：seed、壁纸静态路由、闹钟/倒计时/卡片/提醒/响铃/持久化/工具。客户端覆盖：仪表盘、tabs、24H/12H、世界时钟增删、背景主题/页面 tone、闹钟列表/编辑器/总开关、计时卡/管理弹窗、白噪音弹窗、秒表、提醒/响铃。

## 反馈与支持

请发邮件到 [zmenglecn@gmail.com](mailto:zmenglecn@gmail.com)，标题带 `dsh-plugin-alarm-clock`。

## License

MIT
