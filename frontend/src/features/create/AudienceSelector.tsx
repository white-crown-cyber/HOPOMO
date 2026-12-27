// Who can see a post. Same look as the Home / Snips choice.
import { useId } from 'react'
import { Globe, Lock, Users } from 'lucide-react'
import type { Visibility } from '../../shared/types/models'
import './create.css'

const choices = [
  { value: 'public', label: 'Everyone', Icon: Globe },
  { value: 'followers', label: 'Bonded', Icon: Users },
  { value: 'private', label: 'Only me', Icon: Lock },
] as const

export default function AudienceSelector({ value, onChange }: { value: Visibility; onChange: (value: Visibility) => void }) {
  const name = useId()
  return (
    <div className="destination-selector">
      <span className="muted small">Who can see this?</span>
      <div className="destination-options">
        {choices.map(({ value: choice, label, Icon }) => (
          <label key={choice} className={`destination-option ${value === choice ? 'active' : ''}`}>
            <input type="radio" name={name} checked={value === choice} onChange={() => onChange(choice)} />
            <Icon size={16} />
            {label}
          </label>
        ))}
      </div>
      {value === 'followers' && <p className="muted small">Only people you follow who follow you back.</p>}
    </div>
  )
}
