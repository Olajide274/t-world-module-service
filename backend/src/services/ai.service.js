export const PROMPT_VERSION = 'summarize-v1';
const TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS) || 5000;

const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new Error('Provider timed out'));
    }, { once: true });
  });

// Provider interface: summarize({ text, tone, length, signal }) -> Promise<string>
// Swap this object for a real provider (OpenAI, Anthropic...) without touching callers.
const mockProvider = {
  name: 'mock',
  async summarize({ text, tone, length, signal }) {
    const delay = Number(process.env.AI_MOCK_DELAY_MS) || 300 + Math.random() * 700;
    await sleep(delay, signal);
    if (process.env.AI_MOCK_FAIL === 'true') throw new Error('Mock provider failure');

    const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
    const count = { short: 1, medium: 2, long: 4 }[length] ?? 2;
    const prefix = { formal: 'In summary: ', casual: 'TL;DR: ', friendly: 'Quick recap: ', neutral: '' }[tone] ?? '';
    return prefix + sentences.slice(0, count).join(' ');
  },
};

const provider = mockProvider;

const fallbackSummary = (text) => (text.length > 200 ? text.slice(0, 200) + '…' : text);

export async function runSummarize({ text, tone, length }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const start = Date.now();

  try {
    const output = await provider.summarize({ text, tone, length, signal: controller.signal });
    return { status: 'SUCCESS', output, latencyMs: Date.now() - start };
  } catch (err) {
    return {
      status: controller.signal.aborted ? 'TIMEOUT' : 'FAILED',
      output: fallbackSummary(text), // clear fallback response
      latencyMs: Date.now() - start,
      error: err.message,
    };
  } finally {
    clearTimeout(timer);
  }
}
