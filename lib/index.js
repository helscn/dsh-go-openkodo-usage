// OpenKodo plan usage for the dsh-go native panel.
// The key is read from a 0600 file on this host and is never put into the view data.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const name = 'local-openkodo-usage'

const USAGE_URL = 'https://openkodo.ai/api/plugin/usage'
const KEYS_URL = 'https://openkodo.ai/dashboard/keys'
const PANEL_ID = 'openkodo-usage'
const REFRESH_MS = 60_000
const FETCH_MS = 15_000
const CONNECT_MS = 2_400

const MESSAGES = {
  zh: {
    empty: '请先填写 API Key。',
    format: 'API Key 看起来不完整，请检查后重试。',
    unauthorized: 'API Key 无效或已撤销，请到 OpenKodo 后台确认。',
    rate: '请求太频繁，请稍后再试。',
    server: 'OpenKodo 服务暂时不可用，请稍后再试。',
    network: '连不上 OpenKodo，请检查网络后重试。',
    timeout: '请求超时，请稍后再试。',
    bad: 'OpenKodo 返回的数据无法识别，请稍后再试。',
  },
  en: {
    empty: 'Enter an API key first.',
    format: 'That API key looks incomplete. Check it and try again.',
    unauthorized: 'The API key is invalid or revoked. Check it in the OpenKodo console.',
    rate: 'Too many requests. Try again shortly.',
    server: 'OpenKodo is temporarily unavailable. Try again shortly.',
    network: 'Cannot reach OpenKodo. Check the network and try again.',
    timeout: 'The request timed out. Try again shortly.',
    bad: 'OpenKodo returned data that could not be read. Try again shortly.',
  },
}

class UsageError extends Error {
  constructor(code) {
    super(code)
    this.code = code
  }
}

function localeOf(value) {
  return String(value || '').toLowerCase().startsWith('en') ? 'en' : 'zh'
}

function describe(error, locale) {
  const messages = MESSAGES[locale] || MESSAGES.zh
  return messages[error?.code] || messages.bad
}

// ---- local key store ------------------------------------------------------

function keyFile() {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  return path.join(home, 'dsh-go', 'private', 'openkodo-usage.json')
}

function readKey() {
  try {
    const parsed = JSON.parse(fs.readFileSync(keyFile(), 'utf8'))
    return typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : ''
  } catch {
    return ''
  }
}

function writeKey(apiKey) {
  const file = keyFile()
  const dir = path.dirname(file)
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  try {
    fs.chmodSync(dir, 0o700)
  } catch {}
  const temp = `${file}.tmp`
  fs.writeFileSync(temp, JSON.stringify({ apiKey, savedAt: new Date().toISOString() }), { mode: 0o600 })
  fs.renameSync(temp, file)
  try {
    fs.chmodSync(file, 0o600)
  } catch {}
}

function clearKey() {
  try {
    fs.unlinkSync(keyFile())
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error
  }
}

// ---- OpenKodo -------------------------------------------------------------

async function fetchUsage(apiKey, { timeoutMs = FETCH_MS, signal } = {}) {
  const timeout = new AbortController()
  const timer = setTimeout(() => timeout.abort(), timeoutMs)
  timer.unref?.()
  const aborted = signal ? AbortSignal.any([signal, timeout.signal]) : timeout.signal
  let response
  try {
    response = await fetch(USAGE_URL, {
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${apiKey}`,
        'user-agent': 'dsh-go-openkodo-usage/1.0',
      },
      signal: aborted,
    })
  } catch {
    if (signal?.aborted) throw new UsageError('cancelled')
    if (timeout.signal.aborted) throw new UsageError('timeout')
    throw new UsageError('network')
  } finally {
    clearTimeout(timer)
  }
  let body = ''
  try {
    body = await response.text()
  } catch {
    throw new UsageError('network')
  }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new UsageError('unauthorized')
    if (response.status === 429) throw new UsageError('rate')
    if (response.status >= 500) throw new UsageError('server')
    throw new UsageError('bad')
  }
  let parsed
  try {
    parsed = JSON.parse(body)
  } catch {
    throw new UsageError('bad')
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new UsageError('bad')
  return parsed
}

// ---- formatting -----------------------------------------------------------

function number(value) {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function usd(micros) {
  const cents = Math.round(number(micros) / 10_000)
  const sign = cents < 0 ? '-' : ''
  const abs = Math.abs(cents)
  const whole = Math.floor(abs / 100)
  const frac = String(abs % 100).padStart(2, '0')
  return `${sign}$${String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${frac}`
}

function rawPercent(used, limit) {
  return limit > 0 ? (number(used) * 100) / number(limit) : 0
}

function clampPercent(value) {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(100, value))
}

function round1(value) {
  return Math.round(value * 10) / 10
}

function toneOf(percent) {
  if (percent >= 100) return 'bad'
  if (percent >= 80) return 'warn'
  return 'good'
}

function duration(ms, locale) {
  const totalMinutes = Math.max(0, Math.ceil(ms / 60_000))
  if (locale === 'en') {
    if (totalMinutes < 1) return 'under 1m'
    if (totalMinutes < 60) return `${totalMinutes}m`
    const hours = Math.floor(totalMinutes / 60)
    const mins = totalMinutes % 60
    if (hours < 24) return mins ? `${hours}h ${mins}m` : `${hours}h`
    const days = Math.floor(hours / 24)
    const remHours = hours % 24
    return remHours ? `${days}d ${remHours}h` : `${days}d`
  }
  if (totalMinutes < 1) return '不到 1 分钟'
  if (totalMinutes < 60) return `${totalMinutes} 分钟`
  const hours = Math.floor(totalMinutes / 60)
  const mins = totalMinutes % 60
  if (hours < 24) return mins ? `${hours} 小时 ${mins} 分` : `${hours} 小时`
  const days = Math.floor(hours / 24)
  const remHours = hours % 24
  return remHours ? `${days} 天 ${remHours} 小时` : `${days} 天`
}

function resetPhrase(iso, locale) {
  const ms = new Date(iso).getTime() - Date.now()
  if (!Number.isFinite(ms)) return ''
  if (ms <= 0) return locale === 'en' ? 'resets soon' : '即将重置'
  return locale === 'en' ? `resets in ${duration(ms, locale)}` : `${duration(ms, locale)}后重置`
}

function releasePhrase(iso, windowMs, locale) {
  const ms = new Date(iso).getTime() + windowMs - Date.now()
  if (!Number.isFinite(ms)) return ''
  if (ms <= 0) return locale === 'en' ? 'frees up soon' : '即将开始释放'
  return locale === 'en' ? `frees up in ${duration(ms, locale)}` : `${duration(ms, locale)}后开始释放`
}

function emptyData() {
  return {
    keyInput: '',
    error: '',
    account: '',
    remainingText: '—',
    monthPct: 0,
    monthTone: 'good',
    monthMeta: '',
    fivePct: 0,
    fiveTone: 'good',
    fiveMeta: '',
    sevenPct: 0,
    sevenTone: 'good',
    sevenMeta: '',
    updatedText: '',
  }
}

function windowMeta({ used, limit, percent, tail, locale, offText }) {
  if (limit <= 0) return offText
  const head = locale === 'en'
    ? `Used ${usd(used)} / ${usd(limit)} · ${Math.round(percent)}%`
    : `已用 ${usd(used)} / ${usd(limit)} · ${Math.round(percent)}%`
  if (number(used) <= 0) {
    return locale === 'en' ? `${usd(0)} / ${usd(limit)} · no usage yet` : `已用 ${usd(0)} / ${usd(limit)} · 暂无用量`
  }
  return tail ? `${head} · ${tail}` : head
}

function formatUsage(usage, locale) {
  const en = locale === 'en'
  const included = number(usage.credits_included_micros)
  const remaining = number(usage.credits_remaining_micros)
  const plan = typeof usage.plan === 'string' ? usage.plan.trim() : ''
  const email = typeof usage.email === 'string' ? usage.email.trim() : ''
  const account = ([plan, email].filter(Boolean).join(' · ') || 'OpenKodo').slice(0, 180)

  const monthUsed = included > 0 ? Math.max(0, included - remaining) : 0
  const monthRaw = rawPercent(monthUsed, included)
  const monthMeta = included > 0
    ? windowMeta({
        used: monthUsed,
        limit: included,
        percent: monthRaw,
        tail: usage.period_end ? resetPhrase(usage.period_end, locale) : '',
        locale,
        offText: '',
      })
    : (en ? 'No monthly plan allowance' : '当前没有套餐月度额度')

  const fiveLimit = number(usage.credits_per_5h_micros)
  const fiveUsed = number(usage.cost_5h_micros)
  const fiveRaw = rawPercent(fiveUsed, fiveLimit)
  const fiveMeta = windowMeta({
    used: fiveUsed,
    limit: fiveLimit,
    percent: fiveRaw,
    tail: fiveLimit > 0 && usage.oldest_5h ? releasePhrase(usage.oldest_5h, 5 * 3_600_000, locale) : '',
    locale,
    offText: en ? 'Not enabled on this plan' : '该套餐未启用 5 小时窗口',
  })

  const sevenLimit = number(usage.credits_per_week_micros)
  const sevenUsed = number(usage.cost_7d_micros)
  const sevenRaw = rawPercent(sevenUsed, sevenLimit)
  const sevenMeta = windowMeta({
    used: sevenUsed,
    limit: sevenLimit,
    percent: sevenRaw,
    tail: sevenLimit > 0 && usage.oldest_7d ? releasePhrase(usage.oldest_7d, 7 * 86_400_000, locale) : '',
    locale,
    offText: en ? 'Not enabled on this plan' : '该套餐未启用 7 天窗口',
  })

  let time = ''
  try {
    time = new Date().toLocaleTimeString(en ? 'en-US' : 'zh-CN', { hour: '2-digit', minute: '2-digit' })
  } catch {}
  const updatedText = time ? (en ? `Updated ${time}` : `更新于 ${time}`) : ''

  return {
    ...emptyData(),
    error: '',
    account,
    remainingText: usd(remaining),
    monthPct: round1(clampPercent(monthRaw)),
    monthTone: toneOf(monthRaw),
    monthMeta,
    fivePct: round1(clampPercent(fiveRaw)),
    fiveTone: toneOf(fiveRaw),
    fiveMeta,
    sevenPct: round1(clampPercent(sevenRaw)),
    sevenTone: toneOf(sevenRaw),
    sevenMeta,
    updatedText,
  }
}

// Last successful response, so reopening the panel and background refresh errors
// can keep showing the previous meters (never the API key).
let cache = undefined

function remember(usage) {
  cache = usage
}

function cachedFor(locale) {
  return cache ? formatUsage(cache, locale) : emptyData()
}

// ---- views ----------------------------------------------------------------

function connectView(en) {
  return {
    v: 2,
    type: 'stack',
    title: en ? 'OpenKodo plan usage' : 'OpenKodo 套餐用量',
    children: [
      {
        type: 'callout',
        tone: 'info',
        text: en
          ? 'Connect an OpenKodo API key to see your monthly, 5-hour and 7-day plan usage. The key stays on this device and is never shown back here.'
          : '连接 OpenKodo API Key 后，可查看套餐的月度、5 小时和 7 天用量。密钥只保存在本机，面板不会回显。',
      },
      {
        type: 'form',
        submit: 'connect',
        submitLabel: en ? 'Connect' : '连接',
        children: [
          {
            type: 'textField',
            label: 'API Key',
            bind: 'data.keyInput',
            placeholder: 'ok_live_…',
            required: true,
            minLength: 8,
            maxLength: 300,
          },
        ],
      },
      { type: 'text', text: { $: 'data.error' } },
      {
        type: 'text',
        tone: 'muted',
        text: en
          ? 'Create a key in the OpenKodo console. The app has no masked input, so the key is visible while you type.'
          : '在 OpenKodo 后台创建一个密钥。App 的插件输入框不支持掩码，输入时会显示明文，请留意周围环境。',
      },
      {
        type: 'actions',
        items: [{ label: en ? 'Get API key' : '获取 API Key', action: 'openKeys', icon: 'external' }],
      },
    ],
  }
}

function usageView(en) {
  return {
    v: 2,
    type: 'stack',
    title: en ? 'OpenKodo plan usage' : 'OpenKodo 套餐用量',
    children: [
      { type: 'text', text: { $: 'data.account' } },
      {
        type: 'metric',
        label: en ? 'Remaining' : '剩余额度',
        value: { $: 'data.remainingText' },
        caption: en ? 'Plan credit this period' : '本周期套餐额度',
      },
      {
        type: 'progress',
        label: en ? 'Monthly' : '月度用量',
        value: { $: 'data.monthPct' },
        max: 100,
        tone: { $: 'data.monthTone' },
        caption: { $: 'data.monthMeta' },
      },
      {
        type: 'progress',
        label: en ? '5-hour window' : '5 小时窗口',
        value: { $: 'data.fivePct' },
        max: 100,
        tone: { $: 'data.fiveTone' },
        caption: { $: 'data.fiveMeta' },
      },
      {
        type: 'progress',
        label: en ? '7-day window' : '7 天窗口',
        value: { $: 'data.sevenPct' },
        max: 100,
        tone: { $: 'data.sevenTone' },
        caption: { $: 'data.sevenMeta' },
      },
      { type: 'text', text: { $: 'data.error' } },
      { type: 'text', tone: 'muted', text: { $: 'data.updatedText' } },
      {
        type: 'actions',
        items: [
          { label: en ? 'Refresh' : '刷新', action: 'refresh', icon: 'refresh', style: 'primary' },
          { label: en ? 'Disconnect' : '断开', action: 'disconnect', icon: 'power' },
        ],
      },
    ],
  }
}

// ---- plugin ---------------------------------------------------------------

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.panel(PANEL_ID, {
      view: (_scope, caps) => {
        const en = localeOf(caps?.locale) === 'en'
        return readKey() ? usageView(en) : connectView(en)
      },

      data: (_scope, emit, caps) => {
        const locale = localeOf(caps?.locale)
        let stopped = false
        let timer
        let request
        let last = readKey() ? cachedFor(locale) : emptyData()
        emit(last)

        const tick = async () => {
          if (stopped) return
          const key = readKey()
          if (!key) return
          request = new AbortController()
          try {
            const usage = await fetchUsage(key, { timeoutMs: FETCH_MS, signal: request.signal })
            if (stopped) return
            remember(usage)
            last = formatUsage(usage, locale)
            emit(last)
          } catch (error) {
            if (stopped || error?.code === 'cancelled') return
            last = cache ? formatUsage(cache, locale) : emptyData()
            emit({ ...last, error: describe(error, locale) })
          }
        }

        tick()
        timer = setInterval(tick, REFRESH_MS)
        return () => {
          stopped = true
          clearInterval(timer)
          request?.abort()
        }
      },

      actions: {
        connect: async (_scope, event) => {
          const locale = localeOf(event?.locale)
          const values = event?.value?.values ?? {}
          const raw = values['data.keyInput']
          const key = typeof raw === 'string' ? raw.trim() : ''
          if (!key) return { patch: { error: describe(new UsageError('empty'), locale) } }
          if (key.length < 8 || key.length > 300) return { patch: { error: describe(new UsageError('format'), locale) } }
          try {
            const usage = await fetchUsage(key, { timeoutMs: CONNECT_MS })
            writeKey(key)
            remember(usage)
            return [
              { type: 'patch', data: formatUsage(usage, locale) },
              { type: 'refresh' },
            ]
          } catch (error) {
            return { patch: { error: describe(error, locale) } }
          }
        },

        refresh: (_scope, event) => {
          const locale = localeOf(event?.locale)
          const key = readKey()
          if (!key) return { patch: { error: describe(new UsageError('empty'), locale) } }
          return {
            pending: { label: locale === 'en' ? 'Refreshing' : '正在刷新', timeoutMs: 15_000 },
            result: async (signal) => {
              try {
                const usage = await fetchUsage(key, { timeoutMs: FETCH_MS, signal })
                remember(usage)
                return { patch: formatUsage(usage, locale) }
              } catch (error) {
                return { patch: { error: describe(error, locale) } }
              }
            },
          }
        },

        disconnect: () => {
          clearKey()
          cache = undefined
          return [
            { type: 'patch', data: emptyData() },
            { type: 'refresh' },
          ]
        },

        openKeys: () => ({ link: KEYS_URL }),
      },
    })
  })
}
