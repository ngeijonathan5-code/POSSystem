// Shared Daraja (Safaricom M-Pesa) helpers for the Paynest POS serverless functions.
//
// Every secret lives in a Vercel environment variable and is read here, on the
// server. Nothing in this file is ever imported by src/, so none of it ships to
// the browser.

const isLive = () => process.env.DARAJA_ENVIRONMENT === 'live'

export const darajaBase = () =>
  isLive() ? 'https://api.safaricom.co.ke' : 'https://sandbox.safaricom.co.ke'

// 174379 is Safaricom's sandbox Lipa na M-Pesa Online shortcode.
export const shortcode = () =>
  process.env.DARAJA_SHORTCODE || (isLive() ? '' : '174379')

export const callbackUrl = () => process.env.DARAJA_CALLBACK_URL || ''

// Returns the names of anything unset, so callers can fail loudly instead of
// sending Daraja a half-formed request.
export function requireEnv() {
  const missing = ['DARAJA_CONSUMER_KEY', 'DARAJA_CONSUMER_SECRET', 'DARAJA_PASSKEY']
    .filter((key) => !process.env[key])
  if (!shortcode()) missing.push('DARAJA_SHORTCODE')
  if (!callbackUrl()) missing.push('DARAJA_CALLBACK_URL')
  return missing
}

// Safaricom wants Kenya local time as YYYYMMDDHHmmss on a 24h clock. Deriving it
// from Africa/Nairobi (rather than the server's own zone) is what makes this
// correct no matter which region Vercel runs the function in.
export function timestamp() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
    .format(new Date())
    .replace(/[-: ]/g, '')
}

// Password = base64(Shortcode + Passkey + Timestamp). The timestamp must be the
// exact one sent alongside it or Daraja rejects the request.
export function password(ts) {
  return Buffer.from(`${shortcode()}${process.env.DARAJA_PASSKEY}${ts}`).toString('base64')
}

// Daraja only accepts 2547XXXXXXXX / 2541XXXXXXXX. Cashiers type 0712345678.
export function normaliseMsisdn(input) {
  const digits = String(input ?? '').replace(/\D/g, '')
  if (/^254\d{9}$/.test(digits)) return digits
  if (/^0[17]\d{8}$/.test(digits)) return `254${digits.slice(1)}`
  if (/^[17]\d{8}$/.test(digits)) return `254${digits}`
  return null
}

// Daraja invalidates the previous token the moment you request a new one, so
// reuse the cached token until it is close to expiry rather than fetching per
// payment — otherwise an in-flight request can be killed by its own refresh.
let cached = { token: null, expiresAt: 0 }

export async function getToken() {
  if (cached.token && Date.now() < cached.expiresAt) return cached.token
  const basic = Buffer.from(
    `${process.env.DARAJA_CONSUMER_KEY}:${process.env.DARAJA_CONSUMER_SECRET}`,
  ).toString('base64')
  const res = await fetch(`${darajaBase()}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${basic}` },
  })
  if (!res.ok) throw new Error(`Daraja token request failed (${res.status})`)
  const data = await res.json()
  if (!data.access_token) throw new Error('Daraja returned no access token')
  const lifetime = Number(data.expires_in) || 3599
  cached = { token: data.access_token, expiresAt: Date.now() + (lifetime - 60) * 1000 }
  return cached.token
}

export async function daraja(path, body) {
  const res = await fetch(`${darajaBase()}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${await getToken()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  const text = await res.text()
  let data
  try {
    data = JSON.parse(text)
  } catch {
    data = { raw: text }
  }
  return { status: res.status, data }
}

// Vercel normally pre-parses JSON into req.body, but not every runtime shape
// does — so fall back to reading the stream. Either way callers get an object.
export async function readJson(req) {
  if (req.body && typeof req.body === 'object') return req.body
  let raw = ''
  try {
    for await (const chunk of req) {
      raw += typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8')
    }
  } catch {
    // body already consumed, or not a stream — treat as empty
  }
  if (!raw) return {}
  try {
    return JSON.parse(raw)
  } catch {
    return {}
  }
}

// The codes a cashier actually meets, in plain language. Anything unrecognised
// falls back to Safaricom's own description so nothing is swallowed.
export function humanResult(code, desc) {
  switch (Number(code)) {
    case 0:
      return 'Payment received'
    case 1:
      return 'Insufficient M-Pesa balance'
    case 1032:
      return 'Payment cancelled on the phone'
    case 1037:
      return 'No response from the phone — is it on and connected?'
    case 2001:
      return 'Wrong M-Pesa PIN entered'
    case 1001:
      return 'Another M-Pesa transaction is already in process on this number'
    case 1019:
      return 'The payment request timed out'
    case 1025:
      return 'Could not send the prompt — try again'
    case 9999:
      return 'Payment cancelled'
    default:
      return desc || `Payment failed (code ${code})`
  }
}
