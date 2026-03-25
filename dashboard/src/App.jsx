import { Component } from 'react'
import LabDataPage from './LabDataPage'

const mono = "'Space Mono', monospace"

class ErrorBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(e) { return { error: e } }
  render() {
    if (this.state.error) {
      return (
        <div style={{ minHeight:'100vh', background:'#0a0f0a', color:'#e8f0e8',
          display:'flex', alignItems:'center', justifyContent:'center', padding:32 }}>
          <div style={{ maxWidth:540, background:'#111811', border:'1px solid #e05050',
            borderRadius:10, padding:32, fontFamily:mono }}>
            <div style={{ color:'#e05050', fontSize:12, letterSpacing:2, marginBottom:16 }}>
              ⚠ RUNTIME ERROR
            </div>
            <div style={{ color:'#e8f0e8', fontSize:13, marginBottom:16 }}>
              {this.state.error.message}
            </div>
            <div style={{ color:'#9ab89a', fontSize:11, lineHeight:1.8 }}>
              Most likely fix: add your Supabase <strong style={{color:'#7ec87e'}}>anon key</strong> to
              <code style={{ display:'block', background:'#0a0f0a', padding:'10px 14px',
                borderRadius:6, margin:'10px 0', color:'#e8b450', fontSize:11 }}>
                dashboard/.env.local
              </code>
              Get it from: <strong>Supabase → Settings → API → anon / public key</strong>
              <br/>Then save the file — the page will reload automatically.
            </div>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

const ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY

function MissingKeyPrompt() {
  return (
    <div style={{ minHeight:'100vh', background:'#0a0f0a', color:'#e8f0e8',
      display:'flex', alignItems:'center', justifyContent:'center', padding:32 }}>
      <div style={{ maxWidth:560, background:'#111811', border:'1px solid #3a5a3a',
        borderRadius:10, padding:32, fontFamily:mono }}>
        <div style={{ color:'#7ec87e', fontSize:12, letterSpacing:2, marginBottom:16 }}>
          NUTRITECH LAB DASHBOARD
        </div>
        <div style={{ color:'#e8b450', fontSize:13, marginBottom:20 }}>
          ⚙ One-time setup required
        </div>
        <div style={{ color:'#9ab89a', fontSize:11, lineHeight:2 }}>
          Open this file in your editor:
          <code style={{ display:'block', background:'#0a0f0a', padding:'10px 14px',
            borderRadius:6, margin:'8px 0', color:'#e8b450' }}>
            dashboard/.env.local
          </code>
          Replace <code style={{color:'#5090d0'}}>your_anon_key_here</code> with your actual Supabase anon key:
          <code style={{ display:'block', background:'#0a0f0a', padding:'10px 14px',
            borderRadius:6, margin:'8px 0', color:'#7ec87e', fontSize:10, lineHeight:1.8 }}>
            VITE_SUPABASE_ANON_KEY=eyJhbGci...
          </code>
          Get it from: <strong style={{color:'#e8f0e8'}}>Supabase → Settings → API → anon / public</strong>
          <br/><br/>
          Save the file — Vite will hot-reload automatically ✓
        </div>
      </div>
    </div>
  )
}

export default function App() {
  if (!ANON_KEY || ANON_KEY === 'your_anon_key_here') {
    return <MissingKeyPrompt />
  }
  return (
    <ErrorBoundary>
      <LabDataPage />
    </ErrorBoundary>
  )
}
