# Security Policy

## Supported versions

Vipera Grid has no numbered releases. The latest version deployed from `main`
is supported with security fixes. `dev` is an integration branch and may contain
unfinished changes; older commits and unofficial forks are not supported.

## Security boundaries and risks

- **Firebase web configuration is public.** The browser bundle necessarily
  contains the Firebase web API key and project identifiers. The key is not an
  authorization mechanism: restrict it to the required Google APIs and
  approved HTTP referrers, and rely on Firebase Authentication and Firestore
  Security Rules to protect data. If a key is exposed with broader access than
  intended, restrict or rotate it and review Firebase usage.
- **The browser is untrusted.** Users can modify the client and submit
  fabricated gameplay state. Firestore rules must enforce authentication,
  ownership, and field validation. Scores and progress are not proof of
  legitimate play and must not be used for prizes or other high-trust decisions
  without server-side validation.
- **Firestore data can be exposed or altered by rule mistakes.** Keep access
  deny-by-default, scope reads and writes to the authenticated owner, and test
  rule changes before deployment. A Hosting-only deploy does not deploy
  Firestore rules.
- **Credentials and user data can leak through code or diagnostics.** Never
  commit service-account credentials, private keys, access tokens, or local
  environment files, and never put them in browser code or CI logs. Firebase
  error diagnostics may include account identifiers; avoid sharing them,
  tokens, or other personal data in public reports.
- **Dependencies and automation are part of the attack surface.** Review
  dependency and workflow changes, keep the lockfile current, and give CI only
  the permissions and secrets it needs. CI should not receive production
  credentials.
- **Abuse can create cost or availability impact.** Misused Firebase APIs,
  authentication, or data writes can consume quotas or generate charges.
  Restrict the web key, monitor Firebase usage, and apply appropriate Firebase
  quotas and access rules.

## Reporting a vulnerability

Report suspected vulnerabilities privately through
[GitHub's private vulnerability reporting](https://github.com/Mweenda/Python/security/advisories/new).
Do not open a public issue or pull request with exploit details, credentials,
or personal data. If private reporting is unavailable, contact the repository
maintainer privately through GitHub.

Include the affected commit or URL, the potential impact, and concise
reproduction steps. Test only with accounts and data you own or are authorized
to use; do not access other users' data, disrupt the service, or publish a
proof of concept before coordinating disclosure.

Reports are triaged by the maintainer. There is no guaranteed response
timeline. Confirmed fixes are developed and tested on `dev`, then promoted to
`main` through a pull request after checks pass. The maintainer will coordinate
any public disclosure after assessing and addressing the issue.
