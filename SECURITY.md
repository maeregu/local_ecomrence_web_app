# Security Policy

## Supported versions

Security fixes are provided for the active `main` branch of **Mekelle Market** (`local_ecomrence_web_app`).

| Version / branch | Supported |
| ---------------- | --------- |
| `main` (latest)  | Yes       |
| Older commits    | No        |

## Reporting a vulnerability

If you discover a security issue, please **do not** open a public GitHub issue.

Instead, report it privately by emailing the repository owner:

- **Contact:** [maeregu](https://github.com/maeregu) via GitHub (use **Security advisories → Report a vulnerability** on this repo if available, or send a private message with reproduction steps).

Include as much detail as you can:

1. What you found and where (URL, API route, file, or dependency).
2. Steps to reproduce.
3. Impact (e.g. data exposure, auth bypass, payment abuse).
4. Your environment (browser, role: customer / vendor / admin) if relevant.

## What to expect

- **Acknowledgment:** within 7 days.
- **Status update:** within 14 days when possible.
- **Fix timeline:** critical issues are prioritized; lower-severity issues are scheduled with regular development.

We may ask for more information. Please allow reasonable time before public disclosure so users can upgrade.

## Scope

In scope:

- Authentication, authorization, and session handling
- Payment and webhook flows
- File uploads and user-generated content
- API input validation and access control
- Dependency vulnerabilities in this repository

Out of scope:

- Social engineering or physical attacks
- Denial-of-service against a developer laptop or unstaged local setup
- Issues in third-party services (Telebirr, Chapa, hosting provider) unless our integration is at fault

## Secure development

- Do not commit secrets (`.env`, API keys, JWT secrets). Use `.env.example` as a template.
- Run `npm audit` before releases.
- Review Dependabot alerts on GitHub and merge security updates promptly.

Thank you for helping keep Mekelle Market safe for vendors and customers.
