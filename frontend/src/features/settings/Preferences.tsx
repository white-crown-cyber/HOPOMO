// Who can reach me, and what shows in the Activity Center. Saved on the account.
import { useEffect, useState } from 'react'
import Switch from './Switch'
import Tabs from '../../shared/components/Tabs'
import { toast } from '../../shared/components/toast'
import { fetchPreferences, savePreferences, type ActivityKind, type Preferences as Values } from '../../shared/services/accountApi'
import { useApp } from '../../shared/store/appStore'

const choices = ['Everyone', 'Bonded'] as const
const audiences = [['messageFrom', 'Who can message you', 'People who already wrote to you, or you to them, can still reply.'], ['commentFrom', 'Who can comment on your posts', 'Bonded means you follow each other.']] as const
const kinds: [ActivityKind, string][] = [['follow', 'New followers'], ['like', 'Likes'], ['comment', 'Comments and replies'], ['mention', 'Mentions'], ['repost', 'Reposts']]

export default function Preferences() {
  const [values, setValues] = useState<Values>()
  const refreshActivity = useApp((s) => s.refreshActivity)

  useEffect(() => { fetchPreferences().then(setValues).catch(() => {}) }, [])
  if (!values) return null

  function save(patch: Partial<Values>) {
    const before = values!
    setValues({ ...before, ...patch })
    void savePreferences(patch).then(refreshActivity).catch(() => { setValues(before); toast('Could not save. Check your connection.') })
  }

  return (
    <>
      <section aria-label="Who can reach you">
        {audiences.map(([key, title, hint]) => (
          <div key={key} className="choice-row">
            <strong>{title}</strong><p className="muted">{hint}</p>
            <Tabs label={title} options={choices} variant="pills" value={values[key] === 'bonded' ? 'Bonded' : 'Everyone'}
              onChange={(v) => save({ [key]: v === 'Bonded' ? 'bonded' : 'everyone' })} />
          </div>
        ))}
      </section>
      <section aria-label="Activity Center">
        {kinds.map(([kind, label]) => (
          <Switch key={kind} label={label} hint="Show in the Activity Center and notify me." checked={!values.activityOff.includes(kind)}
            onChange={(on) => save({ activityOff: on ? values.activityOff.filter((k) => k !== kind) : [...values.activityOff, kind] })} />
        ))}
      </section>
    </>
  )
}
