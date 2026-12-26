# TERRA COLONY — Documentation Index

Master navigation map for **TERRA COLONY: The Myrmid Chronicle**. All technical docs reflect verified repository code as of commit `2b61714` (`main`).

---

## Start Here

- [README](../README.md) — Project overview, quick start, features, stack, and license summary
- [Getting Started](GETTING_STARTED.md) — Clone, install, launch, and play your first 5 minutes
- [Development Setup](DEVELOPMENT_SETUP.md) — Tooling, Node/Vite/TS/Oxlint setup, and troubleshooting
- [Documentation Audit](DOCUMENTATION_AUDIT.md) — Phase 0 inventory, discrepancies, and preservation policy
- [FAQ](FAQ.md) — Common player, developer, and contributor questions

## Players & Story

- [Gameplay Guide](GAMEPLAY_GUIDE.md) — Complete controls, hotkeys, Commander, Queen, outposts, and 3 Victory paths
- [Campaign System](CAMPAIGN_SYSTEM.md) — *The Myrmid Chronicle* chapters, Lore Relics, Strategic Choices, and endings
- [Story Bible (Root Original)](../STORY_BIBLE.md) — Full world narrative and faction lore
- [Game Design Document (Root Original)](../GAME_DESIGN_DOCUMENT.md) — High-level pillars and design overview
- [World & Biome Design (Root Original)](../WORLD_AND_BIOME_DESIGN.md) — World geography and biome identity

## Architecture & Core Systems

- [Architecture](ARCHITECTURE.md) — Layers, decoupling rules, entry points, and event flow
- [System Overview](SYSTEM_OVERVIEW.md) — Inventory of all 35 systems, 9 entities, 12 configs, and 20 HUD components
- [System Diagrams](architecture/SYSTEM_DIAGRAMS.md) — Mermaid architecture, loop, and state diagrams
- [Data Flow](architecture/DATA_FLOW.md) — Frame update, input, convoy accounting, and HUD sync pipelines
- [API Index](api/INDEX.md) & [System APIs](api/SYSTEM_APIS.md) — Key exported classes, commands, and interfaces
- [ADR Template](decisions/ADR_TEMPLATE.md) — Architecture Decision Record template
- [Technical Architecture (Root Original)](../TECHNICAL_ARCHITECTURE.md) — Concise root summary

## Deep-Dive Technical Guides

- [World Generation](WORLD_GENERATION.md) — `16384×16384` chunk streaming, 8 biomes, rivers, Fog of War
- [AI & Factions](AI_AND_FACTIONS.md) — 4 factions, `ColonyAI`, `StrategicAIController`, diplomacy, raiders
- [Combat & Warfare](COMBAT_AND_WARFARE.md) — 12 unit types, flanking, 7 formations, walls/traps, sieges, reinforcements
- [Outposts & Logistics](OUTPOSTS_AND_LOGISTICS.md) — 7 outpost types, autonomy, `TerritoryFlag` ledger, physical convoys
- [Resource Ecosystem](RESOURCE_ECOSYSTEM.md) — 6 food subtypes, 4-state regen, Energy/Protein, weather, bosses, events
- [Save & Persistence](SAVE_AND_PERSISTENCE.md) — IndexedDB Schema v6, `localStorage` fallback, 4 slots, migrations
- [Audio System](AUDIO_SYSTEM.md) — 4-channel Web Audio mixer, ambience, synth pad, SFX cooldown pooling
- [Rendering & Performance](RENDERING_AND_PERFORMANCE.md) — Spatial hash, culling, 3-tier scheduler, batched rain, profiler
- [UI/UX Guidelines](UI_UX_GUIDELINES.md) — HUD zones, `1280×720` & `735×610` responsiveness, hotkey locks, accessibility
- [Modding Guide](MODDING_GUIDE.md) — Supported `src/config/*` & manifest customization vs. future roadmap

## Art, Assets & Audio Production

- [Asset Pipeline](ASSET_PIPELINE.md) — Procedural texture modules, `AssetRegistry`, and `public/asset-manifest.json`
- [Art Direction (Root Original)](../ART_DIRECTION.md) — Hand-inked 2.5D micro-world aesthetic
- [Asset Manifest (Root Original)](../ASSET_MANIFEST.md) — Procedural asset catalog
- [Art Bible (Historical v5)](ART_BIBLE.md) · [Asset Requirements (Historical v4)](ASSET_REQUIREMENTS.md)
- [Screenshots & Media Guide](assets/README.md) — Capture specs for README banners, screenshots, and GIFs

## Quality, Benchmarks & Releases

- [Testing Guide](TESTING_GUIDE.md) — Unit/integration suite, lint, build, and live browser QA checklist
- [Performance Benchmarks](PERFORMANCE_BENCHMARKS.md) — Measured Dev vs. Production data (`i3-3110M`)
- [Deployment Guide (Root Original)](../DEPLOYMENT_GUIDE.md) — Vercel SPA config & post-deploy checklist
- [Versioning Policy](VERSIONING_POLICY.md) — SemVer rules vs. historical internal milestones
- [Release Process](RELEASE_PROCESS.md) — 13-step release workflow & GitHub Release Notes template
- [Migration Guide](MIGRATION_GUIDE.md) — Save Schema `v4 → v5 → v6` & world-size history
- [Changelog](../CHANGELOG.md) · [Roadmap](../ROADMAP.md)
- [Production Readiness Report (Root Original)](../PRODUCTION_READINESS_REPORT.md) *(snapshot prior to `2b61714` push)*

## Community, Legal & Governance

- [Contributing](../CONTRIBUTING.md) · [Code of Conduct](../CODE_OF_CONDUCT.md) · [Support](../SUPPORT.md) · [Security](../SECURITY.md)
- [Authors](../AUTHORS.md) · [Citation](../CITATION.cff) · [Code Owners](../CODEOWNERS)
- [MIT License (Code)](../LICENSE) · [CC BY 4.0 (Docs)](../LICENSE-DOCS)
- [Asset Licenses](../ASSET_LICENSES.md) · [Third-Party Notices](../THIRD_PARTY_NOTICES.md)

## Historical Engineering Snapshots (Preserved Read-Only)

- [Final Project Audit (Pre-v6 @ `c537053`)](../FINAL_PROJECT_AUDIT.md)
- [Performance & Release Plan (v6)](../PERFORMANCE_AND_RELEASE_PLAN.md)
- [Storage & Persistence (Root Original)](../STORAGE_AND_PERSISTENCE.md)
- [UI/UX Design (Root Original)](../UI_UX_DESIGN.md)
- [v5 Implementation Plan (Pre-v5 @ `c2dca7a`)](V5_IMPLEMENTATION_PLAN.md)

---

## Documentation Sync Checklist (For PRs)

When modifying code, check whether these docs need updating in the same PR:

- Changed a config or stat schema? → `SYSTEM_OVERVIEW.md` / `MODDING_GUIDE.md`
- Changed hotkeys, controls, or HUD layout? → `GAMEPLAY_GUIDE.md` / `UI_UX_GUIDELINES.md`
- Changed Save Schema (`SAVE_SCHEMA_VERSION`)? → `SAVE_AND_PERSISTENCE.md` / `MIGRATION_GUIDE.md`
- Added/updated npm packages or external assets? → `THIRD_PARTY_NOTICES.md` / `ASSET_LICENSES.md` / `public/asset-manifest.json`
- Changed rendering/sim hot paths? → `RENDERING_AND_PERFORMANCE.md` (and re-measure `PERFORMANCE_BENCHMARKS.md`)
- Completed a notable milestone or fix? → `CHANGELOG.md` & `ROADMAP.md`
