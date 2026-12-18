import { createRoot } from 'react-dom/client'
import { App } from './App'
import { installAntiCheatBridge } from '@/lib/antiCheat'
import { getRoute, readName, welcomeDestination, welcomeURL } from '@/lib/runtime'
installAntiCheatBridge()
import '../files/js/progression.js'
import '../files/js/cloud-config.js'
import '../files/js/cloud-sync.js'
import '../files/js/analytics.js'
import '../files/js/share-card.js'
import '../files/js/supercar.js'
import './styles.css'

const route = getRoute()
const name = readName()
const editing = new URLSearchParams(location.search).get('edit') === '1'
const redirect = route !== 'welcome' && !name ? welcomeURL(route)
  : route === 'welcome' && name && !editing ? welcomeDestination() : ''
const root = document.getElementById('root')!

if (redirect) {
  location.replace(redirect)
} else {
  document.body.dataset.route = route
  document.body.classList.toggle('race-page', route === 'race')
  document.title = ({ type: 'Type', practice: 'Type Practice', learn: 'Hand Gesture Course', ngram: 'Ngram Type', race: 'Race VS', progress: 'Progress', profile: 'Profile', welcome: 'Welcome' })[route] + ' · Typero'
  createRoot(root).render(<App route={route} />)
}
