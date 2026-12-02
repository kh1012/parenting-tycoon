// 빌드된 sw.js 가 새 버전을 바로 넘겨받게 되어 있는지 본다.
// skipWaiting · clientsClaim 이 빠지면 새 서비스 워커가 설치만 되고 대기해서,
// 이미 설치한 기기가 옛 버전에 머문다(0.2.0 배포 때 겪은 문제).
import { readFileSync } from 'node:fs'

const sw = readFileSync(new URL('../dist/sw.js', import.meta.url), 'utf8')
const problems = []
if (sw.includes('SKIP_WAITING')) problems.push('sw.js 가 SKIP_WAITING 메시지를 기다린다(workbox.skipWaiting 이 꺼짐)')
if (!sw.includes('skipWaiting()')) problems.push('sw.js 에 skipWaiting() 호출이 없다')
if (!sw.includes('clientsClaim()')) problems.push('sw.js 에 clientsClaim() 호출이 없다')

if (problems.length > 0) {
  console.error(problems.map((line) => `- ${line}`).join('\n'))
  process.exit(1)
}
console.log('sw.js 확인: skipWaiting, clientsClaim 있음')
