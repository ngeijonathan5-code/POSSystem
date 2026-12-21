# Paynest POS

A responsive point-of-sale web application for Kenyan retail businesses — built with React, TypeScript and Vite.

## Features

- **Admin sign-in** — PIN gate on launch, sign out from the avatar (demo password below)
- **Fast checkout** — live search, barcode-scanner support (scan or type a SKU and press Enter), category filter
- **Stock-aware cart** — quantity capped at available stock, out-of-stock products blocked
- **Payments** — Cash (with change calculation), M-Pesa (phone validation), Card (terminal reference)
- **VAT receipts** — 16% VAT breakdown with subtotal, total and payment method; printable receipt
- **Live dashboard & reports** — today's revenue, transaction count, payment split and low-stock alerts, all calculated from real sales
- **Inventory management** — add products; stock decrements after every sale
- **Persistence** — products, sales and session saved to browser localStorage (works offline)
- **Responsive** — desktop, tablet and mobile layouts

## Demo sign-in

```
Password: 1027
```

> Demo build only — this is a client-side PIN for the demo, not real authentication.

## Tech stack

- React 19 + TypeScript + Vite 8
- lucide-react icons
- oxlint

## Getting started

```powershell
npm install
npm run dev
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run lint` | Lint with oxlint |
| `npm run build` | Type-check + production build |
| `npm run preview` | Preview the production build |

## Project structure

```
src/
├── App.tsx      # App shell, POS screen, checkout, receipts, dashboard
├── App.css      # All styling (responsive + print rules)
├── index.css    # Global resets
└── main.tsx     # Entry point
```

## Data & storage

Everything stays in the browser (`localStorage`):

| Key | Holds |
| --- | --- |
| `paynest-auth` | Sign-in session |
| `paynest-products` | Inventory (stock updates persist) |
| `paynest-sales` | Sales history (last 100) |

## CI & deployment

- GitHub Actions runs lint + build on every push to `master` (`.github/workflows/ci.yml`)
- The project is linked to Vercel via `.vercel/`
