import '@fontsource-variable/figtree'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { Door } from './ui/Door.tsx'
import './ui/ui.css'

createRoot(document.getElementById('root')!).render(<Door><App /></Door>)
