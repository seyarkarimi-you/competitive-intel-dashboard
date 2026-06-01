const MAX = 5;
const inputsEl = document.getElementById("inputs");
const formEl = document.getElementById("search-form");
const gridEl = document.getElementById("grid");
const statusEl = document.getElementById("status");
const runBtn = document.getElementById("run-btn");
const refreshBtn = document.getElementById("refresh-btn");

// Build the 5 competitor inputs
for (let i = 0; i < MAX; i++) {
  const wrap = document.createElement("div");
  wrap.className = "input-wrap";
  wrap.innerHTML = `
    <span class="idx">${i + 1}</span>
    <input type="text" name="competitor" placeholder="Competitor ${i + 1}${
    i === 0 ? " (required)" : ""
  }" autocomplete="off" />
  `;
  inputsEl.appendChild(wrap);
}

function getNames() {
  return [...inputsEl.querySelectorAll("input")]
    .map((el) => el.value.trim())
    .filter(Boolean);
}

function setLoading(isLoading) {
  runBtn.disabled = isLoading;
  refreshBtn.disabled = isLoading;
}

function fmtTime(ts) {
  return new Date(ts).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

function skeletonCards(names) {
  gridEl.innerHTML = names
    .map(
      (name) => `
      <article class="card skeleton">
        <div class="card-head"><h2>${escapeHtml(name)}</h2>
          <div class="meta">Fetching…</div>
        </div>
        <ul class="results">
          ${`<li class="result"><div class="bar"></div><div class="bar short"></div></li>`.repeat(
            3
          )}
        </ul>
      </article>`
    )
    .join("");
}

function renderCard(card) {
  let inner;
  if (card.error) {
    inner = `<div class="card-error">⚠ ${escapeHtml(card.error)}</div>`;
  } else if (!card.results.length) {
    inner = `<div class="card-empty">No results found.</div>`;
  } else {
    inner = `<ul class="results">${card.results
      .map(
        (r) => `
        <li class="result">
          <a class="title" href="${escapeHtml(r.url)}" target="_blank" rel="noopener">
            ${escapeHtml(r.title)}
          </a>
          <p class="snippet">${escapeHtml(r.snippet)}</p>
          ${r.source ? `<span class="source">${escapeHtml(r.source)}</span>` : ""}
        </li>`
      )
      .join("")}</ul>`;
  }

  const badge = card.cached
    ? `<span class="badge cached">cached</span>`
    : `<span class="badge">fresh</span>`;

  return `
    <article class="card">
      <div class="card-head">
        <h2>${escapeHtml(card.name)}</h2>
        <div class="meta">${badge}<span>${fmtTime(card.fetchedAt)}</span></div>
      </div>
      ${inner}
    </article>`;
}

async function run({ force }) {
  const names = getNames();
  if (names.length === 0) {
    statusEl.textContent = "Enter at least one competitor name.";
    statusEl.classList.add("error");
    return;
  }
  statusEl.classList.remove("error");
  statusEl.textContent = force
    ? "Refreshing all competitors (bypassing cache)…"
    : "Running analysis…";
  setLoading(true);
  skeletonCards(names);

  try {
    const res = await fetch("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ competitors: names, force }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);

    gridEl.innerHTML = data.cards.map(renderCard).join("");
    const errors = data.cards.filter((c) => c.error).length;
    statusEl.textContent = errors
      ? `Done — ${data.cards.length} competitor(s), ${errors} failed.`
      : `Done — ${data.cards.length} competitor(s) analyzed.`;
  } catch (err) {
    statusEl.textContent = err.message;
    statusEl.classList.add("error");
    gridEl.innerHTML = "";
  } finally {
    setLoading(false);
  }
}

formEl.addEventListener("submit", (e) => {
  e.preventDefault();
  run({ force: false });
});

refreshBtn.addEventListener("click", () => run({ force: true }));
