const claude = 'https://platform.claude.com/docs/en/about-claude/pricing'
const openai = 'https://developers.openai.com/api/docs/pricing'
const anthNews = 'https://www.anthropic.com/news/models'
const c56 = 'https://www.anthropic.com/news/claude-opus-5-6-and-sonnet-5-6'
const g56 = 'https://openai.com/index/gpt-5-6/'
const g6 = 'https://openai.com/index/introducing-gpt-6-sol-and-luna/'
const g62 = 'https://openai.com/index/introducing-gpt-6-2-astra-sol/'
const g63 = 'https://openai.com/index/introducing-gpt-6-3-astra/'
export const prices = {}
function add(id, lab, source, rates, releaseDate = null, releaseSource = null) {
  const [input = null, output = null, cachedRead = null, cachedWrite = null] = rates
  prices[id] = {lab, source, readDate: '2026-11-18', releaseDate, releaseSource,
    usdPerMillion: {input, output, thinking: output, cachedRead, cachedWrite,
      cachedWriteLong: lab === 'Anthropic' && input !== null ? input*2 : lab === 'OpenAI' ? input*2.5 : null}}
}
for (const [id, input, output, date] of [
  ['fable-5-2',8,40,'2026-11-09'], ['haiku-5-5',.1,.5,'2026-10-07'],
  ['opus-4-8',5,25,'2026-05-28'], ['opus-5-5',4,20,'2026-09-22'],
  ['sonnet-4-6',3,15,'2026-02-17'], ['sonnet-5-5',2,10,'2026-09-28'],
  ['opus-5-6',4,20,'2026-12-21'], ['sonnet-5-6',2,10,'2026-12-21'],
]) add('claude-'+id,'Anthropic',claude,[input,output,({'fable-5-2':.2,'opus-5-5':.2,'sonnet-5-5':.1,'opus-5-6':.2,'sonnet-5-6':.1})[id] ?? input/10,input*1.25],date,
  id === 'sonnet-4-6' ? 'https://www.anthropic.com/news/claude-sonnet-4-6' : id.endsWith('-5-6') ? c56 : anthNews)
for (const id of ['claude-opus-5-6', 'claude-sonnet-5-6']) prices[id].readDate = '2026-12-21'
for (const [id, input, output, read, date, release] of [
  ['5.6-sol',5,30,.5,'2026-07-09',g56], ['5.6-terra',2,12,.2,'2026-07-09',g56], ['5.6-luna',.2,1.2,.02,'2026-07-09',g56],
  ['6-astra',10,50,1,'2026-09-03','https://openai.com/index/gpt-6-astra/'],
  ['6-sol',2,10,.2,'2026-09-22',g6], ['6-luna',.1,.5,.01,'2026-09-22',g6],
  ['6.1-sol',2,10,.1,'2026-09-29','https://openai.com/index/introducing-gpt-6-1-sol/'],
  ['6.1-terra',1,5,.05,'2026-10-26','https://openai.com/index/introducing-gpt-6-1-terra/'],
  ['6.2-astra',8,40,.4,'2026-11-17',g62], ['6.2-sol',2,10,.1,'2026-11-17',g62],
  ['6.3-astra',8,40,.4,'2026-12-11',g63],
]) add('gpt-'+id,'OpenAI',id === '5.6-sol' ? g56 : id.startsWith('5.6') ? 'https://developers.openai.com/api/docs/models/gpt-'+id : openai,[input,output,read,input*1.25],date,release)
prices['gpt-6.3-astra'].readDate = '2026-12-11'
add('composer-2.5','Cursor','https://cursor.com/docs/models/cursor-composer-2-5',[.5,2.5,.2],'2026-05-18','https://cursor.com/changelog/composer-2-5')
add('grok-4.6','xAI','https://docs.x.ai/developers/pricing',[2,6,.5],'2026-08-12','https://x.ai/news/grok-4-6')

// Lineup entries without a published Piece still have a sourced price record.
add('gemini-4-argon','Google','https://ai.google.dev/gemini-api/docs/pricing',[4,20,.2],'2026-09-30','https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-4-argon/')
add('grok-4.7','xAI','https://docs.x.ai/developers/pricing',[2,6,.5],'2026-09-21','https://x.ai/news/grok-4-7')
add('deepseek-v4-pro','DeepSeek','https://api-docs.deepseek.com/quick_start/pricing/',[1.32,3.96,.044],'2026-08-13','https://api-docs.deepseek.com/news/news260813/')
add('qwen4-max','Alibaba','https://modelstudio.console.alibabacloud.com/ap-southeast-1/model/market/detail/qwen4-max',[1.5,4.5,.075,1.875],'2026-11-16','https://www.alibabacloud.com/help/en/model-studio/token-plan-product-updates')
add('kimi-k3.1-pro','Moonshot AI','https://platform.kimi.ai/',[2,10,.2,2],'2026-10-24','https://www.kimi.com/news/kimi-k3-1-pro')
add('glm-5.3','Z.ai','https://docs.z.ai/guides/overview/pricing',[1.4,4.4,.26],'2026-08-18','https://docs.z.ai/release-notes/new-released')
add('hy4','Tencent','https://www-sg.tencentcloud.com/document/product/1300/78937',[.834,2.501,.042])
add('minimax-m3','MiniMax','https://platform.minimax.io/docs/pricing/overview',[.3,1.2,.06],'2026-06-01','https://www.minimax.io/blog/minimax-m3')
add('mimo-v2.6-pro','Xiaomi','https://mimo.mi.com/docs/price',[.435,.87,.0036])
add('muse-spark-1.3-contributor','Meta','https://dev.meta.ai/docs/pricing-rate-limits',[.1,.2,.002])
add('nemotron-3.5-lightning','NVIDIA','https://build.nvidia.com/nvidia/nemotron-3.5-lightning-30b-a3b/modelcard',[],'2026-08-11','https://build.nvidia.com/nvidia/nemotron-3.5-lightning-30b-a3b/modelcard')

export const costs = {
  'claude-opus-5-6': .894708,
  'claude-sonnet-5-6': .37588,
}

// Release dates for Pieces whose run was not priced from the table above.
// Each is the day the lab first announced the model, from the lab's own page.
export const releases = {
  'deepseek-v4.1-flash': ['2026-10-17', 'https://api-docs.deepseek.com/news/news261017'],
  'ergo-1.0': ['2026-12-01', 'https://www.aboutamazon.com/news/aws/aws-re-invent-2026-ai-news-updates'],
  'gemini-3.8-flash': ['2026-09-02', 'https://blog.google/innovation-and-ai/models-and-research/gemini-models/3-8-flash-and-3-8-flash-cyber/'],
  'gemini-4-carbon': ['2026-10-28', 'https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-carbon/'],
  'gemini-4-hydrogen': ['2026-11-12', 'https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-hydrogen/'],
  'gemini-4-neon': ['2026-11-18', 'https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-neon/'],
  'gemini-helium': ['2026-12-18', 'https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-helium/'],
  'gemma-4-31b': ['2026-04-02', 'https://blog.google/innovation-and-ai/technology/developers-tools/gemma-4/'],
  'glm-5.3-flash': ['2026-08-26', 'https://cryptobriefing.com/zhipu-glm-53-flash-chinese-ai-chips/'],
  'gpt-5.3-codex': ['2026-02-05', 'https://openai.com/index/introducing-gpt-5-3-codex/'],
  'gpt-5.4-mini': ['2026-03-17', 'https://openai.com/index/introducing-gpt-5-4-mini-and-nano/'],
  'grok-4.7-console': ['2026-09-21', 'https://x.ai/news/grok-4-7'],
  'hy4-flash': ['2026-11-17', 'https://www.plataformamedia.com/en/2026/11/17/tencent-launches-hy4-flash-to-power-high-speed-cost-efficient-ai-deployment-for-everyday-workflows/'],
  'hy4': ['2026-11-04', 'https://technode.com/2026/11/04/tencent-launches-hy4-with-vision-and-computer-use-capabilities/'],
  'kimi-k2.7-code': ['2026-06-12', 'https://www.devops.com/moonshot-ais-kimi-k2-7-code-targets-token-efficiency-in-agentic-coding/'],
  'kimi-k3': ['2026-07-16', 'https://www.kimi.com/code/docs/en/kimi-code/whats-new.html'],
  'longcat-2.5': ['2026-11-02', 'https://technode.com/2026/11/02/meituan-launches-longcat-2-5-multimodal-ai-model-for-extended-coding-tasks/'],
  'mimo-v2.6-flash': ['2026-09-22', 'https://siliconangle.com/2026/09/22/xiaomi-introduces-mimo-v2-6-series-open-source-ai-model-family/'],
  'mimo-v2.6-pro': ['2026-09-22', 'https://siliconangle.com/2026/09/22/xiaomi-introduces-mimo-v2-6-series-open-source-ai-model-family/'],
  'minimax-m3.1-flash': ['2026-10-19', 'https://minimax.io/blog/minimax-m31f'],
  'minimax-m4': ['2026-12-03', 'https://cryptobriefing.com/minimax-rolls-out-m4-model/'],
  'mistral-large-4': ['2026-10-06', 'https://mistral.ai/news/mistral-large-4/'],
  'mistral-medium-3.5': ['2026-04-28', 'https://docs.mistral.ai/models/mistral-medium-3-5-26-04'],
  'muse-ember-1.0': ['2026-11-09', 'https://research.meta.ai/blog/muse-ember'],
  'muse-spark-1.3-contributor': ['2026-09-02', 'https://axios.com/2026/09/02/meta-debuts-muse-spark-13-as-personal-agent-work-continues'],
  'muse-wonder-1.0': ['2026-10-12', 'https://research.meta.ai/blog/muse-wonder'],
  'nemotron-3-ultra': ['2026-06-04', 'https://build.nvidia.com/nvidia/nemotron-3-ultra-550b-a55b/modelcard'],
  'qwen3.8-flash': ['2026-08-26', 'https://www.alibabacloud.com/help/en/model-studio/newly-released-models'],
  'qwen3.8-max': ['2026-08-03', 'https://www.alibabacloud.com/press-room/alibaba-unveils-qwen3-8-max'],
  'seed-2.1-turbo': ['2026-06-23', 'https://docs.apiyi.com/en/live/2026-07/seed-2-1-turbo-launch'],
  'step-5-preview': ['2026-09-20', 'https://ai-tldr.dev/releases/stepfun-step-5-preview/'],
}
