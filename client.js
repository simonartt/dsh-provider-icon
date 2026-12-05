/**
 * dsh-provider-icon — 在模型名前面显示「模型提供商」的图标，并且可以逐个提供商自定义。
 *
 * 三处渲染（`conversation.input.model.label` 插槽）：composer 模型按钮、根菜单当前值、菜单里的模型选项。
 *
 * 三种模式（按 provider id 分别设置）：
 *   auto   自动获取：归一化 id → 内置品牌域名表 → id 自带域名 → 猜 <slug>.com，
 *          再依次试 站点 favicon.ico → apple-touch-icon.png → icon.horse → DuckDuckGo → Google；
 *          全部失败才退化成字母图标。
 *   letter 字母图标：可自定义字母（默认取提供商显示名首字母）与底色。
 *   image  自定义图片：上传 PNG / SVG / JPEG / WebP，或填一个图片 URL。
 *
 * 入口：模型菜单底部的「提供商图标…」→ 从右侧面板选择提供商逐项设置，改动即时生效。
 * 数据存在浏览器 localStorage（`dsh-provider-icon:rules:v1`），不上传任何地方。
 */
window.__ModuleLoader__.load({
	id: 'dsh-provider-icon',
	factory(require) {
		const React = require('react')
		const h = React.createElement
		const { useEffect, useMemo, useReducer, useRef, useState } = React

		/* ------------------------------------------------------------------ 常量 */

		// 缓存键带版本号：来源列表或顺序一变就换版本，旧的 stage 下标不再误用。
		const CACHE_KEY = 'dsh-provider-icon:v2'
		const SETTINGS_KEY = 'dsh-provider-icon:settings'
		const RULES_KEY = 'dsh-provider-icon:rules:v1'
		const SEEN_KEY = 'dsh-provider-icon:seen:v1'
		const LEGACY_OVERRIDES_KEY = 'dsh-provider-icon:overrides'
		const TTL_HIT = 30 * 24 * 60 * 60 * 1000
		const TTL_MISS = 60 * 60 * 1000
		const MAX_UPLOAD_BYTES = 320 * 1024
		const MAX_SEEN = 40

		const NS = 'dsh-provider-icon'

		/** 背景色板：字母模式直接点选。 */
		const PRESET_COLORS = [
			'#12b886', '#2f6bff', '#7048e8', '#c2255c',
			'#e8590c', '#f08c00', '#0ca678', '#1098ad',
			'#495057', '#212529',
		]

		/** 已知提供商 → 官网域名（favicon 源）。键用归一化后的 id 拼写。 */
		const KNOWN_DOMAINS = {
			// DeepSeek（官方账户 / API Key 两个 provider id 都会归一化到这里）
			deepseek: 'deepseek.com',
			deepseekcoder: 'deepseek.com',
			// 国际一线
			openai: 'openai.com',
			chatgpt: 'openai.com',
			gpt: 'openai.com',
			azure: 'azure.microsoft.com',
			anthropic: 'anthropic.com',
			claude: 'anthropic.com',
			google: 'gemini.google.com',
			gemini: 'gemini.google.com',
			vertex: 'cloud.google.com',
			vertexai: 'cloud.google.com',
			deepmind: 'deepmind.google',
			xai: 'x.ai',
			grok: 'x.ai',
			meta: 'meta.com',
			llama: 'llama.com',
			mistral: 'mistral.ai',
			mixtral: 'mistral.ai',
			cohere: 'cohere.com',
			perplexity: 'perplexity.ai',
			together: 'together.ai',
			groq: 'groq.com',
			fireworks: 'fireworks.ai',
			cerebras: 'cerebras.ai',
			deepinfra: 'deepinfra.com',
			novita: 'novita.ai',
			sambanova: 'sambanova.ai',
			hyperbolic: 'hyperbolic.xyz',
			replicate: 'replicate.com',
			lambda: 'lambda.ai',
			nvidia: 'nvidia.com',
			huggingface: 'huggingface.co',
			openrouter: 'openrouter.ai',
			litellm: 'litellm.ai',
			portkey: 'portkey.ai',
			// 国内厂商
			moonshot: 'moonshot.cn',
			kimi: 'kimi.com',
			zhipu: 'zhipuai.cn',
			glm: 'zhipuai.cn',
			bigmodel: 'bigmodel.cn',
			chatglm: 'chatglm.cn',
			qwen: 'qwen.ai',
			dashscope: 'dashscope.aliyuncs.com',
			tongyi: 'tongyi.aliyun.com',
			alibaba: 'aliyun.com',
			aliyun: 'aliyun.com',
			baidu: 'cloud.baidu.com',
			ernie: 'ernie.baidu.com',
			wenxin: 'wenxin.baidu.com',
			bytedance: 'volcengine.com',
			doubao: 'volcengine.com',
			volcengine: 'volcengine.com',
			tencent: 'cloud.tencent.com',
			hunyuan: 'hunyuan.tencent.com',
			minimax: 'minimaxi.com',
			stepfun: 'stepfun.com',
			yi: '01.ai',
			baichuan: 'baichuan-ai.com',
			sensetime: 'sensetime.com',
			iflytek: 'xfyun.cn',
			spark: 'xfyun.cn',
			siliconflow: 'siliconflow.cn',
			modelscope: 'modelscope.cn',
			sensenova: 'sensenova.cn',
			// 本地 / 开源运行时
			ollama: 'ollama.com',
			lmstudio: 'lmstudio.ai',
			vllm: 'docs.vllm.ai',
			localai: 'localai.io',
			openwebui: 'openwebui.com',
			llamacpp: 'github.com',
			// 编码代理 / 网关
			qoder: 'qoder.com',
			opencode: 'opencode.ai',
			cursor: 'cursor.com',
			windsurf: 'windsurf.com',
			cline: 'cline.bot',
			aider: 'aider.chat',
			zed: 'zed.dev',
			continue: 'continue.dev',
			github: 'github.com',
			copilot: 'github.com',
			gitlab: 'gitlab.com',
			cloudflare: 'cloudflare.com',
			workers: 'cloudflare.com',
		}

		const DOMAIN_KEYS = Object.keys(KNOWN_DOMAINS).sort((a, b) => b.length - a.length)

		/**
		 * favicon 源。`origin` / `touch` 直接用该提供商自己的站点（最可靠、无第三方），
		 * 其余是公共 favicon 服务，只有站点自身取不到时才作为后备。
		 */
		const SERVICES = {
			origin: (domain) => 'https://' + domain + '/favicon.ico',
			touch: (domain) => 'https://' + domain + '/apple-touch-icon.png',
			horse: (domain) => 'https://icon.horse/icon/' + domain,
			ddg: (domain) => 'https://icons.duckduckgo.com/ip3/' + domain + '.ico',
			google: (domain) => 'https://www.google.com/s2/favicons?sz=64&domain=' + domain,
		}
		const DEFAULT_SERVICE_ORDER = ['origin', 'touch', 'horse', 'ddg', 'google']

		/** 提供商 id 里表示「连接方式」的后缀，图标和主品牌一致。 */
		const SUFFIX = /[-_.](account|api[-_]?key|apikey|key|api|oauth|login|browser|official|primary|route|proxy|endpoint|gateway)$/

		/* ------------------------------------------------------------------ 文案 */

		const zh = {
			'menu.entry': '提供商图标…',
			'title': '提供商图标',
			'subtitle': '按提供商选择：自动获取、字母图标，或自己上传图片。改动立即生效。',
			'empty': '还没有见过任何提供商。先切一次模型，或在下面手动添加 id。',
			'add.placeholder': '提供商 id，例如 qoder',
			'add.button': '添加',
			'mode.title': '图标来源',
			'mode.auto': '自动获取',
			'mode.letter': '字母图标',
			'mode.image': '上传图片',
			'letter.label': '字母',
			'letter.placeholder': '留空＝名称首字母',
			'color.label': '底色',
			'color.auto': '自动配色',
			'image.upload': '选择 PNG / SVG 文件',
			'image.orUrl': '或填写图片地址',
			'image.urlPlaceholder': 'https://… 或留空',
			'image.clear': '移除图片',
			'image.hint': '建议 128×128 以内，单个文件不超过 {size}。',
			'domain.label': '自动获取域名',
			'domain.placeholder': '例如 qoder.com',
			'reset': '恢复默认',
			'done': '完成',
			'preview': '预览',
			'status.saved': '已保存',
			'status.cleared': '已恢复默认',
			'status.tooBig': '文件太大（上限 {size}）',
			'status.badType': '不支持的文件类型',
			'status.readFailed': '读取文件失败',
			'status.storageFull': '浏览器存储已满，换个更小的图片',
			'status.added': '已添加提供商',
			'close': '关闭',
		}

		const en = {
			'menu.entry': 'Provider icons…',
			'title': 'Provider icons',
			'subtitle': 'Per provider: fetch automatically, use a letter tile, or upload your own image. Changes apply immediately.',
			'empty': 'No providers seen yet. Switch a model once, or add an id below.',
			'add.placeholder': 'Provider id, e.g. qoder',
			'add.button': 'Add',
			'mode.title': 'Icon source',
			'mode.auto': 'Automatic',
			'mode.letter': 'Letter tile',
			'mode.image': 'Uploaded image',
			'letter.label': 'Letter',
			'letter.placeholder': 'Empty = first letter of the name',
			'color.label': 'Background',
			'color.auto': 'Automatic color',
			'image.upload': 'Choose a PNG / SVG file',
			'image.orUrl': 'or paste an image URL',
			'image.urlPlaceholder': 'https://… or leave empty',
			'image.clear': 'Remove image',
			'image.hint': 'Up to {size} per file; 128×128 is plenty.',
			'domain.label': 'Domain for auto fetch',
			'domain.placeholder': 'e.g. qoder.com',
			'reset': 'Reset to default',
			'done': 'Done',
			'preview': 'Preview',
			'status.saved': 'Saved',
			'status.cleared': 'Reset to default',
			'status.tooBig': 'File too large (limit {size})',
			'status.badType': 'Unsupported file type',
			'status.readFailed': 'Could not read the file',
			'status.storageFull': 'Local storage is full — try a smaller image',
			'status.added': 'Provider added',
			'close': 'Close',
		}

		let translate = (key) => key
		function t(key, vars) {
			const text = translate(key)
			if (vars === undefined) return text
			return String(text).replace(/\{(\w+)\}/g, (match, name) => (vars[name] === undefined ? match : String(vars[name])))
		}

		/* ------------------------------------------------------------ 配置读取 */

		function readJson(key, fallback) {
			try {
				const raw = window.localStorage.getItem(key)
				if (raw === null || raw === '') return fallback
				const parsed = JSON.parse(raw)
				return parsed === null || typeof parsed !== 'object' ? fallback : parsed
			} catch {
				return fallback
			}
		}

		function writeJson(key, value) {
			try {
				window.localStorage.setItem(key, JSON.stringify(value))
				return true
			} catch {
				return false
			}
		}

		const SETTINGS = (() => {
			const raw = readJson(SETTINGS_KEY, {})
			const order = Array.isArray(raw.services)
				? raw.services.map((name) => String(name)).filter((name) => Object.prototype.hasOwnProperty.call(SERVICES, name))
				: []
			const timeout = Number(raw.timeoutMs)
			return {
				guess: raw.guess !== false,
				services: order.length > 0 ? order : DEFAULT_SERVICE_ORDER,
				timeoutMs: Number.isFinite(timeout) && timeout >= 1000 ? Math.min(timeout, 30000) : 10000,
			}
		})()

		/* ------------------------------------------------------ 提供商 → 图标来源 */

		/** 把 provider id 归一化：小写、去 @、去掉连接方式后缀。 */
		function normalizeId(value) {
			let text = String(value === null || value === undefined ? '' : value).trim().toLowerCase()
			if (text === '') return ''
			text = text.replace(/\s+/g, '-').replace(/^@/, '')
			let previous
			do {
				previous = text
				text = text.replace(SUFFIX, '')
			} while (text !== previous)
			return text
		}

		/** 归一化 id → 已知域名；找不到时退化为前缀匹配（如 opencode-go → opencode）。 */
		function lookupDomain(slug) {
			if (slug === '') return ''
			if (Object.prototype.hasOwnProperty.call(KNOWN_DOMAINS, slug)) return KNOWN_DOMAINS[slug]
			for (let index = 0; index < DOMAIN_KEYS.length; index += 1) {
				const key = DOMAIN_KEYS[index]
				if (slug.length > key.length && slug.startsWith(key) && /[-_.]/.test(slug.charAt(key.length))) {
					return KNOWN_DOMAINS[key]
				}
			}
			return ''
		}

		function domainSources(domain) {
			return SETTINGS.services.map((name) => SERVICES[name](domain))
		}

		/** 解析提供商当前该用哪个域名（规则里的 domain 优先）。 */
		function domainFor(provider, rule) {
			const providerId = String((provider && provider.id) || '')
			const providerName = String((provider && provider.name) || '')
			const slug = normalizeId(providerId) || normalizeId(providerName)
			if (rule && typeof rule.domain === 'string' && rule.domain.trim() !== '') {
				return { domain: rule.domain.trim(), key: 'domain:' + rule.domain.trim(), slug }
			}
			const known = lookupDomain(slug)
			if (known !== '') return { domain: known, key: 'domain:' + known, slug }
			if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(slug)) return { domain: slug, key: 'domain:' + slug, slug }
			if (SETTINGS.guess && /^[a-z0-9][a-z0-9-]*$/.test(slug)) {
				const guessed = slug + '.com'
				return { domain: guessed, key: 'domain:' + guessed, slug }
			}
			return { domain: '', key: 'none:' + (slug || providerId || 'unknown'), slug }
		}

		/* ------------------------------------------------------- 每个提供商的规则 */

		/** rules[providerId] = { mode: 'auto'|'letter'|'image', letter?, color?, image?, domain? } */
		const rules = (() => {
			const raw = readJson(RULES_KEY, {})
			const map = {}
			for (const key of Object.keys(raw)) {
				const value = raw[key]
				if (value === null || typeof value !== 'object') continue
				const mode = value.mode === 'letter' || value.mode === 'image' ? value.mode : 'auto'
				map[String(key).toLowerCase()] = {
					mode,
					letter: typeof value.letter === 'string' ? value.letter : '',
					color: typeof value.color === 'string' ? value.color : '',
					image: typeof value.image === 'string' ? value.image : '',
					domain: typeof value.domain === 'string' ? value.domain : '',
				}
			}
			// 一次性迁移：旧版只支持 overrides（域名或图片 URL）
			if (Object.keys(map).length === 0) {
				try {
					const legacy = window.localStorage.getItem(LEGACY_OVERRIDES_KEY)
					const parsed = legacy === null ? null : JSON.parse(legacy)
					if (parsed !== null && typeof parsed === 'object') {
						for (const key of Object.keys(parsed)) {
							const value = String(parsed[key] || '').trim()
							if (value === '') continue
							map[String(key).toLowerCase()] = /^(https?:\/\/|data:|blob:)/i.test(value)
								? { mode: 'image', letter: '', color: '', image: value, domain: '' }
								: { mode: 'auto', letter: '', color: '', image: '', domain: value }
						}
						writeJson(RULES_KEY, map)
					}
				} catch {
					/* 旧数据坏了就忽略 */
				}
			}
			return map
		})()

		const ruleListeners = new Set()

		function notifyRules() {
			for (const listener of Array.from(ruleListeners)) {
				try {
					listener()
				} catch {
					/* 已卸载 */
				}
			}
		}

		function saveRules() {
			const saved = writeJson(RULES_KEY, rules)
			notifyRules()
			return saved
		}

		/** 取某个提供商的规则（id 优先，其次归一化 id）。 */
		function ruleFor(provider) {
			const id = String((provider && provider.id) || '').toLowerCase()
			if (id !== '' && rules[id] !== undefined) return rules[id]
			const slug = normalizeId((provider && provider.id) || (provider && provider.name) || '')
			if (slug !== '' && rules[slug] !== undefined) return rules[slug]
			return null
		}

		function patchRule(providerId, patch) {
			const key = String(providerId || '').toLowerCase()
			if (key === '') return false
			const current = rules[key] === undefined
				? { mode: 'auto', letter: '', color: '', image: '', domain: '' }
				: rules[key]
			rules[key] = Object.assign({}, current, patch)
			return saveRules()
		}

		function clearRule(providerId) {
			const key = String(providerId || '').toLowerCase()
			if (key === '') return false
			delete rules[key]
			return saveRules()
		}

		/* ----------------------------------------------------- 见过的提供商列表 */

		/** seen = { [id]: { name, ts } } */
		const seen = (() => {
			const raw = readJson(SEEN_KEY, {})
			const map = {}
			for (const key of Object.keys(raw)) {
				const value = raw[key]
				if (value === null || typeof value !== 'object') continue
				map[key] = { name: String(value.name || key), ts: Number(value.ts) || 0 }
			}
			return map
		})()

		let seenTimer = 0
		function rememberProvider(provider) {
			const id = String((provider && provider.id) || '').trim()
			if (id === '') return
			const name = String((provider && provider.name) || id)
			const current = seen[id]
			if (current !== undefined && current.name === name && Date.now() - current.ts < 60 * 1000) return
			seen[id] = { name, ts: Date.now() }
			const entries = Object.entries(seen).sort((a, b) => b[1].ts - a[1].ts).slice(0, MAX_SEEN)
			for (const key of Object.keys(seen)) delete seen[key]
			for (const [key, value] of entries) seen[key] = value
			if (seenTimer !== 0) return
			seenTimer = setTimeout(() => {
				seenTimer = 0
				writeJson(SEEN_KEY, seen)
			}, 400)
		}

		function providerList() {
			return Object.entries(seen)
				.sort((a, b) => b[1].ts - a[1].ts)
				.map(([id, value]) => ({ id, name: value.name, rule: rules[id.toLowerCase()] || null }))
		}

		/**
		 * 面板里列出的提供商 = 见过的 + 当前模型目录里的全部提供商。
		 * `remote` 是可选的服务：取不到就只列见过的，不影响任何渲染。
		 */
		let remoteFacade = null

		function mergeCatalogProviders() {
			let catalog = null
			try {
				catalog = remoteFacade !== null && remoteFacade.session !== undefined && typeof remoteFacade.session.modelCatalog === 'function'
					? remoteFacade.session.modelCatalog()
					: null
			} catch {
				catalog = null
			}
			if (catalog === null) return
			Promise.resolve(catalog).then((response) => {
				if (response === null || response === undefined || response.ok !== true) return
				const value = response.value
				if (value === null || value === undefined || !Array.isArray(value.groups)) return
				let changed = false
				for (const group of value.groups) {
					const id = String((group && group.id) || '')
					if (id === '' || seen[id] !== undefined) continue
					seen[id] = { name: String((group && group.name) || id), ts: 0 }
					changed = true
				}
				if (!changed) return
				writeJson(SEEN_KEY, seen)
				notifyPanel()
			}).catch(() => {
				/* 目录拿不到就只看见过的 */
			})
		}

		/* ------------------------------------------------------------ 图标状态 */

		const stored = readJson(CACHE_KEY, {})
		let saveTimer = 0

		function writeCache(key, stage) {
			stored[key] = { s: stage >= 0 ? stage : -1, t: Date.now() }
			if (saveTimer !== 0) clearTimeout(saveTimer)
			saveTimer = setTimeout(() => {
				saveTimer = 0
				writeJson(CACHE_KEY, stored)
			}, 300)
		}

		/**
		 * 从缓存恢复：有成功记录时把它当作“已加载”，这样页面重载后图标立刻出现，
		 * 不会先空一下再补；真的失效了（onError）再往后换源。
		 */
		function restoredState(key, count) {
			const entry = stored[key]
			if (entry === undefined || entry === null || typeof entry.s !== 'number') return { stage: 0, loaded: false }
			const ttl = entry.s < 0 ? TTL_MISS : TTL_HIT
			if (Date.now() - Number(entry.t || 0) > ttl) return { stage: 0, loaded: false }
			if (entry.s < 0) return { stage: count, loaded: true }
			const stage = Math.min(entry.s, count)
			return { stage, loaded: stage < count }
		}

		/** targetKey → { stage, loaded, timer, subs }：同一提供商的多个渲染点共享一次加载。 */
		const nodes = new Map()

		function nodeOf(key, count) {
			let node = nodes.get(key)
			if (node !== undefined) return node
			const restored = restoredState(key, count)
			node = { stage: restored.stage, loaded: restored.loaded, timer: 0, subs: new Set() }
			nodes.set(key, node)
			return node
		}

		function notify(node) {
			for (const subscriber of Array.from(node.subs)) {
				try {
					subscriber()
				} catch {
					/* 某个渲染点已卸载 */
				}
			}
		}

		function clearProbe(node) {
			if (node.timer !== 0) {
				clearTimeout(node.timer)
				node.timer = 0
			}
		}

		function advance(node, key, count) {
			clearProbe(node)
			if (node.stage >= count) return
			node.stage += 1
			node.loaded = node.stage >= count
			writeCache(key, node.loaded ? -1 : node.stage)
			notify(node)
		}

		/** 当前来源在 timeoutMs 内既没加载也没报错时，换下一个来源。 */
		function armProbe(node, key, count) {
			if (node.loaded || node.stage >= count || node.timer !== 0) return
			node.timer = setTimeout(() => {
				node.timer = 0
				advance(node, key, count)
			}, SETTINGS.timeoutMs)
		}

		/* ------------------------------------------------------------ 绘制零件 */

		function firstLetter(text) {
			const characters = Array.from(String(text || '').trim())
			if (characters.length === 0) return '?'
			const first = characters[0]
			// 中文等非拉丁字符保留原样，拉丁字母转大写
			return /[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(first) ? first : first.toUpperCase()
		}

		function hashHue(text) {
			const source = String(text || '')
			let hash = 0
			for (let index = 0; index < source.length; index += 1) hash = (hash * 31 + source.charCodeAt(index)) % 360
			return hash
		}

		function autoColor(provider) {
			const label = String((provider && provider.id) || (provider && provider.name) || '?')
			return 'hsl(' + hashHue(label) + ' 62% 45%)'
		}

		/** #rgb / #rrggbb → 适合放在该底色上的文字色。 */
		function readableText(color) {
			const text = String(color || '').trim()
			const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text)
			if (match === null) return '#fff'
			let hex = match[1]
			if (hex.length === 3) hex = hex.split('').map((char) => char + char).join('')
			const r = parseInt(hex.slice(0, 2), 16)
			const g = parseInt(hex.slice(2, 4), 16)
			const b = parseInt(hex.slice(4, 6), 16)
			const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
			return luminance > 0.62 ? '#1d2129' : '#ffffff'
		}

		function resolveBadgeText(text) {
			if (text === null || text === undefined) return ''
			if (typeof text === 'string') return text
			const candidates = []
			try {
				candidates.push(String(document.documentElement.lang || '').toLowerCase())
			} catch {
				/* ignore */
			}
			try {
				candidates.push(String(window.navigator.language || '').toLowerCase())
			} catch {
				/* ignore */
			}
			for (const candidate of candidates) {
				if (candidate === '') continue
				const exact = text[candidate]
				if (typeof exact === 'string') return exact
				const primary = text[candidate.split('-')[0]]
				if (typeof primary === 'string') return primary
			}
			if (typeof text.en === 'string') return text.en
			for (const value of Object.values(text)) {
				if (typeof value === 'string') return value
			}
			return ''
		}

		/** 字母方块：size 像素见方，可用规则覆盖字母与底色。 */
		function letterTile(provider, size, rule) {
			const fallbackLabel = String((provider && provider.name) || (provider && provider.id) || '?')
			const custom = rule && typeof rule.letter === 'string' ? Array.from(rule.letter.trim()).slice(0, 2).join('') : ''
			const glyph = custom !== '' ? custom : firstLetter(fallbackLabel)
			const background = rule && rule.color ? rule.color : autoColor(provider)
			const color = rule && rule.color ? readableText(rule.color) : '#ffffff'
			return h(
				'span',
				{
					className: 'dshpi-letter',
					'aria-hidden': true,
					style: {
						width: size + 'px',
						height: size + 'px',
						fontSize: Math.max(8, Math.round(size * (glyph.length > 1 ? 0.5 : 0.64))) + 'px',
						background,
						color,
					},
				},
				glyph,
			)
		}

		/* ------------------------------------------------------------ 自动获取图标 */

		function AutoIcon(props) {
			const provider = props.provider
			const size = props.size
			const target = useMemo(() => {
				const resolved = domainFor(provider, props.rule)
				return {
					key: props.rule && props.rule.domain ? 'domain:' + props.rule.domain.trim() : resolved.key,
					sources: resolved.domain === '' ? [] : domainSources(resolved.domain),
				}
			}, [provider.id, provider.name, props.rule])

			const count = target.sources.length
			const node = nodeOf(target.key, count)
			const [, bump] = useReducer((value) => value + 1, 0)

			useEffect(() => {
				const notifyView = () => bump()
				node.subs.add(notifyView)
				armProbe(node, target.key, count)
				return () => {
					node.subs.delete(notifyView)
					if (node.subs.size === 0) {
						clearProbe(node)
						nodes.delete(target.key)
					}
				}
			}, [node, target.key, count])

			// 只有在「所有来源都试过、确实拿不到」时才用字母图标；
			// 加载过程中不画占位字母，避免先闪一个错误的字母再换成真 logo。
			if (node.stage >= count) return letterTile(provider, size, null)

			return h('img', {
				className: 'dshpi-img',
				src: target.sources[node.stage],
				alt: '',
				draggable: false,
				width: size,
				height: size,
				'data-ready': node.loaded ? '1' : '0',
				style: { width: size + 'px', height: size + 'px' },
				onLoad: () => {
					clearProbe(node)
					if (node.loaded) return
					node.loaded = true
					writeCache(target.key, node.stage)
					bump()
				},
				onError: () => {
					advance(node, target.key, count)
				},
			})
		}

		/** 自定义图片：加载失败就退回字母图标（不会无限重试）。 */
		function ImageIcon(props) {
			const [failed, setFailed] = useState(false)
			const size = props.size
			if (failed) return letterTile(props.provider, size, props.rule)
			return h('img', {
				className: 'dshpi-img',
				src: props.src,
				alt: '',
				draggable: false,
				width: size,
				height: size,
				'data-ready': '1',
				style: { width: size + 'px', height: size + 'px' },
				onError: () => setFailed(true),
			})
		}

		/* ------------------------------------------------------------ 模型标签 */

		/** 插槽组件：只画「图标 + 名称」，点击/焦点/键盘完全交还给模型选择器。 */
		function ProviderMark(props) {
			const provider = props.provider || { id: '', name: '' }
			const model = props.model || { id: '', name: '' }
			const placement = props.placement === 'trigger' || props.placement === 'menu' || props.placement === 'option'
				? props.placement
				: 'trigger'
			const size = placement === 'trigger' ? 15 : 14

			const [, bumpRules] = useReducer((value) => value + 1, 0)
			useEffect(() => {
				const listener = () => bumpRules()
				ruleListeners.add(listener)
				return () => {
					ruleListeners.delete(listener)
				}
			}, [])

			useEffect(() => {
				rememberProvider(provider)
			}, [provider.id, provider.name])

			const rule = ruleFor(provider)

			let icon
			if (rule !== null && rule.mode === 'letter') {
				icon = letterTile(provider, size, rule)
			} else if (rule !== null && rule.mode === 'image' && rule.image !== '') {
				icon = h(ImageIcon, { key: 'image:' + rule.image, provider, rule, size, src: rule.image })
			} else {
				icon = h(AutoIcon, { key: 'auto:' + provider.id, provider, rule, size })
			}

			const badge = model.badge === undefined || model.badge === null ? null : model.badge
			const badgeText = badge === null ? '' : resolveBadgeText(badge.text)
			const badgeNode = badge === null || badgeText === ''
				? null
				: h('span', { className: 'dshpi-badge dshpi-badge-' + String(badge.tone || 'neutral') }, badgeText)
			const name = String(model.name === undefined ? '' : model.name)

			// 与宿主默认渲染一致：触发器里徽标在名称前，菜单/选项里在名称后。
			return h(
				'span',
				{ className: 'dshpi', 'data-dsh-pi': '', 'data-placement': placement },
				h(
					'span',
					{ className: 'dshpi-tile', title: String(provider.name || provider.id || '') },
					icon,
				),
				placement === 'trigger' ? badgeNode : null,
				h('span', { className: 'dshpi-name' }, name),
				placement === 'trigger' ? null : badgeNode,
			)
		}

		/* ------------------------------------------------------------ 设置面板状态 */

		const panel = { open: false, selected: '' }
		const panelListeners = new Set()

		function notifyPanel() {
			for (const listener of Array.from(panelListeners)) {
				try {
					listener()
				} catch {
					/* 已卸载 */
				}
			}
		}

		function openPanel(providerId) {
			panel.open = true
			const list = providerList()
			panel.selected = providerId || (list[0] === undefined ? '' : list[0].id)
			notifyPanel()
			mergeCatalogProviders()
		}

		function closePanel() {
			panel.open = false
			notifyPanel()
		}

		function selectProvider(id) {
			panel.selected = id
			notifyPanel()
		}

		/* ------------------------------------------------------------ 菜单入口 */

		function OptionsEntry() {
			return h(
				'button',
				{
					type: 'button',
					className: 'dshpi-entry',
					onClick: (event) => {
						event.preventDefault()
						event.stopPropagation()
						openPanel(panel.selected)
					},
				},
				h(
					'svg',
					{ className: 'dshpi-entry-icon', width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': true },
					h('rect', { x: 1.5, y: 2.5, width: 9, height: 9, rx: 2.6, fill: 'currentColor', opacity: 0.85 }),
					h('circle', { cx: 6, cy: 6, r: 1.6, fill: 'var(--dsw-alias-bg-layer-1, #fff)' }),
					h('path', { d: 'M12.4 7.2h2.1M12.4 10h2.1M12.4 12.8h1.3', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', opacity: 0.6 }),
				),
				h('span', { className: 'dshpi-entry-label' }, t('menu.entry')),
			)
		}

		/* ------------------------------------------------------------ 设置面板 */

		function ModeButton(props) {
			return h(
				'button',
				{
					type: 'button',
					className: 'dshpi-mode' + (props.active ? ' is-active' : ''),
					onClick: props.onClick,
				},
				props.children,
			)
		}

		function ProviderIconSettings() {
			const [, force] = useReducer((value) => value + 1, 0)
			const [status, setStatus] = useState('')
			const fileRef = useRef(null)
			const textTimer = useRef(0)
			const [draftLetter, setDraftLetter] = useState('')
			const [draftDomain, setDraftDomain] = useState('')
			const [draftUrl, setDraftUrl] = useState('')
			const [addDraft, setAddDraft] = useState('')

			useEffect(() => {
				const listener = () => force()
				panelListeners.add(listener)
				return () => {
					panelListeners.delete(listener)
				}
			}, [])

			// 规则一变（点色块、切模式、上传图片）就要立刻重画面板自身的预览，
			// 否则只能等关掉面板再打开才看到新颜色。
			useEffect(() => {
				const listener = () => force()
				ruleListeners.add(listener)
				return () => {
					ruleListeners.delete(listener)
				}
			}, [])

			useEffect(() => {
				if (!panel.open) return undefined
				const onKeyDown = (event) => {
					if (event.key === 'Escape') {
						event.stopPropagation()
						closePanel()
					}
				}
				document.addEventListener('keydown', onKeyDown, true)
				return () => document.removeEventListener('keydown', onKeyDown, true)
			}, [panel.open])

			const selectedId = panel.selected
			const selectedRule = selectedId === '' ? null : rules[selectedId.toLowerCase()] || null
			const selectedName = seen[selectedId] === undefined ? selectedId : seen[selectedId].name

			// 切换提供商时重置草稿输入
			useEffect(() => {
				setDraftLetter(selectedRule === null ? '' : selectedRule.letter)
				setDraftDomain(selectedRule === null ? '' : selectedRule.domain)
				setDraftUrl(selectedRule !== null && /^(https?:\/\/|data:)/i.test(selectedRule.image) ? selectedRule.image : '')
				setStatus('')
			}, [selectedId])

			if (!panel.open) return null

			const list = providerList()
			const mode = selectedRule === null ? 'auto' : selectedRule.mode
			const previewProvider = { id: selectedId, name: selectedName }
			const previewRule = {
				mode: 'letter',
				letter: draftLetter,
				color: selectedRule === null ? '' : selectedRule.color,
				image: '',
				domain: '',
			}

			const saveStatus = (ok) => {
				setStatus(ok ? t('status.saved') : t('status.storageFull'))
				force()
			}

			/** 文本输入逐字符写库会反复触发探测，停顿一下再落库。 */
			const saveLater = (patch) => {
				if (textTimer.current !== 0) clearTimeout(textTimer.current)
				textTimer.current = setTimeout(() => {
					textTimer.current = 0
					saveStatus(patchRule(selectedId, patch))
				}, 450)
			}

			const onPickFile = () => {
				if (fileRef.current !== null) fileRef.current.click()
			}

			const onFileChange = (event) => {
				const file = event.target.files !== null && event.target.files.length > 0 ? event.target.files[0] : null
				event.target.value = ''
				if (file === null) return
				if (!/^image\/(svg\+xml|png|jpeg|webp)$/i.test(file.type)) {
					setStatus(t('status.badType'))
					return
				}
				if (file.size > MAX_UPLOAD_BYTES) {
					setStatus(t('status.tooBig', { size: Math.round(MAX_UPLOAD_BYTES / 1024) + ' KB' }))
					return
				}
				const reader = new FileReader()
				reader.onload = () => {
					const dataUrl = typeof reader.result === 'string' ? reader.result : ''
					if (dataUrl === '') {
						setStatus(t('status.readFailed'))
						return
					}
					saveStatus(patchRule(selectedId, { mode: 'image', image: dataUrl }))
				}
				reader.onerror = () => setStatus(t('status.readFailed'))
				reader.readAsDataURL(file)
			}

			const row = (label, control) => h(
				'div',
				{ className: 'dshpi-row' },
				h('div', { className: 'dshpi-row-label' }, label),
				h('div', { className: 'dshpi-row-control' }, control),
			)

			return h(
				'div',
				{
					className: 'dshpi-modal',
					role: 'presentation',
					onMouseDown: (event) => {
						if (event.target === event.currentTarget) closePanel()
					},
				},
				h(
					'div',
					{ className: 'dshpi-card', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('title') },
					h(
						'div',
						{ className: 'dshpi-head' },
						h(
							'div',
							null,
							h('div', { className: 'dshpi-title' }, t('title')),
							h('div', { className: 'dshpi-subtitle' }, t('subtitle')),
						),
						h(
							'button',
							{ type: 'button', className: 'dshpi-close', onClick: closePanel, title: t('close'), 'aria-label': t('close') },
							'✕',
						),
					),
					h(
						'div',
						{ className: 'dshpi-body' },
						// 左：提供商列表
						h(
							'div',
							{ className: 'dshpi-list' },
							list.length === 0
								? h('div', { className: 'dshpi-list-empty' }, t('empty'))
								: list.map((item) => {
									const itemRule = item.rule
									const active = item.id === selectedId
									const itemProvider = { id: item.id, name: item.name }
									let mark
									if (itemRule !== null && itemRule.mode === 'letter') {
										mark = letterTile(itemProvider, 22, itemRule)
									} else if (itemRule !== null && itemRule.mode === 'image' && itemRule.image !== '') {
										mark = h('img', {
											className: 'dshpi-list-img',
											src: itemRule.image,
											alt: '',
											width: 22,
											height: 22,
										})
									} else {
										// 自动模式也画真图标：列表与模型按钮共用同一份加载状态。
										mark = h(AutoIcon, { key: 'list-auto:' + item.id, provider: itemProvider, rule: itemRule, size: 22 })
									}
									return h(
										'button',
										{
											type: 'button',
											key: item.id,
											className: 'dshpi-list-item' + (active ? ' is-active' : ''),
											onClick: () => selectProvider(item.id),
										},
										h('span', { className: 'dshpi-tile-22', 'aria-hidden': true }, mark),
										h(
											'span',
											{ className: 'dshpi-list-text' },
											h(
												'span',
												{ className: 'dshpi-list-line' },
												h('span', { className: 'dshpi-list-name' }, item.name),
												h(
													'span',
													{ className: 'dshpi-tag' },
													itemRule === null || itemRule.mode === 'auto'
														? t('mode.auto')
														: itemRule.mode === 'letter' ? t('mode.letter') : t('mode.image'),
												),
											),
											h('span', { className: 'dshpi-list-id' }, item.id),
										),
									)
								}),
							h(
								'div',
								{ className: 'dshpi-add' },
								h('input', {
									className: 'dshpi-input',
									value: addDraft,
									placeholder: t('add.placeholder'),
									onChange: (event) => setAddDraft(event.target.value),
									onKeyDown: (event) => {
										if (event.key !== 'Enter') return
										const value = addDraft.trim()
										if (value === '') return
										rememberProvider({ id: value, name: value })
										selectProvider(value)
										setAddDraft('')
										setStatus(t('status.added'))
									},
								}),
								h(
									'button',
									{
										type: 'button',
										className: 'dshpi-btn',
										onClick: () => {
											const value = addDraft.trim()
											if (value === '') return
											rememberProvider({ id: value, name: value })
											selectProvider(value)
											setAddDraft('')
											setStatus(t('status.added'))
										},
									},
									t('add.button'),
								),
							),
						),
						// 右：当前提供商的设置
						h(
							'div',
							{ className: 'dshpi-edit' },
							selectedId === ''
								? h('div', { className: 'dshpi-list-empty' }, t('empty'))
								: h(
									'div',
									{ className: 'dshpi-edit-inner' },
									h(
										'div',
										{ className: 'dshpi-preview-row' },
										h('span', { className: 'dshpi-preview-tile' }, h(
											'span',
											{ className: 'dshpi-tile-22', 'aria-hidden': true },
											mode === 'image' && selectedRule !== null && selectedRule.image !== ''
												? h('img', { className: 'dshpi-list-img', src: selectedRule.image, alt: '', width: 28, height: 28 })
												: mode === 'letter'
													? letterTile(previewProvider, 28, previewRule)
													: h(AutoIcon, { key: 'preview-auto:' + selectedId, provider: previewProvider, rule: selectedRule, size: 28 }),
										)),
										h(
											'span',
											{ className: 'dshpi-preview-text' },
											h('span', { className: 'dshpi-list-name' }, selectedName),
											h('span', { className: 'dshpi-list-id' }, selectedId),
										),
									),
									row(
										t('mode.title'),
										h(
											'div',
											{ className: 'dshpi-modes' },
											h(ModeButton, {
												active: mode === 'auto',
												onClick: () => saveStatus(patchRule(selectedId, { mode: 'auto' })),
											}, t('mode.auto')),
											h(ModeButton, {
												active: mode === 'letter',
												onClick: () => saveStatus(patchRule(selectedId, { mode: 'letter' })),
											}, t('mode.letter')),
											h(ModeButton, {
												active: mode === 'image',
												onClick: () => saveStatus(patchRule(selectedId, { mode: 'image' })),
											}, t('mode.image')),
										),
									),
									mode === 'letter'
										? h(
											'div',
											null,
											row(
												t('letter.label'),
												h('input', {
													className: 'dshpi-input',
													value: draftLetter,
													maxLength: 2,
													placeholder: t('letter.placeholder'),
													onChange: (event) => {
														setDraftLetter(event.target.value)
														saveStatus(patchRule(selectedId, { letter: event.target.value }))
													},
												}),
											),
											row(
												t('color.label'),
												h(
													'div',
													{ className: 'dshpi-colors' },
													PRESET_COLORS.map((color) => h('button', {
														type: 'button',
														key: color,
														className: 'dshpi-swatch' + (selectedRule !== null && selectedRule.color === color ? ' is-active' : ''),
														style: { background: color },
														title: color,
														onClick: () => saveStatus(patchRule(selectedId, { color })),
													})),
													h('input', {
														type: 'color',
														className: 'dshpi-color-input',
														value: selectedRule !== null && /^#[0-9a-f]{6}$/i.test(selectedRule.color) ? selectedRule.color : '#12b886',
														onChange: (event) => saveStatus(patchRule(selectedId, { color: event.target.value })),
													}),
													h(
														'button',
														{
															type: 'button',
															className: 'dshpi-btn dshpi-btn-ghost',
															onClick: () => saveStatus(patchRule(selectedId, { color: '' })),
														},
														t('color.auto'),
													),
												),
											),
										)
										: null,
									mode === 'image'
										? h(
											'div',
											null,
											row(
												t('mode.image'),
												h(
													'div',
													{ className: 'dshpi-image-actions' },
													h('input', {
														ref: fileRef,
														type: 'file',
														accept: 'image/svg+xml,image/png,image/jpeg,image/webp,.svg,.png,.jpg,.jpeg,.webp',
														style: { display: 'none' },
														onChange: onFileChange,
													}),
													h('button', { type: 'button', className: 'dshpi-btn', onClick: onPickFile }, t('image.upload')),
													selectedRule !== null && selectedRule.image !== ''
														? h(
															'button',
															{
																type: 'button',
																className: 'dshpi-btn dshpi-btn-ghost',
																onClick: () => saveStatus(patchRule(selectedId, { image: '' })),
															},
															t('image.clear'),
														)
														: null,
												),
											),
											row(
												t('image.orUrl'),
												h('input', {
													className: 'dshpi-input',
													value: draftUrl,
													placeholder: t('image.urlPlaceholder'),
													onChange: (event) => {
														setDraftUrl(event.target.value)
														const value = event.target.value.trim()
														if (/^(https?:\/\/|data:)/i.test(value)) saveLater({ image: value })
													},
												}),
											),
											h('div', { className: 'dshpi-hint' }, t('image.hint', { size: Math.round(MAX_UPLOAD_BYTES / 1024) + ' KB' })),
										)
										: null,
									mode === 'auto'
										? row(
											t('domain.label'),
											h('input', {
												className: 'dshpi-input',
												value: draftDomain,
												placeholder: t('domain.placeholder'),
												onChange: (event) => {
													setDraftDomain(event.target.value)
													saveLater({ domain: event.target.value.trim() })
												},
											}),
										)
										: null,
									h(
										'div',
										{ className: 'dshpi-foot' },
										h('span', { className: 'dshpi-status' }, status),
										h(
											'div',
											{ className: 'dshpi-foot-actions' },
											h(
												'button',
												{
													type: 'button',
													className: 'dshpi-btn dshpi-btn-ghost',
													onClick: () => {
														clearRule(selectedId)
														setDraftLetter('')
														setDraftDomain('')
														setDraftUrl('')
														setStatus(t('status.cleared'))
													},
												},
												t('reset'),
											),
											h('button', { type: 'button', className: 'dshpi-btn dshpi-btn-primary', onClick: closePanel }, t('done')),
										),
									),
								),
						),
					),
				),
			)
		}

		/* --------------------------------------------------------------- 样式 */

		const CSS = [
			/* ---------- 模型名前面的图标 ---------- */
			'.dshpi { display: inline-flex; align-items: center; gap: 5px; max-width: 100%; min-width: 0; vertical-align: middle; }',
			'.dshpi-tile { display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; border-radius: 3.5px; overflow: hidden; position: relative; }',
			'.dshpi-img { display: block; object-fit: contain; border-radius: 3px; }',
			'.dshpi-img[data-ready="0"] { position: absolute; inset: 0; opacity: 0; pointer-events: none; }',
			'.dshpi-letter { display: inline-flex; align-items: center; justify-content: center; border-radius: 3.5px; font-weight: 600; line-height: 1; letter-spacing: 0; text-transform: none; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.14); }',
			'.dshpi-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }',
			'.dshpi-badge { flex: 0 0 auto; padding: 0 4px; border-radius: 3px; font-size: 10px; line-height: 14px; font-weight: 500; white-space: nowrap; }',
			'.dshpi-badge-neutral { background: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.16)); color: var(--dsw-alias-label-secondary, inherit); }',
			'.dshpi-badge-info { background: var(--dsw-alias-state-business-bg, rgba(64, 128, 255, 0.16)); color: var(--dsw-alias-state-business-primary, #2f6bff); }',
			'.dshpi-badge-success { background: var(--dsw-alias-state-success-bg, rgba(48, 164, 108, 0.16)); color: var(--dsw-alias-state-success-primary, #1f9d5f); }',
			'.dshpi-badge-warning { background: var(--dsw-alias-state-warning-bg, rgba(224, 152, 30, 0.18)); color: var(--dsw-alias-state-warning-primary, #b37400); }',

			/* ---------- 菜单入口 ---------- */
			'.dshpi-entry { display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 10px; border: none; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-primary, #1d2129); font-size: 13px; line-height: 18px; font-weight: 400; text-align: left; cursor: pointer; }',
			'@media (hover: hover) { .dshpi-entry:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.12)); } }',
			'.dshpi-entry-icon { flex: 0 0 auto; color: var(--dsw-alias-label-secondary, #61666d); }',
			'.dshpi-entry-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',

			/* ---------- 设置面板 ---------- */
			'.dshpi-modal { position: fixed; inset: 0; z-index: 99999; display: flex; align-items: center; justify-content: center; padding: 24px; background: rgba(16, 19, 26, 0.34); }',
			'.dshpi-card { display: flex; flex-direction: column; width: min(760px, calc(100vw - 48px)); max-height: min(620px, calc(100vh - 64px)); border-radius: 14px; overflow: hidden; background: var(--dsw-alias-bg-layer-1, #ffffff); color: var(--dsw-alias-label-primary, #1d2129); box-shadow: 0 20px 56px rgba(0, 0, 0, 0.26); font-size: 13px; line-height: 1.5; }',
			'.dshpi-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 16px 18px 12px; border-bottom: 1px solid var(--dsw-alias-line-1, rgba(127, 127, 127, 0.16)); }',
			'.dshpi-title { font-size: 15px; font-weight: 600; }',
			'.dshpi-subtitle { margin-top: 4px; font-size: 12px; color: var(--dsw-alias-label-caption, #8f959e); }',
			'.dshpi-close { flex: 0 0 auto; width: 26px; height: 26px; border: none; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-secondary, #61666d); font-size: 13px; cursor: pointer; }',
			'@media (hover: hover) { .dshpi-close:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.12)); } }',
			'.dshpi-body { display: flex; min-height: 0; flex: 1; }',
			'.dshpi-list { display: flex; flex-direction: column; gap: 2px; width: 240px; flex: 0 0 auto; padding: 10px; overflow-y: auto; border-right: 1px solid var(--dsw-alias-line-1, rgba(127, 127, 127, 0.16)); }',
			'.dshpi-list-empty { padding: 12px 8px; font-size: 12px; color: var(--dsw-alias-label-caption, #8f959e); }',
			'.dshpi-list-item { display: flex; align-items: center; gap: 9px; width: 100%; padding: 6px 8px; border: none; border-radius: 7px; background: transparent; color: inherit; text-align: left; cursor: pointer; }',
			'.dshpi-tile-22 { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; flex: 0 0 auto; border-radius: 5px; background: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.12)); overflow: hidden; }',
			'.dshpi-preview-tile .dshpi-tile-22 { width: 28px; height: 28px; border-radius: 6px; }',
			'@media (hover: hover) { .dshpi-list-item:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.12)); } }',
			'.dshpi-list-item.is-active { background: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.14)); }',
			'.dshpi-list-text { display: flex; flex-direction: column; min-width: 0; }',
			'.dshpi-list-line { display: flex; align-items: center; gap: 6px; min-width: 0; }',
			'.dshpi-tag { flex: 0 0 auto; padding: 0 5px; border-radius: 4px; background: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.14)); color: var(--dsw-alias-label-caption, #8f959e); font-size: 10px; line-height: 15px; }',
			'.dshpi-list-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }',
			'.dshpi-list-id { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; color: var(--dsw-alias-label-caption, #8f959e); }',
			'.dshpi-list-img { border-radius: 5px; object-fit: contain; }',
			'.dshpi-add { display: flex; gap: 6px; margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--dsw-alias-line-1, rgba(127, 127, 127, 0.16)); }',
			'.dshpi-edit { flex: 1; min-width: 0; overflow-y: auto; padding: 14px 18px 16px; }',
			'.dshpi-edit-inner { display: flex; flex-direction: column; gap: 12px; }',
			'.dshpi-preview-row { display: flex; align-items: center; gap: 10px; }',
			'.dshpi-preview-tile { display: inline-flex; align-items: center; justify-content: center; }',
			'.dshpi-preview-text { display: flex; flex-direction: column; min-width: 0; }',
			'.dshpi-row { display: flex; align-items: flex-start; gap: 12px; }',
			'.dshpi-row-label { flex: 0 0 104px; padding-top: 5px; font-size: 12px; color: var(--dsw-alias-label-secondary, #61666d); }',
			'.dshpi-row-control { flex: 1; min-width: 0; }',
			'.dshpi-modes { display: inline-flex; gap: 4px; padding: 3px; border-radius: 8px; background: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.12)); }',
			'.dshpi-mode { padding: 4px 10px; border: none; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-secondary, #61666d); font-size: 12px; cursor: pointer; }',
			'.dshpi-mode.is-active { background: var(--dsw-alias-bg-layer-1, #fff); color: var(--dsw-alias-label-primary, #1d2129); box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12); }',
			'.dshpi-input { width: 100%; box-sizing: border-box; padding: 5px 8px; border: 1px solid var(--dsw-alias-line-1, rgba(127, 127, 127, 0.28)); border-radius: 7px; background: var(--dsw-alias-bg-layer-1, #fff); color: inherit; font-size: 13px; line-height: 18px; outline: none; }',
			'.dshpi-input:focus { border-color: var(--dsw-alias-state-business-primary, #2f6bff); }',
			'.dshpi-colors { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }',
			'.dshpi-swatch { width: 20px; height: 20px; padding: 0; border: 2px solid transparent; border-radius: 5px; cursor: pointer; }',
			'.dshpi-swatch.is-active { border-color: var(--dsw-alias-label-primary, #1d2129); }',
			'.dshpi-color-input { width: 28px; height: 24px; padding: 0; border: 1px solid var(--dsw-alias-line-1, rgba(127, 127, 127, 0.28)); border-radius: 6px; background: transparent; cursor: pointer; }',
			'.dshpi-image-actions { display: flex; flex-wrap: wrap; gap: 8px; }',
			'.dshpi-hint { font-size: 11px; color: var(--dsw-alias-label-caption, #8f959e); }',
			'.dshpi-btn { padding: 5px 11px; border: 1px solid var(--dsw-alias-line-1, rgba(127, 127, 127, 0.28)); border-radius: 7px; background: var(--dsw-alias-bg-layer-1, #fff); color: inherit; font-size: 12px; line-height: 18px; cursor: pointer; white-space: nowrap; }',
			'@media (hover: hover) { .dshpi-btn:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.12)); } }',
			'.dshpi-btn-ghost { border-color: transparent; background: transparent; color: var(--dsw-alias-label-secondary, #61666d); }',
			'.dshpi-btn-primary { border-color: transparent; background: var(--dsw-alias-state-business-primary, #2f6bff); color: #fff; }',
			'.dshpi-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 4px; padding-top: 10px; border-top: 1px solid var(--dsw-alias-line-1, rgba(127, 127, 127, 0.16)); }',
			'.dshpi-status { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; color: var(--dsw-alias-label-caption, #8f959e); }',
			'.dshpi-foot-actions { display: flex; gap: 8px; }',
			'@media (max-width: 620px) { .dshpi-body { flex-direction: column; } .dshpi-list { width: auto; max-height: 40%; border-right: none; border-bottom: 1px solid var(--dsw-alias-line-1, rgba(127, 127, 127, 0.16)); } }',
		].join('\n')

		function installStyles() {
			const tag = document.createElement('style')
			tag.setAttribute('data-dsh-provider-icon', '1')
			tag.textContent = CSS
			document.head.append(tag)
			return () => {
				try {
					tag.remove()
				} catch {
					/* 已经不在文档里 */
				}
			}
		}

		/* --------------------------------------------------------------- 接线 */

		function apply(ctx) {
			ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-provider-icon: 文案')
			try {
				translate = ctx.locale.bind(NS)
			} catch {
				translate = (key) => key
			}

			// `remote` 用来把模型目录里的全部提供商列进设置面板；取不到就只列见过的。
			try {
				remoteFacade = ctx.remote || null
			} catch {
				remoteFacade = null
			}

			ctx.effect(installStyles, 'dsh-provider-icon: 样式')

			ctx.slots.inject('conversation.input.model.label', () =>
				ctx.slots.register({ name: 'conversation.input.model.label' }, ProviderMark),
			)

			ctx.slots.inject('conversation.input.model.options', () =>
				ctx.slots.register(
					{ name: 'conversation.input.model.options', id: 'dsh-provider-icon.options', order: 60 },
					OptionsEntry,
				),
			)

			ctx.slots.inject('shell.overlay', () =>
				ctx.slots.register(
					{ name: 'shell.overlay', id: 'dsh-provider-icon.settings', order: 80 },
					ProviderIconSettings,
				),
			)
		}

		return {
			name: 'dsh-provider-icon',
			inject: ['slots', 'locale', 'remote', 'remote.session'],
			apply,
			__internals: {
				domainFor,
				normalizeId,
				lookupDomain,
				readableText,
				firstLetter,
				SETTINGS,
				rules,
			},
		}
	},
})
