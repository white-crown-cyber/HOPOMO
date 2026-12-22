import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

describe('Email Service (Gmail SMTP)', () => {
  let mockSendMail: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.resetAllMocks()
    vi.resetModules()
    vi.stubEnv('GMAIL_SMTP_USER', '')
    vi.stubEnv('GMAIL_SMTP_APP_PASSWORD', '')
    vi.stubEnv('EMAIL_FROM', '')

    mockSendMail = vi.fn()

    // Mock nodemailer for each test run
    vi.doMock('nodemailer', () => ({
      createTransport: vi.fn().mockReturnValue({
        sendMail: mockSendMail,
      }),
    }))
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  async function loadService(env: { user?: string; pass?: string; from?: string } = {}) {
    if (env.user !== undefined) vi.stubEnv('GMAIL_SMTP_USER', env.user)
    if (env.pass !== undefined) vi.stubEnv('GMAIL_SMTP_APP_PASSWORD', env.pass)
    if (env.from !== undefined) vi.stubEnv('EMAIL_FROM', env.from)
    // Fresh import to pick up env changes
    const mod = await import('../services/email.service.js')
    return mod
  }

  describe('isEmailConfigured', () => {
    it('returns false when GMAIL_SMTP_USER is missing', async () => {
      const { isEmailConfigured } = await loadService({
        pass: 'password',
        from: 'test@example.com',
      })
      expect(isEmailConfigured()).toBe(false)
    })

    it('returns false when GMAIL_SMTP_APP_PASSWORD is missing', async () => {
      const { isEmailConfigured } = await loadService({
        user: 'user@gmail.com',
        from: 'test@example.com',
      })
      expect(isEmailConfigured()).toBe(false)
    })

    it('returns false when EMAIL_FROM is missing', async () => {
      const { isEmailConfigured } = await loadService({
        user: 'user@gmail.com',
        pass: 'password',
      })
      expect(isEmailConfigured()).toBe(false)
    })

    it('returns true when all three variables are set', async () => {
      const { isEmailConfigured } = await loadService({
        user: 'user@gmail.com',
        pass: 'password',
        from: 'HOPOMO <test@example.com>',
      })
      expect(isEmailConfigured()).toBe(true)
    })
  })

  describe('sendOtpEmail', () => {
    const testEmail = 'recipient@example.com'
    const testCode = '123456'

    it('returns success:true when email is not configured', async () => {
      const { sendOtpEmail } = await loadService({})
      const result = await sendOtpEmail({ to: testEmail, code: testCode })

      expect(result.success).toBe(true)
      expect(result.error).toBeUndefined()
      expect(mockSendMail).not.toHaveBeenCalled()
    })

    it('sends email with correct content when configured', async () => {
      mockSendMail.mockResolvedValue({ accepted: [testEmail] })

      const { sendOtpEmail } = await loadService({
        user: 'sender@gmail.com',
        pass: 'app-password',
        from: 'HOPOMO <sender@gmail.com>',
      })
      const result = await sendOtpEmail({ to: testEmail, code: testCode })

      expect(result.success).toBe(true)
      expect(mockSendMail).toHaveBeenCalledOnce()
      const args = mockSendMail.mock.calls[0][0]
      expect(args.from).toBe('HOPOMO <sender@gmail.com>')
      expect(args.to).toBe(testEmail)
      expect(args.subject).toBe('Your HOPOMO verification code')
      expect(args.text).toContain(testCode)
      expect(args.html).toContain(testCode)
    })

    it('returns success:false when transporter returns no accepted recipients', async () => {
      mockSendMail.mockResolvedValue({ accepted: [] })

      const { sendOtpEmail } = await loadService({
        user: 'sender@gmail.com',
        pass: 'app-password',
        from: 'HOPOMO <sender@gmail.com>',
      })
      const result = await sendOtpEmail({ to: testEmail, code: testCode })

      expect(result.success).toBe(false)
      expect(result.error).toContain('no recipients accepted')
    })

    it('returns success:false when transporter throws', async () => {
      mockSendMail.mockRejectedValue(new Error('SMTP connection failed'))

      const { sendOtpEmail } = await loadService({
        user: 'sender@gmail.com',
        pass: 'app-password',
        from: 'HOPOMO <sender@gmail.com>',
      })
      const result = await sendOtpEmail({ to: testEmail, code: testCode })

      expect(result.success).toBe(false)
      expect(result.error).toContain('SMTP connection failed')
    })

    it('does not log the OTP or credentials', async () => {
      mockSendMail.mockResolvedValue({ accepted: [testEmail] })

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      const { sendOtpEmail } = await loadService({
        user: 'sender@gmail.com',
        pass: 'app-password',
        from: 'HOPOMO <sender@gmail.com>',
      })
      await sendOtpEmail({ to: testEmail, code: testCode })

      const allLogs = [...consoleSpy.mock.calls, ...consoleErrorSpy.mock.calls].flat().join(' ')
      expect(allLogs).not.toContain(testCode)
      expect(allLogs).not.toContain('app-password')
      expect(allLogs).not.toContain('sender@gmail.com')

      consoleSpy.mockRestore()
      consoleErrorSpy.mockRestore()
    })
  })
})