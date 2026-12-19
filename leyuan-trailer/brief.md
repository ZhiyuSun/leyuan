# 胆小鬼乐园 · 飞机怎么在我脚下

B 站 Toy 的第一人称实机短片。开场用「飞机怎么在我脚下」引导观众往下看，金色的「脚下」对应客机掠过鞋尖的瞬间。结尾在摩天轮上问「再来一趟？」

## 成片

[B 站成片](https://www.bilibili.com/video/BV16bULzEEuY/) 已绑定游戏。横屏 1080p、30 帧、36 秒。五个项目依次出镜，千米客机开场，天灯收尾。配乐由脚本合成，保留游戏原声，无口播。仓库只保留制作工程和审片记录，视频及中间音轨在本地生成。

## 结构和参考

考虑过三种拍法。以园区地图串联五站能交代地点，但会多次打断第一视角。从温柔的摩天轮逐步升级到鬼屋能增加悬念，但最具辨识度的飞机会很晚才出现。最终从座椅前倾开始，沿着目光往下走，接连失重和倒挂，最后让同一片海平静下来。

画面借鉴前排随车摄影和海滨乐园观景台的实景取景方式。用护栏、红轨和走廊的消失点引导视线，以客机、桥梁、窗框和海鸥提供距离参照。借用游戏封面中的琥珀色双箭头和倾斜标题。无外部影片片段、游戏角色、旋律或图片。声音参考机械游乐设施的空间变化，气流从耳后逼近，经过桥梁时快速横移，入夜后留出安静的海面。

### 分镜与声音

| 时间（秒） | 视觉 | 声音 |
|---|---|---|
| 0–3.75 | 身体前倾，鞋尖出现，客机在 1.55 秒从脚下穿过 | 低处的引擎声由左到右，给开场留足空间 |
| 3.75–7.5 | 半途卡住，再从千米高空落回海湾 | 卡扣后短暂收声，4.5 秒释放，风声和乘客声一起上来 |
| 7.5–17 | 过山车第一排，104° 俯冲，贴海穿桥，翻滚后冲进水幕 | 链条间隙后恢复节拍，近距离轨道声、拍水声和尖叫 |
| 17–22 | 掠过站台，座椅旋转，摆臂到 170° 时倒看海湾 | 加速掠过声，最高点只留下风 |
| 22–28.5 | 旅馆长廊，机械手、蝙蝠、刺门，黑暗中的人影忽然逼近 | 取消连续鼓点，机关声进入前景，伸手的一瞬抽走气流 |
| 28.5–36 | 摩天轮外景接约 243 米高的座舱，天灯和海鸥掠过，片名落在画面下方 | 旋律舒展，玻璃风铃与合成弦乐轻轻收尾 |

剪辑使用 120 BPM 作为节奏网格。源时间和输出时间见 [timeline.js](timeline.js)。画面取自游戏 3D 引擎，隐藏界面、固定随机等待时间并对部分镜头变速。摩天轮外景采用专门设计的移动机位。正式游戏的速度、操作和随机等待保持原样。

### 画面与素材

- 主色是日落橙、风暴蓝、暖白与琥珀黄。项目字幕在左下角，保留正中央的轨道、客机和鬼屋机关。鬼屋改用宋体，片尾回到游戏封面字体。避免全屏闪白、重复黑场和用静态插画替代实机动作。
- 游戏模型、轨道、机关、灯光和音效来自本项目 [src](../src/)。音乐由 [mix.py](mix.py) 合成。游戏原声用 [foley.mjs](foley.mjs) 渲染。乘客声来自本游戏的 CC0 录音，原作者、链接和用途见 [录音说明](../README.md#乘客录音)。
- 字幕使用本机苹方、宋体与 Arial，未打包字体文件。不同平台的系统字体回退会影响字宽。成片已烧录字幕。

## 重建与修改

在项目根目录执行。先按 [开发交接](../AGENTS.md) 安装项目依赖和 Playwright Chromium。另需 FFmpeg、Python 3、NumPy、SciPy。完整导出需要外部 motion-showreel 工具，可通过 `SKILL` 指定位置。仅开发游戏或构建 Toy 无需该工具。

```sh
export SKILL="${SKILL:-$HOME/.codex/skills/motion-showreel}"
npm run build
node scripts/toy-covers.mjs
node leyuan-trailer/foley.mjs
python3 leyuan-trailer/mix.py
sh leyuan-trailer/build.sh --workers 3 --subframes 2 --shutter 0.38 --crf 15
sh leyuan-trailer/share.sh
node "$SKILL/scripts/render.mjs" leyuan-trailer --size 1920x1080 --poster 34.58 --out leyuan-trailer/out/poster.png
node scripts/preview-with-trailer.mjs
node scripts/test-preview.mjs --chrome
```

[prepare.mjs](prepare.mjs) 从游戏源码构建用于摄影的独立副本。它按原文片段替换游戏相机和时钟，重构 `src/main.js`、`src/air.js` 或 `src/reflections.js` 后用 `node leyuan-trailer/prepare.mjs` 检查替换点。[motion.js](motion.js) 决定字幕位置和出入场，[film.css](film.css) 管理字形、色彩和遮罩。改时间线后应重新生成声音。已有音频时，build.sh 复用 audio/final.wav，避免重采样。合并试玩页需要已构建的离线 index.html、横屏封面与轻量 MP4。

可用下列命令重新打开时间线，或只看鬼屋的 6.5 秒。工作区不含手工改过的会话音轨，本次 MP4 使用脚本构建的母带。

```sh
node "$SKILL/scripts/editor.mjs" leyuan-trailer --size 1920x1080 --fps 30
node "$SKILL/scripts/render.mjs" leyuan-trailer --start 22 --duration 6.5 --audio leyuan-trailer/audio/final.wav --out leyuan-trailer/qa/hotel.mp4 --size 1920x1080 --fps 30 --subframes 2 --shutter 0.38 --crf 15
```
