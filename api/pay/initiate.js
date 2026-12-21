// POST /api/pay/initiate
//
// Starts an M-Pesa Express (STK Push) prompt on the cashier's customer's phone.
// Returns the CheckoutRequestID that /api/pay/status later polls.
//
// A ResponseCode of "0" here only means Safaricom accepted the request — it does
// NOT mean anyone has paid. The caller must poll status before completing the sale.

import {
  callbackUrl,
  daraja,
  normaliseMsisdn,
  password,
  readJson,
  requireEnv,
  shortcode,
  timestamp,
} from '../../lib/daraja.js'

// Safaricom caps STK Push at KSh 250,000 and requires whole shillings.
const MIN_AMOUNT = 1
const MAX_AMOUNT = 250000

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const body = await readJson(req)
  const amount = Math.round(Number(body.amount))
  const msisdn = normaliseMsisdn(body.phone)
  const reference = String(body.reference || 'Paynest').replace(/\s+/g, '').slice(0, 12)

  // Validate before checking configuration so a genuinely bad request always
  // gets its real 400 rather than being masked by a server misconfiguration.
  if (!Number.isFinite(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
    return res.status(400).json({
      error: `Amount must be between KSh ${MIN_AMOUNT} and KSh ${MAX_AMOUNT.toLocaleString('en-KE')}`,
    })
  }
  if (!msisdn) {
    return res.status(400).json({ error: 'Enter a valid Safaricom number, e.g. 0712 345 678' })
  }

  const missing = requireEnv()
  if (missing.length) {
    return res.status(500).json({
      error: `The payment service is not configured (missing ${missing.join(', ')})`,
    })
  }

  const ts = timestamp()
  const sc = shortcode()

  const { status, data } = await daraja('/mpesa/stkpush/v1/processrequest', {
    BusinessShortCode: sc,
    Password: password(ts),
    Timestamp: ts,
    // A Till takes Buy Goods, a Paybill takes Pay Bill. Sandbox 174379 is the
    // Lipa na M-Pesa Online shortcode, which behaves as a Paybill.
    TransactionType: process.env.DARAJA_TRANSACTION_TYPE || 'CustomerPayBillOnline',
    Amount: amount,
    PartyA: msisdn,
    PartyB: sc,
    PhoneNumber: msisdn,
    CallBackURL: callbackUrl(),
    AccountReference: reference,
    TransactionDesc: 'Paynest POS',
  })

  // Daraja answers ResponseCode "0" when it has queued the prompt.
  if (data.ResponseCode !== '0' || !data.CheckoutRequestID) {
    return res.status(status >= 400 ? status : 502).json({
      error: data.errorMessage || data.ResponseDescription || 'M-Pesa rejected the request',
    })
  }

  return res.status(200).json({
    ok: true,
    checkoutRequestId: data.CheckoutRequestID,
    merchantRequestId: data.MerchantRequestID,
    amount,
    phone: msisdn,
    message: data.CustomerMessage || 'Check your phone and enter your M-Pesa PIN',
  })
}
