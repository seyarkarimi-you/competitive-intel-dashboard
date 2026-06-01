# Competitive Intelligence Dashboard

A dark-themed dashboard that researches up to 5 competitors at once using the
[You.com Search API](https://ydc-index.io). Each competitor gets a card with the
top 3 web results for recent news, product launches, and funding.

## Stack

- **Backend:** Node.js + Express
- **Frontend:** Vanilla JS + CSS (no build step)
- **Cache:** In-memory, 15-minute TTL per competitor

## Setup

```bash
npm install
export YDC_API_KEY="your-key-here"
npm start
```

Then open http://localhost:3000.

## How it works

1. Enter up to 5 competitor names and click **Run Analysis**.
2. For each name the server queries `https://ydc-index.io/v1/search` with the
   query `"[name] latest news product launch funding 2026"` (auth via the
   `X-API-Key` header).
3. Results are cached for 15 minutes. Re-running uses the cache; **Refresh All**
   bypasses it and forces a fresh fetch.
4. Each card shows the company name, top 3 results (title, snippet, source,
   link), a cached/fresh badge, and the fetch timestamp.

## Notes

- One competitor failing (bad query, API error) doesn't fail the whole batch —
  that card shows an inline error and the rest still render.
- The result parser is defensive about the API's JSON shape (`results`, `hits`,
  `web.results`, or `data`), so it adapts if the response structure varies.
