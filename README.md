# OpenCode Desktop · 紫色 Gemini 哈基米（星穹织梦单图着色器动态背景）

为 OpenCode Desktop 2.2+ 定制的**安静短开场动画 + 实时 WebGL 单图着色器变形动图背景**视觉插件（说明：动态效果基于单张立绘加闭眼贴图的 WebGL 着色器局部变形实现，**不是** Cubism Live2D 模型），专注于 **✦ 星穹织梦** 风格：

- **原创五星立绘级构图**：暗黑星轨露肩高定礼服 + 紫格丝带金链星扣 + 编发双丸子头猫耳 + 红金异瞳，支持白天晴空与夜晚星空两套像素对齐立绘。
- **WebGL 单图着色器变形动效**：像素零偏移手绘闭眼无缝眨眼 & 单眼 Wink、红金异瞳眼神跟随鼠标、抬手与手指律动、**掌心实时 3D 旋转金紫星轨法阵 + 点击爆发冲击波**、猫耳独立轻抖、长发轻拂与光标星尘拖尾。
- **安静短开场动画（约 1.8 秒）**：纯底色上由一颗安静亮起的四角星引入，随后立绘轻柔淡入（1.03 → 1.0）并轻眨一下眼，左侧空白处以低对比小字显示分时段问候（早上好 / 中午好 / 下午好 / 晚上好）与日期，随后纯透明度淡出；系统开启“减少动态效果”时缩短为 1 秒纯淡入淡出。

## 浅色模式
- **星穹织梦**内置白天晴空版立绘与对应的白天闭眼贴图（与夜晚版像素对齐，共用同一套骨骼坐标），在 OpenCode 中切换明暗模式（监听根元素 `data-color-scheme`）时自动原地替换 WebGL 纹理，不重建上下文、不闪黑屏。
- 浅色模式下自动关闭夜空极光叠加，减少背景光斑与星尘数量并换为柔和淡金 / 淡紫配色，掌心法阵与冲击波改用略加深的金紫配色以保持在亮背景上清晰可见；`error` / `compacting` / `away` 等状态反应改为“降低饱和度 + 轻微变暗”，避免亮底发灰。
- 浏览器预览页和独立壁纸支持网址参数 `?scheme=light` / `?scheme=dark`，未指定时自动跟随系统 `prefers-color-scheme`；预览页顶部提供「明 / 暗」按钮直接对比。

## 状态反应
插件只监听当前路由到的 OpenCode 会话（纯本地状态读取，不调用任何模型，不联网），通过着色器参数、掌心法阵、粒子和头部附近的半透明磨砂小气泡做出第 1 层互动反馈：

- **idle（待机）**：维持常态，不说话。
- **thinking（思考）**：眼神看向右上方，眨眼放慢，掌心法阵慢转偏暗；气泡提示（如“嗯……我想想”）。
- **typing（输出文字）**：眼神看向对话区，法阵正常旋转并飘落轻柔星尘；不弹气泡，避免打扰阅读。
- **building（调用工具）**：抬手、法阵加速变亮；按工具类别提示（读文件“翻翻看～”、改文件“动笔了”、跑命令“跑一下命令”）。
- **notification（等待批准/表单）**：眼神看向输入框，耳朵连续抖动，法阵闪烁；气泡常驻“要你点一下批准哦”，直到处理完成。
- **compacting（压缩上下文）**：飘发放慢，画面略微变暗（浅色下降低饱和度加轻微变暗）；气泡提示“整理一下记忆……”。
- **happy（完成）**：会话从运行正常结束时触发一次 Wink + 冲击波，持续约 4 秒；气泡提示“搞定！”。
- **error（出错）**：画面短暂偏冷偏暗（浅色下降低饱和度加轻微变暗）、耳朵轻抖、收起法阵，持续约 4 秒；气泡提示“呜，出错了”。
- **subagent（子会话运行）**：掌心法阵外圈为每个运行中的子会话增加一颗绕行小星（最多 5 颗）；派出时气泡提示一次“派小助手去了”。
- **away（离开）**：窗口在前台且无会话运行满 5 分钟无键鼠操作时，眨眼很慢、眼神朝下、画面渐暗并飘出 “z” 粒子，键鼠一动即恢复；气泡提示“……zzz”。

气泡与无障碍规则：
- 优先级：`notification > error > compacting > building > typing > thinking > happy > subagent > away > idle`。
- 气泡坐标按角色头部锚点计算，并避让侧栏、输入框、对话正文与弹窗；默认 3 秒淡出（`notification` 常驻）。
- 限频：同一句台词 60 秒内不重复；除 `notification` / `happy` / `error` 外，任意两次气泡间隔至少 20 秒；语言跟随 OpenCode 界面语言（中/英）。
- 关闭动图背景（`/hajimi-bg`）时停止全部状态监听与气泡；系统开启“减少动态效果”时仅保留色调变化与气泡，停用抖耳、加速与粒子。

## 命令与斜杠命令
- `/hajimi-boot`：重播开场动画
- `/hajimi-wink`：触发 Wink + 掌心法阵爆发
- `/hajimi-bg`：开关动图背景
- `/hajimi-react`：开关状态反应（默认开）
- `/hajimi-talk`：开关气泡台词（默认开）
- `/hajimi-preview <状态名>`：开发预览，直接触发指定状态 5 秒（支持 `idle` / `thinking` / `typing` / `building` / `building:read` / `building:edit` / `building:exec` / `notification` / `compacting` / `happy` / `error` / `subagent` / `away` / `reset`）

## 文件位置
- 浏览器交互预览：[preview/index.html](./preview/index.html)（支持 `?scheme=light` / `?scheme=dark`、`?noboot=1`）
- `opencode-backdrop` 独立动态壁纸：[backdrop/gemini-hajimi-live-wallpaper.html](./backdrop/gemini-hajimi-live-wallpaper.html) 与 [backdrop/wallpapers/01-星穹织梦-Live2D.html](./backdrop/wallpapers/01-星穹织梦-Live2D.html)（支持 `?scheme=light` / `?scheme=dark`）
- OpenCode Desktop 二合一插件：[dist/gui-experimental.cjs](./dist/gui-experimental.cjs)

## 安装到 OpenCode Desktop
```sh
git clone https://github.com/harrythex42/opencode-gemini-hajimi.git
```

在 `~/.config/opencode/opencode.json`（或 `opencode.jsonc`）的 `plugins` 数组加入这个目录的绝对路径（`dist/` 已经构建好，不用再 build）：
```json
"/path/to/opencode-gemini-hajimi"
```
重启 OpenCode Desktop 生效。

## 快捷键
- `Alt + Shift + H`：重播开场动画
- `Alt + Shift + B`：开关动图背景
- `Alt + Shift + I`：切换背景强度（柔和 / 标准 / 炫酷）
- 点击画面触发单眼 Wink + 掌心星轨法阵爆发；开场动画播放时点击任意处或按 `Esc` / `Space` / `Enter` 跳过
