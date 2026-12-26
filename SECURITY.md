# Security Policy

## Supported Versions

TERRA COLONY is currently in pre-1.0 development (`package.json` version `0.0.0`, no published SemVer release tags). Security fixes target the active `main` branch.

| Version / Branch | Supported |
| --- | --- |
| `main` (latest commit) | Yes |
| Older un-tagged development commits | No |

## Security Model

TERRA COLONY is a **100% client-side single-player browser application** (Vite + React + Phaser 4 + local IndexedDB/`localStorage`). It has:

- No server backend or user authentication database.
- No remote code execution surface or external runtime API secrets.
- Imported JSON save files (`SaveLoadModal`) parsed client-side and validated via `validateSaveIntegrity()`.

Primary areas of security relevance include:

- Malicious or crafted JSON save-file imports (DoS, prototype pollution, invalid state crashes).
- Cross-site scripting (XSS) if future user-generated text or external manifests are rendered unsafely.
- Vulnerable npm dependencies in `package.json` / `package-lock.json`.
- GitHub Actions workflow permission or supply-chain issues.

## Reporting a Vulnerability

**Please do not open a public GitHub Issue for exploitable security vulnerabilities.**

Use **GitHub Private Vulnerability Reporting** if enabled on the repository:

1. Navigate to `https://github.com/ar-pathak/TERRA-COLONY/security/advisories/new`.
2. Provide a concise description, affected file/version/commit, reproduction steps, impact assessment, and any suggested mitigation.

If private vulnerability reporting is not yet enabled in repository settings, contact the maintainer (`@ar-pathak`) privately before publishing technical details.

## Response Expectations

This is a volunteer/independent open-source project without a dedicated security team or SLA. We aim to:

- Acknowledge valid reports as promptly as possible.
- Assess severity and coordinate a fix on `main` prior to public disclosure.
- Credit reporters (if desired) once a fix is publicly available.
