# Security policy

**English** | [Bahasa Indonesia](docs/id/SECURITY.md)

FTM is used as an operational pilot, and this repository is public. Everything in it must be safe for anyone to read.

## Supported versions

| Branch         | Role                              | Security support                                       |
| -------------- | --------------------------------- | ------------------------------------------------------ |
| `main`         | The released version              | Yes                                                    |
| `dev`          | Changes on their way to a release | Yes: repairs are made here and then released to `main` |
| other branches | Temporary work                    | No                                                     |

Only the newest release is supported; on 22 December 2026 that is 0.4.0. Older releases do not get their own repairs. All changes are listed in the [CHANGELOG](CHANGELOG.md) (in Indonesian).

## Report a security hole

**Do not open a public issue** for a possible security hole.

Use [Report a vulnerability](https://github.com/Zendin110206/solar-tank-monitoring-system/security/advisories/new) on the **Security** tab of this repository. Only you and the maintainers can read such a report. If the form does not work and you are in the pilot team, contact the owner of the repository through the agreed internal channel of the team.

A good report contains:

- a summary of the problem and the part of FTM that is affected;
- the smallest number of steps that show the problem;
- the possible effect;
- proof without any secret information.

Do not send passwords, active tokens, device keys, personal data, or operational data as proof. Only test on your own local copy. Do not test security holes on the pilot application or on devices in the field.

You may write in English or in Indonesian. The goal is to confirm the report within two working days and to give a first assessment within five working days. The details of a security hole are not published before the repair is available.

## Handling secrets

- Secrets (the database address, passwords, bot tokens, the SMTP key, the encryption key of the packages, device keys) are only kept in the environment settings of the server or in a `.env.local` file on your own computer. Git ignores all `.env*` files except the examples, `.env.example` and `apps/web/.env.example`.
- The example files only contain the names of the settings and example values.
- Never share a secret in a chat, an issue, a pull request, or a screenshot. A secret that has been spread counts as leaked and must be replaced at the service that issued it.
- Device keys are stored in the database as a hash (a scrambled form that cannot be turned back), not as the real value.
- Backups of the database, CSV exports, and the operational list of sites are never committed.

If a secret has entered Git by accident:

1. withdraw or replace the secret at the service that issued it;
2. tell the owner of the repository through a private channel;
3. check whether it may have been misused;
4. decide whether the Git history has to be cleaned;
5. write down the cause and how to prevent it, without the value of the secret.

Removing a secret from the newest commit does not remove it from the history.

## Protection that exists

Checked against the code on the branch `dev` on 22 December 2026:

- Passwords are stored as an Argon2id hash.
- Sessions use `httpOnly` cookies, and the roles `admin` and `user` limit the pages.
- An admin needs a one-time code from an email to sign in, unless the setting `AUTH_REQUIRE_ADMIN_OTP` turns this off.
- One-time tokens (to confirm an email address or to reset a password) are stored as a hash.
- Admin actions are protected by a CSRF token, which stops another website from sending an action in the name of an admin.
- The number of requests is limited for signing in, registering, forgotten passwords, and receiving device data.
- Every device has its own key. A new device is not active before its first reading arrives with the right key.
- Firmware packages are stored encrypted. They are downloaded with a token that is limited in time and in the number of downloads.
- The Telegram webhook is checked with a secret header.
- Sign-ins, account changes, and admin actions on accounts are written to an audit log. Device requests and firmware packages have a log of their own.

These parts are also on `dev`, but not in release 0.4.0:

- The backend only answers requests that carry the secret key of the web application. Only the health check and the addresses for devices are open without it, and devices show their own key.
- Firmware v2 checks the certificate of the server and only installs a remote update that carries a valid signature. One remote update worked on one real device with a test server on 22 December 2026; more tests are needed before the devices in the field use it.

## Known limits

This summary leaves out technical details that could be misused. State on 22 December 2026:

- The pilot has not been hardened for full production, and there has been no penetration test (a planned attack to find weak points).
- `pnpm audit --prod` finds no known security hole in the production libraries on `dev`. Release 0.4.0, of 10 November 2026, still has older versions of some libraries. The newer versions are listed in the [CHANGELOG](CHANGELOG.md) (in Indonesian) and come with the next release. Such a check of the libraries does not replace a security test of the application.
- FTM does not make backups by itself: the backup script has to be run or scheduled. Since 19 December 2026 the server of the pilot has a daily schedule for backups. Restoring one is not tested regularly yet.
- Access to data is not limited per site: every active account sees all sites.
- When an admin deletes readings or cleans up test data, that action is not written to the audit log.
- Firmware v1, which the installed devices use, does not check the certificate of the server and cannot be updated over the internet. Firmware v2 closes both gaps, but it is not on the installed devices yet.
- The security headers for browsers are not complete.

The direction of the improvements is in the [decision records](docs/decisions/README.md) (in Indonesian).
