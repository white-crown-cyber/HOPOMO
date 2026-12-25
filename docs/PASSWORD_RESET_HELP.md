# Password reset: what the backend terminal says

| Terminal line (`Password reset: ...`) | Cause | Fix |
|---|---|---|
| no password account for that email | No account, or it was made with Google | Check spelling, or use Continue with Google |
| code emailed | The mail left the server | Check Spam and All Mail. Sending to the app's own Gmail may land in Sent |
| email failed: ... | Gmail refused or could not be reached | Check the GMAIL_SMTP settings and internet, then `npm run diagnose -- email` |
| email is not set up in .env | Gmail settings missing | Fill GMAIL_SMTP_USER, GMAIL_SMTP_APP_PASSWORD, EMAIL_FROM |
| a code was sent under a minute ago | One code per minute | Wait, then try again |
