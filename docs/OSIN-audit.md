# OSIN architecture audit before implementation

Baseline e915bfe on vancouver-road-danger-map (PR #1), ahead of main 215adf0. Branch osin-development starts from that exact map commit. Scope reviewed includes the tracked application, Python scripts, static data and assets, documentation, build configuration, dependency manifest and Bun lock. No changes to main or the traffic branch.

## Preserve

- index.html and src/main.tsx mount React 19. App.tsx owns city selection, view navigation, hydration, refresh and shared selection. Header, city configuration, CSS, icons, install controls and the existing eight views remain usable. The Vancouver road view and incident tools are already separate.
- VancouverRoads owns MapLibre 6, camera, grey street base, optional severity paint and ICBC point controls. Keep the worker, coordinate order, attribution, navigation and independent toggles. Original traffic safety is module one. Incident observatory, explorer drawer, pattern discovery, Socrata Calgary adapter, enrichment, weather, context layers and preventability rules stay traffic-specific.
- engine/roads.py hashes block label plus exact geometry and accepts reviewed person counts. Those keys are snapshot-sensitive. engine/icbc/validate.py reconciles monthly aggregates, exports published points and separates review-only candidate lines. Never turn a casualty point into a severity count or a confirmed street assignment.
- The obstacles, systems, institutions, solutions, simulator, progress and community views use separate curated, illustrative or local data, D3/Recharts and IndexedDB. Keep those, legacy EmpiricalAtom and incident types, storage, imports, assets and navigation isolated from the factual network. No migration of local records or illustrative data.
- Vite 8, TypeScript, Tailwind, PWA, static public assets and Express remain. Existing server health and optional Gemini extraction for Progress stay outside OSIN. Use no keys, new services, AI, users or background jobs. Static data requires network access on initial load. The PWA does not guarantee offline dataset availability.

## Refactor minimally

1. Add a standard-library Python adapter for City 3-1-1 service requests. Limit initial coverage to 2025 potholes, street repairs, sidewalk repairs and street light outages. Keep an auditable snapshot and explicit field definitions. The published fields omit persistent case IDs, first responses and independent repair confirmations. Preserve nulls. Use snapshot row identities and durable entity references with documented limits.
2. Add a versioned observation contract alongside the existing claim-oriented types. Expose static machine-readable data with locations, evidence and source references. Separate shared matching and summaries from source parsing. Provide a discoverable manifest for external readers. KayOS compatibility requires its future interface specification.
3. Share one street map and selection. Add optional municipal views using the same renderer. Use conservative address and geometry checks, withhold ambiguous street links and show uncertainty in passports. Keep traffic evidence separate. Administrative closure duration is the only available time proxy. Compare reporting areas descriptively with denominators. Reports do not establish defects, unique incidents or service quality.
4. Check source reconciliation, missingness, links, time arithmetic and exports first. Then typecheck, build and exercise map combinations, loading errors, mobile layout and traffic navigation. Existing test tooling is limited to typecheck/build and manual browser checks.

## Replace

No working module requires replacement. Replace only the single-use street popup where needed to host passports. Avoid a new backend, dependencies, global store rewrite or network calls per click. Do not commit sensitive address strings into the standardized feed.
