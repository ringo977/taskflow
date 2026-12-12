import { createContext, useContext, useState, useCallback, useRef } from 'react'
import { useLang } from '@/i18n'

const UndoCtx = createContext(null)

export function UndoProvider({ children }) {
  const [undoAction, setUndoAction] = useState(null)
  const timerRef = useRef(null)

  const pushUndo = useCallback((label, rollback) => {
    clearTimeout(timerRef.current)
    setUndoAction({ label, rollback })
    timerRef.current = setTimeout(() => setUndoAction(null), 8000)
  }, [])

  const executeUndo = useCallback(() => {
    if (undoAction?.rollback) {
      undoAction.rollback()
      clearTimeout(timerRef.current)
      setUndoAction(null)
    }
  }, [undoAction])

  const dismissUndo = useCallback(() => {
    clearTimeout(timerRef.current)
    setUndoAction(null)
  }, [])

  return (
    <UndoCtx.Provider value={{ pushUndo }}>
      {children}
      {undoAction && <UndoBar label={undoAction.label} onUndo={executeUndo} onDismiss={dismissUndo} />}
    </UndoCtx.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useUndo() {
  return useContext(UndoCtx) ?? { pushUndo: () => {} }
}

function UndoBar({ label, onUndo, onDismiss }) {
  const t = useLang()
  return (
    <>
      <style>{`
        @keyframes undo-slide { from { opacity: 0; transform: translateY(16px) } to { opacity: 1; transform: none } }
      `}</style>
      <div role="status" aria-live="polite" style={{
        position: 'fixed', bottom: 20, left: '50%', transform: 'translateX(-50%)', zIndex: 9999,
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '10px 18px', borderRadius: 'var(--r2)',
        background: 'var(--accent)', color: 'var(--on-accent)',
        boxShadow: 'var(--shadow-lg)',
        animation: 'undo-slide 0.2s var(--ease) both',
        fontSize: 13, fontWeight: 500,
      }}>
        <span>{label}</span>
        <button onClick={onUndo} style={{
          background: 'transparent', border: '1px solid rgba(255,255,255,0.3)',
          color: 'var(--bg1)', fontSize: 13, fontWeight: 600, padding: '4px 14px',
          borderRadius: 'var(--r1)', cursor: 'pointer',
        }}>{t.undo}</button>
        <button onClick={onDismiss} style={{
          background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.5)',
          cursor: 'pointer', fontSize: 14, padding: '2px 6px', lineHeight: 1,
        }}>✕</button>
      </div>
    </>
  )
}
