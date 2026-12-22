# Sign-in, accounts and email

MeetLoom works with its own accounts and without email. This guide adds organizational sign-in (OIDC) and email (SMTP), both optional, and explains who can create an account. Without their variables, the application contacts no identity provider and no mail server.

## OIDC

Register a confidential **Authorization Code** client with your internal provider, such as Keycloak. Register the exact URI `${APP_ORIGIN}/api/auth/oidc/callback`, enable PKCE S256, and provide the `sub`, `email`, `email_verified`, and `name` claims with the `openid email profile` scopes.

```dotenv
APP_ORIGIN=https://meetloom.internal.example.org
COOKIE_SECURE=true
OIDC_ISSUER=https://identity.internal.example.org/realms/organisation
OIDC_CLIENT_ID=meetloom
OIDC_CLIENT_SECRET=your-private-client-secret
OIDC_ACCOUNT_POLICY=existing
OIDC_AUTO_LOGIN=false
```

`OIDC_ACCOUNT_POLICY` decides what happens at someone's first sign-in:

| Policy      | First sign-in with a verified address                                                                                        |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `existing`  | Accepted only if a MeetLoom account already has this address. This is the default                                            |
| `invited`   | Also creates the account when an active invitation matches the address, with the access that the invitation gives            |
| `automatic` | Also creates a standard account for anyone else. Use it when the provider admits only people who may have a MeetLoom account |

The address links the two accounts, so the provider must control it: use a realm where people cannot declare their own email address. The first administrator always uses the local setup.

Set `OIDC_AUTO_LOGIN=true` to start organizational sign-in when a signed-out visitor opens MeetLoom. An active provider session can then sign the visitor in without a click. Public links, setup, invitations and password recovery keep their usual flows. Users can retry or use local sign-in after a failed attempt or an explicit sign-out. Add `?auth=local` to the application URL to open the local sign-in form directly.

For personalized greetings, configure the provider to return `name` or `given_name` in the ID token. If neither supplies a name and there is no invitation name, new accounts use their address as a temporary display name. The next verified sign-in with a name can fill that placeholder for the same linked identity and address. A name the user has chosen is preserved.

After linking, identity is the `(issuer, sub)` pair; a new `sub` cannot take over an already linked account through a recycled address. Disabled accounts remain refused. Sign-out closes the MeetLoom session; it does not sign out of every application connected to the provider. The client secret stays on the server, and no provider access/refresh token is retained after sign-in.

The flow uses random state and nonce values, PKCE S256, browser binding through an HttpOnly/SameSite=Lax cookie, ten-minute expiry, and atomic single-use consumption. Each in-progress sign-in has its own browser binding so two tabs can complete independently. The regular session cookie retains SameSite=Strict protection. The [openid-client](https://github.com/panva/openid-client) library validates responses and ID tokens; provider connections require HTTPS and valid certificates. Internal certificates can be added with `NODE_EXTRA_CA_CERTS`, without disabling TLS verification.

## SMTP and password recovery

```dotenv
SMTP_HOST=smtp.internal.example.org
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=service-account
SMTP_PASSWORD=your-private-password
SMTP_FROM=meetloom@example.org
SMTP_SCHEDULED=true
```

With `SMTP_SECURE=false`, STARTTLS is **required**, not opportunistic. Port 465 normally uses `SMTP_SECURE=true`. Authentication is optional for an internal relay that handles it another way; provide username and password together. Certificates are verified, and Nodemailer file/URL content access is disabled. See the [official SMTP transport documentation](https://nodemailer.com/smtp).

The **Forgot your password?** link appears on the sign-in page when SMTP is configured. The answer is identical for known, unknown, disabled, and temporarily rate-limited addresses. A fifteen-minute cooldown per address and an IP rate limit reduce abusive sends. The link is valid for one hour, can be used once, and only its hash is stored in the database. A sending failure invalidates the link. The body containing the link stays in memory during sending; it is never logged or saved in a persistent queue. If the application restarts before sending, the user must request a new link. A successful reset closes all the account's other local sessions.

SMTP also delivers invitations, problem reports and their follow-up: see [emails](operations.md#emails) in the operations guide.

## Digests and reminders

Each person chooses digests and reminders in their profile; both are off by default. `SMTP_SCHEDULED=false` stops only these two: password recovery, invitations and problem reports keep working.

The built-in scheduler checks work every minute on every application pod. Each message has a persistent delivery key and is claimed in the database by one pod before sending, so running several pods sends it once. Digests group unread notifications from completed hourly intervals as titles and links to sessions that remain accessible. They do not copy private comment text. The last processed interval is stored in the database; recovery after an interruption is limited to seven days.

Reminders are sent three calendar days before the session's first date, in its timezone. Only owners and editors receive them, including effective workspace roles. They summarize open tasks, materials, and the number of unresolved discussions; lists are limited to 30 items. They contain no secret public links. Archived sessions, revoked access, and disabled accounts are excluded.

A persistent delivery key and temporary lock prevent ordinary duplicate sends; failures are retried at most three times, at least five minutes apart. As with any SMTP delivery, stopping between relay acceptance and database acknowledgement can occasionally cause a duplicate. Logs contain no addresses, bodies, or tokens.

## OpenShift / Kubernetes

The Deployment optionally loads a ConfigMap and a Secret, both named `meetloom-services`. The base installation works without them, and the installer never creates or changes them.

### SMTP only

The non-secret settings go into the ConfigMap. Each command below creates its resource, or updates it when it already exists, so it can be rerun:

```powershell
oc -n meetloom-dev create configmap meetloom-services --from-literal=SMTP_HOST=smtp.example.org --from-literal=SMTP_PORT=587 --from-literal=SMTP_SECURE=false --from-literal=SMTP_FROM=meetloom@example.org --from-literal=SMTP_SCHEDULED=true --dry-run=client -o yaml | oc -n meetloom-dev apply -f -
```

If the relay requires authentication, put the credentials in a local file excluded from Git, such as `.env.smtp`:

```dotenv
SMTP_USER=service-account
SMTP_PASSWORD=your-private-value
```

Then create the Secret and restart:

```powershell
oc -n meetloom-dev create secret generic meetloom-services --from-env-file=.env.smtp --dry-run=client -o yaml | oc -n meetloom-dev apply -f -
oc -n meetloom-dev rollout restart deployment/meetloom
oc -n meetloom-dev rollout status deployment/meetloom
```

To change one value later: `oc -n meetloom-dev set data configmap/meetloom-services SMTP_FROM=new@example.org` (or `secret/meetloom-services` for credentials), then restart.

### OIDC and SMTP

Copy and adapt the [non-secret example](../k8s/optional/services-config.example.yaml). It contains both services: **remove the `OIDC_*` lines if you do not use organizational sign-in**, because an incomplete OIDC configuration stops the application from starting. Put the secrets in a local file excluded from Git, such as `.env.services-secrets`:

```dotenv
OIDC_CLIENT_SECRET=your-private-value
SMTP_USER=service-account
SMTP_PASSWORD=your-private-value
```

Apply both, then restart:

```sh
oc apply -f path-to-your-services-config.yaml
oc create secret generic meetloom-services --from-env-file=.env.services-secrets --dry-run=client -o yaml | oc apply -f -
oc rollout restart deployment/meetloom
oc rollout status deployment/meetloom
```

### Check and troubleshoot

- **Account & team → Installation settings** shows SMTP and OIDC as configured.
- The sign-in page shows **Forgot your password?** once SMTP is configured: sign out and request a link for your own address. Digests and reminders stay off until each person turns them on in their profile.
- The restart replaces pods one at a time: a pod whose configuration is invalid (an `SMTP_FROM` that is not an address, `SMTP_USER` without `SMTP_PASSWORD`, an incomplete OIDC setup) never replaces a running one, so nothing is interrupted. `oc -n meetloom-dev logs deployment/meetloom` shows the reason.
- If a network policy controls egress, allow internal DNS, the HTTPS OIDC provider and the SMTP relay. A relay or provider signed by an internal authority needs it installed as described in [Internal certificate authority](deployment.md#internal-certificate-authority); never disable TLS verification.
- A development environment loaded with production data holds real addresses: leave SMTP unconfigured there, or set `SMTP_SCHEDULED=false`, so it sends no reminders to real people.

Keep these values in your usual secret manager. GitHub needs neither cluster access nor SMTP/OIDC credentials. Docker Compose passes the same variables; place an HTTPS proxy in front of the application and adjust `APP_ORIGIN`/`COOKIE_SECURE` before enabling these services in production.

## Self-service sign-up

Once the first administrator exists, anyone who can reach the sign-in page can create an account with an email address, and manages their own sessions. In **Account & team → Installation settings**, an administrator can restrict sign-up to some email domains or turn it off. Invitations and the configured OIDC account policy still apply. Accounts created by local sign-up are never administrators. MeetLoom does not verify the address by email, so keep this option for an internal network, or restrict it to your organization's domains.
