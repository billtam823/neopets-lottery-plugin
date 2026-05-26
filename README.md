# Neopian Lottery Assistant

A Chrome extension that generates 20 minimum-overlap lottery tickets and auto-buys them on the [Neopets Lottery](https://www.neopets.com/lottery.phtml) page.

Developed by **[Bill Tam](https://github.com/billtam823/neopets-lottery-plugin)**

> **Credit:** The ticket optimisation idea originates from K.M. Liu's analysis of the Neopian Lottery at  
> https://www.andrew.cmu.edu/user/kmliu/neopets/details.html

## Features

- **Minimum-overlap ticket generation** — uses a greedy construction + local-search algorithm to ensure your 20 tickets cover as many distinct number combinations as possible, maximising your chance of a unique winning match
- **Auto-buy with custom interval** — fills and submits the lottery form automatically, one ticket at a time, at a user-defined delay (default 5 seconds)
- **Live status tracking** — each ticket shows ⏳ / ✅ / ❌ in real time as it is purchased
- **Session persistence** — state is saved to local storage, so closing and reopening the popup mid-run preserves progress

---

## Installation

> No build step required — the extension is plain HTML/CSS/JS.

1. Open Chrome and navigate to `chrome://extensions`
2. Enable **Developer mode** using the toggle in the top-right corner
3. Click **Load unpacked**
4. Select the `neopets-lottery-plugin` folder
5. The orange **L** icon will appear in your Chrome toolbar

---

## Usage

1. Log in to Neopets and navigate to **https://www.neopets.com/lottery.phtml**
2. Click the extension icon to open the popup
3. Click **Generate 20 Tickets**
   - The algorithm runs for a moment and produces 20 tickets with minimal number overlap
4. Set your preferred **interval** (seconds between each purchase, minimum 1 s)
5. Click **▶ Start Auto-Buy**
   - The extension submits each ticket one by one
   - Between tickets it waits for the interval, then reloads the page to obtain a fresh CSRF token
   - Progress updates live in the popup
6. Click **■ Stop** at any time to halt the process

---

## How the Algorithm Works

Each Neopets lottery ticket picks 6 unique numbers from 1–30. When you buy 20 tickets, naively random picks often repeat the same numbers across tickets — meaning multiple tickets would win or lose together, wasting coverage.

This extension minimises **pairwise overlap** between tickets using two phases:

### Phase 1 — Greedy Construction
For each of the 20 tickets, 500 random candidates are generated. The candidate with the lowest **sum of squared shared numbers** against all existing tickets is kept. Squaring the overlap count penalises high overlaps more than spreading small overlaps evenly.

### Phase 2 — Local-Search Refinement
3,000 swap attempts are made. In each attempt:
1. Two tickets are chosen at random
2. One number is swapped between them
3. The swap is accepted only if it **strictly reduces** the total overlap score
4. Invalid swaps (that would create duplicate numbers within a ticket) are rejected

The result is a set of 20 tickets where each pair shares as few numbers as possible, maximising the unique winning combinations covered.

> This approach is a direct implementation of the heuristic strategy described by K.M. Liu:  
> **"Neopian Lottery — Maximising Your Chances"**  
> https://www.andrew.cmu.edu/user/kmliu/neopets/details.html  
>
> Liu's analysis shows that naively random tickets create large overlapping winning sets — for example, three tickets sharing five numbers produce 1,404 redundant outcomes, a ~33% loss in effective coverage. The minimum-overlap strategy eliminates this waste.

---

## How Auto-Buy Works

The extension submits the lottery form using a same-origin `fetch` POST to `process_lottery.phtml`, reading the `_ref_ck` CSRF token directly from the page's form. This keeps the browser on the lottery page throughout.

After each purchase:
1. The response is checked for error keywords (e.g. "not enough neopoints", "sorry")
2. If the ticket numbers appear in the confirmation response, the ticket is marked **bought**
3. The page reloads after the configured interval to obtain a new CSRF token for the next ticket

---

## File Structure

```
neopets-lottery-plugin/
├── manifest.json     # Chrome extension manifest (Manifest V3)
├── popup.html        # Extension popup shell
├── popup.css         # Popup styling
├── popup.js          # Ticket generation algorithm + UI controller
├── content.js        # Page interaction, form submission, status updates
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## Permissions Used

| Permission | Reason |
|---|---|
| `storage` | Save tickets and settings between sessions |
| `activeTab` | Send messages to the lottery page tab |
| `scripting` | Inject content script if not yet loaded |
| `tabs` | Identify the active tab's URL before starting |
| `*://www.neopets.com/*` | Make same-origin requests to the lottery endpoint |

---

## References

- K.M. Liu, *Neopian Lottery — Maximising Your Chances*, Carnegie Mellon University  
  https://www.andrew.cmu.edu/user/kmliu/neopets/details.html  
  *(Original analysis of overlap cost and the heuristic minimisation strategy this extension is based on)*

---

## Trophies & Avatar

Winning the Neopian Lottery earns you a trophy on your lookup and, if you visit the lottery page after winning, unlocks an avatar.

### Trophies

| Icon | Tier | Prize Range |
|---|---|---|
| ![Gold Trophy](https://images.neopets.com/trophies/58_1.gif) | Gold | 1,000,000+ NP |
| ![Silver Trophy](https://images.neopets.com/trophies/58_2.gif) | Silver | 500,000 – 999,999 NP |
| ![Bronze Trophy](https://images.neopets.com/trophies/58_3.gif) | Bronze | 1 – 499,999 NP |

### Avatars

![Win the Neopian Lottery](avatars/498.gif) **Win the Neopian Lottery** — awarded when you win the lottery draw.

![Visit the lottery page](avatars/497.gif) **Visit the lottery page** — visit the lottery page after winning.

---

## Notes

- You must be **logged in** to Neopets for purchases to succeed
- Each ticket costs **100 Neopoints**; ensure you have sufficient funds before starting
- Neopets runs the lottery draw daily at **4 am NST** — tickets bought before then enter the next draw
- The extension is intended for personal, single-account use
