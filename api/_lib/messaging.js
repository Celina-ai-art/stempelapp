import crypto from 'node:crypto';
import { ApiError } from './errors.js';
import { loadJson, saveJson, isValidRequestId } from './store.js';

const CONVERSATION_PREFIX = 'conversations/';

function conversationPath(id) {
  return `${CONVERSATION_PREFIX}${id}.json`;
}

export function conversationIdFor(a, b) {
  return [a, b].sort().join('__');
}

function emptyConversation(me, peerId) {
  const nowIso = new Date().toISOString();
  return {
    id: conversationIdFor(me, peerId),
    participants: [me, peerId].sort(),
    messages: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function loadConversation(me, peerId) {
  const id = conversationIdFor(me, peerId);
  const data = await loadJson(conversationPath(id));
  if (!data || !Array.isArray(data.messages)) return emptyConversation(me, peerId);
  return {
    ...data,
    id,
    participants: [me, peerId].sort(),
    messages: data.messages.filter((message) => message && typeof message.id === 'string'),
  };
}

export async function saveConversation(conversation) {
  await saveJson(conversationPath(conversation.id), conversation);
}

function sortMessages(messages) {
  return [...messages].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

export function publicPeer(user) {
  return {
    id: user.id,
    name: user.name,
    role: user.role,
    color: user.color,
    active: user.active !== false,
  };
}

export function publicMessage(message) {
  return {
    id: message.id,
    from: message.from,
    to: message.to,
    text: message.text,
    createdAt: message.createdAt,
    readAt: message.readAt ?? null,
  };
}

/** Liefert alle Konversationen des angemeldeten Nutzers inklusive Ungelesen-Zähler. */
export async function getOverview(me, users) {
  // Ohne `list`: Wir kennen alle möglichen Gesprächspartner aus dem Team und
  // laden nur deren deterministische Konversations-Dateien direkt per `get`.
  const peerIds = Array.from(
    new Set((Array.isArray(users) ? users : []).map((user) => user?.id).filter((id) => typeof id === 'string' && id !== me)),
  );
  const loadedRaw = await Promise.all(
    peerIds.map(async (peerId) => {
      const id = conversationIdFor(me, peerId);
      const data = await loadJson(conversationPath(id));
      return data ? { data } : null;
    }),
  );
  const loaded = loadedRaw.filter(Boolean);
  const userMap = new Map(users.map((user) => [user.id, user]));
  const conversations = [];

  for (const item of loaded) {
    const data = item.data;
    if (!data || !Array.isArray(data.participants) || !data.participants.includes(me)) continue;
    const peerId = data.participants.find((id) => id !== me);
    if (!peerId) continue;
    const peer = userMap.get(peerId);
    if (!peer) continue;
    const messages = sortMessages(Array.isArray(data.messages) ? data.messages : []);
    const last = messages[messages.length - 1] ?? null;
    const unreadCount = messages.filter((message) => message.to === me && !message.readAt).length;
    conversations.push({
      peer: publicPeer(peer),
      lastMessage: last ? publicMessage(last) : null,
      unreadCount,
      messageCount: messages.length,
      updatedAt: last ? last.createdAt : data.updatedAt ?? data.createdAt ?? null,
    });
  }

  conversations.sort((a, b) => {
    const aTime = a.lastMessage ? Date.parse(a.lastMessage.createdAt) : 0;
    const bTime = b.lastMessage ? Date.parse(b.lastMessage.createdAt) : 0;
    return bTime - aTime;
  });

  return {
    conversations,
    directory: users
      .filter((user) => user.id !== me && user.active !== false)
      .map(publicPeer),
  };
}

/** Lädt den Chat mit einer Person und markiert eingehende Nachrichten als gelesen. */
export async function getThread(me, peer) {
  const conversation = await loadConversation(me, peer.id);
  const nowIso = new Date().toISOString();
  let changed = false;
  const messages = sortMessages(conversation.messages).map((message) => {
    if (message.to === me && !message.readAt) {
      changed = true;
      return { ...message, readAt: nowIso };
    }
    return message;
  });

  if (changed) {
    conversation.messages = messages;
    conversation.updatedAt = nowIso;
    await saveConversation(conversation);
  }

  return {
    peer: publicPeer(peer),
    messages: messages.map(publicMessage),
  };
}

/** Speichert eine neue private Nachricht – nur zwischen Absender und Empfänger. */
export async function sendMessage(me, recipient, rawText) {
  if (!recipient || recipient.id === me) {
    throw new ApiError(400, 'Bitte wähle eine gültige Empfängerin oder einen gültigen Empfänger.');
  }
  if (recipient.active === false) {
    throw new ApiError(400, 'Diese Person ist nicht mehr aktiv und kann keine Nachrichten empfangen.');
  }
  const text = typeof rawText === 'string' ? rawText.trim() : '';
  if (text.length < 1) throw new ApiError(400, 'Bitte schreibe eine Nachricht.');
  if (text.length > 2000) throw new ApiError(400, 'Eine Nachricht darf höchstens 2.000 Zeichen lang sein.');

  const nowIso = new Date().toISOString();
  const conversation = await loadConversation(me, recipient.id);
  const message = {
    id: crypto.randomUUID(),
    from: me,
    to: recipient.id,
    text,
    createdAt: nowIso,
    readAt: null,
  };
  conversation.messages = sortMessages([...conversation.messages, message]);
  conversation.updatedAt = nowIso;
  await saveConversation(conversation);
  return publicMessage(message);
}

export async function findUserOrThrow(users, id) {
  if (!isValidRequestId(id)) throw new ApiError(400, 'Ungültige Empfänger-ID.');
  const user = users.find((item) => item.id === id);
  if (!user) throw new ApiError(404, 'Diese Person wurde nicht gefunden.');
  return user;
}
