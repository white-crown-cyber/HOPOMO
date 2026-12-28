// Privacy Policy, Terms and Community rules. Open to everyone, signed in or not.
// When the app changes what it stores or shares, change these words too.
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { CONTACT_EMAIL, pages, UPDATED, type LegalPath } from './content'
import './legal.css'

export default function LegalPage() {
  const { pathname, key } = useLocation()
  const navigate = useNavigate()
  const page = pages[pathname as LegalPath]

  return (
    <main className="legal">
      <div className="title-row">
        <button className="icon-button" aria-label="Back" onClick={() => (key === 'default' ? navigate('/', { replace: true }) : navigate(-1))}><ArrowLeft size={22} /></button>
        <h1 className="grow">{page.title}</h1>
      </div>
      <p className="muted">Last updated {UPDATED}</p>
      {page.sections.map((section) => (
        <section key={section.heading}>
          <h2>{section.heading}</h2>
          <ul>{section.points.map((point) => <li key={point}>{point}</li>)}</ul>
        </section>
      ))}
      <section>
        <h2>Contact us</h2>
        <p>Questions or problems: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
      </section>
      <nav aria-label="More documents">
        {Object.entries(pages).filter(([path]) => path !== pathname).map(([path, other]) => <Link key={path} to={path} replace>{other.title}</Link>)}
      </nav>
    </main>
  )
}
