// promo.html의 영상 3편을 유튜브용 MP4(1080x1920, 30fps)로 저장하는 도구
// 사용법: node tools/render-videos.js   → videos/ 폴더에 pick-us-promo-1~3.mp4 생성
// 필요: Node.js, Playwright(Chromium), ffmpeg
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');

const FPS = 30, SECONDS = 20, W = 1080, H = 1920;
const root = path.resolve(__dirname, '..');

async function render(v) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.clock.install({ time: 0 });          // 자바스크립트 시간을 직접 조절
  await page.goto('file://' + path.join(root, 'promo.html') + '#' + v);
  await page.addStyleTag({ content: '#picker,#replay{display:none!important}' });
  await page.evaluate(() => document.fonts.ready);
  await page.clock.pauseAt(5000);                 // 시간을 멈추고, 이제부터 한 프레임씩 직접 넘김
  await page.evaluate(() => { started = true; play(); }); // 처음부터 재생

  // CSS 애니메이션도 프레임 단위로 정확히 진행시키기
  await page.evaluate(() => {
    const t = new Map();
    window.__step = (dt) => {
      for (const a of document.getAnimations()) {
        const cur = t.has(a) ? t.get(a) + dt : 0; // 새로 생긴 애니메이션은 0부터
        t.set(a, cur); a.pause(); a.currentTime = cur;
      }
    };
    window.__step(0);
  });

  const out = path.join(root, 'videos', `pick-us-promo-${v}.mp4`);
  const ff = spawn('ffmpeg', ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-shortest',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-r', String(FPS),
    '-c:a', 'aac', '-movflags', '+faststart', out], { stdio: ['pipe', 'ignore', 'inherit'] });

  const dt = 1000 / FPS;
  for (let i = 0; i < FPS * SECONDS; i++) {
    const img = await page.screenshot({ type: 'png' });
    if (!ff.stdin.write(img)) await new Promise(r => ff.stdin.once('drain', r));
    await page.clock.runFor(dt);
    await page.evaluate((d) => window.__step(d), dt);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  await browser.close();
  console.log('완료:', out);
}

(async () => { for (const v of [1, 2, 3]) await render(v); })();
