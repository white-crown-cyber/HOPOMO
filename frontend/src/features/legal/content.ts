export const UPDATED = '30 December 2026'

export const CONTACT_EMAIL = 'hopomo.official@gmail.com'

interface Page { title: string; sections: { heading: string; points: string[] }[] }

export const pages = {
  '/privacy': {
    title: 'Privacy Policy',
    sections: [
      { heading: 'What we keep', points: [
        'Your Signature: name, ID, email, and the picture, banner, bio and location you add.',
        'Your password, stored only in a scrambled (hashed) form. We cannot read it.',
        'What you make and do: posts, photos, videos, comments, likes, reposts, saves, follows, messages (with their photos and voice recordings), stories and who saw them, blocks and reports, posts you marked Not interested, what you have read in the Activity Center, the kind of browser and system of each device you are signed in on, and, if you turn notifications on, the address your browser gives us for sending them. Notifications travel through your browser maker’s service (for example Google or Apple), encrypted. Voice calls are not recorded or stored. The sound goes encrypted between the two devices (through a relay service if your networks need it); to connect them, each person’s device learns the other’s network address, with help from public servers run by Google and Cloudflare. If something breaks, a report of the error, with the page address and the kind of browser, goes to Sentry, our error tracking service, so that we can fix it. Face effects in the camera find your face on your device only; the first time, your browser downloads the face detector from Google.',
        'Who opened your Signature and when. The owner of a Signature can see who visited it.',
      ] },
      { heading: 'Who can see it', points: [
        'Posts follow the audience you choose: Everyone, Bonded or Only me. A private Signature shows its posts only to followers it accepted.',
        'The link to a photo, video or voice file can be opened by anyone who has it.',
        'A story disappears after 24 hours. Its owner can see who watched it.',
        'Messages are not end-to-end encrypted, so the people running Hopomo are technically able to read them.',
        'Your email address is not shown to other people.',
      ] },
      { heading: 'Services we use', points: [
        'Cloudinary stores photos, videos and voice recordings.',
        'Google, if you choose to sign in with Google.',
        'DuckDuckGo provides the small site icons beside links; it receives only the name of the linked site.',
        'An email service sends your verification and password reset codes, and a database service stores the data.',
        'We do not sell your data, and there are no ads at this time.',
      ] },
      { heading: 'On your device', points: [
        'One cookie keeps you signed in for up to seven days.',
        'Your settings, some recent activity and Studio drafts are saved in your browser.',
      ] },
      { heading: 'Your choices', points: [
        'Edit or delete your posts at any time.',
        'Delete your account in Settings. This removes your Signature, posts, comments, messages and follows, and asks our file service to remove your uploaded photos and videos. A report someone made about you, with a copy of the reported text, is kept until it is dealt with and for up to 90 days after.',
        'Sign out on all devices from Settings.',
      ] },
    ],
  },
  '/terms': {
    title: 'Terms of Use',
    sections: [
      { heading: 'Using Hopomo', points: [
        'You must be at least 13 years old.',
        'Keep your password to yourself. You are responsible for what happens on your account.',
        'Follow the Community rules and the law of the place where you live.',
      ] },
      { heading: 'Your content', points: [
        'What you post stays yours.',
        'You allow Hopomo to store it and show it to the people you chose, so that the app can work.',
        'Post only what you have the right to share.',
      ] },
      { heading: 'What we may do', points: [
        'We may remove content, or close an account, that breaks these terms or the Community rules.',
        'Hopomo is still being built. It may change, stop working for a while or lose data, so keep your own copy of anything important.',
      ] },
    ],
  },
  '/rules': {
    title: 'Community rules',
    sections: [
      { heading: 'Not allowed', points: [
        'Bullying, harassment or threats.',
        'Hate against people for who they are.',
        'Nudity or sexual content, and anything sexual involving a child.',
        'Violence, self-harm or dangerous acts shown to encourage them.',
        'Pretending to be someone else.',
        'Spam, scams and stolen accounts.',
        'Sharing another person\'s private information, or their work, without permission.',
      ] },
      { heading: 'If you see it', points: [
        'Use Report on a post, Signature, comment or story, or touch the time under a message you received. Moderators see a copy of what you report. You can also block the person, and they are not told.',
        'If someone is in immediate danger, contact your local emergency services.',
      ] },
    ],
  },
} satisfies Record<string, Page>

export type LegalPath = keyof typeof pages
