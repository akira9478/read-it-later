import type { DigestItem } from '../types';

export function buildDigestPrompt(item: DigestItem): string {
  const target = item.url || item.content_md || item.title;
  return `請幫我閱讀並整理這篇內容的核心重點（繁體中文、條列式 Markdown）：${target}`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function openWithChatGPT(item: DigestItem): void {
  const prompt = buildDigestPrompt(item);
  const url = `https://chatgpt.com/?q=${encodeURIComponent(prompt)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function copyPromptAndOpenGemini(item: DigestItem): Promise<boolean> {
  const prompt = buildDigestPrompt(item);
  const copied = await copyToClipboard(prompt);
  window.open('https://gemini.google.com/app', '_blank', 'noopener,noreferrer');
  return copied;
}

export async function copyUrlAndOpenNotebookLM(
  item: DigestItem,
  notebookLmUrl: string
): Promise<boolean> {
  const target = item.url || item.content_md || item.title;
  const copied = await copyToClipboard(target);
  const destination = notebookLmUrl.trim() || 'https://notebooklm.google.com/';
  window.open(destination, '_blank', 'noopener,noreferrer');
  return copied;
}
