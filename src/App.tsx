import { useMemo, useState } from 'react'
import {
  Archive, BarChart3, Boxes, ChevronRight, CreditCard,
  LayoutDashboard, Menu, Minus, PackagePlus, Plus, Printer, Search, ShoppingBag,
  Smartphone, Trash2, Truck, UserRound, Users, WalletCards, X,
} from 'lucide-react'
import './App.css'

type Product = { id: number; name: string; sku: string; price: number; stock: number; category: string }
type CartItem = Product & { quantity: number }
type PaymentMethod = 'Cash' | 'M-Pesa' | 'Card'
type View = 'Dashboard' | 'Point of Sale' | 'Products' | 'Customers' | 'Suppliers' | 'Staff' | 'Reports'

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

const currency = new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES', maximumFractionDigits: 0 })

function App() {
  const [view, setView] = useState<View>('Point of Sale')
  const [mobileNav, setMobileNav] = useState(false)
  const [products, setProducts] = useState(initialProducts)
  const [cart, setCart] = useState<CartItem[]>([])
  const [search, setSearch] = useState('')
  const [payment, setPayment] = useState<PaymentMethod>('Cash')
  const [customer, setCustomer] = useState('Walk-in customer')
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [receipt, setReceipt] = useState<string | null>(null)
  const [receiptItems, setReceiptItems] = useState<CartItem[]>([])
  const [receiptTotal, setReceiptTotal] = useState(0)

  const filtered = useMemo(
    () => products.filter((p) => `${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(search.toLowerCase())),
    [products, search],
  )
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const tax = Math.round(subtotal * 0.16)
  const total = subtotal + tax

  const addToCart = (product: Product) => {
    setCart((items) => {
      const found = items.find((item) => item.id === product.id)
      if (found) return items.map((item) => item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item)
      return [...items, { ...product, quantity: 1 }]
    })
  }

  const changeQuantity = (id: number, delta: number) => {
    setCart((items) => items
      .map((item) => item.id === id ? { ...item, quantity: item.quantity + delta } : item)
      .filter((item) => item.quantity > 0))
  }

  const completeSale = () => {
    if (!cart.length) return
    const number = `POS-${Date.now().toString().slice(-6)}`
    setReceiptItems(cart)
    setReceiptTotal(total)
    setProducts((items) => items.map((item) => {
      const sold = cart.find((line) => line.id === item.id)
      return sold ? { ...item, stock: Math.max(0, item.stock - sold.quantity) } : item
    }))
    setReceipt(number)
    setCart([])
    setCheckoutOpen(false)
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

  return (
    <div className="app-shell">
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
          <button className="mobile-menu" onClick={() => setMobileNav(true)}><Menu size={20} /></button>
          <div><span className="eyebrow">Nairobi Main Store</span><h1>{view}</h1></div>
          <div className="top-actions">
            <button className="icon-button" title="Notifications">!</button>
            <div className="avatar">JN</div>
          </div>
        </header>

        {view === 'Point of Sale' && (
          <div className="pos-layout">
            <section className="catalog">
              <div className="catalog-toolbar">
                <label className="search-box"><Search size={18} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search or scan barcode" /></label>
                <select aria-label="Customer"><option>All categories</option><option>Groceries</option><option>Dairy</option><option>Drinks</option></select>
              </div>
              <div className="product-grid">
                {filtered.map((product) => (
                  <button className="product-card" key={product.id} onClick={() => addToCart(product)}>
                    <span className="product-icon"><Archive size={24} /></span>
                    <span className="product-name">{product.name}</span>
                    <span className="product-meta">{product.sku} · {product.stock} in stock</span>
                    <strong>{currency.format(product.price)}</strong>
                  </button>
                ))}
              </div>
            </section>

            <aside className="cart-panel">
              <div className="cart-heading"><div><span className="eyebrow">Current sale</span><h2>Cart · {cart.length}</h2></div><button onClick={() => setCart([])} title="Clear cart"><Trash2 size={17} /></button></div>
              <button className="customer-select" onClick={() => setCustomer(customer === 'Walk-in customer' ? 'Esther Wanjiku' : 'Walk-in customer')}><UserRound size={17} /><span>{customer}</span><ChevronRight size={17} /></button>
              <div className="cart-lines">
                {cart.length === 0 ? <div className="empty-cart"><ShoppingBag size={32} /><p>Scan or select products</p></div> : cart.map((item) => (
                  <div className="cart-line" key={item.id}>
                    <div className="line-thumb"><PackagePlus size={16} /></div>
                    <div className="line-name"><strong>{item.name}</strong><span>{currency.format(item.price)}</span></div>
                    <div className="quantity">
                      <button onClick={() => changeQuantity(item.id, -1)}><Minus size={13} /></button><span>{item.quantity}</span><button onClick={() => changeQuantity(item.id, 1)}><Plus size={13} /></button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="totals">
                <div><span>Subtotal</span><strong>{currency.format(subtotal)}</strong></div>
                <div><span>VAT (16%)</span><strong>{currency.format(tax)}</strong></div>
                <div className="grand-total"><span>Total</span><strong>{currency.format(total)}</strong></div>
              </div>
              <button className="pay-button" disabled={!cart.length} onClick={() => setCheckoutOpen(true)}>Charge {currency.format(total)}</button>
            </aside>
          </div>
        )}

        {view !== 'Point of Sale' && <OverviewView view={view} products={products} />}
      </main>

      {checkoutOpen && (
        <div className="modal-backdrop" onMouseDown={() => setCheckoutOpen(false)}>
          <div className="checkout-modal" onMouseDown={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setCheckoutOpen(false)}><X size={18} /></button>
            <span className="eyebrow">Payment</span><h2>{currency.format(total)}</h2>
            <div className="payment-options">
              <button className={payment === 'Cash' ? 'payment active' : 'payment'} onClick={() => setPayment('Cash')}><WalletCards size={22} /><span>Cash</span></button>
              <button className={payment === 'M-Pesa' ? 'payment active' : 'payment'} onClick={() => setPayment('M-Pesa')}><Smartphone size={22} /><span>M-Pesa</span></button>
              <button className={payment === 'Card' ? 'payment active' : 'payment'} onClick={() => setPayment('Card')}><CreditCard size={22} /><span>Card</span></button>
            </div>
            {payment === 'M-Pesa' && <label className="form-field">M-Pesa phone<input inputMode="tel" placeholder="0712 345 678" /></label>}
            {payment === 'Card' && <label className="form-field">Terminal reference<input placeholder="Card transaction ID" /></label>}
            {payment === 'Cash' && <label className="form-field">Amount received<input inputMode="decimal" defaultValue={total} /></label>}
            <button className="pay-button" onClick={completeSale}>Complete {payment} sale</button>
          </div>
        </div>
      )}

      {receipt && (
        <div className="modal-backdrop" onMouseDown={() => setReceipt(null)}>
          <div className="receipt-modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="receipt-head"><div className="brand-mark">P</div><strong>PAYNEST POS</strong></div>
            <p>Receipt {receipt}</p><p>Customer: {customer}</p>
            {receiptItems.map((item) => <div className="receipt-line" key={item.id}><span>{item.quantity} × {item.name}</span><strong>{currency.format(item.price * item.quantity)}</strong></div>)}
            <div className="receipt-total"><span>Total</span><strong>{currency.format(receiptTotal)}</strong></div>
            <div className="receipt-actions"><button onClick={() => setReceipt(null)}>Close</button><button onClick={() => window.print()}><Printer size={16} /> Print</button></div>
          </div>
        </div>
      )}
    </div>
  )
}

function OverviewView({ view, products }: { view: View; products: Product[] }) {
  const cards = view === 'Dashboard'
    ? [{ label: 'Today sales', value: 'KES 48,260', trend: '+12.4%' }, { label: 'Transactions', value: '124', trend: '+8 today' }, { label: 'Low stock', value: '5 items', trend: 'Needs review' }, { label: 'Net profit', value: 'KES 14,820', trend: '+18.2%' }]
    : [{ label: 'Total records', value: String(products.length), trend: 'Active' }, { label: 'Low stock', value: String(products.filter((p) => p.stock < 20).length), trend: 'Review' }, { label: 'Inventory value', value: currency.format(products.reduce((s, p) => s + p.price * p.stock, 0)), trend: 'At cost' }, { label: 'Categories', value: String(new Set(products.map((p) => p.category)).size), trend: 'Active' }]
  return (
    <div className="overview">
      <div className="metric-grid">{cards.map((card) => <article className="metric-card" key={card.label}><span>{card.label}</span><strong>{card.value}</strong><small>{card.trend}</small></article>)}</div>
      <section className="data-panel">
        <div className="data-heading"><div><span className="eyebrow">{view}</span><h2>{view === 'Dashboard' ? 'Recent activity' : 'Records'}</h2></div><button><Plus size={16} /> Add new</button></div>
        <div className="data-table">
          {(view === 'Products' ? products : [
            { name: 'Sale POS-482106', detail: 'Cash · 3 items', extra: 'KES 1,245' },
            { name: 'Sale POS-482105', detail: 'M-Pesa · 5 items', extra: 'KES 2,890' },
            { name: 'Sale POS-482104', detail: 'Card · 2 items', extra: 'KES 780' },
          ]).map((row, index) => <div className="data-row" key={index}><div className="row-icon"><Archive size={16} /></div><div><strong>{'name' in row ? row.name : ''}</strong><span>{'detail' in row ? row.detail : ('category' in row ? row.category : '')}</span></div><strong>{'extra' in row ? row.extra : ('price' in row ? currency.format(row.price) : '')}</strong></div>)}
        </div>
      </section>
    </div>
  )
}

export default App
