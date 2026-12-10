# MoldTrack – Plant Inventory Manager

Prototype inventory app for an injection molding plant producing plastic vehicle-interior parts.

**Flow:** Molding Machine → Finished Goods Store (racks R1–R6) → QC Hold → Assembly / Painting → Dispatch Dock → Shipped to OEM

## Features
- Dashboard: KPIs, stock by location, low-stock & QC-hold alerts, inventory by lot
- Parts Done: log production per machine/shift with good/reject qty → auto lot number
- Transfers: move lot quantities to the next stop with stock validation
- Parts Master: add / edit / delete parts (material, mold, cavities, min stock)
- Lot Trace: full movement timeline for any lot
- Movement Log: filter + CSV export

## Run
Static site, no build. Open `index.html` or deploy to Vercel. Data is stored in browser localStorage (demo data auto-seeded).

**Live:** https://plant-inventory-manager.vercel.app (auto-deploys on every push to `main`)
