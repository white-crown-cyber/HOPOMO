import { Link } from 'react-router-dom'
import { pages } from './content'
import './legal.css'

export default function LegalLinks() {
  return (
    <nav className="legal-links" aria-label="Privacy and rules">
      {Object.entries(pages).map(([path, page]) => <Link key={path} to={path}>{page.title}</Link>)}
    </nav>
  )
}
