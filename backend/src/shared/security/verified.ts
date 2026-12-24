// Which accounts carry the official verified badge. Decided on the server only.
const DEFAULT_VERIFIED = 'hopomo.official@gmail.com'

export function isVerifiedAccount(email: string | null, emailVerifiedAt: Date | null): boolean {
  // Ownership of the address must be proven: anyone can type any email at sign-up.
  if (!email || !emailVerifiedAt) return false

  const allowed = (process.env.VERIFIED_EMAILS ?? DEFAULT_VERIFIED)
    .split(',')
    .map((entry) => entry.trim().toLowerCase())

  return allowed.includes(email.toLowerCase())
}
