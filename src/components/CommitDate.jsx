import { useRef } from 'react'

// Native date fields emit intermediate years while typing. Keep the draft in the DOM.
export default function CommitDate({value='',onChange,...props}) {
  const keyboard=useRef(false)
  const dirty=useRef(false)
  function commit(e) {
    const field=e.currentTarget
    if (!dirty.current) return
    dirty.current=false
    if (!field.validity.valid || (field.value && !/^[1-9]\d{3}-/.test(field.value))) {
      field.value=value
      return
    }
    if (field.value!==value) onChange(e)
  }
  return <input {...props} key={value} type="date" defaultValue={value}
    onPointerDown={()=>{keyboard.current=false}}
    onKeyDown={e=>{
      if (e.key==='Escape') {
        e.stopPropagation()
        dirty.current=false
        e.currentTarget.value=value
      } else if (e.key==='Enter') {
        e.preventDefault()
        commit(e)
      } else if (e.key!=='Tab') keyboard.current=true
    }}
    onChange={e=>{
      dirty.current=true
      if (!keyboard.current) commit(e)
    }}
    onBlur={e=>{commit(e);keyboard.current=false}}/>
}
