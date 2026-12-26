# Security Policy

## Supported Versions

Security fixes are released on `main` for the latest minor version line. Pre-release work on `develop` also receives patches ahead of releases.

| Version | Supported |
| :--- | :---: |
| `1.3.x` (Latest) | :white_check_mark: |
| `< 1.3` (`1.2.x`, `1.1.x`, `1.0.x`) | :x: |

---

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues, discussions, or pull requests.**

Instead, report them privately using one of the following channels:

1. **GitHub Security Advisories (Preferred):** Submit a private report via [Security Advisories](https://github.com/builderclan/save-slot/security/advisories/new).
2. **Email:** Send details to **[winterx64.work@gmail.com](mailto:winterx64.work@gmail.com)** with `[SECURITY]` in the subject line.

Please include enough information to reproduce and assess the issue:

* Affected route, API endpoint, component, or database policy.
* Clear step-by-step reproduction instructions or a minimal proof of concept (PoC).
* Potential impact (e.g., privilege escalation, RLS bypass, data exposure).
* Your GitHub handle or name if you would like credit in the release notes.

---

## Scope

### In Scope

* Authentication, session handling, or Supabase Row-Level Security (RLS) bypasses.
* Role/permission escalation (e.g., `lead` → `hod`, `principal`, or `admin`).
* Injection flaws (SQLi, XSS, SSRF, command injection) or CSRF.
* Exposure of secrets, credentials, or private user/event data.

### Out of Scope

* Fixed demo/local credentials in `scripts/seed.js` (designed strictly for local development).
* Self-XSS or issues requiring physical access to an unlocked device.
* Automated scanner reports without a verified, reproducible PoC.
* Denial-of-service / volumetric load testing against hosted instances.

---

## Response & Disclosure Policy

* **Acknowledgment:** Within **48 hours** of receipt.
* **Triage & Remediation:** We aim to validate and ship a fix on `main` within **90 days** (sooner for critical vulnerabilities).
* **Coordinated Disclosure:** We ask that you keep vulnerability details confidential until a fix is released or 90 days have elapsed, whichever comes first.

## Safe Harbor

We support good-faith security research. Please test only against your own local or self-hosted instance—never against live campus deployments or other users' data—and avoid destructive actions or data exfiltration.
