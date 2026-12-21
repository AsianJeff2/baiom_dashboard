# BAIOM Dashboard

A read-only React and TypeScript dashboard for agency performance and production diagnostics. The default view runs on deterministic sample data. No sign-in, platform keys or network connection are needed to review the demo.

## Run locally

Use Node.js 24 and npm. From the project root, run

```sh
npm install
npm run check
npm test
npm run build
```

Open `dist/index.html` in a browser. The build produces one standalone document with inline styles, chart graphics, icons and React. It also copies the integration checklist into `dist`. No CDN, tracking pixels or font services are used.

## Explore

| Section | What to inspect |
| --- | --- |
| Overview | Switch metrics, inspect daily or weekly trends, compare with the previous period, select a channel and open client details. |
| Personal | Check follower changes and personal content. Compare post hooks at the same age within a platform, format and traffic type. |
| Clients | Sort accounts, choose a campaign, separate paid and organic results and inspect conversion goals, attribution and source freshness. |
| Operations | Compare promises and verified publication, cost, turnaround, unattended clearance, owner assignments, holds and time. |
| System health | Inspect request success, spend, failures, queue headroom, wait time, quota and deadline slack. |
| Priority actions and approvals | Practice the decision workflow with fictional tasks. Decisions stay in memory and can be reset. |

Press **⌘K** or **Ctrl+K** to search. Use arrow keys on the chart, or select its metric name to open a table of exact values. Select **Export** to download current daily summaries or the filtered task list. Section links support browser history. Filters and private account identifiers stay out of the URL.

## Bring your own data

**Data sources** accepts a local JSON file, a same-origin snapshot or six scoped API collections. Generate a sample with `node sample.mjs > demo.snapshot.json`. [INTEGRATION.txt](INTEGRATION.txt) specifies the required connectors, deployment inputs, data fields, computations and access boundaries. [src/model.ts](src/model.ts) validates each snapshot before it replaces the view. [src/adapter.ts](src/adapter.ts) implements pagination and consistent snapshot timestamps.

All imported data is read-only. This repo contains the reporting client and an example integration contract. A private deployment requires an authenticated backend and an authorized upstream data pipeline. Never put real snapshots or credentials in this repository.

## Verification

`npm test` rebuilds the standalone document, runs aggregation and validation checks, exercises mocked collection routes and tests UI interactions in jsdom. These checks do not verify a real browser layout, platform credentials or production authorization. See [THIRD_PARTY.txt](THIRD_PARTY.txt) for included notices.
