# Field Guide

An offline-first dog breed explorer built with React Native, Expo, and TypeScript. Search by breed name or alias, narrow the results by physical traits and temperament, and browse attributed breed photos.

## Quick start

Use Node 20.19.4 or newer. Have an Android emulator, an iOS simulator on macOS, or a device with the matching Expo Go SDK ready.

```sh
npm install
cp .env.example .env
npm run android
# macOS with Xcode
npm run ios
```

In PowerShell, use `Copy-Item .env.example .env`. The default API requires no credentials and the app works with the default URL when the file is omitted. The first catalog download needs internet access.

```sh
npm test
npm run typecheck
```

## Architecture

The app reads a versioned snapshot from AsyncStorage before fetching new data. Zustand exposes the normalized catalog and sync status. The explorer builds virtualized sections from that catalog and uses the same data for search, filters, and detail navigation.

The API client merges paginated breed and group responses in bounded batches. It replaces the stored snapshot only after every page succeeds. A connectivity recovery triggers a refresh while the app is running, and a failed refresh leaves the saved catalog available.

```mermaid
flowchart LR
  A[Dog API] --> B[Normalized AsyncStorage snapshot]
  B --> C[Zustand store]
  C --> D[Explorer and detail screens]
```

## Technical decisions

Zustand gives screens and the sync banner focused subscriptions. AsyncStorage lets the app persist a small catalog in a single write with little setup. The first visit to a breed refreshes its detail record when online. A bounded cache stores thumbnails and medium photos as they are viewed.

See [Architecture](docs/ARCHITECTURE.md) and [Technical decisions](docs/DECISIONS.md) for the schema, retry behavior, and performance trade-offs.

## Performance report

See the [performance report](docs/PERFORMANCE.md) for measurements and the reproduction steps.

## Screenshots

See [screenshots](screenshots/).

Breed data comes from [Dog API v2](https://dogapi.dog/docs/api-v2). The app displays the original credit and license supplied with each gallery image.
