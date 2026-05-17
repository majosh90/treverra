# Install Google Analytics 4 (G-2T570ZPSNV)

## What we're doing
Add the GA4 gtag.js snippet to the static HTML head, then wire up automatic route-change tracking so every SPA navigation registers a pageview in Google Analytics.

## Changes

### 1. `index.html`
Add the provided gtag.js `<script>` tags inside `<head>`, after the existing meta tags and before the closing `</head>`.

### 2. New hook `src/hooks/useAnalytics.ts`
Listen to `react-router-dom` route changes with `useLocation` + `useEffect`. On every change, call:
```ts
gtag('config', 'G-2T570ZPSNV', { page_path: location.pathname + location.search })
```

Also declare the global `gtag` and `dataLayer` types so TypeScript is happy.

### 3. `src/App.tsx`
Import and render `<AnalyticsTracker />` inside `AuthLayout` (or as a child of `RouterProvider`) so it has access to the router context. This is a zero-UI component — it mounts once and watches routes.

## Not in scope
- Custom events (e.g. "search_submitted", "flight_clicked") — add later as needed.
- E-commerce tracking.
- Any other GA4 configuration beyond the snippet you provided.

## Technical note
`createBrowserRouter` (data router) means we must place the tracker inside the route tree (not outside `RouterProvider`). The `AuthLayout` component is the perfect anchor because it wraps every route.