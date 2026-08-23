# Transactional email delivery

Korttes uses Supabase Auth for confirmation and password-reset emails, with Resend as the custom SMTP provider.

## Production configuration

- Sending domain: `auth.korttes.com`
- Sender: `Korttes <no-reply@auth.korttes.com>`
- Region: `eu-west-1`
- SMTP host: `smtp.resend.com`
- SMTP port: `587` with STARTTLS
- SMTP username: `resend`
- Open tracking: disabled
- Click tracking: disabled
- Receiving email: disabled
- Authentication templates: branded and written in Spanish

The SMTP password is the Resend API key and must only exist in Supabase's encrypted SMTP configuration. It must never be committed, exposed as a Vite variable, or copied to Dokploy.

## DNS

Cloudflare contains the Resend-provided DKIM and SPF records under the dedicated `auth.korttes.com` subdomain. A DMARC monitoring policy is also published at `_dmarc.auth.korttes.com`. This isolates authentication-email reputation from the root domain and from any future marketing-email domain.

## Verification checklist

1. Resend reports the sending domain as `verified`.
2. Supabase Auth shows custom SMTP as enabled.
3. A disposable email/password registration is accepted.
4. Resend reports the Spanish confirmation message as `delivered`.
5. A password-reset message is delivered with the Korttes subject and branding.
6. Disposable Auth users are deleted after testing.

## References

- https://supabase.com/docs/guides/auth/auth-smtp
- https://resend.com/docs/send-with-supabase-smtp
- https://resend.com/docs/knowledge-base/how-do-i-maximize-deliverability-for-supabase-auth-emails
