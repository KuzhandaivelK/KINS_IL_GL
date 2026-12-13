export type ChatbotPortalType = 'CORE' | 'B2B' | 'B2C';

export interface ChatbotActionLink {
  label: string;
  path?: string;
  tab?: string;
}

export interface ChatbotCard {
  title: string;
  subtitle?: string;
  items: { label: string; value: string }[];
}

export interface ChatbotMessageItem {
  MSG_ID: number;
  SENDER: 'USER' | 'ASSISTANT';
  MESSAGE_TEXT: string;
  INTENT_CODE?: string | null;
  AI_MODE?: string | null;
  METADATA_JSON?: {
    cards?: ChatbotCard[];
    actions?: ChatbotActionLink[];
    suggestions?: string[];
  } | null;
  CREATED_ON: string;
}

export interface ChatbotHistoryResponse {
  portalType: ChatbotPortalType;
  userName: string;
  userRole: string;
  aiProvider: 'GEMINI_AI' | 'SMART_DB';
  suggestions: string[];
  messages: ChatbotMessageItem[];
}

function getHeaders(portal: ChatbotPortalType, includeJson = true): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (includeJson) headers['Content-Type'] = 'application/json';
  const tokenKey =
    portal === 'B2C' ? 'kins_b2c_token' : portal === 'B2B' ? 'kins_b2b_token' : 'kins_auth_token';
  const token = localStorage.getItem(tokenKey);
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

function endpointPrefix(portal: ChatbotPortalType): string {
  return `/api/chatbot/${portal.toLowerCase()}`;
}

export const chatbotService = {
  async getHistory(portal: ChatbotPortalType): Promise<ChatbotHistoryResponse> {
    const res = await fetch(`${endpointPrefix(portal)}/history`, {
      method: 'GET',
      headers: getHeaders(portal, false),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load chat history');
    return data.data;
  },

  async sendMessage(portal: ChatbotPortalType, message: string): Promise<{
    sessionId: number;
    messageId: number;
    reply: string;
    intent: string;
    aiMode: 'GEMINI_AI' | 'SMART_DB';
    cards: ChatbotCard[];
    actions: ChatbotActionLink[];
    suggestions: string[];
  }> {
    const res = await fetch(`${endpointPrefix(portal)}/message`, {
      method: 'POST',
      headers: getHeaders(portal, true),
      credentials: 'include',
      body: JSON.stringify({ message })
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || 'Failed to send message');
    return data.data;
  },

  async clearHistory(portal: ChatbotPortalType): Promise<void> {
    const res = await fetch(`${endpointPrefix(portal)}/clear`, {
      method: 'POST',
      headers: getHeaders(portal, false),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || 'Failed to clear conversation');
  }
};
