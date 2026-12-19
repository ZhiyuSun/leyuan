# 胆小鬼乐园开发交接

## 先了解成品

v1.0 已在 [B 站 Toy](https://www.bilibili.com/toy/leyuan/index.html) 上线，并已绑定 [36 秒实机宣传片](https://www.bilibili.com/video/BV16bULzEEuY/)。直接打开根目录 `index.html` 可断网玩。操作和实机截图见 [README](README.md)，已验收范围和下一轮建议见 [ROADMAP](ROADMAP.md)，上线版本与复测步骤见 [Toy 说明](docs/toy.md)。

玩家想在家体验现实中不敢坐的游乐设施。座椅、视线、光照、声音要有真实感，尺度和轨迹可以超越现实。保留第一人称、拖动转头、暂停退出、减晃和减惊。高空要能看见脚下，鬼屋靠自动行进中的机关制造惊吓，摩天轮给人看海和天灯的时间。

## 跑起来

项目用原生 JS 模块、Three.js、esbuild 和 WebGL 2，无需后端。下列命令都从仓库根目录运行。交接时使用 Node.js 24、npm 和 Python 3。

```sh
npm ci
npm test
npm run build
npx playwright install chromium
npm run build:toy
npm run test:toy
```

- 修改 `src/` 后重新构建。根目录 `index.html` 是随 Git 提交的离线成品，勿直接改生成代码。普通浏览器可直接打开，`v2.html` 是历史对照。
- Toy 走独立的构建分支。可用 `python3 -m http.server 4173 --bind 127.0.0.1 --directory dist/toy`，访问 `http://127.0.0.1:4173/index.html?ride=tower&height=1000`。SDK 不可用时仍能玩。自动测试模拟平台，无需 B 站登录。
- `npm run test:mobile` 检查离线版 12 种窗口的触控和布局。`npm run test:browser` 会实际跑完多项设施，耗时较长。两者都读取已构建的根目录 HTML。`npm run test:audio` 检查实时混音。`npm run test:toy` 直接读取 ZIP，每次改完代码先重建对应产物。

## 从需求定位源码

先读 `src/main.js`。沿着 `selectRide → newRide → start → frame` 看一趟体验。`sim.step(dt)` 推进状态，`refresh` 处理阶段变化、提示、结算和本地记录，`draw` 更新场景与镜头，`audioState` 把同一时刻传给音频。时间单位是秒，`t` 是本阶段用时，`elapsed` 是行程进度。暂停、切后台、重玩时都要保持画面与声音一致。

| 设施标识 | 运动与时间 | 画面与镜头 | 优先检查 |
| --- | --- | --- | --- |
| `tower` | `motion.js` | `main.js` 的 `drawTower`、`tower.js`、`flight.js` | 六档高度、手动等待、平稳返回、二次下坠 |
| `coaster` | `coaster-route.js`、`coaster.js` | `coaster-track.js`、`coaster-car.js` | 越顶速度、穿桥净空、翻滚时镜头连续 |
| `pendulum` | `pendulum-motion.js` | `pendulum.js`、`pendulum-seats.js`、`pendulum-structure.js` | 平台避让、最高摆角、回站对齐 |
| `haunted` | `haunt-motion.js` | `haunt.js`、`haunt-traps.js` | 独立场景按需创建，减惊模式也须能走完 |
| `wheel` | `wheel.js` | `rides.js`、`wheel-cabin.js`、`wheel-lanterns.js` | 轮顶延时停留时天灯继续飞，恢复后准确回站 |

表内路径相对 `src/`。园区共用场景从 `park.js` 进入，反射和后处理见 `reflections.js` 与 `optics.js`。菜单改 `view.html`、`style.css`，Toy 安全区另看 `toy.css`。地图按 `park-map.js` 中的世界坐标投影，移动设施时同步检查锚点。

## 增加一项设施时

1. 参考 `PendulumMotion` 分开实现运动和绘制。覆盖 `menu`、`start()`、`step(dt)`、`finish`、多帧率和重玩。新增测试要加入 `package.json` 对应脚本。
2. 接入 `main.js` 中的 `rides`、`newRide`、`boot`、`draw`，检查菜单文案、控制、帮助、结算和本地记录。现有代码多处把未识别的设施当作跳楼机或大摆锤处理，单加一条名称不够。
3. 用同一个标识连接 `data-select`、`data-pin`、地图锚点和 Toy 分享路径。验证从链接直接进入、从地图切换、暂停返回以及下一趟不会残留上一趟的声音。
4. 同时覆盖实时和兼容音效，更新五项设施的固定测试列表，重建两个版本。宣传片是独立工程，改游戏无需导出视频。

## 最容易回归的地方

- **iPhone B 站 App 曾全程无声。** 单靠恢复 AudioContext 或设置音频会话没有解决。真机确认有效的是在用户手势中，先用同一原生 `<audio>` 独立播放 MP3，再启用 Web Audio 交互声。不要用 `createMediaElementSource()` 把 MP3 接回 Web Audio。尊重手动静音，不改宿主播放器音量。
- `audio.js` 和 `scenic-audio.js` 管实时混音，`toy-sound.js` 管试听、切换和恢复，`toy-media.js` 管预混音轨定位和停滞重试。修改行程时长、声效或阶段后，检查 `mediaPosition` 和 `scripts/render-toy-compat.mjs`，用 Chromium 和 FFmpeg 执行 `node scripts/render-toy-compat.mjs`，将 `src/sounds/toy-compat.mp3` 与同名 JSON 成对提交，再构建并测试 Toy。常规构建直接使用这两个文件。
- `src/toy.js` 按能力启用分享、转屏和关闭事件。横屏请求返回时仍要等容器状态确认。触屏模拟只能验证媒体时间和交互，最终外放、来电中断、刘海安全区仍需真机。
- 当前 Toy 已上线，更新沿用原 ID。构建与本地测试不会发布。不要把 `dist/`、视频、含视频的合并页、作者预览二维码、凭据或 `.check/` 加入 Git。
