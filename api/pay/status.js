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

import {
  daraja,
  humanResult,
  password,
  requireEnv,
  shortcode,
  timestamp,
} from '../../lib/daraja.js'

// Daraja answers "the transaction is being processed" while a prompt is open.
const PROCESSING = /being processed|in process|is processing/i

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

  const settled = data.ResultCode !== undefined && data.ResultCode !== null

  if (settled) {
    // `message` is already in the wording shown to the cashier, so the browser
    // never has to know Daraja's result codes.
    return res.status(200).json({
      ok: true,
      settled: true,
      resultCode: Number(data.ResultCode),
      resultDesc: data.ResultDesc || null,
      message: humanResult(data.ResultCode, data.ResultDesc),
    })
  }

  // Not settled yet — either the prompt is still open, or the ID is unknown.
  const message = data.errorMessage || data.ResponseDescription || ''
  if (message && !PROCESSING.test(message)) {
    // A genuinely bad ID would otherwise poll forever, so surface it as an error
    // the caller can show rather than a silent hang.
    return res.status(200).json({ ok: false, settled: false, pending: false, error: message })
  }

  return res.status(200).json({ ok: true, settled: false, pending: true, resultCode: null })
}
