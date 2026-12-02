import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { startSync } from './lib/autosync'
import { startServiceWorker } from './lib/sw'

// 새 버전이 올라오면 서비스 워커가 바뀌고 "새 버전이 있어요" 알림이 뜬다
startServiceWorker()
// 설정에서 토큰을 넣어 둔 기기는 배우자 기기와 내용을 맞춘다
startSync()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
