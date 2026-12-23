import { useEffect, useMemo, useState } from 'react'
import {
  Archive, BarChart3, Boxes, CreditCard,
  LayoutDashboard, Menu, Minus, PackagePlus, Plus, Printer, Search, ShoppingBag,
  Smartphone, Trash2, Truck, UserRound, Users, WalletCards, X,
} from 'lucide-react'
import './App.css'

type Product = { id: number; name: string; sku: string; price: number; stock: number; category: string }
type CartItem = Product & { quantity: number }
type PaymentMethod = 'Cash' | 'M-Pesa' | 'Card'
type PayState = 'idle' | 'sending' | 'waiting' | 'success' | 'failed'
type PayStatus = {
  ok?: boolean
  settled?: boolean
  pending?: boolean
  resultCode?: number | null
  resultDesc?: string | null
  message?: string | null
  mpesaReceipt?: string | null
  error?: string
}
type View = 'Dashboard' | 'Point of Sale' | 'Products' | 'Customers' | 'Suppliers' | 'Staff' | 'Reports'
type Sale = { id: string; time: string; items: CartItem[]; subtotal: number; tax: number; total: number; payment: PaymentMethod; customer: string; phone?: string; mpesaReceipt?: string; invoice?: string }

// KRA eTIMS business settings. Held locally: the receipt carries these details
// today, but nothing is submitted to KRA until a live connection exists.
type EtimsConfig = { pin: string; vatNo: string; branch: string; enabled: boolean }
const ETIMS_EMPTY: EtimsConfig = { pin: '', vatNo: '', branch: '', enabled: false }

const initialProducts: Product[] = [
  { id: 1, name: 'Unga wa Dola 2kg', sku: 'FL-001', price: 180, stock: 42, category: 'Groceries' },
  { id: 2, name: 'Fresh Milk 500ml', sku: 'MK-002', price: 65, stock: 28, category: 'Dairy' },
  { id: 3, name: 'White Bread', sku: 'BR-003', price: 70, stock: 35, category: 'Bakery' },
  { id: 4, name: 'Cooking Oil 1L', sku: 'OI-004', price: 420, stock: 18, category: 'Groceries' },
  { id: 5, name: 'Blue Band 500g', sku: 'BT-005', price: 280, stock: 14, category: 'Dairy' },
  { id: 6, name: 'Safari Sugar 1kg', sku: 'SG-006', price: 230, stock: 50, category: 'Groceries' },
  { id: 7, name: 'Soda 500ml', sku: 'SD-007', price: 100, stock: 46, category: 'Drinks' },
  { id: 8, name: 'Tea Leaves 250g', sku: 'TE-008', price: 175, stock: 21, category: 'Groceries' },
]

const customerList = ['Walk-in customer', 'Esther Wanjiku', 'Kamau Stores', 'Achieng Retail']

// Shown at the top of every receipt. Mirrors the name sent on the M-Pesa prompt.
const STORE_NAME = 'NGEI & SONS MAIN STORE'

const currency = new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES', maximumFractionDigits: 0 })

function loadState<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

const sleep = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms) })

function App() {
  const [authenticated, setAuthenticated] = useState(() => localStorage.getItem('paynest-auth') === 'true')
  const [loginPassword, setLoginPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [view, setView] = useState<View>('Point of Sale')
  const [mobileNav, setMobileNav] = useState(false)
  const [products, setProducts] = useState<Product[]>(() => loadState('paynest-products', initialProducts))
  const [sales, setSales] = useState<Sale[]>(() => loadState<Sale[]>('paynest-sales', []))
  const [cart, setCart] = useState<CartItem[]>([])
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState('')
  const [category, setCategory] = useState('All categories')
  const [payment, setPayment] = useState<PaymentMethod>('Cash')
  const [customer, setCustomer] = useState('Walk-in customer')
  const [cashReceived, setCashReceived] = useState('')
  const [mpesaPhone, setMpesaPhone] = useState('')
  const [cardRef, setCardRef] = useState('')
  const [payState, setPayState] = useState<PayState>('idle')
  const [payError, setPayError] = useState('')
  const [receipt, setReceipt] = useState<Sale | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [draft, setDraft] = useState({ name: '', price: '', stock: '', category: 'Groceries' })
  const [etims, setEtims] = useState<EtimsConfig>(() => loadState('paynest-etims', ETIMS_EMPTY))

  useEffect(() => {
    localStorage.setItem('paynest-products', JSON.stringify(products))
  }, [products])

  useEffect(() => {
    localStorage.setItem('paynest-sales', JSON.stringify(sales.slice(0, 100)))
  }, [sales])

  useEffect(() => {
    localStorage.setItem('paynest-etims', JSON.stringify(etims))
  }, [etims])

  const filtered = useMemo(
    () => products.filter((p) => {
      const matchesSearch = `${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(search.toLowerCase())
      const matchesCategory = category === 'All categories' || p.category === category
      return matchesSearch && matchesCategory
    }),
    [products, search, category],
  )

  const categories = useMemo(() => ['All categories', ...new Set(products.map((p) => p.category))], [products])

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const tax = Math.round(subtotal * 0.16)
  const total = subtotal + tax

  const lowStockCount = products.filter((p) => p.stock < 20).length

  const cartQty = (id: number) => cart.find((item) => item.id === id)?.quantity ?? 0

  const addToCart = (product: Product) => {
    if (product.stock <= cartQty(product.id)) {
      setNotice(`Only ${product.stock} × ${product.name} in stock`)
      return
    }
    setCart((items) => {
      const found = items.find((item) => item.id === product.id)
      if (found) return items.map((item) => (item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item))
      return [...items, { ...product, quantity: 1 }]
    })
    setNotice('')
  }

  const changeQuantity = (id: number, delta: number) => {
    const stock = products.find((p) => p.id === id)?.stock ?? 0
    setCart((items) => items
      .map((item) => {
        if (item.id !== id) return item
        const next = item.quantity + delta
        if (next > stock) return item
        return { ...item, quantity: next }
      })
      .filter((item) => item.quantity > 0))
  }

  const handleSearchEnter = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    const term = search.trim().toLowerCase()
    if (!term) return
    const match = products.find((p) => p.sku.toLowerCase() === term || p.name.toLowerCase() === term)
    if (match) {
      addToCart(match)
      setSearch('')
    } else {
      setNotice(`No product matches “${search.trim()}”`)
    }
  }

  const received = Number(cashReceived)
  const cashOk = cashReceived.trim() !== '' && !Number.isNaN(received) && received >= total
  const mpesaOk = /^0[17]\d{8}$/.test(mpesaPhone.replace(/\s+/g, ''))
  const cardOk = cardRef.trim().length >= 3
  const paymentOk = payment === 'Cash' ? cashOk : payment === 'M-Pesa' ? mpesaOk : cardOk
  const change = cashOk ? received - total : 0

  const resetPaymentFields = () => {
    setCashReceived('')
    setMpesaPhone('')
    setCardRef('')
  }

  const clearCart = () => {
    setCart([])
    resetPaymentFields()
  }

  // saleId is supplied by the M-Pesa flow so the reference Daraja showed on the
  // phone matches the reference on the receipt.
  const completeSale = (saleId?: string, phone?: string, mpesaReceipt?: string | null) => {
    if (!cart.length || !paymentOk) return
    const sale: Sale = {
      id: saleId ?? `POS-${Date.now().toString().slice(-6)}`,
      time: new Date().toISOString(),
      items: cart,
      subtotal,
      tax,
      total,
      payment,
      customer: customer.trim() || 'Walk-in customer',
      // Sequential invoice number printed in the eTIMS block on the receipt.
      invoice: `INV-${String(sales.length + 1).padStart(6, '0')}`,
      // The customer field may default to "Walk-in customer", so the number the
      // money actually came from is the only real record of who paid.
      phone: phone || undefined,
      // The M-Pesa receipt, when Safaricom's callback delivered it in time.
      mpesaReceipt: mpesaReceipt || undefined,
    }
    setProducts((items) => items.map((item) => {
      const sold = cart.find((line) => line.id === item.id)
      return sold ? { ...item, stock: Math.max(0, item.stock - sold.quantity) } : item
    }))
    setSales((prev) => [sale, ...prev])
    setReceipt(sale)
    setCart([])
    resetPaymentFields()
  }

  // While an M-Pesa prompt is live the cart and payment method must not change
  // underneath it — otherwise the sale completed by the poll would no longer
  // match what was shown to the customer on the phone.
  const payBusy = payState === 'sending' || payState === 'waiting'

  const choosePayment = (method: PaymentMethod) => {
    if (payBusy) return
    setPayment(method)
    setPayError('')
    setPayState('idle')
  }

  const initiatePayment = async () => {
    if (!cart.length || !mpesaOk || payBusy) return
    const saleId = `POS-${Date.now().toString().slice(-6)}`
    setPayError('')
    setPayState('sending')
    try {
      const res = await fetch('/api/pay/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: total, phone: mpesaPhone, reference: saleId }),
      })
      const data = (await res.json().catch(() => ({}))) as { checkoutRequestId?: string; error?: string }
      if (!res.ok || !data.checkoutRequestId) {
        setPayState('failed')
        setPayError(data.error || 'Could not start the M-Pesa payment')
        return
      }

      setPayState('waiting')

      // Poll for the outcome instead of trusting the callback. The callback URL
      // is public and unauthenticated, and may also simply never arrive; asking
      // Safaricom directly by CheckoutRequestID cannot be spoofed either way.
      // 20 attempts x 3s = 60s, matching how long an STK prompt stays open.
      for (let attempt = 0; attempt < 20; attempt += 1) {
        await sleep(3000)
        let status: PayStatus | null = null
        try {
          const reply = await fetch(`/api/pay/status?checkoutRequestId=${encodeURIComponent(data.checkoutRequestId)}`)
          status = (await reply.json().catch(() => null)) as PayStatus | null
        } catch {
          continue // transient network blip — keep polling
        }

        if (status?.resultCode === 0) {
          setPayState('success')
          completeSale(saleId, mpesaPhone, status.mpesaReceipt)
          // The receipt number rides in on the callback, which can arrive a beat
          // after the query already reports success. The sale is finished either
          // way — this only tops up the code that gets printed.
          if (!status.mpesaReceipt) void backfillReceipt(saleId, data.checkoutRequestId)
          return
        }
        if (status?.settled) {
          setPayState('failed')
          setPayError(status.message || status.resultDesc || 'The payment did not go through')
          return
        }
        if (status && status.ok === false && status.error) {
          setPayState('failed')
          setPayError(status.error)
          return
        }
      }

      setPayState('failed')
      setPayError('Payment timed out — check the phone, then try again')
    } catch {
      setPayState('failed')
      setPayError('Network error — could not reach the payment service')
    }
  }

  // Runs after the sale completes, in the background, so the receipt can appear
  // immediately and the M-Pesa transaction code fill in once Safaricom's
  // callback has been stored. Never blocks or fails the completed sale.
  const backfillReceipt = async (saleId: string, checkoutRequestId: string) => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await sleep(1200)
      try {
        const reply = await fetch(`/api/pay/status?checkoutRequestId=${encodeURIComponent(checkoutRequestId)}`)
        const s = (await reply.json().catch(() => null)) as PayStatus | null
        const code = s?.mpesaReceipt
        if (code) {
          setSales((prev) => prev.map((sale) => (sale.id === saleId ? { ...sale, mpesaReceipt: code } : sale)))
          setReceipt((prev) => (prev && prev.id === saleId ? { ...prev, mpesaReceipt: code } : prev))
          return
        }
      } catch {
        // Transient network blip — keep trying.
      }
    }
  }

  const handlePay = () => {
    if (payment === 'M-Pesa') {
      void initiatePayment()
      return
    }
    completeSale()
  }

  const payLabel =
    payment !== 'M-Pesa'
      ? `Complete ${payment} sale`
      : payState === 'sending'
        ? 'Sending prompt…'
        : payState === 'waiting'
          ? 'Check your phone…'
          : payState === 'failed'
            ? 'Retry M-Pesa payment'
            : 'Send PIN prompt'

  const addProduct = (event: React.FormEvent) => {
    event.preventDefault()
    const price = Number(draft.price)
    const stock = Number(draft.stock)
    if (!draft.name.trim() || Number.isNaN(price) || price <= 0 || draft.stock.trim() === '' || Number.isNaN(stock) || stock < 0) return
    const id = Math.max(0, ...products.map((p) => p.id)) + 1
    setProducts((items) => [...items, { id, name: draft.name.trim(), sku: `SKU-${String(id).padStart(3, '0')}`, price, stock, category: draft.category }])
    setDraft({ name: '', price: '', stock: '', category: 'Groceries' })
    setAddOpen(false)
  }

  const navItems: { name: View; icon: typeof LayoutDashboard }[] = [
    { name: 'Dashboard', icon: LayoutDashboard },
    { name: 'Point of Sale', icon: ShoppingBag },
    { name: 'Products', icon: Boxes },
    { name: 'Customers', icon: UserRound },
    { name: 'Suppliers', icon: Truck },
    { name: 'Staff', icon: Users },
    { name: 'Reports', icon: BarChart3 },
  ]

  const login = (event: React.FormEvent) => {
    event.preventDefault()
    if (loginPassword === '1027') {
      localStorage.setItem('paynest-auth', 'true')
      setAuthenticated(true)
      setLoginError('')
    } else {
      setLoginError('Incorrect password')
    }
  }

  const logout = () => {
    localStorage.removeItem('paynest-auth')
    setAuthenticated(false)
  }

  if (!authenticated) {
    return (
      <div className="login-shell">
        <form className="login-card" onSubmit={login}>
          <div className="login-brand"><div className="brand-mark">P</div><div><strong>Paynest POS</strong><span>Admin sign-in</span></div></div>
          <label className="login-field">Password
            <input
              type="password"
              value={loginPassword}
              onChange={(event) => { setLoginPassword(event.target.value); setLoginError('') }}
              placeholder="Enter admin password"
              autoComplete="current-password"
              autoFocus
            />
          </label>
          {loginError && <p className="login-error">{loginError}</p>}
          <button className="pay-button" type="submit">Sign in</button>
        </form>
      </div>
    )
  }

  return (
    <div className="app-shell">
      {mobileNav && <div className="nav-backdrop" onClick={() => setMobileNav(false)} />}
      <aside className={mobileNav ? 'sidebar open' : 'sidebar'}>
        <div className="brand"><div className="brand-mark">P</div><div><strong>Paynest</strong><span>POS Suite</span></div></div>
        <nav>
          {navItems.map(({ name, icon: Icon }) => (
            <button key={name} className={view === name ? 'nav-item active' : 'nav-item'} onClick={() => { setView(name); setMobileNav(false) }}>
              <Icon size={18} /><span>{name}</span>
            </button>
          ))}
        </nav>
        <div className="store-status"><span className="status-dot" /> Store online</div>
      </aside>

      <main className="main">
        <header className="topbar">
          <button className="mobile-menu" aria-label="Open menu" onClick={() => setMobileNav(true)}><Menu size={20} /></button>
          <div><span className="eyebrow">Ngei and Sons Main Store</span><h1>{view}</h1></div>
          <div className="top-actions">
            {lowStockCount > 0 && (
              <button className="icon-button" title={`${lowStockCount} low-stock items — view products`} aria-label={`${lowStockCount} low-stock items`} onClick={() => setView('Products')}>{lowStockCount}</button>
            )}
            <button className="avatar" title="Sign out" aria-label="Sign out" onClick={logout}>JN</button>
          </div>
        </header>

        {view === 'Point of Sale' && (
          <div className="pos-layout">
            <section className="catalog">
              <div className="catalog-toolbar">
                <label className="search-box"><Search size={18} /><input value={search} onChange={(e) => { setSearch(e.target.value); setNotice('') }} onKeyDown={handleSearchEnter} placeholder="Search or scan barcode" aria-label="Search products or scan barcode" /></label>
                <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
                  {categories.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              {notice && <p className="search-hint">{notice}</p>}
              <div className="product-grid">
                {filtered.length === 0 && <div className="empty-state">No products match this filter</div>}
                {filtered.map((product) => (
                  <button className="product-card" key={product.id} disabled={product.stock === 0} onClick={() => addToCart(product)}>
                    <span className="product-icon"><Archive size={24} /></span>
                    <span className="product-name">{product.name}</span>
                    {product.stock === 0
                      ? <span className="product-meta out">Out of stock</span>
                      : <span className="product-meta">{product.sku} · {product.stock} in stock</span>}
                    <strong>{currency.format(product.price)}</strong>
                  </button>
                ))}
              </div>
            </section>

            <aside className="cart-panel">
              <div className="cart-heading"><div><span className="eyebrow">Current sale</span><h2>Cart · {cart.length}</h2></div><button onClick={clearCart} title="Clear cart" aria-label="Clear cart" disabled={!cart.length || payBusy}><Trash2 size={17} /></button></div>
              <label className="customer-select"><UserRound size={17} /><input list="customer-options" aria-label="Customer" value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="Walk-in customer" /><datalist id="customer-options">{customerList.map((c) => <option key={c} value={c} />)}</datalist></label>
              <div className="cart-lines">
                {cart.length === 0 ? <div className="empty-cart"><ShoppingBag size={32} /><p>Scan or select products</p></div> : cart.map((item) => (
                  <div className="cart-line" key={item.id}>
                    <div className="line-thumb"><PackagePlus size={16} /></div>
                    <div className="line-name"><strong>{item.name}</strong><span>{currency.format(item.price)}</span></div>
                    <div className="quantity">
                      <button onClick={() => changeQuantity(item.id, -1)} aria-label={`Remove one ${item.name}`}><Minus size={13} /></button><span>{item.quantity}</span><button onClick={() => changeQuantity(item.id, 1)} aria-label={`Add one ${item.name}`}><Plus size={13} /></button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="totals">
                <div><span>Subtotal</span><strong>{currency.format(subtotal)}</strong></div>
                <div><span>VAT (16%)</span><strong>{currency.format(tax)}</strong></div>
                <div className="grand-total"><span>Total</span><strong>{currency.format(total)}</strong></div>
              </div>
              {cart.length > 0 && (
                <>
                  <div className="payment-options">
                    <button className={payment === 'Cash' ? 'payment active' : 'payment'} aria-pressed={payment === 'Cash'} disabled={payBusy} onClick={() => choosePayment('Cash')}><WalletCards size={15} /><span>Cash</span></button>
                    <button className={payment === 'M-Pesa' ? 'payment active' : 'payment'} aria-pressed={payment === 'M-Pesa'} disabled={payBusy} onClick={() => choosePayment('M-Pesa')}><Smartphone size={15} /><span>M-Pesa</span></button>
                    <button className={payment === 'Card' ? 'payment active' : 'payment'} aria-pressed={payment === 'Card'} disabled={payBusy} onClick={() => choosePayment('Card')}><CreditCard size={15} /><span>Card</span></button>
                  </div>
                  {payment === 'Cash' && (
                    <label className="form-field">Amount received
                      <input inputMode="decimal" value={cashReceived} onChange={(e) => setCashReceived(e.target.value)} placeholder={String(total)} />
                    </label>
                  )}
                  {payment === 'Cash' && cashReceived.trim() !== '' && !cashOk && <p className="field-error">Amount received is less than the total</p>}
                  {payment === 'Cash' && cashOk && <p className="change-line"><span>Change due</span><strong>{currency.format(change)}</strong></p>}
                  {payment === 'M-Pesa' && (
                    <label className="form-field">M-Pesa phone
                      <input inputMode="tel" value={mpesaPhone} onChange={(e) => setMpesaPhone(e.target.value)} placeholder="0712 345 678" />
                    </label>
                  )}
                  {payment === 'M-Pesa' && mpesaPhone.trim() !== '' && !mpesaOk && <p className="field-error">Enter a valid Safaricom number, e.g. 0712 345 678</p>}
                  {payment === 'Card' && (
                    <label className="form-field">Terminal reference
                      <input value={cardRef} onChange={(e) => setCardRef(e.target.value)} placeholder="Card transaction ID" />
                    </label>
                  )}
                  {payment === 'Card' && cardRef.trim() !== '' && !cardOk && <p className="field-error">Enter the terminal reference (3+ characters)</p>}
                  <button className="pay-button" disabled={!cart.length || !paymentOk || payBusy} onClick={handlePay}>{payLabel}</button>
                  {payment === 'M-Pesa' && payState === 'waiting' && <p className="pay-status">Sent prompt<span className="dots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span></p>}
                  {payment === 'M-Pesa' && payState === 'sending' && <p className="pay-status">Requesting a prompt from M-Pesa…</p>}
                  {payError && <p className="field-error">{payError}</p>}
                </>
              )}
              {payState === 'success' && cart.length === 0 && <p className="pay-status success">Payment successful</p>}
            </aside>
          </div>
        )}

        {view !== 'Point of Sale' && <OverviewView view={view} products={products} sales={sales} etims={etims} onChangeEtims={setEtims} onAddProduct={() => setAddOpen(true)} onOpenReceipt={setReceipt} />}
      </main>

      {addOpen && (
        <div className="modal-backdrop checkout-backdrop" onMouseDown={() => setAddOpen(false)}>
          <form className="checkout-modal" onSubmit={addProduct} onMouseDown={(e) => e.stopPropagation()}>
            <button type="button" className="modal-close" aria-label="Close" onClick={() => setAddOpen(false)}><X size={18} /></button>
            <span className="eyebrow">Inventory</span><h2>Add product</h2>
            <div className="add-grid">
              <label className="form-field full">Product name
                <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. Sugar 2kg" autoFocus />
              </label>
              <label className="form-field">Price (KES)
                <input inputMode="decimal" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} placeholder="180" />
              </label>
              <label className="form-field">Stock
                <input inputMode="numeric" value={draft.stock} onChange={(e) => setDraft({ ...draft, stock: e.target.value })} placeholder="24" />
              </label>
              <label className="form-field full">Category
                <select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
                  {categories.filter((c) => c !== 'All categories').map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
            </div>
            <button className="pay-button" type="submit" disabled={!draft.name.trim() || !(Number(draft.price) > 0) || draft.stock.trim() === '' || Number.isNaN(Number(draft.stock)) || Number(draft.stock) < 0}>Save product</button>
          </form>
        </div>
      )}

      {receipt && (
        <div className="modal-backdrop receipt-backdrop" onMouseDown={() => setReceipt(null)}>
          <div className="receipt-modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="receipt-head"><div className="brand-mark">{STORE_NAME.charAt(0)}</div><strong>{STORE_NAME}</strong></div>
            <div className="receipt-line receipt-id"><span>Receipt no.</span><strong>{receipt.id}</strong></div>
            <p>{new Date(receipt.time).toLocaleString('en-KE')}</p>
            <div className="receipt-line"><span>Paid by</span><strong>{receipt.customer}</strong></div>
            <div className="receipt-line"><span>Phone</span><strong>{receipt.phone || '—'}</strong></div>
            {receipt.items.map((item) => <div className="receipt-line" key={item.id}><span>{item.quantity} × {item.name}</span><strong>{currency.format(item.price * item.quantity)}</strong></div>)}
            <div className="receipt-line"><span>Subtotal</span><strong>{currency.format(receipt.subtotal)}</strong></div>
            <div className="receipt-line"><span>VAT (16%)</span><strong>{currency.format(receipt.tax)}</strong></div>
            <div className="receipt-total"><span>Total</span><strong>{currency.format(receipt.total)}</strong></div>
            <div className="receipt-line"><span>Payment</span><strong>{receipt.payment}</strong></div>
            {receipt.mpesaReceipt && <div className="receipt-line"><span>Transaction</span><strong>{receipt.mpesaReceipt}</strong></div>}
            {etims.enabled && (receipt.invoice || etims.pin || etims.vatNo) && (
              <div className="etims-block">
                {receipt.invoice && <div className="receipt-line"><span>Invoice</span><strong>{receipt.invoice}</strong></div>}
                {etims.pin && <div className="receipt-line"><span>KRA PIN</span><strong>{etims.pin}</strong></div>}
                {etims.vatNo && <div className="receipt-line"><span>VAT no</span><strong>{etims.vatNo}</strong></div>}
                {etims.branch && <div className="receipt-line"><span>Branch</span><strong>{etims.branch}</strong></div>}
              </div>
            )}
            <p className="receipt-thanks">Thank you for shopping with us and welcome back</p>
            <div className="receipt-actions"><button onClick={() => setReceipt(null)}>Close</button><button onClick={() => window.print()}><Printer size={16} /> Print</button></div>
          </div>
        </div>
      )}
    </div>
  )
}

// A metric card that can be opened shows the records behind its figure.
type DetailRow = { name: string; detail: string; extra: string }
type DetailPanel = { title: string; rows: DetailRow[] }
type Card = { label: string; value: string; trend: string; detail?: DetailPanel }

function OverviewView({ view, products, sales, etims, onChangeEtims, onAddProduct, onOpenReceipt }: { view: View; products: Product[]; sales: Sale[]; etims: EtimsConfig; onChangeEtims: (next: EtimsConfig) => void; onAddProduct: () => void; onOpenReceipt: (sale: Sale) => void }) {
  // oxlint-disable-next-line react/purity -- day boundary is display-only; client-only app, no SSR mismatch
  const startOfToday = new Date()
  startOfToday.setHours(0, 0, 0, 0)
  const todays = sales.filter((s) => new Date(s.time) >= startOfToday)
  const revenue = todays.reduce((sum, s) => sum + s.total, 0)
  const byMethod = (method: PaymentMethod) => todays.filter((s) => s.payment === method).reduce((sum, s) => sum + s.total, 0)
  const lowStockList = products.filter((p) => p.stock < 20)
  const lowStock = lowStockList.length
  const inventory = products.reduce((sum, p) => sum + p.price * p.stock, 0)

  // Opening a metric card reveals the records that make up the number.
  const [cardDetail, setCardDetail] = useState<DetailPanel | null>(null)

  // KRA eTIMS details are entered from the Dashboard.
  const [etimsOpen, setEtimsOpen] = useState(false)

  const saleRow = (s: Sale): DetailRow => ({
    name: s.id,
    detail: `${s.customer}${s.phone ? ` · ${s.phone}` : ''} · ${s.payment}`,
    extra: currency.format(s.total),
  })
  const productRow = (p: Product): DetailRow => ({
    name: p.name,
    detail: `${p.sku} · ${p.stock} in stock`,
    extra: currency.format(p.price * p.stock),
  })
  const byValue = [...products].sort((a, b) => b.price * b.stock - a.price * a.stock).map(productRow)
  const categories: DetailRow[] = [...new Set(products.map((p) => p.category))].map((cat) => {
    const inCat = products.filter((p) => p.category === cat)
    return {
      name: cat,
      detail: `${inCat.length} product${inCat.length === 1 ? '' : 's'}`,
      extra: currency.format(inCat.reduce((sum, p) => sum + p.price * p.stock, 0)),
    }
  })

  const sampleRows: Record<string, DetailRow[]> = {
    Customers: [
      { name: 'Esther Wanjiku', detail: '0712 345 678 · Regular', extra: currency.format(8450) },
      { name: 'Kamau Stores', detail: '0722 118 904 · Wholesale', extra: currency.format(41200) },
      { name: 'Achieng Retail', detail: '0711 553 210 · Retail', extra: currency.format(22980) },
    ],
    Suppliers: [
      { name: 'Kenya Flour Mills', detail: 'Unga, flour · Lead time 2 days', extra: currency.format(120000) },
      { name: 'Brookside Dairy', detail: 'Milk, yogurt · Daily delivery', extra: currency.format(64500) },
      { name: 'Bidco Africa', detail: 'Cooking oil, fat · Weekly', extra: currency.format(88000) },
    ],
    Staff: [
      { name: 'Mary Wairimu', detail: 'Cashier · Morning shift', extra: 'Active' },
      { name: 'Peter Otieno', detail: 'Cashier · Evening shift', extra: 'Active' },
      { name: 'Jonathan Ngei', detail: 'Admin · Full access', extra: 'Active' },
    ],
  }

  const cards: Card[] =
    view === 'Dashboard'
      ? [
          { label: "Today's sales", value: currency.format(revenue), trend: `${todays.length} transaction${todays.length === 1 ? '' : 's'}`, detail: { title: "Today's sales", rows: todays.map(saleRow) } },
          { label: 'Transactions', value: String(todays.length), trend: 'Today', detail: { title: 'Transactions today', rows: todays.map(saleRow) } },
          { label: 'Low stock', value: `${lowStock} items`, trend: lowStock ? 'Needs review' : 'All good', detail: { title: 'Low stock items', rows: lowStockList.map(productRow) } },
          { label: 'Inventory value', value: currency.format(inventory), trend: 'At cost', detail: { title: 'Inventory value by product', rows: byValue } },
        ]
      : view === 'Products'
        ? [
            { label: 'Total products', value: String(products.length), trend: 'Active', detail: { title: 'All products', rows: products.map(productRow) } },
            { label: 'Low stock', value: String(lowStock), trend: 'Review', detail: { title: 'Low stock items', rows: lowStockList.map(productRow) } },
            { label: 'Inventory value', value: currency.format(inventory), trend: 'At cost', detail: { title: 'Inventory value by product', rows: byValue } },
            { label: 'Categories', value: String(categories.length), trend: 'Active', detail: { title: 'Categories', rows: categories } },
          ]
        : view === 'Reports'
          ? [
              { label: 'Revenue today', value: currency.format(revenue), trend: `${todays.length} sales`, detail: { title: 'Sales today', rows: todays.map(saleRow) } },
              { label: 'Cash', value: currency.format(byMethod('Cash')), trend: 'Paid in cash', detail: { title: 'Cash sales today', rows: todays.filter((s) => s.payment === 'Cash').map(saleRow) } },
              { label: 'M-Pesa', value: currency.format(byMethod('M-Pesa')), trend: 'Mobile money', detail: { title: 'M-Pesa sales today', rows: todays.filter((s) => s.payment === 'M-Pesa').map(saleRow) } },
              { label: 'Card', value: currency.format(byMethod('Card')), trend: 'Card terminal', detail: { title: 'Card sales today', rows: todays.filter((s) => s.payment === 'Card').map(saleRow) } },
            ]
          : view === 'Customers'
            ? [
                { label: 'Customers', value: '3', trend: 'Saved', detail: { title: 'Customers', rows: sampleRows.Customers } },
                { label: 'New this month', value: '1', trend: '+1 vs last', detail: { title: 'Customers', rows: sampleRows.Customers } },
                { label: 'Average spend', value: currency.format(24100), trend: 'Lifetime', detail: { title: 'Customers', rows: sampleRows.Customers } },
                { label: 'Walk-ins today', value: String(todays.filter((s) => s.customer === 'Walk-in customer').length), trend: 'Today', detail: { title: 'Walk-ins today', rows: todays.filter((s) => s.customer === 'Walk-in customer').map(saleRow) } },
              ]
            : view === 'Suppliers'
              ? [
                  { label: 'Suppliers', value: '3', trend: 'Active', detail: { title: 'Suppliers', rows: sampleRows.Suppliers } },
                  { label: 'Open orders', value: '2', trend: 'In transit', detail: { title: 'Suppliers', rows: sampleRows.Suppliers } },
                  { label: 'Pending deliveries', value: '1', trend: 'This week', detail: { title: 'Suppliers', rows: sampleRows.Suppliers } },
                  { label: 'On-time rate', value: '94%', trend: 'Last 30 days', detail: { title: 'Suppliers', rows: sampleRows.Suppliers } },
                ]
              : [
                  { label: 'Staff on duty', value: '2', trend: 'Today', detail: { title: 'Staff', rows: sampleRows.Staff } },
                  { label: 'Cashiers', value: '2', trend: 'Shifts', detail: { title: 'Cashiers', rows: sampleRows.Staff.filter((r) => r.detail.includes('Cashier')) } },
                  { label: 'Admins', value: '1', trend: 'Full access', detail: { title: 'Admins', rows: sampleRows.Staff.filter((r) => r.detail.includes('Admin')) } },
                  { label: 'Sales this shift', value: String(todays.length), trend: 'Today', detail: { title: 'Sales this shift', rows: todays.map(saleRow) } },
                ]



  const rows: { name: string; detail: string; extra: string; sale?: Sale }[] =
    view === 'Products'
      ? products.map((p) => ({ name: p.name, detail: `${p.sku} · ${p.category}`, extra: currency.format(p.price) }))
      : view === 'Dashboard' || view === 'Reports'
        ? sales.slice(0, 6).map((s) => ({
            name: s.id,
            detail: `${s.payment}${s.phone ? ` · ${s.phone}` : ''} · ${s.items.length} items · ${new Date(s.time).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' })}`,
            extra: currency.format(s.total),
            sale: s,
          }))
        : sampleRows[view] ?? []

  const heading = view === 'Dashboard'
    ? 'Recent activity'
    : view === 'Reports'
      ? 'Recent sales'
      : view === 'Products'
        ? 'Inventory'
        : 'Records'

  const emptyMessage = view === 'Dashboard' || view === 'Reports'
    ? 'No sales yet — ring up a sale in Point of Sale'
    : 'Nothing here yet'

  return (
    <div className="overview">
      <div className="metric-grid">
        {cards.map((card) => (
          <button
            type="button"
            className={`metric-card${card.detail ? ' clickable' : ''}`}
            key={card.label}
            disabled={!card.detail}
            onClick={() => card.detail && setCardDetail(card.detail)}
          >
            <span>{card.label}</span>
            <strong>{card.value}</strong>
            <small>{card.trend}</small>
          </button>
        ))}
      </div>
      {view === 'Dashboard' && (
        <section className="etims-panel">
          <div className="etims-info">
            <span className="eyebrow">KRA eTIMS</span>
            <h2>{etims.enabled ? 'Configured' : 'Not configured'}</h2>
            <p>
              {etims.enabled
                ? `${todays.length} invoice${todays.length === 1 ? '' : 's'} issued today`
                : 'Add your KRA PIN and VAT number so receipts carry the eTIMS details'}
            </p>
            <small>Invoices print on receipts but are not yet submitted to KRA.</small>
          </div>
          <div className="etims-actions">
            <span className={`etims-dot${etims.enabled ? ' on' : ''}`} aria-hidden="true" />
            <button onClick={() => setEtimsOpen(true)}>{etims.enabled ? 'Edit details' : 'Set up eTIMS'}</button>
          </div>
        </section>
      )}

      <section className="data-panel">
        <div className="data-heading"><div><span className="eyebrow">{view}</span><h2>{heading}</h2></div>{view === 'Products' && <button onClick={onAddProduct}><Plus size={16} /> Add product</button>}</div>
        <div className="data-table">
          {rows.length === 0
            ? <div className="empty-state">{emptyMessage}</div>
            : rows.map((row) => {
                const sale = row.sale
                const body = (
                  <>
                    <div className="row-icon"><Archive size={16} /></div>
                    <div><strong>{row.name}</strong><span>{row.detail}</span></div>
                    <strong>{row.extra}</strong>
                  </>
                )
                return sale ? (
                  <button type="button" className="data-row clickable" key={row.name} onClick={() => onOpenReceipt(sale)}>{body}</button>
                ) : (
                  <div className="data-row" key={row.name}>{body}</div>
                )
              })}
        </div>
      </section>

      {cardDetail && (
        <div className="modal-backdrop" onMouseDown={() => setCardDetail(null)}>
          <div className="checkout-modal detail-modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="data-heading">
              <div><span className="eyebrow">{view}</span><h2>{cardDetail.title}</h2></div>
              <button type="button" aria-label="Close" onClick={() => setCardDetail(null)}><X size={16} /></button>
            </div>
            <div className="data-table">
              {cardDetail.rows.length === 0
                ? <div className="empty-state">Nothing recorded yet</div>
                : cardDetail.rows.map((row) => (
                    <div className="data-row" key={row.name}>
                      <div className="row-icon"><Archive size={16} /></div>
                      <div><strong>{row.name}</strong><span>{row.detail}</span></div>
                      <strong>{row.extra}</strong>
                    </div>
                  ))}
            </div>
          </div>
        </div>
      )}

      {etimsOpen && (
        <div className="modal-backdrop" onMouseDown={() => setEtimsOpen(false)}>
          <div className="checkout-modal detail-modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="data-heading">
              <div><span className="eyebrow">KRA eTIMS</span><h2>Business details</h2></div>
              <button type="button" aria-label="Close" onClick={() => setEtimsOpen(false)}><X size={16} /></button>
            </div>
            <label className="form-field">KRA PIN
              <input value={etims.pin} maxLength={11} placeholder="P051234567X" onChange={(e) => onChangeEtims({ ...etims, pin: e.target.value.toUpperCase() })} />
            </label>
            <label className="form-field">VAT registration number
              <input value={etims.vatNo} inputMode="numeric" placeholder="e.g. 1234567890" onChange={(e) => onChangeEtims({ ...etims, vatNo: e.target.value })} />
            </label>
            <label className="form-field">Branch
              <input value={etims.branch} placeholder="Main Store" onChange={(e) => onChangeEtims({ ...etims, branch: e.target.value })} />
            </label>
            <label className="etims-toggle">
              <input type="checkbox" checked={etims.enabled} onChange={(e) => onChangeEtims({ ...etims, enabled: e.target.checked })} />
              <span>Show eTIMS details on receipts</span>
            </label>
            <p className="etims-note">Receipts carry these details now. Nothing is sent to KRA yet — that needs your eTIMS credentials and a live connection.</p>
            <button className="pay-button" onClick={() => setEtimsOpen(false)}>Done</button>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
