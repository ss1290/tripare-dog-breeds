# Architecture

Field Guide renders the last complete catalog from local storage as soon as it is available. Zustand keeps breeds and group names keyed by API ID. The explorer derives its section list from those maps, the debounced search term, and the current filters. Details read the same breed record, then refresh the individual resource when connectivity allows.

```mermaid
flowchart LR
    A[Dog API pages and groups] --> B[Validate and normalize]
    B --> C[AsyncStorage catalog snapshot]
    C --> D[Zustand catalog]
    D --> E[Explorer and details]
    F[Connectivity and refresh] --> A
    G[Dog API image variants] --> H[Bounded device image cache]
    H --> E
```

## Storage schema

| Key | Value |
| --- | --- |
| `@field-guide/catalog-v1` | One complete catalog with `breeds`, `groups`, and `syncedAt` |
| `@field-guide/detail-v1/<id>` | Optional normalized breed record and timestamp |
| `field-guide/` in the OS cache directory | Image files keyed by URL hash |

The first page supplies pagination metadata. Subsequent requests run in batches of up to three, and records are merged by ID. The catalog timestamp changes only after the complete payload is validated and saved. A failed page leaves the previous snapshot available, and the explorer displays a retry message. Detail reads can operate on the catalog alone.

An active app syncs on connectivity recovery. Foreground entry checks freshness after 15 minutes, while pull-to-refresh requests a new snapshot immediately. A failed request gets two retries with exponential backoff and jitter for network errors, rate limits, and server errors. The timeout applies to each attempt.
