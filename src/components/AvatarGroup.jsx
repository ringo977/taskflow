import { useOrgUsers } from '@/context/OrgUsersCtx'
import { getInitials } from '@/utils/initials'

export default function AvatarGroup({ names = [], size = 24 }) {
  const users = useOrgUsers()
  const palette = ['#2869cc','#9a4ac3','#008777','#bc5724','#b43967','#567421','#504ccd']
  const order = users.map(u=>u.name).sort()
  return (
    <div style={{ display: 'flex' }}>
      {names.slice(0, 4).map((name, i) => {
        const person = users.find(u => u.name === name)
        const hash = [...name].reduce((n,c)=>(n*31+c.codePointAt(0))>>>0,0)
        const color = person?.color && users.filter(u=>u.color===person.color).length===1
          ? person.color : palette[(person?order.indexOf(name):hash)%palette.length]
        const initials = getInitials(name)
        return (
          <div key={name} title={name} style={{ marginLeft: i ? -7 : 0, zIndex: names.length - i }}>
            <div style={{
              width: size, height: size, borderRadius: '50%',
              background: color, color:'#fff',
              fontSize: size * (initials.length > 2 ? 0.32 : 0.38), fontWeight: 600,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              border: '2px solid var(--bg1)',
            }}>
              {initials}
            </div>
          </div>
        )
      })}
      {names.length > 4 && (
        <div style={{
          marginLeft: -7, width: size, height: size, borderRadius: '50%',
          background: 'var(--bg2)', color: 'var(--tx3)',
          fontSize: size * 0.38, fontWeight: 600,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          border: '2px solid var(--bg1)',
        }}>
          +{names.length - 4}
        </div>
      )}
    </div>
  )
}
