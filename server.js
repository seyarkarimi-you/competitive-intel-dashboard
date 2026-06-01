import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = process.env.PORT || 3000;
const YDC_API_KEY = process.env.YDC_API_KEY;
const YDC_ENDPOINT = "https://ydc-index.io/v1/search";
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_COMPETITORS = 5;

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ---- In-memory cache: key = normalized competitor name ----
const cache = new Map(); // name -> { fetchedAt: number, data: object }

function cacheKey(name) {
  return name.trim().toLowerCase();
}

function getCached(name) {
  const entry = cache.get(cacheKey(name));
  if (!entry) return null;
  if (Date.now() - entry.fetchedAt > CACHE_TTL_MS) {
    cache.delete(cacheKey(name));
    return null;
  }
  return entry;
}

function setCached(name, data) {
  cache.set(cacheKey(name), { fetchedAt: Date.now(), data });
}

// ---- Normalize a single You.com search result into our card shape ----
// The Search API returns { results: { web: [...], news: [...] }, metadata }.
// We merge web + news (web first — it carries richer snippets), dedupe by URL,
// and keep the top 3.
function normalizeResults(payload) {
  const buckets = payload?.results || {};
  const web = Array.isArray(buckets.web) ? buckets.web : [];
  const news = Array.isArray(buckets.news) ? buckets.news : [];

  const seen = new Set();
  const merged = [];
  for (const h of [...web, ...news]) {
    const url = h.url || h.link || "";
    if (!url || seen.has(url)) continue;
    seen.add(url);
    merged.push({
      title: h.title || h.name || "Untitled",
      snippet:
        (Array.isArray(h.snippets) && h.snippets.length
          ? h.snippets.join(" ")
          : h.description || h.snippet || "").trim(),
      source: h.source || h.site_name || hostnameFromUrl(url) || "",
      url,
    });
    if (merged.length >= 3) break;
  }
  return merged;
}

function hostnameFromUrl(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

// ---- Query the You.com Search API for one competitor ----
async function fetchCompetitor(name) {
  const query = `${name} latest news product launch funding 2026`;
  const url = `${YDC_ENDPOINT}?query=${encodeURIComponent(query)}`;

  const res = await fetch(url, {
    headers: {
      "X-API-Key": YDC_API_KEY,
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `You.com API returned ${res.status} ${res.statusText}${
        body ? `: ${body.slice(0, 200)}` : ""
      }`
    );
  }

  const payload = await res.json();
  return normalizeResults(payload);
}

// ---- Build a card for one competitor (cached or fresh) ----
async function buildCard(name, { force = false } = {}) {
  if (!force) {
    const cached = getCached(name);
    if (cached) {
      return {
        name,
        results: cached.data,
        fetchedAt: cached.fetchedAt,
        cached: true,
      };
    }
  }

  try {
    const results = await fetchCompetitor(name);
    setCached(name, results);
    return { name, results, fetchedAt: Date.now(), cached: false };
  } catch (err) {
    return {
      name,
      results: [],
      fetchedAt: Date.now(),
      cached: false,
      error: err.message,
    };
  }
}

// ---- API route ----
app.post("/api/search", async (req, res) => {
  if (!YDC_API_KEY) {
    return res
      .status(500)
      .json({ error: "YDC_API_KEY environment variable is not set." });
  }

  const { competitors, force } = req.body || {};

  if (!Array.isArray(competitors) || competitors.length === 0) {
    return res
      .status(400)
      .json({ error: "Provide a non-empty array of competitor names." });
  }

  const names = competitors
    .map((c) => (typeof c === "string" ? c.trim() : ""))
    .filter(Boolean)
    .slice(0, MAX_COMPETITORS);

  if (names.length === 0) {
    return res.status(400).json({ error: "No valid competitor names provided." });
  }

  const cards = await Promise.all(
    names.map((name) => buildCard(name, { force: Boolean(force) }))
  );

  res.json({ cards });
});

app.listen(PORT, () => {
  console.log(`Competitive intel dashboard running at http://localhost:${PORT}`);
  if (!YDC_API_KEY) {
    console.warn("⚠  YDC_API_KEY is not set — searches will fail until it is.");
  }
});
