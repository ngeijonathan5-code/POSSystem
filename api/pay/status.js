// GET /api/pay/status?checkoutRequestId=...
//
// Authoritative answer to "did this payment settle?".
//
// This is deliberately the source of truth rather than the callback: Safaricom
// posts the callback to a public URL anyone who learns it can forge, and it can
// simply never arrive. STK Push Query asks Safaricom directly and identifies
// the transaction by the CheckoutRequestID we generated, so a forged message
// cannot mark an unrelated sale as paid.
//
// ResultCode is only present once the transaction has settled — while the
// customer is still staring at the prompt it is absent, which we report as
// "still pending" so the caller keeps polling.

import { get } from '@vercel/blob'
import {
  daraja,
  humanResult,
  password,
  requireEnv,
  shortcode,
  timestamp,
} from '../../lib/daraja.js'

// Daraja describes an open prompt in ResultDesc rather than omitting the field.
const PROCESSING = /under processing|being processed|still processing|in process|is processing/i

// Daraja reports an in-flight prompt as ResultCode 4999 ("The transaction is
// still under processing") instead of leaving ResultCode null — so a bare
// null check would read a live prompt as a settled failure and abort the sale
// while the customer is still looking at it.
const PENDING_CODES = new Set([4999])

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const checkoutRequestId = req.query?.checkoutRequestId
  if (!checkoutRequestId || typeof checkoutRequestId !== 'string') {
    return res.status(400).json({ error: 'checkoutRequestId is required' })
  }

  const missing = requireEnv()
  if (missing.length) {
    return res.status(500).json({
      error: `The payment service is not configured (missing ${missing.join(', ')})`,
    })
  }

  const ts = timestamp()
  const { data } = await daraja('/mpesa/stkpushquery/v1/query', {
    BusinessShortCode: shortcode(),
    Password: password(ts),
    Timestamp: ts,
    CheckoutRequestID: checkoutRequestId,
  })

  const rawCode = data.ResultCode
  const desc = String(data.ResultDesc || '')
  const hasCode = rawCode !== undefined && rawCode !== null
  const stillProcessing = PENDING_CODES.has(Number(rawCode)) || PROCESSING.test(desc)

  if (hasCode && !stillProcessing) {
    const paid = Number(rawCode) === 0
    // `message` is already in the wording shown to the cashier, so the browser
    // never has to know Daraja's result codes.
    return res.status(200).json({
      ok: true,
      settled: true,
      resultCode: Number(rawCode),
      resultDesc: data.ResultDesc || null,
      message: humanResult(rawCode, data.ResultDesc),
      mpesaReceipt: paid ? await loadReceipt(checkoutRequestId) : null,
    })
  }

  // Not settled yet — the prompt is still open, or the ID is unknown.
  const message = data.errorMessage || data.ResponseDescription || ''
  if (!stillProcessing && message && !PROCESSING.test(message)) {
    // A genuinely bad ID would otherwise poll forever, so surface it as an error
    // the caller can show rather than a silent hang.
    return res.status(200).json({ ok: false, settled: false, pending: false, error: message })
  }

  return res.status(200).json({ ok: true, settled: false, pending: true, resultCode: null })
}

// MpesaReceiptNumber exists only on the callback, which can land a beat after
// STK Push Query already reports success. This is deliberately a single quick
// check rather than a retry loop — holding this request open would stall the
// receipt the cashier is waiting for. The browser tops the code up afterwards
// if it is not here yet.
async function loadReceipt(checkoutRequestId) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return null
  try {
    const found = await get(`receipts/${checkoutRequestId}.json`, {
      access: 'private',
      useCache: false,
    })
    if (!found?.stream) return null
    const saved = JSON.parse(await new Response(found.stream).text())
    return saved?.receipt ?? null
  } catch {
    return null
  }
}
