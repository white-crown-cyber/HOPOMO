# Authentication Module

Implemented:
- Email/password registration and login (registration triggers email OTP
  verification; `POST /api/auth/resend-verification` sends a new code)
- Sessions (HttpOnly cookie, token stored as a hash)
- `GET /api/auth/me`, `POST /api/auth/logout`
- Google sign-in (`GET /api/auth/google` and its callback)

Not finished:
- Linking Google to an existing password account (a Google email that
  already belongs to another account is rejected on purpose, never merged)
- Rate limiting

Google sign-in failures redirect to the frontend with
`?auth_error=` set to `invalid_state`, `google_cancelled`,
`google_unavailable`, `email_exists` or `google_login_failed`.