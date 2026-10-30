# Security Policy

This repository is a university student project for the COM 619 DevOps module
(a full-stack recipe sharing app with a React `client/` and a Node.js `server/`).
It is not a production service, but security issues are still taken seriously.

## Maintainers

This policy applies to everyone working on the project:

- Hussain (repository owner)
- [@Damianpiwowarczyk](https://github.com/Damianpiwowarczyk)
- [@MatthewStapley](https://github.com/MatthewStapley)
- [@N3dd3v](https://github.com/N3dd3v)

Any maintainer can receive and respond to a security report.

## Supported Versions

Only the latest code on the default branch (`main`) receives security fixes.
Feature branches (for example `hussain-frontend-branch`) are work in progress
and are not supported separately.

| Branch            | Supported |
| ----------------- | --------- |
| `main`            | Yes       |
| Other branches    | No        |

## Reporting a Vulnerability

Please **do not** open a public issue for security problems.

Report privately using GitHub's private vulnerability reporting:

1. Go to the **Security** tab of this repository.
2. Click **Report a vulnerability**.
3. Describe the issue, the steps to reproduce it, and the impact you expect.

If that option is not available, contact any of the maintainers listed above
through their GitHub profile and ask for a private channel before sharing details.

## What to Expect

- An acknowledgement within **7 days** of your report.
- An update on whether the issue is accepted, and a planned fix, within **14 days**.
- Credit in the fix commit or release notes if you would like it.

As this is a student project, response times may be longer during university
holidays and exam periods.

## Scope

In scope: code in this repository (`client/`, `server/`, `.github/workflows/`)
and its npm dependencies.

Out of scope: third-party services, denial-of-service testing, and social
engineering.
