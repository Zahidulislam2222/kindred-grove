// Validation of the one public write: a chat request.
/** @typedef {{ role: 'user' | 'assistant', text: string }} Turn */

export class RequestError extends Error {
  /** @param {number} status @param {string} code */
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

/** @param {Request} request @param {typeof import('../config/assistant.config.json').limits} limits @returns {Promise<Turn[]>} */
export async function readTurns(request, limits) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) throw new RequestError(415, 'invalid_request');
  // A body a little too long is read and thrown away first: refusing it unread
  // closes the connection, and the sender may never see the answer.
  if (Number(request.headers.get('content-length')) > limits.maxDiscardedBytes) throw new RequestError(413, 'message_too_long');
  if (!request.body) throw new RequestError(400, 'invalid_request');
  /** @type {Uint8Array[]} */
  const chunks = [];
  let size = 0;
  for await (const chunk of /** @type {any} */ (request.body)) {
    size += chunk.byteLength;
    if (size > limits.maxDiscardedBytes) throw new RequestError(413, 'message_too_long');
    if (size <= limits.maxBodyBytes) chunks.push(chunk);
  }
  if (size > limits.maxBodyBytes) throw new RequestError(413, 'message_too_long');
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  let body;
  try {
    body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new RequestError(400, 'invalid_request');
  }
  const messages = body?.messages;
  if (!Array.isArray(messages) || Object.keys(body).length !== 1 || messages.length === 0
    || messages.length > limits.maxMessages || messages.length % 2 === 0) throw new RequestError(400, 'invalid_request');
  return messages.map((message, index) => {
    const role = index % 2 === 0 ? 'user' : 'assistant';
    if (message?.role !== role || typeof message.text !== 'string' || Object.keys(message).length !== 2) throw new RequestError(400, 'invalid_request');
    const text = message.text.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim();
    if (!text) throw new RequestError(400, 'invalid_request');
    if (text.length > (role === 'user' ? limits.maxMessageChars : limits.maxReplyChars)) throw new RequestError(413, 'message_too_long');
    return { role, text };
  });
}
