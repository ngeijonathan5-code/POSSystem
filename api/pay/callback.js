// POST /api/pay/callback
//
// Where Safaricom posts the outcome of an STK Push.
//
// Note what this handler deliberately does NOT do: it does not mark anything
// paid. It acknowledges quickly and records what arrived for the log. The client
// decides whether a sale completed by polling /api/pay/status, which asks
// Safaricom directly.
//
// That split is the point. This URL is public and unauthenticated — anyone who
// discovers it can POST a body claiming a payment succeeded. Treating it as
// advisory means a forged callback can at worst write a line to the logs, never
// release goods. It also means a callback that never arrives cannot strand a
// customer who genuinely paid, because status does not depend on it.

import { humanResult, readJson } from '../../lib/daraja.js'

export default async function handler(req, res) {
  // Acknowledge first, process second — Safaricom times out slow handlers and
  // then re-sends, which is how duplicate callbacks happen.
  try {
    const body = await readJson(req)
    const callback = body?.Body?.stkCallback

    if (callback?.CheckoutRequestID) {
      const code = callback.ResultCode
      console.log(
        JSON.stringify({
          event: 'stk_callback',
          checkoutRequestId: callback.CheckoutRequestID,
          resultCode: code,
          message: humanResult(code, callback.ResultDesc),
          receipt: extractReceipt(callback),
          at: new Date().toISOString(),
        }),
      )
    } else {
      console.log(
        JSON.stringify({
          event: 'callback_unexpected',
          at: new Date().toISOString(),
          body: JSON.stringify(body).slice(0, 300),
        }),
      )
    }
  } catch (error) {
    console.log(
      JSON.stringify({
        event: 'callback_error',
        at: new Date().toISOString(),
        message: error?.message || String(error),
      }),
    )
  }

  return res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' })
}

// The receipt sits at CallbackMetadata.Item[1] on a successful callback.
function extractReceipt(callback) {
  const items = callback?.CallbackMetadata?.Item
  if (!Array.isArray(items)) return null
  const found = items.find((item) => item.Name === 'MpesaReceiptNumber')
  return found ? String(found.Value) : null
}
