# 胆小鬼乐园 · 高空跳楼机

用支持 WebGL 2 的浏览器打开 [index.html](index.html)。游戏、3D 模型、乘客录音和合成音效都在这个文件里，只需发送这一个文件就能离线玩。首次操作后播放声音。

[拖动查看五组新旧画面](docs/compare.html) · [打开旧版](v2.html)

新版采用日落时分的海滨实景风格。海面映出桥、楼群和船只，座椅扶手随天气出现水珠。下坠时，钢轨和近处景物会随速度产生运动模糊。浏览器在持续低帧率时会降低 3D 画面分辨率，帧率稳定回升后逐级恢复，界面文字始终保持原始分辨率。

![海边乐园](docs/park.jpg)

## 第一次挑战

选择 30、60、100、300 或 600 米。初始选中 600 米，直接点击「开始挑战」即可体验完整流程。

| 高度 | 乘坐体验 |
| --- | --- |
| 30、60、100 米 | 到顶前倾，单次坠落、回弹、停靠。默认手动释放。 |
| 300、600 米 | 穿过云层后大角度前倾，首次制动后向上弹射再坠落。默认开启随机释放和高空风暴。 |

- **高空风暴**会随高度带来雨、远雷和短暂闪电，在主菜单可以单独关闭。帮助和暂停面板中的「减少镜头晃动和视角变化」会限制座椅前倾和镜头动态，关闭闪电、近处雨丝和运动模糊。
- **到顶随机释放**开启时，机器会在塔顶等待 3～8 秒后开始主坠落。高空档等待中包含一次短促的下滑和急停。到顶初期可切换为手动。关闭随机释放后，可在塔顶停留，选择手动坠落、随机坠落或平稳返回。
- **拖动画面或按方向键**环顾四周。向上滑动看脚下，按 **R** 回正，按 **空格** 开始或手动释放，按 **P** 暂停，按 **M** 切换声音。感到不适时请暂停或退出。
- 完成挑战后会显示高度和最高时速。最高纪录保存在当前浏览器本地。更换浏览器或移动文件可能会重置纪录。

![600 米塔顶](docs/ride.jpg)

目前可以乘坐跳楼机。摩天轮与过山车是动态景观。画面与声音模拟高空下坠，无法产生身体失重。

## 乘客录音

[试听 600 米双重坠落的 28 秒游戏混音](docs/ride-audio.mp3)。短促下滑、主坠落、回弹和二次坠落使用不同片段。转头时人声位置会变化，人声出现时风噪会略微减弱。每次乘坐的片段顺序与反应时间可能有所不同。

以下录音由作者以 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 发布。游戏截取其中的非语言反应，经过滤波、响度调整和淡入淡出处理，合为 `src/sounds/riders.mp3`。各片段在 `clips.json` 中按起点和时长定位，单位为秒。

- Rolly-SFX 的 [Boomerang Roller Coaster – Onride](https://freesound.org/people/Rolly-SFX/sounds/626763/) 用于近处的尖叫、欢呼和笑声。
- tec_studio 的 [SCB005_Rollercoaster](https://freesound.org/people/tec_studio/sounds/98181/) 用于园区远处的过山车。
- esperar 的 [surprise_gasps](https://freesound.org/people/esperar/sounds/171942/) 用于近处的吸气声。

## 修改与测试

在项目根目录执行以下命令重新构建。已生成的游戏无需安装开发工具。

```sh
npm ci
npm test
npm run build
```

- `src/main.js` 管理镜头、输入、界面、渲染和暂停。
- `src/motion.js` 计算座椅相对登车位置的高度、速度和前倾角。下坠采用 9.81 m/s² 的重力加速度，制动段与自由落体段的速度连续。600 米随机释放时，主坠落约 9.4 秒，峰值约 332 km/h。以上为游戏参数。
- `src/tower.js`、`src/rider.js` 与 `src/guests.js` 负责塔架、乘客与游客。`src/park.js` 和 `src/rides.js` 构建立体园区。
- `src/finishes.js` 和 `src/grounds.js` 生成座舱与园区的材质。`src/reflections.js` 使用镜像相机绘制倒影，`src/optics.js` 按画面深度和座舱速度计算运动模糊，并叠加接触阴影、光晕和调色。
- `src/city.js`、`src/bay.js` 和 `src/horizon.js` 绘制城市、地形、桥、海天与船舶。`src/air.js` 和 `src/weather.js` 控制云雾、降雨与光照。
- `src/audio.js` 通过 Web Audio 混合乘客实录与合成的环境声、雷声、机械声、风声和呼吸。
- `src/view.html` 和 `src/style.css` 定义图标、标题和游戏界面。`build.mjs` 将源码与 Three.js 打包到 `index.html`。

`npm test` 检查五档高度的 75 组运动轨迹及界面引用。本机安装 Playwright Chromium 后，运行 `npm run test:browser` 可测试离线成品，截图保存到 `.check/`。`npm run test:audio` 在离线音频上下文中检查乘客录音、立体声、音量峰值、暂停与静音。
