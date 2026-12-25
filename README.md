# Polymarket Stocks Hedging

<img width="2978" height="2132" alt="screenshot" src="https://github.com/user-attachments/assets/f5ff88a5-63f0-45d8-8d38-57a5836c202f" />

## What is this?

[Polymarket](https://polymarket.com) offers prediction markets on stock prices, such as "Will GOOGL close above $200 by
end of February?". These markets let you bet YES or NO on outcomes.

### The opportunity

By buying NO shares on price targets significantly above the current stock price, you're essentially betting the stock
won't reach that price. If you're right, you get $1 per share at expiration. If you're wrong but own the actual stock,
your stock gains offset the prediction market loss.

### Why it works

Prediction markets, especially low-liquidity ones, are often inefficient. You can frequently find 20-50%+ APY on
relatively safe scenarios (e.g., betting a stock won't rise 30% in 2 weeks).

### Example

GOOGL is at $180. A market asks "Will GOOGL hit $250 by March?". NO shares cost $0.92. If GOOGL stays below $250, you
profit $0.08/share (8.7% in a few weeks = high APY). If GOOGL somehow hits $250, you lose $0.92/share but your GOOGL
stock gained ~39%.

This tool scans Polymarket for these opportunities, ranks them by attractiveness, and optionally lets you execute trades
directly.

## Features

- **Market Scanner**: Scans Polymarket for stock price prediction markets and identifies opportunities based on delta
  from current price, time to expiry, and APY
- **Portfolio Dashboard**: View positions, available balance, and portfolio breakdown
- **Stock Holdings Tracker**: Enter your stock holdings to see hedge scenario calculations when trading
- **Trade Execution**: Execute trades directly with configurable max price and amount (optional - requires wallet setup)
- **Position Redemption**: Automatically redeems resolved winning positions

## Quick Start (View Only)

You can run the scanner without any wallet configuration to just discover opportunities.

### 1. Install dependencies

```bash
npm install
```

### 2. Configure scanner

Edit `config/config.json`:

```json
{
  "stocks": ["GOOGL", "AMZN"],
  "opportunities": {
    "opportunityAPY": 25,
    "minDisplayAPY": 8,
    "minDeltaPercent": 7
  }
}
```

| Field             | Description                                            |
| ----------------- | ------------------------------------------------------ |
| `stocks`          | Stock tickers to scan for                              |
| `opportunityAPY`  | Minimum APY to flag as "opportunity" (green highlight) |
| `minDisplayAPY`   | APY cutoff - hide opportunities below this             |
| `minDeltaPercent` | Delta (% from current stock price) cutoff              |

### 3. Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## Trading Setup (Optional)

To execute trades, you need to configure your Polymarket wallet.

> ⚠ Please read the [Security](#security) section carefully before enabling trading features

### 1. Create `.env` file

```bash
# Wallet credentials (required for trading)
POLYGON_PRIVATE_KEY=your_wallet_private_key
POLYMARKET_FUNDER_ADDRESS=your_polymarket_proxy_wallet_address

# Auth password for trading
TRADE_PASSWORD=your_secure_password

# Signs login sessions, any long random string, e.g. `openssl rand -hex 32`
AUTH_SECRET=your_random_secret
```

> **Finding your Polymarket proxy address**: This is the address Polymarket uses to hold your funds. You can find it in
> your Polymarket account settings or by checking the deposit address.

### 2. Login to trade

Click **Login** in the app header and enter your `TRADE_PASSWORD` to scan, trade or skip opportunities. Sessions last 30
days.

## Usage

### Dashboard

- **Positions**: Total value of open positions with count
- **Balance**: USDC balance available for trading
- **Opportunities**: Count of opportunities meeting the `opportunityAPY` threshold
- **Stock Holdings**: Enter shares you own for each stock to enable hedge calculations

### Opportunities Table

Click column headers to sort. Columns:

| Column   | Description                           |
| -------- | ------------------------------------- |
| Market   | Event title with link to Polymarket   |
| Strike   | Strike price of the bracket           |
| Delta    | % difference from current stock price |
| NO Price | Current best ask price for NO shares  |
| APY      | Annualized yield if NO wins           |
| Score    | Opportunity score (0-100)             |
| Expires  | Days until market resolution          |

### Trading

1. Click **Trade** on an opportunity
2. Adjust **Max Price** (highest price you'll pay)
3. Adjust **Max Amount** (budget limit)
4. Review shares, cost, APY, and profit preview
5. If you've entered stock holdings, see hedge scenarios showing:
   - Bet profit if stock stays below strike
   - Hedge cost % if stock rises above strike
6. Click **Execute**

### Skipping

Click **Skip** to hide an opportunity:

- **Snooze (24h)**: Reappears after 24 hours
- **Dismiss Forever**: Permanently hidden

## Scoring Formula

```
Score = APY Score (30 pts max) + Delta Score (70 pts max)

APY Score = min(APY, 200) / 200 * 30
Delta Score = min(|delta|, 50) / 50 * 70
```

Higher delta = safer bet (stock less likely to reach strike price).

## Security

- **Private Key**: Your `POLYGON_PRIVATE_KEY` grants full control over your wallet. Never share it, commit it to git, or
  expose it publicly. Use a dedicated wallet with limited funds.
- **Trade Password**: If exposing the UI on the internet, use a strong `TRADE_PASSWORD`. Anyone with access can execute
  trades on your behalf.
- **Auth Secret**: `AUTH_SECRET` signs login sessions; login is refused without it. Change it to log out every session,
  including after changing `TRADE_PASSWORD`.
- **Public Dashboard**: Visitors can view opportunities, positions and balance without logging in. Scanning, trading,
  skipping and managing orders require login.
- **Stock Holdings**: Stored locally in your browser (localStorage). Never sent to any server.
- **Self-hosted**: This app is designed to run on your own infrastructure. Don't use third-party hosted versions with
  your private key.

## Production Deployment

### Using Docker

```bash
docker compose up -d --build
```

The app runs on port 50003 by default.

### VPN Setup (Optional)

Required to place orders if your server is in a country where Polymarket is restricted (e.g., France).\
The `vpn` service runs [gluetun](https://github.com/qdm12/gluetun) and the app shares its network, so all app traffic
goes through the VPN. If you don't need it, remove the `vpn` service and the `network_mode` / `depends_on` of the `app`
service.

Set in `.env` (Proton VPN example, gluetun supports
[many providers](https://github.com/qdm12/gluetun-wiki/tree/main/setup/providers)):

```
VPN_SERVICE_PROVIDER=protonvpn
VPN_TYPE=openvpn
OPENVPN_USER=your-openvpn-username   # Proton dashboard > Account > OpenVPN credentials
OPENVPN_PASSWORD=your-openvpn-password
SERVER_COUNTRIES=Netherlands
GLUETUN_API_KEY=any-random-string     # e.g. openssl rand -hex 32
```

With `GLUETUN_API_KEY` set, the app waits for the VPN to be connected before starting, including when Docker restarts
containers on its own (e.g. after a reboot).

<div align="center">
  <h2>Made with ❤️ by</h2>
  <a href="https://github.com/RezaRahemtola">
    <img src="https://github.com/RezaRahemtola.png?size=85" width=85/>
    <br>
    <span>Reza Rahemtola</span>
  </a>
</div>
