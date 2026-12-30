// Turns web addresses inside text into links, each with its site's own icon.
import { useState, type ReactNode } from 'react'
import { Link2 } from 'lucide-react'
import './links.css'

// "https://…", "www.…" or a bare address such as youtube.com/name. An email address is left alone.
const LINK = /((?<![\w@.-])(?:https?:\/\/[^\s<>"']+|(?:www\.)?(?:[a-z0-9-]+\.)+(?:com|net|org|io|me|co|app|dev|ai|bd|in|tv|gg|ly|be|uk|xyz|info)(?![\w@-]|\.\w)(?:[/?#][^\s<>"']*)?))/gi

// Only the site's name is sent, to DuckDuckGo's icon service. Sites without an icon show a plain link sign.
function SiteIcon({ host }: { host: string }) {
  const [failed, setFailed] = useState(false)
  return failed ? <Link2 className="site-icon" aria-hidden="true" />
    : <img className="site-icon" src={`https://icons.duckduckgo.com/ip3/${host}.ico`} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
}

export function linkParts(text: string, rest: (part: string, key: string) => ReactNode = (part) => part): ReactNode[] {
  return text.split(LINK).map((part, i) => {
    if (i % 2 === 0) return <span key={i}>{rest(part, String(i))}</span>
    // Punctuation that ends the sentence is not part of the address.
    const address = part.replace(/[.,!?;:)\]]+$/, '')
    const href = /^https?:\/\//i.test(address) ? address : `https://${address}`
    let host = ''
    try { host = new URL(href).hostname } catch { return <span key={i}>{part}</span> }
    return (
      <span key={i}>
        <a className="text-link" href={href} target="_blank" rel="noreferrer noopener" onClick={(e) => e.stopPropagation()}><SiteIcon host={host} />{address}</a>
        {part.slice(address.length)}
      </span>
    )
  })
}
