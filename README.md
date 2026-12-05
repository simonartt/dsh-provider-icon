# dsh-provider-icon

在 DeepSeek Harness Web GUI 的聊天窗口里，把**模型提供商的图标**画在模型名前面，并且可以逐个提供商自定义。

## 它做什么

- 位置：输入框右侧的模型按钮（`conversation.input.model.label` 插槽），以及它展开后的菜单
  （根菜单里的当前值行、每个模型选项行）。
- 每个提供商有三种模式，打开模型菜单底部的 **「提供商图标…」** 逐个设置，改动立即生效：

| 模式 | 行为 |
|---|---|
| 自动获取 | 提供商 id 归一化后查内置品牌域名表（`deepseek-account` → `deepseek.com`、`opencode-go` → `opencode.ai`…）；id 是域名就直接用；仍未知就猜 `<slug>.com`。拿到域名后依次试 `站点/favicon.ico` → `站点/apple-touch-icon.png` → `icon.horse` → DuckDuckGo → Google（单来源 10s 超时）。全部失败才退化成字母图标。也可以在这里手动指定自动获取用的域名。 |
| 字母图标 | 自己填字母（默认取提供商显示名首字母，所以 `macmini` → `M`）+ 选底色（10 个预设色、任意取色、或「自动配色」按 id 哈希）。文字颜色按底色亮度自动取黑/白。 |
| 上传图片 | 选择本地 PNG / SVG / JPEG / WebP（单个 ≤ 320 KB），或填一个图片 URL。图片加载失败会自动退回字母图标。 |

- 设置存在浏览器 localStorage，不上传到任何地方。
- favicon 结果同样缓存（命中 30 天，失败 1 小时后再试），同一提供商在三个渲染点共享一次加载。

## 设置面板

模型按钮 → 菜单底部 **「提供商图标…」** → 面板打开：

- 左列是所有提供商（见过的 + 从模型目录里自动拉到的，按使用时间排序），每项的图标就是**实际效果**
  （自动模式显示取到的真图标，字母/图片模式显示你设的那个），和模型按钮共用同一份加载状态。
- 右侧是选中提供商的设置：模式三选一、字母、色板、上传图片 / 图片地址、自动获取用的域名、预览。
- 底部「恢复默认」清掉该提供商的规则，「完成」关闭面板；列表底部还能手动添加一个还没见过的提供商 id。
- 改动**即时生效**：面板里的预览、模型按钮、菜单里的当前值、菜单里的每个模型选项四处同时变化。
- 文本输入（域名、图片地址）停顿 0.45 秒才落库，避免逐字符触发探测。

## 可调项（浏览器 localStorage）

```js
// 关掉“猜 <slug>.com”；调整来源顺序；调整单来源超时
localStorage['dsh-provider-icon:settings'] =
  '{"guess": false, "services": ["origin", "touch", "horse", "ddg", "google"], "timeoutMs": 10000}'

// 每个提供商的规则（面板就是写这里，手改同样生效）
localStorage['dsh-provider-icon:rules:v1'] = JSON.stringify({
  qoder:          { mode: 'letter', letter: 'M', color: '#7048e8', image: '', domain: '' },
  'opencode-go':  { mode: 'auto',   letter: '',  color: '',        image: '', domain: 'opencode.ai' },
  deepseek:       { mode: 'image',  letter: '',  color: '',        image: 'data:image/svg+xml;base64,…', domain: '' },
})
```

## 分发与上架

DSH 的「插件 → 添加插件」认这几种来源：**包名（可带版本）/ Git 地址 / 压缩包或 .tgz 直链 / 本地绝对路径**。
所以「别的电脑怎么装」有几条路，按网络条件挑一条：

### 0. Release 直链（网络连不上 github.com 的 git 时用这个）

```
https://github.com/simonartt/dsh-provider-icon/releases/download/v0.1.0/dsh-provider-icon-0.1.0.tgz
```

直链走的是下载域名，不走 `git ls-remote`，比 `github:` 方式稳。安装对话框里直接粘这个地址。

### 1. 直接给 tgz 或目录（最快，完全不依赖网络）

```powershell
cd I:\aiBIANC\DSH\seepseek-plus\dsh-provider-icon
pnpm pack --pack-destination ..\dist     # 产出 dist\dsh-provider-icon-0.1.0.tgz
```

对方电脑：插件页 →「添加插件」→ 填 tgz 的绝对路径（或整个包目录的绝对路径），安装并启用。
目录方式拷 `dsh-provider-icon` 整个文件夹即可，不要带 `node_modules`。

### 2. 发到 npm（推荐，之后按包名装、能升级）

```powershell
cd I:\aiBIANC\DSH\seepseek-plus\dsh-provider-icon
npm login --registry=https://registry.npmjs.org
npm publish --access public --registry=https://registry.npmjs.org
```

- 包名 `dsh-provider-icon` 在 npm 上目前没被占用（查过是 404）。
- 注意本机 pnpm 默认 registry 是 `registry.npmmirror.com`（只读镜像，不能发布），发布时必须显式指定官方 registry。
- 对方电脑：插件页 →「添加插件」→ 输入 `dsh-provider-icon`（或 `dsh-provider-icon@0.1.0`）。
- 升级：改 `version` → `npm publish`；对方插件页会出现更新（更新走 registry）。

### 3. 发到 GitHub（对方网络能连 github.com 时）

推到公开仓库后，对方「添加插件」输入 `github:simonartt/dsh-provider-icon`。
DSH 会先 `git ls-remote` 探测 —— 这台机器上到 github.com 的 git 通道会被 reset，
所以本机用不了这条路，改用上面的 Release 直链或本地 tgz。

### 4. 「上架」到插件市场（Discover）

DSH 没有公共商店：Discover 读的是**你自己配置的索引 URL**。要上架：

1. 先把插件发到 npm（或 git）；
2. 写一个 format 1 的索引 JSON（模板见 `seepseek-plus/dist/market-index.example.json`），托管在任意 https 地址（GitHub raw、gist、自己域名）；
3. 别人在 Discover / 设置里加上这个索引 URL，就能搜到、点装。

索引里每个版本写明 `source`（`{"type":"npm"}` 或带 commit 的 git）、`engines.dsh`、`publishTimestamp`；
`icon` 可用内联 `data:` URL（≤32 KB）或绝对 URL。

## 换电脑要重设什么

图标设置存在**浏览器 localStorage**（`dsh-provider-icon:rules:v1`），不随插件包走。
新机器上重开一次面板点几下即可，或者把旧机器这行复制过去：

```js
localStorage['dsh-provider-icon:rules:v1']  // 复制它的值到新机器
```

## 限制

- `/model` 命令弹窗的模型行由另一套渲染 API 提供，不受本插槽影响。
- 触发按钮在极窄布局下会切成「只用内置 Models 图标」，此时标签（含本图标与模型名）整体隐藏，
  这是宿主的自适应行为。
- 带 `model.badge` 的模型：本插件自行重绘徽标（触发器里在名称前、菜单里在名称后），
  样式为主题变量 + 兜底色，可能与宿主 Tag 的细节略有差异。
- 上传的图片以 data URL 存在 localStorage；浏览器配额满时面板会提示，换更小的图即可。
