export function workspaceSourceHref(source: { conversationId: string; sourceNode?: string }) {
  const base = `/conversations/${encodeURIComponent(source.conversationId)}`;
  return source.sourceNode ? `${base}?nodeId=${encodeURIComponent(source.sourceNode)}` : base;
}
