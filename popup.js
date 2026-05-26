'use strict';

// ── Ticket generation ─────────────────────────────────────────────────────────

function randomTicket() {
  const nums = new Set();
  while (nums.size < 6) nums.add(Math.floor(Math.random() * 30) + 1);
  return Array.from(nums).sort((a, b) => a - b);
}

function countShared(t1, t2) {
  let n = 0;
  for (const x of t1) if (t2.includes(x)) n++;
  return n;
}

// Score = sum over all pairs of (shared numbers)^2. Lower is better.
function pairScore(t1, t2) {
  const s = countShared(t1, t2);
  return s * s;
}

function totalOverlapScore(tickets) {
  let score = 0;
  for (let i = 0; i < tickets.length; i++)
    for (let j = i + 1; j < tickets.length; j++)
      score += pairScore(tickets[i], tickets[j]);
  return score;
}

function generateTickets() {
  const tickets = [];

  // Phase 1: Greedy construction.
  // For each new ticket, pick the candidate (out of 500 random tries) that
  // minimises squared overlap with all tickets generated so far.
  for (let t = 0; t < 20; t++) {
    let best = null;
    let bestScore = Infinity;
    for (let attempt = 0; attempt < 500; attempt++) {
      const cand = randomTicket();
      let score = 0;
      for (const existing of tickets) score += pairScore(cand, existing);
      if (score < bestScore) { bestScore = score; best = cand; }
    }
    tickets.push(best);
  }

  // Phase 2: Local-search refinement.
  // Repeatedly try swapping one number between two tickets. Keep the swap if
  // it strictly reduces the total squared-overlap score.
  for (let iter = 0; iter < 3000; iter++) {
    const i = Math.floor(Math.random() * 20);
    let j = Math.floor(Math.random() * 19);
    if (j >= i) j++;

    const posA = Math.floor(Math.random() * 6);
    const posB = Math.floor(Math.random() * 6);

    const numA = tickets[i][posA];
    const numB = tickets[j][posB];
    if (numA === numB) continue;

    // Build candidate swapped tickets
    const newI = tickets[i].slice(); newI[posA] = numB;
    const newJ = tickets[j].slice(); newJ[posB] = numA;

    // Reject if a ticket would have duplicate numbers
    if (new Set(newI).size < 6 || new Set(newJ).size < 6) continue;

    // Compute score delta (only pairs involving i or j change)
    let delta = 0;
    for (let k = 0; k < 20; k++) {
      if (k === i || k === j) continue;
      delta += pairScore(newI, tickets[k]) - pairScore(tickets[i], tickets[k]);
      delta += pairScore(newJ, tickets[k]) - pairScore(tickets[j], tickets[k]);
    }
    delta += pairScore(newI, newJ) - pairScore(tickets[i], tickets[j]);

    if (delta < 0) {
      tickets[i] = newI.sort((a, b) => a - b);
      tickets[j] = newJ.sort((a, b) => a - b);
    }
  }

  return tickets.map(numbers => ({ numbers, status: 'pending' }));
}

// ── UI rendering ──────────────────────────────────────────────────────────────

const STATUS_ICON = {
  pending: '○',
  buying:  '⏳',
  bought:  '✅',
  failed:  '❌',
};

const ROW_CLASS = {
  buying: 'row-buying',
  bought: 'row-bought',
  failed: 'row-failed',
};

function renderTickets(tickets) {
  const tbody = document.getElementById('ticket-tbody');

  if (!tickets || tickets.length === 0) {
    tbody.innerHTML = '<tr><td colspan="3" class="empty-msg">Click "Generate 20 Tickets" to begin</td></tr>';
    return;
  }

  tbody.innerHTML = '';
  tickets.forEach((ticket, idx) => {
    const tr = document.createElement('tr');
    if (ROW_CLASS[ticket.status]) tr.classList.add(ROW_CLASS[ticket.status]);

    // # column
    const tdN = document.createElement('td');
    tdN.className = 'td-num';
    tdN.textContent = idx + 1;

    // Numbers column
    const tdNums = document.createElement('td');
    tdNums.className = 'td-numbers';
    for (const n of ticket.numbers) {
      const ball = document.createElement('span');
      ball.className = 'ball';
      ball.textContent = n;
      tdNums.appendChild(ball);
    }

    // Status column
    const tdSt = document.createElement('td');
    tdSt.className = 'td-status';
    tdSt.textContent = STATUS_ICON[ticket.status] ?? '○';

    tr.appendChild(tdN);
    tr.appendChild(tdNums);
    tr.appendChild(tdSt);
    tbody.appendChild(tr);
  });
}

let lastActiveState = false;

function refreshUI(tickets, isActive, lastError = '') {
  const bought  = (tickets || []).filter(t => t.status === 'bought').length;
  const failed  = (tickets || []).filter(t => t.status === 'failed').length;
  const total   = (tickets || []).length;
  const done    = bought + failed;

  document.getElementById('progress-text').textContent = `${done} / ${total}`;

  const statusText = document.getElementById('status-text');
  const dot        = document.getElementById('status-dot');

  if (isActive) {
    statusText.textContent = 'Auto-buying in progress…';
    dot.className = 'dot active';
    hideResult();
  } else if (total > 0 && done > 0 && !isActive && lastActiveState) {
    // Session just finished — show result banner
    if (failed > 0) {
      showResult({
        success: false,
        title:   `Stopped — ticket failed (${bought} bought, ${failed} failed)`,
        detail:  lastError,
      });
      statusText.textContent = 'Stopped due to failure';
      dot.className = 'dot error';
    } else if (done === total) {
      showResult({
        success: true,
        title:   `All ${bought} tickets bought successfully!`,
        detail:  '',
      });
      statusText.textContent = 'All done!';
      dot.className = 'dot done';
    }
  } else if (total > 0) {
    statusText.textContent = 'Idle — click ▶ Start to begin buying';
    dot.className = 'dot idle';
  } else {
    statusText.textContent = 'Idle — generate tickets to begin';
    dot.className = 'dot idle';
  }

  lastActiveState = isActive;

  const btnStart = document.getElementById('btn-start');
  const btnStop  = document.getElementById('btn-stop');
  btnStart.disabled = isActive || total === 0;
  btnStop.disabled  = !isActive;
}

function showError(msg) {
  const el = document.getElementById('error-msg');
  el.textContent = msg;
  el.style.display = 'block';
  setTimeout(() => { el.style.display = 'none'; }, 5000);
}

function showResult({ success, title, detail }) {
  const banner = document.getElementById('result-banner');
  banner.className = `result-banner ${success ? 'success' : 'failure'}`;
  document.getElementById('result-icon').textContent  = success ? '✅' : '❌';
  document.getElementById('result-title').textContent = title;
  document.getElementById('result-detail').textContent = detail || '';
  banner.style.display = 'flex';
}

function hideResult() {
  document.getElementById('result-banner').style.display = 'none';
}

// ── Storage helpers ───────────────────────────────────────────────────────────

function storageGet(keys) {
  return new Promise(r => chrome.storage.local.get(keys, r));
}

function storageSet(data) {
  return new Promise(r => chrome.storage.local.set(data, r));
}

// ── Instant update from content script ───────────────────────────────────────

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.action === 'ticketResult' || msg.action === 'allDone') {
    // Immediately re-read storage and repaint — no waiting for the poll cycle
    storageGet(['tickets', 'autoBuyActive', 'lastError']).then(data => {
      renderTickets(data.tickets || []);
      refreshUI(data.tickets || [], !!data.autoBuyActive, data.lastError || '');
    });
  }
});

// ── Polling ───────────────────────────────────────────────────────────────────

let pollId = null;

function startPolling() {
  if (pollId) clearInterval(pollId);
  pollId = setInterval(async () => {
    const data = await storageGet(['tickets', 'autoBuyActive', 'lastError']);
    renderTickets(data.tickets || []);
    refreshUI(data.tickets || [], !!data.autoBuyActive, data.lastError || '');
  }, 800);
}

// ── Init ──────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  const data = await storageGet(['tickets', 'autoBuyActive', 'settings']);
  const tickets  = data.tickets  || [];
  const isActive = !!data.autoBuyActive;
  const settings = data.settings || { intervalSecs: 5 };

  document.getElementById('interval-min').value = settings.intervalMin ?? 3;
  document.getElementById('interval-max').value = settings.intervalMax ?? 7;
  renderTickets(tickets);
  refreshUI(tickets, isActive);
  startPolling();

  // ── Generate ────────────────────────────────────────────
  document.getElementById('btn-generate').addEventListener('click', () => {
    const btn = document.getElementById('btn-generate');
    const tbody = document.getElementById('ticket-tbody');

    btn.disabled = true;
    tbody.innerHTML = '<tr><td colspan="3" class="generating-msg"><span class="spinner"></span>Generating optimised tickets…</td></tr>';

    // Yield to browser so the spinner renders before the heavy computation
    setTimeout(async () => {
      const tickets = generateTickets();
      await storageSet({ tickets, autoBuyActive: false, nextTicketIndex: 0, lastError: '' });
      renderTickets(tickets);
      refreshUI(tickets, false);
      hideResult();
      lastActiveState = false;
      btn.disabled = false;
    }, 30);
  });

  // ── Clear ───────────────────────────────────────────────
  document.getElementById('btn-clear').addEventListener('click', async () => {
    await storageSet({ tickets: [], autoBuyActive: false, nextTicketIndex: 0, nextBuyAt: 0, lastError: '' });
    renderTickets([]);
    refreshUI([], false);
    hideResult();
    lastActiveState = false;
  });

  // ── Interval change ─────────────────────────────────────
  async function saveInterval() {
    let min = Math.max(1, parseInt(document.getElementById('interval-min').value) || 3);
    let max = Math.max(1, parseInt(document.getElementById('interval-max').value) || 7);
    if (min > max) max = min;
    document.getElementById('interval-min').value = min;
    document.getElementById('interval-max').value = max;
    const { settings } = await storageGet(['settings']);
    await storageSet({ settings: { ...(settings || {}), intervalMin: min, intervalMax: max } });
  }
  document.getElementById('interval-min').addEventListener('change', saveInterval);
  document.getElementById('interval-max').addEventListener('change', saveInterval);

  // ── Start ───────────────────────────────────────────────
  const LOTTERY_URL = 'https://www.neopets.com/games/lottery.phtml';

  document.getElementById('btn-start').addEventListener('click', async () => {
    let intervalMin = Math.max(1, parseInt(document.getElementById('interval-min').value) || 3);
    let intervalMax = Math.max(1, parseInt(document.getElementById('interval-max').value) || 7);
    if (intervalMin > intervalMax) intervalMax = intervalMin;

    // Reset failed tickets back to pending so Start resumes from the failed ticket
    const { tickets: currentTickets } = await storageGet(['tickets']);
    const tickets = (currentTickets || []).map(t =>
      t.status === 'failed' ? { ...t, status: 'pending' } : t
    );

    await storageSet({ autoBuyActive: true, settings: { intervalMin, intervalMax }, tickets, lastError: '' });

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const onLotteryPage = tab && tab.url && /neopets\.com\/games\/lottery\.phtml/.test(tab.url);

    if (!onLotteryPage) {
      // Navigate to the lottery page — the content script will auto-start
      // because autoBuyActive is already set to true in storage.
      if (tab) {
        await chrome.tabs.update(tab.id, { url: LOTTERY_URL });
      } else {
        await chrome.tabs.create({ url: LOTTERY_URL });
      }
      refreshUI((await storageGet(['tickets'])).tickets || [], true);
      return;
    }

    // Already on the lottery page — message the content script directly
    try {
      await chrome.tabs.sendMessage(tab.id, { action: 'startAutoBuy' });
    } catch {
      // Content script not yet running — inject it manually then retry
      try {
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
        await new Promise(r => setTimeout(r, 200));
        await chrome.tabs.sendMessage(tab.id, { action: 'startAutoBuy' });
      } catch {
        showError('Could not connect to the lottery page. Please refresh it and try again.');
        await storageSet({ autoBuyActive: false });
        refreshUI((await storageGet(['tickets'])).tickets || [], false);
        return;
      }
    }

    const fresh = await storageGet(['tickets']);
    refreshUI(fresh.tickets || [], true);
  });

  // ── Stop ────────────────────────────────────────────────
  document.getElementById('btn-stop').addEventListener('click', async () => {
    await storageSet({ autoBuyActive: false });
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      chrome.tabs.sendMessage(tab.id, { action: 'stopAutoBuy' }).catch(() => {});
    }
    const fresh = await storageGet(['tickets']);
    refreshUI(fresh.tickets || [], false);
  });
});
