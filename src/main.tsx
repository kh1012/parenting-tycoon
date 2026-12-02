import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { startServiceWorker } from './lib/sw'

// 새 버전이 올라오면 서비스 워커가 바뀌고 "새 버전이 있어요" 알림이 뜬다
startServiceWorker()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
