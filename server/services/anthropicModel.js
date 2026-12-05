// Keep old saved job/UI aliases working after Sonnet 4.5's API retirement.
const retired=new Set(['claude_sonnet_4_5','claude-sonnet-4-5','claude-sonnet-4-5-20250929']);
export function resolveAnthropicModel(requested,configured=process.env.ANTHROPIC_MODEL){
 const preferred=configured&&!retired.has(configured)?configured:'claude-sonnet-4-6';
 if(!requested||retired.has(requested)||requested==='claude_sonnet_4_6')return preferred;
 return configured?preferred:requested;
}
