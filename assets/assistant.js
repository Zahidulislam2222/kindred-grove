/* Storefront assistant panel. The conversation lives in this element's memory
   only: nothing is written to browser storage and leaving the page clears it. */
(() => {
  'use strict';

  const MESSAGE_KEYS = ['you', 'assistant', 'thinking', 'lookingUp', 'stopped', 'restarted', 'empty', 'tooLong', 'visitorLimit', 'timeout', 'declined', 'unavailable'];
  const LIMIT_KEYS = ['timeoutMs', 'maxMessageChars', 'maxReplyChars', 'maxMessages', 'maxRequestBytes', 'maxResponseBytes'];
  const ERROR_MESSAGES = new Map([['visitor_limit', 'visitorLimit'], ['timeout', 'timeout'], ['declined', 'declined'], ['withheld', 'declined']]);
  const HANDLE = /^[a-z0-9][a-z0-9_-]{0,254}$/;

  function readConfig(element) {
    let config;
    try {
      config = JSON.parse(element.dataset.config || 'null');
    } catch (_error) {
      return null;
    }
    if (!config || LIMIT_KEYS.some((key) => !Number.isSafeInteger(config[key]) || config[key] < 1)
      || MESSAGE_KEYS.some((key) => typeof config.messages?.[key] !== 'string' || !config.messages[key])) return null;
    try {
      const endpoint = new URL(config.endpoint);
      if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) return null;
    } catch (_error) {
      return null;
    }
    return config;
  }

  class AssistantError extends Error {
    constructor(code) {
      super(code);
      this.code = code;
    }
  }

  class KgAssistant extends HTMLElement {
    connectedCallback() {
      this.config = readConfig(this);
      if (!this.config || !window.KGClient?.configValid) return;
      const find = (name) => this.querySelector(`[data-assistant-${name}]`);
      this.launcher = find('launcher');
      this.panel = find('panel');
      this.log = find('log');
      this.starters = find('starters');
      this.messages = find('messages');
      this.form = find('form');
      this.input = find('input');
      this.error = find('error');
      this.send = find('send');
      this.stop = find('stop');
      this.status = find('status');
      this.history = this.history || [];

      this.listeners = new AbortController();
      const on = (target, type, handler) => target.addEventListener(type, handler, { signal: this.listeners.signal });
      on(this.launcher, 'click', () => (this.panel.hidden ? this.open() : this.close()));
      on(find('close'), 'click', () => this.close());
      on(find('restart'), 'click', () => this.restart());
      on(this.stop, 'click', () => this.request?.abort());
      on(this.form, 'submit', (event) => {
        event.preventDefault();
        this.submit();
      });
      on(this.input, 'keydown', (event) => {
        if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
        event.preventDefault();
        this.submit();
      });
      on(this.input, 'input', () => this.showError(''));
      on(this.panel, 'keydown', (event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        this.close();
      });
      on(this.starters, 'click', (event) => {
        const starter = event.target.closest('button');
        if (!starter || this.request) return;
        this.input.value = starter.textContent.trim();
        this.submit();
      });
      this.hidden = false;
    }

    disconnectedCallback() {
      this.listeners?.abort();
      this.request?.abort();
    }

    open() {
      this.panel.hidden = false;
      this.launcher.setAttribute('aria-expanded', 'true');
      this.input.focus();
    }

    close() {
      this.panel.hidden = true;
      this.launcher.setAttribute('aria-expanded', 'false');
      this.launcher.focus();
    }

    restart() {
      this.request?.abort();
      this.request = null;
      this.history = [];
      this.messages.replaceChildren();
      this.starters.hidden = false;
      this.input.value = '';
      this.showError('');
      this.setBusy(false);
      this.announce(this.config.messages.restarted);
      this.input.focus();
    }

    announce(text) {
      this.status.textContent = text;
    }

    showError(text) {
      this.error.textContent = text;
      if (text) this.input.setAttribute('aria-invalid', 'true');
      else this.input.removeAttribute('aria-invalid');
    }

    setBusy(busy) {
      // Move focus first: hiding the focused button would drop it to the page.
      if (busy && this.send.contains(document.activeElement)) this.input.focus();
      if (!busy && this.stop.contains(document.activeElement)) this.input.focus();
      this.send.hidden = busy;
      this.stop.hidden = !busy;
    }

    addMessage(role, text) {
      const item = document.createElement('li');
      item.className = `kg-assistant__message kg-assistant__message--${role}`;
      const name = document.createElement('span');
      name.className = 'visually-hidden';
      name.textContent = `${role === 'user' ? this.config.messages.you : this.config.messages.assistant}: `;
      const body = document.createElement('p');
      body.dir = 'auto';
      body.textContent = text;
      item.append(name, body);
      this.messages.append(item);
      this.scrollToEnd();
      return { item, body };
    }

    scrollToEnd() {
      this.log.scrollTop = this.log.scrollHeight;
    }

    addNote(item, text) {
      const note = document.createElement('p');
      note.className = 'kg-assistant__note';
      note.textContent = text;
      item.append(note);
    }

    addLinks(item, links) {
      const list = document.createElement('p');
      list.className = 'kg-assistant__links';
      for (const link of Array.isArray(links) ? links.slice(0, 3) : []) {
        if (typeof link?.handle !== 'string' || !HANDLE.test(link.handle)) continue;
        const page = link.type === 'page' && Object.hasOwn(this.config.pages, link.handle) ? this.config.pages[link.handle] : null;
        const url = link.type === 'product' ? window.KGClient.productPath('products', link.handle) : window.KGClient.safeUrl(page?.url)?.href;
        const title = link.type === 'product' ? link.title : page?.title;
        if (!url || typeof title !== 'string' || !title) continue;
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.textContent = title;
        list.append(anchor);
      }
      if (list.childElementCount > 0) item.append(list);
    }

    /** Oldest pairs drop out first so a long chat still fits the service limits. */
    buildBody(question) {
      let past = this.history.slice(-(this.config.maxMessages - 2));
      const encode = () => JSON.stringify({ messages: [...past, { role: 'user', text: question }] });
      while (past.length > 0 && new TextEncoder().encode(encode()).byteLength > this.config.maxRequestBytes) past = past.slice(2);
      return encode();
    }

    async submit() {
      if (this.request) return;
      const { messages, maxMessageChars } = this.config;
      const question = this.input.value.trim();
      if (!question || question.length > maxMessageChars) {
        this.showError(question ? messages.tooLong.replace('{limit}', String(maxMessageChars)) : messages.empty);
        this.input.focus();
        return;
      }
      const request = new AbortController();
      this.request = request;
      this.showError('');
      this.input.value = '';
      // Hiding the focused suggestion would drop focus out of the dialog.
      if (this.starters.contains(document.activeElement)) this.input.focus();
      this.starters.hidden = true;
      this.addMessage('user', question);
      const reply = this.addMessage('assistant', messages.thinking);
      reply.item.dataset.pending = '';
      this.setBusy(true);
      this.announce(messages.thinking);

      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        request.abort();
      }, this.config.timeoutMs);
      let shown = '';
      try {
        const done = await this.stream(this.buildBody(question), request.signal, (event) => {
          if (event.type === 'status' && event.state === 'looking_up' && !shown) reply.body.textContent = messages.lookingUp;
          if (event.type !== 'text' || typeof event.text !== 'string') return;
          shown += event.text;
          delete reply.item.dataset.pending;
          reply.body.textContent = shown;
          this.scrollToEnd();
        });
        if (request !== this.request) return;
        shown = done.text;
        delete reply.item.dataset.pending;
        reply.body.textContent = shown;
        if (done.cutShort === true) this.addNote(reply.item, messages.cutShort);
        this.addLinks(reply.item, done.links);
        this.remember(question, shown);
        this.announce(`${messages.assistant}: ${shown}${done.cutShort === true ? ` ${messages.cutShort}` : ''}`);
      } catch (error) {
        // Restarted or removed from the page: the conversation is already gone.
        if (request !== this.request || !this.isConnected) return;
        delete reply.item.dataset.pending;
        const stopped = request.signal.aborted && !timedOut;
        if (stopped && shown.trim()) this.remember(question, shown.trim());
        else if (!this.input.value) this.input.value = question;
        const text = stopped ? messages.stopped : messages[timedOut ? 'timeout' : ERROR_MESSAGES.get(error?.code) || 'unavailable'];
        if (!shown.trim()) reply.body.remove();
        this.addNote(reply.item, text);
        if (!stopped) this.addLinks(reply.item, [{ type: 'page', handle: 'contact' }]);
        this.announce(text);
      } finally {
        clearTimeout(timer);
        if (request === this.request) {
          this.request = null;
          this.setBusy(false);
          this.scrollToEnd();
        }
      }
    }

    remember(question, answer) {
      this.history.push({ role: 'user', text: question }, { role: 'assistant', text: answer.slice(0, this.config.maxReplyChars) });
    }

    /** Reads the reply line by line and resolves with the final event. Never retried. */
    async stream(body, signal, onEvent) {
      const response = await fetch(this.config.endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
        signal,
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
      });
      const type = response.headers.get('content-type') || '';
      if (!response.ok) {
        const problem = /^application\/json\b/.test(type) ? await response.json().catch(() => null) : null;
        throw new AssistantError(problem?.error?.code);
      }
      if (!/^application\/x-ndjson\b/.test(type) || !response.body) throw new AssistantError('unavailable');
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let size = 0;
      let buffer = '';
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) throw new AssistantError('unavailable');
          size += value.byteLength;
          if (size > this.config.maxResponseBytes) throw new AssistantError('unavailable');
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop();
          for (const line of lines) {
            const event = JSON.parse(line);
            if (event?.type === 'error') throw new AssistantError(event.code);
            if (event?.type === 'done' && typeof event.text === 'string' && event.text) return event;
            onEvent(event);
          }
        }
      } finally {
        reader.cancel().catch(() => {});
      }
    }
  }

  if (!customElements.get('kg-assistant')) customElements.define('kg-assistant', KgAssistant);
})();
