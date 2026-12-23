(() => {
  var __defProp = Object.defineProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // node_modules/@openchamber/sdk/dist/api-version.js
  var OPENCHAMBER_SDK_CHANNEL = "openchamber.sdk";
  var OPENCHAMBER_SDK_API_VERSION = 1;

  // node_modules/@openchamber/sdk/dist/scrollbar-style.js
  var GUEST_SCROLLING_ATTRIBUTE = "data-oc-scrolling";
  var GUEST_SCROLLBAR_CSS = `
:root {
  /* Quiet at rest like the app's own thumbs; hover gives a clear grab target. */
  --oc-scrollbar-thumb: color-mix(in srgb, var(--oc-muted, currentColor) 18%, transparent);
  --oc-scrollbar-thumb-hover: color-mix(in srgb, var(--oc-muted, currentColor) 36%, transparent);
  scrollbar-gutter: stable;
}
* {
  scrollbar-width: thin;
  scrollbar-color: transparent transparent;
}
:hover, [${GUEST_SCROLLING_ATTRIBUTE}] {
  scrollbar-color: var(--oc-scrollbar-thumb) transparent;
}
/* Chromium's standard scrollbar properties otherwise override its pseudo-elements. */
@supports selector(::-webkit-scrollbar) {
  *, :hover, [${GUEST_SCROLLING_ATTRIBUTE}] { scrollbar-width: auto; scrollbar-color: auto; }
  ::-webkit-scrollbar { width: 6px; height: 6px; background: transparent; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb {
    background: transparent;
    border-radius: 999px;
    min-width: 24px;
    min-height: 24px;
  }
  :hover::-webkit-scrollbar-thumb, [${GUEST_SCROLLING_ATTRIBUTE}]::-webkit-scrollbar-thumb { background: var(--oc-scrollbar-thumb); }
  ::-webkit-scrollbar-thumb:hover { background: var(--oc-scrollbar-thumb-hover); }
  ::-webkit-scrollbar-corner { background: transparent; }
  ::-webkit-scrollbar-button { display: none; width: 0; height: 0; }
}
@media (forced-colors: active) {
  *, :hover, [${GUEST_SCROLLING_ATTRIBUTE}] { scrollbar-color: auto; }
  ::-webkit-scrollbar-thumb, ::-webkit-scrollbar-thumb:hover { background: CanvasText; }
}
`;
  function installGuestScrollbarActivity(doc) {
    const root = doc.documentElement;
    if (root.hasAttribute("data-oc-scrollbar-activity"))
      return;
    root.setAttribute("data-oc-scrollbar-activity", "");
    const timers = /* @__PURE__ */ new WeakMap();
    doc.addEventListener("scroll", (event) => {
      const target = event.target === doc ? root : event.target;
      if (!(target instanceof Element))
        return;
      if (!target.hasAttribute("data-oc-scrolling"))
        target.setAttribute("data-oc-scrolling", "");
      const pending = timers.get(target);
      if (pending !== void 0)
        clearTimeout(pending);
      timers.set(target, setTimeout(() => {
        timers.delete(target);
        target.removeAttribute("data-oc-scrolling");
      }, 1e3));
    }, { capture: true, passive: true });
  }
  var GUEST_SCROLLBAR_SCRIPT = `(${installGuestScrollbarActivity.toString()})(document);`;

  // node_modules/@openchamber/sdk/dist/workspace.js
  var GUEST_STORAGE_KEY_MAX = 128;
  var GUEST_STORAGE_VALUE_BYTES = 65536;

  // node_modules/@openchamber/sdk/dist/shells.js
  var GUEST_SHELL_ID_MAX = 128;
  var GUEST_SHELL_OUTPUT_TAIL_MAX = 65536;

  // node_modules/@openchamber/sdk/dist/knowledge.js
  var GUEST_KNOWLEDGE_ID_MAX = 1024;

  // node_modules/@openchamber/sdk/dist/workflows.js
  var GUEST_WORKFLOW_ID_MAX = 1024;

  // node_modules/@openchamber/sdk/dist/host-errors.js
  var HostRequestError = class extends Error {
    constructor(code, message) {
      super(message);
      __publicField(this, "code");
      this.name = "HostRequestError";
      this.code = code;
    }
  };
  var requireIdentity = (value, maximum = 1024) => {
    if (!value.trim() || value.length > maximum)
      throw new HostRequestError("HOST_REJECTED", `Identity must contain 1 to ${maximum} characters.`);
  };

  // node_modules/@openchamber/sdk/dist/microphone.js
  var GUEST_MICROPHONE_SAMPLE_RATE_MIN = 8e3;
  var GUEST_MICROPHONE_SAMPLE_RATE_MAX = 192e3;
  var GUEST_MICROPHONE_OPEN_TIMEOUT_MS = 12e4;
  var createSampleQueue = (capacity) => {
    const chunks = [];
    let offset = 0;
    let queued = 0;
    return {
      push: (samples) => {
        chunks.push(samples);
        queued += samples.length;
        while (queued - offset > capacity && chunks.length > 1) {
          const dropped = chunks.shift();
          queued -= dropped?.length ?? 0;
          offset = 0;
        }
      },
      pull: (out) => {
        let written = 0;
        while (written < out.length && chunks.length > 0) {
          const head = chunks[0];
          const count = Math.min(out.length - written, head.length - offset);
          out.set(head.subarray(offset, offset + count), written);
          written += count;
          offset += count;
          if (offset >= head.length) {
            chunks.shift();
            queued -= head.length;
            offset = 0;
          }
        }
        out.fill(0, written);
      },
      clear: () => {
        chunks.length = 0;
        offset = 0;
        queued = 0;
      },
      get size() {
        return queued - offset;
      }
    };
  };
  var createGuestMicrophoneHost = ({ isEnabled, envelope: envelope4, nextId: nextId2, send, postClose }) => {
    let microphone = null;
    const open = async () => {
      if (microphone)
        throw new HostRequestError("HOST_REJECTED", "The microphone is already open in this frame.");
      if (!isEnabled()) {
        throw new HostRequestError("UNSUPPORTED", "This OpenChamber cannot share the microphone with extensions.");
      }
      const AudioContextCtor = globalThis.AudioContext;
      if (!(AudioContextCtor instanceof Function))
        throw new HostRequestError("UNSUPPORTED", "This frame has no Web Audio.");
      const context = new AudioContextCtor();
      if (context.sampleRate < GUEST_MICROPHONE_SAMPLE_RATE_MIN || context.sampleRate > GUEST_MICROPHONE_SAMPLE_RATE_MAX) {
        void context.close().catch(() => void 0);
        throw new HostRequestError("UNSUPPORTED", `Audio at ${context.sampleRate} Hz is not supported.`);
      }
      const resumed = context.state === "suspended" ? context.resume().catch(() => void 0) : void 0;
      const queue = createSampleQueue(Math.round(context.sampleRate / 4));
      const processor = context.createScriptProcessor(1024, 1, 1);
      processor.onaudioprocess = (event) => queue.pull(event.outputBuffer.getChannelData(0));
      const destination = context.createMediaStreamDestination();
      processor.connect(destination);
      const endedListeners = /* @__PURE__ */ new Set();
      const open2 = {
        queue,
        endedListeners,
        release: () => {
          processor.onaudioprocess = null;
          processor.disconnect();
          queue.clear();
          for (const track of destination.stream.getTracks())
            track.stop();
          void context.close().catch(() => void 0);
        }
      };
      microphone = open2;
      try {
        const result = await send({ ...envelope4, type: "microphone-open", id: nextId2(), payload: { sampleRate: context.sampleRate } }, GUEST_MICROPHONE_OPEN_TIMEOUT_MS);
        if (!result || !("opened" in result) || result.opened !== true) {
          throw new HostRequestError("HOST_REJECTED", "Host did not open the microphone.");
        }
        await resumed;
        if (microphone !== open2)
          throw new HostRequestError("DISCONNECTED", "The microphone closed while it was opening.");
      } catch (error) {
        if (microphone === open2)
          microphone = null;
        open2.release();
        postClose();
        throw error;
      }
      return {
        stream: destination.stream,
        close: () => {
          if (microphone !== open2)
            return;
          microphone = null;
          open2.release();
          postClose();
        },
        onEnded: (listener) => {
          endedListeners.add(listener);
          return () => {
            endedListeners.delete(listener);
          };
        }
      };
    };
    const handleMessage = (message) => {
      if (message.type === "microphone-audio") {
        microphone?.queue.push(message.payload.samples);
        return;
      }
      const open2 = microphone;
      if (!open2)
        return;
      microphone = null;
      open2.release();
      for (const listener of open2.endedListeners) {
        try {
          listener(message.payload.reason);
        } catch (error) {
          console.error(error);
        }
      }
    };
    const release = () => {
      if (!microphone)
        return;
      postClose();
      microphone.release();
      microphone = null;
    };
    return { open, handleMessage, release };
  };

  // node_modules/@openchamber/sdk/dist/status-controls.js
  var GUEST_STATUS_CONTROLS_MAX = 4;
  var GUEST_STATUS_CONTROL_ID = /^[a-z][a-z0-9-]{0,39}$/;
  var GUEST_STATUS_CONTROL_LABEL_MAX = 60;
  var GUEST_STATUS_CONTROL_OPTIONS_MAX = 16;
  var GUEST_STATUS_CONTROL_VALUE_MAX = 80;
  var isControlObject = (value) => Object(value) === value && !Array.isArray(value);
  var hasOnlyKeys = (value, keys) => Object.keys(value).every((key) => keys.includes(key));
  var isLabel = (value) => String(value) === value && value.length >= 1 && value.length <= GUEST_STATUS_CONTROL_LABEL_MAX;
  var isValue = (value) => String(value) === value && value.length >= 1 && value.length <= GUEST_STATUS_CONTROL_VALUE_MAX;
  var isGuestStatusControls = (controls) => {
    if (!Array.isArray(controls) || controls.length > GUEST_STATUS_CONTROLS_MAX)
      return false;
    const ids = /* @__PURE__ */ new Set();
    for (const control of controls) {
      if (!isControlObject(control) || !GUEST_STATUS_CONTROL_ID.test(control.id) || !isLabel(control.label))
        return false;
      if (control.disabled !== void 0 && control.disabled !== true && control.disabled !== false)
        return false;
      if (ids.has(control.id))
        return false;
      ids.add(control.id);
      if (control.kind === "button") {
        if (!hasOnlyKeys(control, ["kind", "id", "label", "disabled"]))
          return false;
        continue;
      }
      if (control.kind !== "select" || !hasOnlyKeys(control, ["kind", "id", "label", "value", "options", "disabled"]))
        return false;
      if (!isValue(control.value) || !Array.isArray(control.options) || control.options.length < 1 || control.options.length > GUEST_STATUS_CONTROL_OPTIONS_MAX)
        return false;
      const values = /* @__PURE__ */ new Set();
      for (const option of control.options) {
        if (!isControlObject(option) || !hasOnlyKeys(option, ["value", "label"]) || !isValue(option.value) || !isLabel(option.label) || values.has(option.value))
          return false;
        values.add(option.value);
      }
      if (!values.has(control.value))
        return false;
    }
    return true;
  };

  // node_modules/@openchamber/sdk/dist/manifest.js
  var GUEST_PROVIDER_LOGO_BYTES_MAX = 1024 * 1024;
  var TRACKER_URL_TOKENS = ["{id}", "{segment}", "{segments+}"];
  var TRACKER_URL_TOKEN_SET = new Set(TRACKER_URL_TOKENS);

  // node_modules/@openchamber/sdk/dist/session-events.js
  var GUEST_SESSION_EVENT_TYPES = [
    "turn-finished",
    "turn-failed",
    "permission-asked",
    "question-asked",
    "turn-started",
    "session-created",
    "session-archived",
    "session-deleted"
  ];
  var SESSION_EVENTS_IDLE_MS = 10 * 6e4;
  var EVENT_TYPES = new Set(GUEST_SESSION_EVENT_TYPES);

  // node_modules/@openchamber/sdk/dist/service-host.js
  var SERVICE_SCHEDULE_IDLE_MS = 10 * 6e4;
  var MENTIONS_IDLE_MS = 10 * 6e4;

  // node_modules/@openchamber/sdk/dist/file-editor.js
  var GUEST_FILE_EDITOR_CONTENT_MAX = 2e7;
  var GUEST_FILE_EDITOR_VERSION_MAX = 256;
  var fileEditorPayloadSize = (value) => "bytes" in value ? value.bytes.byteLength : value.content.length;
  var sameFileEditorDocument = (left, right) => {
    if (left.path !== right.path || left.readOnly !== right.readOnly)
      return false;
    if (left.encoding === "text" || right.encoding === "text") {
      return left.encoding === "text" && right.encoding === "text" && left.content === right.content;
    }
    if (left.bytes.byteLength !== right.bytes.byteLength)
      return false;
    for (let index = 0; index < left.bytes.byteLength; index += 1) {
      if (left.bytes[index] !== right.bytes[index])
        return false;
    }
    return true;
  };

  // node_modules/@openchamber/sdk/dist/model-picker.js
  var GUEST_MODEL_PROVIDER_ID_MAX = 128;
  var GUEST_MODEL_ID_MAX = 256;
  var GUEST_MODEL_PICK_TIMEOUT_MS = 864e5;
  var isBoundedText = (value, max) => String(value) === value && value.length > 0 && value.length <= max;
  var isGuestModelRef = (value) => value !== null && value !== void 0 && Object(value) === value && isBoundedText(value.providerID, GUEST_MODEL_PROVIDER_ID_MAX) && isBoundedText(value.modelID, GUEST_MODEL_ID_MAX);
  var isPickModelResult = (value) => Boolean(value && "model" in value && (value.model === null || isGuestModelRef(value.model)));
  var guestModelPickerCalls = (send, nextId2, refuse, hostHasPicker) => ({
    pickModel: async (request = {}) => {
      if (!hostHasPicker())
        return refuse("UNSUPPORTED", "This OpenChamber cannot show its model picker to extensions.");
      const current = request.current;
      if (current !== void 0 && !isGuestModelRef(current))
        return refuse("HOST_REJECTED", "current needs a providerID and a modelID.");
      const result = await send({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "pick-model",
        id: nextId2(),
        payload: current ? { current: { providerID: current.providerID, modelID: current.modelID } } : {}
      }, GUEST_MODEL_PICK_TIMEOUT_MS);
      if (!isPickModelResult(result))
        return refuse("HOST_REJECTED", "Host did not return a model choice.");
      return result.model;
    }
  });

  // node_modules/@openchamber/sdk/dist/notify.js
  var GUEST_NOTIFY_TITLE_MAX = 120;
  var GUEST_NOTIFY_BODY_MAX = 500;
  var GUEST_NOTIFY_TAG_MAX = 128;
  var isGuestNotifyResult = (value) => Boolean(value && "delivered" in value && (value.delivered === true || value.delivered === false && "reason" in value && value.reason === "extension-disabled"));
  var guestNotifyCalls = (send, nextId2, refuse, hostSupportsNotify) => ({
    notify: async (payload) => {
      if (!hostSupportsNotify()) {
        return refuse("UNSUPPORTED", "This host does not support extension notifications.");
      }
      const title = payload.title.trim();
      if (!title || title.length > GUEST_NOTIFY_TITLE_MAX) {
        return refuse("HOST_REJECTED", `Notification title must contain 1 to ${GUEST_NOTIFY_TITLE_MAX} characters.`);
      }
      const next = { title };
      if (payload.body !== void 0) {
        const body = payload.body.trim();
        if (!body || body.length > GUEST_NOTIFY_BODY_MAX) {
          return refuse("HOST_REJECTED", `Notification body must contain 1 to ${GUEST_NOTIFY_BODY_MAX} characters.`);
        }
        next.body = body;
      }
      if (payload.tag !== void 0) {
        const tag = payload.tag.trim();
        if (!tag || tag.length > GUEST_NOTIFY_TAG_MAX) {
          return refuse("HOST_REJECTED", `Notification tag must contain 1 to ${GUEST_NOTIFY_TAG_MAX} characters.`);
        }
        next.tag = tag;
      }
      if (payload.showWhenFocused !== void 0) {
        next.showWhenFocused = payload.showWhenFocused;
      }
      const result = await send({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "notify",
        id: nextId2(),
        payload: next
      });
      if (!isGuestNotifyResult(result)) {
        return refuse("HOST_REJECTED", "Host did not return a notification result.");
      }
      return result;
    }
  });

  // node_modules/@openchamber/sdk/dist/opencode-plugin.js
  var GUEST_OPENCODE_PLUGIN_OPTIONS_MAX = 32;
  var GUEST_OPENCODE_PLUGIN_OPTION_ID = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;
  var GUEST_OPENCODE_PLUGIN_OPTIONS_BYTES_MAX = 65536;
  var RESERVED_OPTION_KEYS = /* @__PURE__ */ new Set(["prototype", "constructor"]);
  var isStringPrimitive = (value) => value !== null && value !== void 0 && Object(value) !== value && String(value) === value;
  var isBooleanPrimitive = (value) => value === true || value === false;
  var isOptionValue = (value) => isStringPrimitive(value) || Number.isFinite(value) || isBooleanPrimitive(value);
  var isSafePluginOptionKey = (key) => isStringPrimitive(key) && GUEST_OPENCODE_PLUGIN_OPTION_ID.test(key) && !RESERVED_OPTION_KEYS.has(key);
  var isPlainObject = (value) => {
    if (value === null || value === void 0 || Array.isArray(value) || Object(value) !== value)
      return false;
    const prototype = Object.getPrototypeOf(value);
    return prototype === null || prototype === Object.prototype;
  };
  var isOpenCodePluginOptionsObject = (value) => {
    if (!isPlainObject(value))
      return false;
    const entries = Object.entries(Object.getOwnPropertyDescriptors(value)).filter(([, descriptor]) => descriptor.enumerable);
    if (entries.length > GUEST_OPENCODE_PLUGIN_OPTIONS_MAX)
      return false;
    if (!entries.every(([key, descriptor]) => "value" in descriptor && isSafePluginOptionKey(key) && isOptionValue(descriptor.value))) {
      return false;
    }
    return new TextEncoder().encode(JSON.stringify(value)).byteLength <= GUEST_OPENCODE_PLUGIN_OPTIONS_BYTES_MAX;
  };
  var isOpenCodePluginOptionsUpdate = (value) => {
    if (!isPlainObject(value))
      return false;
    const descriptors = Object.entries(Object.getOwnPropertyDescriptors(value)).filter(([, descriptor]) => descriptor.enumerable);
    for (const [key, descriptor] of descriptors) {
      if (!("value" in descriptor))
        return false;
      if (key === "options") {
        if (descriptor.value !== void 0 && !isOpenCodePluginOptionsObject(descriptor.value))
          return false;
      } else if (key === "unset") {
        if (descriptor.value !== void 0) {
          if (!Array.isArray(descriptor.value) || descriptor.value.length > GUEST_OPENCODE_PLUGIN_OPTIONS_MAX)
            return false;
          if (!descriptor.value.every((entry) => isStringPrimitive(entry) && isSafePluginOptionKey(entry)))
            return false;
        }
      } else if (key === "replace") {
        if (descriptor.value !== void 0 && !isBooleanPrimitive(descriptor.value))
          return false;
      } else {
        return false;
      }
    }
    return true;
  };
  var isSecretsSet = (value) => Array.isArray(value) && value.length <= GUEST_OPENCODE_PLUGIN_OPTIONS_MAX && value.every((entry) => isStringPrimitive(entry) && isSafePluginOptionKey(entry));
  var isOpenCodePluginOptionsResult = (value) => Boolean(value && "kind" in value && value.kind === "opencode-plugin-options" && isOpenCodePluginOptionsObject(value.options) && isSecretsSet(value.secretsSet) && (value.applied === void 0 || isBooleanPrimitive(value.applied)));

  // node_modules/@openchamber/sdk/dist/opencode-plugin-client.js
  var envelope = { channel: OPENCHAMBER_SDK_CHANNEL, v: OPENCHAMBER_SDK_API_VERSION };
  var toSnapshot = (result) => result.applied === void 0 ? { options: result.options, secretsSet: result.secretsSet } : { options: result.options, secretsSet: result.secretsSet, applied: result.applied };
  var isPlainUpdateRecord = (value) => {
    if (Array.isArray(value))
      return false;
    const prototype = Object.getPrototypeOf(value);
    return prototype === null || prototype === Object.prototype;
  };
  var isStringPrimitive2 = (value) => Object(value) !== value && String(value) === value;
  var guestOpenCodePluginOptionsCalls = ({ send, nextId: nextId2, refuse, hostSupportsOptions, emit }) => {
    const listeners = /* @__PURE__ */ new Set();
    let lastSnapshot = null;
    const calls = {
      getOpenCodePluginOptions: async () => {
        if (!hostSupportsOptions()) {
          return refuse("UNSUPPORTED", "This OpenChamber does not support OpenCode plugin options.");
        }
        const result = await send({
          ...envelope,
          type: "opencode-plugin-options-get",
          id: nextId2()
        });
        if (!isOpenCodePluginOptionsResult(result)) {
          return refuse("HOST_REJECTED", "Host did not return OpenCode plugin options.");
        }
        return toSnapshot(result);
      },
      setOpenCodePluginOptions: async (options, update) => {
        if (!hostSupportsOptions()) {
          return refuse("UNSUPPORTED", "This OpenChamber does not support OpenCode plugin options.");
        }
        if (!isOpenCodePluginOptionsObject(options)) {
          return refuse("HOST_REJECTED", "Plugin options must be a bounded JSON object with safe keys.");
        }
        const payload = { options };
        if (update !== void 0) {
          if (update === null || Object(update) !== update || !isPlainUpdateRecord(update)) {
            return refuse("HOST_REJECTED", "Plugin options update settings must be a plain object.");
          }
          const updateEntries = Object.entries(Object.getOwnPropertyDescriptors(update)).filter(([, descriptor]) => descriptor.enumerable);
          for (const [key, descriptor] of updateEntries) {
            if (!("value" in descriptor) || key !== "unset" && key !== "replace") {
              return refuse("HOST_REJECTED", "Plugin options update only supports unset and replace.");
            }
          }
          if (update.unset !== void 0)
            payload.unset = update.unset;
          if (update.replace !== void 0)
            payload.replace = update.replace;
        }
        if (!isOpenCodePluginOptionsUpdate(payload)) {
          return refuse("HOST_REJECTED", "Plugin options update is invalid.");
        }
        const result = await send({
          ...envelope,
          type: "opencode-plugin-options-set",
          id: nextId2(),
          payload
        });
        if (!isOpenCodePluginOptionsResult(result)) {
          return refuse("HOST_REJECTED", "Host did not return updated OpenCode plugin options.");
        }
        return toSnapshot(result);
      },
      onOpenCodePluginOptions: (listener) => {
        listeners.add(listener);
        if (lastSnapshot)
          listener(lastSnapshot);
        return () => {
          listeners.delete(listener);
        };
      }
    };
    return {
      calls,
      push: ({ payload }) => {
        if (!isOpenCodePluginOptionsObject(payload.options) || !Array.isArray(payload.secretsSet) || !payload.secretsSet.every((entry) => isStringPrimitive2(entry) && isSafePluginOptionKey(entry))) {
          return;
        }
        const snapshot = payload.applied === void 0 ? { options: payload.options, secretsSet: payload.secretsSet } : { options: payload.options, secretsSet: payload.secretsSet, applied: payload.applied };
        lastSnapshot = snapshot;
        emit(listeners, snapshot);
      },
      dispose: () => {
        listeners.clear();
        lastSnapshot = null;
      }
    };
  };

  // node_modules/@openchamber/sdk/dist/host-ready.js
  var guestReadyCalls = (listeners, lastReady) => {
    const onReady = (listener) => {
      listeners.add(listener);
      const ready = lastReady();
      if (ready)
        listener(ready);
      return () => {
        listeners.delete(listener);
      };
    };
    const onLocale = (listener) => {
      let delivered = null;
      return onReady((context) => {
        if (context.locale === delivered)
          return;
        delivered = context.locale;
        listener(context.locale);
      });
    };
    return { onReady, onLocale };
  };

  // node_modules/@openchamber/sdk/dist/popover.js
  var GUEST_POPOVER_ID = /^[A-Za-z0-9_-]{1,80}$/;
  var GUEST_POPOVER_COORDINATE_MAX = 1e5;
  var GUEST_POPOVER_WIDTH_MIN = 160;
  var GUEST_POPOVER_WIDTH_MAX = 640;
  var GUEST_POPOVER_HEIGHT_MIN = 48;
  var GUEST_POPOVER_HEIGHT_MAX = 480;
  var GUEST_POPOVER_DATA_MAX = 16e3;
  var GUEST_POPOVER_DATA_DEPTH_MAX = 32;
  var GUEST_POPOVER_SIDES = ["left", "right", "top", "bottom"];
  var hasBoundedJsonTree = (value, depth = 0, budget = { remaining: GUEST_POPOVER_DATA_MAX }) => {
    if (--budget.remaining < 0 || depth >= GUEST_POPOVER_DATA_DEPTH_MAX)
      return false;
    if (value === null)
      return true;
    const children = Array.isArray(value) ? value : Object(value) === value ? Object.values(value) : [];
    for (const item of children) {
      if (!hasBoundedJsonTree(item, depth + 1, budget))
        return false;
    }
    return true;
  };
  var isFiniteJson = (value) => {
    if (value === null || value === true || value === false)
      return true;
    if (Array.isArray(value))
      return Object.keys(value).every((key) => /^(0|[1-9]\d*)$/.test(key) && Number(key) < value.length) && value.every(isFiniteJson);
    if (Object(value) === value) {
      const prototype = Object.getPrototypeOf(value);
      return (prototype === null || prototype === Object.prototype) && Object.values(value).every(isFiniteJson);
    }
    return String(value) === value || Number.isFinite(value);
  };
  var isGuestPopoverRequest = (request) => {
    try {
      if (String(request.id) !== request.id || !GUEST_POPOVER_ID.test(request.id) || !Number.isFinite(request.anchor.x) || Math.abs(request.anchor.x) > GUEST_POPOVER_COORDINATE_MAX || !Number.isFinite(request.anchor.y) || Math.abs(request.anchor.y) > GUEST_POPOVER_COORDINATE_MAX || !Number.isFinite(request.anchor.width) || !Number.isFinite(request.anchor.height) || request.anchor.width <= 0 || request.anchor.height <= 0 || request.anchor.width > GUEST_POPOVER_COORDINATE_MAX || request.anchor.height > GUEST_POPOVER_COORDINATE_MAX || !Number.isInteger(request.width) || request.width < GUEST_POPOVER_WIDTH_MIN || request.width > GUEST_POPOVER_WIDTH_MAX || !Number.isInteger(request.height) || request.height < GUEST_POPOVER_HEIGHT_MIN || request.height > GUEST_POPOVER_HEIGHT_MAX || request.side !== void 0 && !GUEST_POPOVER_SIDES.includes(request.side) || request.focus !== void 0 && request.focus !== true && request.focus !== false || !hasBoundedJsonTree(request.data) || !isFiniteJson(request.data))
        return false;
      return JSON.stringify(request.data).length <= GUEST_POPOVER_DATA_MAX;
    } catch {
      return false;
    }
  };

  // node_modules/@openchamber/sdk/dist/navigation.js
  var GUEST_COMMIT_SHA = /^[0-9a-f]{7,64}$/i;
  var isGuestCommitSha = (value) => GUEST_COMMIT_SHA.test(value);
  var GUEST_WALKTHROUGH_BASE_MAX = 255;
  var guestNavigationCalls = (request, nextId2, refuse) => ({
    openSurface: (surfaceId, options) => request({
      channel: OPENCHAMBER_SDK_CHANNEL,
      v: OPENCHAMBER_SDK_API_VERSION,
      type: "open-surface",
      id: nextId2(),
      payload: options === void 0 ? { surfaceId } : { surfaceId, options }
    }),
    openCommit: (sha) => isGuestCommitSha(sha) ? request({ channel: OPENCHAMBER_SDK_CHANNEL, v: OPENCHAMBER_SDK_API_VERSION, type: "open-commit", id: nextId2(), payload: { sha } }) : refuse("Commit id must be 7 to 64 hex characters."),
    openWalkthrough: ({ base }) => {
      const trimmed = base.trim();
      if (!trimmed || trimmed.length > GUEST_WALKTHROUGH_BASE_MAX)
        return refuse(`Base must contain 1 to ${GUEST_WALKTHROUGH_BASE_MAX} characters.`);
      return request({ channel: OPENCHAMBER_SDK_CHANNEL, v: OPENCHAMBER_SDK_API_VERSION, type: "open-walkthrough", id: nextId2(), payload: { base: trimmed } });
    }
  });

  // node_modules/@openchamber/sdk/dist/page-dirty.js
  var GUEST_PAGE_DIRTY_REASON_MAX = 200;
  var isUnsafeReasonCode = (code) => code <= 31 || code >= 127 && code <= 159 || code === 1564 || code === 8206 || code === 8207 || code >= 8234 && code <= 8238 || code >= 8294 && code <= 8297;
  var normalizePageDirtyReason = (value) => {
    if (value === void 0 || String(value) !== value)
      return void 0;
    let scrubbed = "";
    for (let index = 0; index < value.length; index += 1) {
      const code = value.charCodeAt(index);
      scrubbed += isUnsafeReasonCode(code) ? " " : value[index];
    }
    const cleaned = scrubbed.replace(/\s+/g, " ").trim().slice(0, GUEST_PAGE_DIRTY_REASON_MAX).trim();
    return cleaned.length > 0 ? cleaned : void 0;
  };
  var normalizePageDirtyState = (state2) => {
    if (!state2.dirty)
      return { dirty: false };
    const reason = normalizePageDirtyReason(state2.reason);
    return reason ? { dirty: true, reason } : { dirty: true };
  };
  var createPageDirtyClient = (options) => {
    let pending = null;
    let lastSent = null;
    const transmit = (normalized) => {
      if (!options.canPost() || !options.isSupported())
        return;
      if (lastSent && lastSent.dirty === normalized.dirty && lastSent.reason === normalized.reason)
        return;
      lastSent = { dirty: normalized.dirty, reason: normalized.reason };
      options.post({ ...options.envelope, type: "page-dirty", payload: normalized });
    };
    return {
      report: (state2) => {
        if (!options.canPost() || !state2 || state2.dirty !== true && state2.dirty !== false)
          return;
        const normalized = normalizePageDirtyState(state2);
        if (!options.hasReady()) {
          pending = normalized;
          return;
        }
        transmit(normalized);
      },
      onReady: (supported) => {
        if (!supported) {
          pending = null;
          lastSent = null;
          return;
        }
        if (pending !== null) {
          const queued = pending;
          pending = null;
          transmit(queued);
        }
      },
      dispose: () => {
        pending = null;
        lastSent = null;
      }
    };
  };

  // node_modules/@openchamber/sdk/dist/contract.js
  var GUEST_BLOCK_ANSWER_MAX = 2e3;
  var GUEST_FILE_STAT_KINDS = ["file", "directory", "other", "missing"];
  var isStartSessionResult = (value) => Boolean(value && "sessionId" in value);
  var isPromptResult = (value) => Boolean(value && "sent" in value && !("sessionId" in value));
  var GUEST_TOAST_MAX = 500;
  var GUEST_CLIPBOARD_TEXT_MAX = 32e3;
  var GUEST_COMPOSE_TEXT_MAX = 16e3;
  var GUEST_ATTACH_ID_MAX = 128;
  var GUEST_ATTACH_TITLE_MAX = 200;
  var GUEST_ATTACH_URL_MAX = 2e3;
  var GUEST_ATTACH_TEXT_MAX = 16e3;
  var GUEST_ATTACH_AUTHOR_MAX = 80;
  var GUEST_ATTACH_BRANCH_MAX = 200;
  var GUEST_ATTACH_DATA_MAX = 16e3;
  var GUEST_REQUEST_PATH_MAX = 2e3;
  var GUEST_REQUEST_TIMEOUT_MS = 2e4;
  var GUEST_FILE_PATH_MAX = 1024;
  var GUEST_FILE_CONTENT_MAX = 2e6;
  var GUEST_GENERATE_PROMPT_MAX = 64e3;
  var GUEST_GENERATE_SYSTEM_MAX = 8e3;
  var GUEST_GENERATE_OUTPUT_TOKENS_MAX = 4e3;
  var GUEST_GENERATE_TIMEOUT_MS = 96e4;
  var GUEST_GENERATE_LATE_KEEP_MS = 60 * 6e4;
  var GUEST_BADGE_MAX = 999;
  var GUEST_FRAME_HEIGHT_MAX = 1e4;
  var GUEST_RESOLVE_ERROR_MAX = 500;
  var GUEST_TRACKER_ID_MAX = 1024;
  var GUEST_TRACKER_QUERY_MAX = 512;
  var GUEST_TRACKER_CURSOR_MAX = 2048;
  var GUEST_TRACKER_STATE_MAX = 32;
  var GUEST_TRACKER_TIMEOUT_MS = 12e4;
  var HOST_REQUEST_ERROR_CODES = [
    "HOST_UNAVAILABLE",
    "HOST_TIMEOUT",
    "HOST_REJECTED",
    "DISCONNECTED",
    "DISABLED",
    "BAD_PATH",
    "NO_INTEGRATION",
    "NO_SERVICE",
    "SERVICE_FAILED",
    "REQUEST_FAILED",
    "RESPONSE_TOO_LARGE",
    "NO_SESSION",
    "SESSION_BUSY",
    "NOT_GRANTED",
    "NO_DIRECTORY",
    "NOT_FOUND",
    "FILE_TOO_LARGE",
    "DENIED",
    "NO_MODEL",
    "MODEL_FAILED",
    "TOO_MANY_NOTIFICATIONS",
    "UNSUPPORTED"
  ];
  var SERVICE_STATUS_VALUES = ["stopped", "starting", "ready", "failed"];
  var hostRequestErrorCodeSet = new Set(HOST_REQUEST_ERROR_CODES);
  var isHostRequestErrorCode = (value) => hostRequestErrorCodeSet.has(value);
  var resolveHostRequestErrorCode = (value) => value && isHostRequestErrorCode(value) ? value : "HOST_REJECTED";
  var isJsonValue = (value) => {
    if (value === void 0)
      return false;
    if (value === null || value === true || value === false)
      return true;
    if (String(value) === value)
      return true;
    if (Number(value) === value)
      return Number.isFinite(value);
    if (Array.isArray(value))
      return value.every(isJsonValue);
    if (Object(value) === value)
      return Object.values(value).every(isJsonValue);
    return false;
  };
  var isAttachData = (value) => isJsonValue(value) && JSON.stringify(value).length <= GUEST_ATTACH_DATA_MAX;
  var clampBranch = (value) => value?.trim().slice(0, GUEST_ATTACH_BRANCH_MAX) ?? "";
  var clampAttachRequest = (request) => {
    const id = request.id.trim().slice(0, GUEST_ATTACH_ID_MAX);
    const title = request.title.trim().slice(0, GUEST_ATTACH_TITLE_MAX);
    const url = request.url.trim().slice(0, GUEST_ATTACH_URL_MAX);
    const text = request.text?.trim().slice(0, GUEST_ATTACH_TEXT_MAX);
    const author = request.author?.trim().slice(0, GUEST_ATTACH_AUTHOR_MAX);
    const kind = request.kind === "pull" ? "pull" : "issue";
    const next = {
      providerId: request.providerId.trim(),
      id,
      title: title || id,
      url,
      kind
    };
    if (text) {
      next.text = text;
    }
    if (author) {
      next.author = author;
    }
    if (kind === "pull") {
      const head = clampBranch(request.branches?.head);
      const base = clampBranch(request.branches?.base);
      if (head && base) {
        next.branches = { head, base };
      }
    }
    if (isAttachData(request.data)) {
      next.data = request.data;
    }
    return next;
  };
  var clampStartSessionRequest = (request) => {
    const next = clampAttachRequest(request);
    if (request.projectId)
      next.projectId = request.projectId;
    if (request.navigation)
      next.navigation = request.navigation;
    if (request.worktree) {
      next.worktree = request.worktree;
    }
    return next;
  };
  var clampPromptRequest = (request) => {
    const next = {
      text: request.text.trim().slice(0, GUEST_COMPOSE_TEXT_MAX)
    };
    if (request.send) {
      next.send = true;
    }
    return next;
  };
  var clampBadgeCount = (count) => {
    if (count === null || !Number.isFinite(count))
      return null;
    return Math.min(GUEST_BADGE_MAX, Math.max(0, Math.round(count)));
  };
  var clampFrameHeight = (height) => {
    if (!Number.isFinite(height))
      return 0;
    return Math.min(GUEST_FRAME_HEIGHT_MAX, Math.max(0, Math.ceil(height)));
  };
  var isGuestFilePath = (value) => value.length > 0 && value.length <= GUEST_FILE_PATH_MAX && !value.includes("\0") && !value.includes("\\");
  var isGuestRequestPath = (value) => {
    if (!value.startsWith("/") || value.includes("\0") || value.includes("\\") || value.includes("://")) {
      return false;
    }
    if (value.length > GUEST_REQUEST_PATH_MAX) {
      return false;
    }
    const segments = value.split("/");
    return !segments.some((segment) => segment === "." || segment === "..");
  };
  var serviceStatusSet = new Set(SERVICE_STATUS_VALUES);
  var isServiceStatusResult = (value) => Boolean(value && "status" in value && serviceStatusSet.has(String(value.status)) && !("body" in value));
  var isFileReadResult = (value) => Boolean(value && "content" in value && String(value.content) === value.content);
  var isFileWriteResult = (value) => Boolean(value && "written" in value && value.written === true);
  var isFileListResult = (value) => Boolean(value && "entries" in value && Array.isArray(value.entries));
  var fileStatKindSet = new Set(GUEST_FILE_STAT_KINDS);
  var isFileStatResult = (value) => Boolean(value && "kind" in value && "size" in value && fileStatKindSet.has(String(value.kind)) && Number.isFinite(value.size));
  var isGenerateResult = (value) => Boolean(value && "text" in value && String(value.text) === value.text && !("status" in value));
  var HOST_PUSH_TYPES = /* @__PURE__ */ new Set([
    "workspace",
    "shells",
    "knowledge",
    "workflow-runs",
    "ready",
    "directory",
    "session",
    "connection",
    "settings",
    "opencode-plugin-options",
    "session-lifecycle",
    "item",
    "resolve",
    "action",
    "service-event",
    "status-control-event",
    "popover-closed",
    "file-open",
    "file-snapshot",
    "file-saved",
    "generate-late",
    "microphone-audio",
    "microphone-ended"
  ]);
  var asWireRecord = (data) => Object(data) === data ? data : null;
  var isNonEmptyString = (value) => String(value) === value && value.length > 0;
  var readResultMessage = (wire) => {
    if (!isNonEmptyString(wire.id))
      return null;
    if (wire.ok === true) {
      const message = {
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "result",
        id: wire.id,
        ok: true
      };
      if (Object(wire.payload) === wire.payload) {
        message.payload = wire.payload;
      }
      return message;
    }
    if (wire.ok === false && isNonEmptyString(wire.error)) {
      return {
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "result",
        id: wire.id,
        ok: false,
        error: wire.error,
        code: resolveHostRequestErrorCode(isNonEmptyString(wire.code) ? wire.code : void 0)
      };
    }
    return null;
  };
  var readHostMessage = (data) => {
    const wire = asWireRecord(data);
    if (!wire || wire.channel !== OPENCHAMBER_SDK_CHANNEL || wire.v !== OPENCHAMBER_SDK_API_VERSION)
      return null;
    if (wire.type === "result")
      return readResultMessage(wire);
    if (!HOST_PUSH_TYPES.has(String(wire.type)) || Object(wire.payload) !== wire.payload)
      return null;
    return wire;
  };

  // node_modules/@openchamber/sdk/dist/session-links.js
  var guestSessionLinkCalls = (request, nextId2, refuse, hostSupportsTargets) => {
    const envelope4 = { channel: OPENCHAMBER_SDK_CHANNEL, v: OPENCHAMBER_SDK_API_VERSION };
    const badTarget = (sessionId) => sessionId !== void 0 && (!sessionId.trim() || sessionId.length > 1024);
    const unsupported = () => refuse("UNSUPPORTED", "This OpenChamber cannot target a session or remove a link.");
    return {
      sessionLink: (payload) => {
        if (badTarget(payload.sessionId))
          return refuse("HOST_REJECTED", "Identity must contain 1 to 1024 characters.");
        if (payload.sessionId !== void 0 && !hostSupportsTargets())
          return unsupported();
        return request({ ...envelope4, type: "session-link", id: nextId2(), payload: { ...clampAttachRequest(payload), sessionId: payload.sessionId } });
      },
      sessionUnlink: ({ url, sessionId }) => {
        if (badTarget(sessionId))
          return refuse("HOST_REJECTED", "Identity must contain 1 to 1024 characters.");
        if (!hostSupportsTargets())
          return unsupported();
        const address = url.trim().slice(0, GUEST_ATTACH_URL_MAX);
        if (!address)
          return refuse("BAD_PATH", "A link URL is required.");
        return request({ ...envelope4, type: "session-unlink", id: nextId2(), payload: { url: address, sessionId } });
      }
    };
  };

  // node_modules/@openchamber/sdk/dist/service-bytes.js
  var GUEST_SERVICE_BYTES_MAX = 67108864;
  var GUEST_SERVICE_BYTES_TIMEOUT_MS = 3e5;
  var isGuestRequestResult = (value) => Boolean(value && "status" in value && "body" in value && Number.isInteger(value.status));
  var isGuestServiceBytesResult = (value) => Boolean(value && "status" in value && "bytes" in value && Number.isInteger(value.status) && value.bytes instanceof Uint8Array);
  var guestServiceRequestCall = (send, nextId2, refuse, rejectBadPath2, hostMovesBytes) => {
    async function serviceRequest(payload) {
      if (!isGuestRequestPath(payload.path))
        return rejectBadPath2();
      const wantsBytes = payload.responseType === "bytes";
      const binary2 = payload.bytes !== void 0 || wantsBytes;
      if (binary2 && !hostMovesBytes()) {
        return refuse("UNSUPPORTED", "This OpenChamber cannot move bytes between a panel and its service.");
      }
      if (payload.bytes !== void 0) {
        if (!(payload.bytes instanceof Uint8Array) || payload.body !== void 0 || payload.method === "GET") {
          return refuse("HOST_REJECTED", "Send bytes as a Uint8Array, without a body, on a method other than GET.");
        }
        if (payload.bytes.byteLength > GUEST_SERVICE_BYTES_MAX) {
          return refuse("FILE_TOO_LARGE", `Bytes are over ${GUEST_SERVICE_BYTES_MAX}.`);
        }
      }
      const message = {
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "service-request",
        id: nextId2(),
        payload
      };
      const result = await (binary2 ? send(message, GUEST_SERVICE_BYTES_TIMEOUT_MS) : send(message));
      if (wantsBytes) {
        if (isGuestServiceBytesResult(result))
          return result;
      } else if (isGuestRequestResult(result)) {
        return result;
      }
      return refuse("HOST_REJECTED", "Host service request result was empty.");
    }
    return serviceRequest;
  };

  // node_modules/@openchamber/sdk/dist/project-icon.js
  var isGuestProjectIcon = (value) => {
    if (!value || Object(value) !== value)
      return false;
    const icon2 = value;
    if (icon2.kind === "image") {
      const mime = String(icon2.mime);
      const dataUrl = String(icon2.dataUrl);
      const background = icon2.background === null ? null : String(icon2.background);
      return mime === icon2.mime && mime.length > 0 && dataUrl === icon2.dataUrl && dataUrl.startsWith("data:") && (background === null || background === icon2.background);
    }
    if (icon2.kind === "symbol") {
      const symbol = String(icon2.symbol);
      const color = icon2.color === null ? null : String(icon2.color);
      return symbol === icon2.symbol && symbol.length > 0 && (color === null || color === icon2.color);
    }
    return false;
  };

  // node_modules/@openchamber/sdk/dist/workspace-client.js
  var guestWorkspaceCalls = (send, nextId2, requireIdentity2, refuse) => {
    const envelope4 = { channel: OPENCHAMBER_SDK_CHANNEL, v: OPENCHAMBER_SDK_API_VERSION };
    const readWorkspace = async (query) => {
      if (query.kind !== "projects")
        requireIdentity2(query.projectId);
      const result = await send({ ...envelope4, type: "workspace-read", id: nextId2(), payload: query });
      if (!result || !("kind" in result) || !("state" in result) || result.kind !== query.kind)
        return refuse("Host did not return workspace data.");
      return result;
    };
    return {
      listProjects: async () => {
        const result = await readWorkspace({ kind: "projects" });
        if (result.kind !== "projects")
          return refuse("Expected projects.");
        return result;
      },
      getProjectIcon: async (projectId) => {
        requireIdentity2(projectId);
        const result = await send({ ...envelope4, type: "project-icon", id: nextId2(), payload: { projectId } });
        if (!isGuestProjectIcon(result))
          return refuse("Host did not return a project icon.");
        return result;
      },
      listWorktrees: async (projectId) => {
        const result = await readWorkspace({ kind: "worktrees", projectId });
        if (result.kind !== "worktrees")
          return refuse("Expected worktrees.");
        return result;
      },
      listSessions: async (projectId) => {
        const result = await readWorkspace({ kind: "sessions", projectId });
        if (result.kind !== "sessions")
          return refuse("Expected sessions.");
        return result;
      }
    };
  };

  // node_modules/@openchamber/sdk/dist/knowledge-client.js
  var envelope2 = { channel: OPENCHAMBER_SDK_CHANNEL, v: OPENCHAMBER_SDK_API_VERSION };
  var isCount = (value) => Number.isSafeInteger(value) && value >= 0;
  var validSnapshot = (snapshot) => Array.isArray(snapshot.plans) && Array.isArray(snapshot.todos) && isCount(snapshot.plansTotal) && isCount(snapshot.todosTotal) && (snapshot.complete === true || snapshot.complete === false) && ["ready", "loading", "error"].includes(snapshot.state);
  var guestKnowledgeCalls = ({ send, post, nextId: nextId2, isDisposed, emit }) => {
    const listeners = /* @__PURE__ */ new Map();
    const calls = {
      listKnowledge: async (projectId, options) => {
        requireIdentity(projectId, GUEST_KNOWLEDGE_ID_MAX);
        const { plansOffset, todosOffset } = options ?? {};
        if ([plansOffset, todosOffset].some((offset) => offset !== void 0 && !isCount(offset))) {
          throw new HostRequestError("HOST_REJECTED", "Knowledge offsets must be non-negative safe integers.");
        }
        const result = await send({ ...envelope2, type: "knowledge-list", id: nextId2(), payload: { projectId, plansOffset, todosOffset } });
        if (!result || !("kind" in result) || result.kind !== "knowledge" || result.projectId !== projectId || !validSnapshot(result)) {
          throw new HostRequestError("HOST_REJECTED", "Host did not return project knowledge.");
        }
        return result;
      },
      onKnowledge: async (projectId, listener) => {
        requireIdentity(projectId, GUEST_KNOWLEDGE_ID_MAX);
        const subscriptionId = nextId2();
        const unsubscribe = () => {
          if (!listeners.delete(subscriptionId) || isDisposed())
            return;
          post({ ...envelope2, type: "knowledge-unsubscribe", id: nextId2(), payload: { subscriptionId } });
        };
        listeners.set(subscriptionId, (snapshot) => {
          if (snapshot?.kind === "knowledge" && snapshot.projectId === projectId && validSnapshot(snapshot))
            listener(snapshot);
        });
        try {
          await send({ ...envelope2, type: "knowledge-subscribe", id: nextId2(), payload: { subscriptionId, projectId } });
        } catch (error) {
          unsubscribe();
          throw error;
        }
        return unsubscribe;
      },
      readKnowledgePlan: async (projectId, planId) => {
        requireIdentity(projectId, GUEST_KNOWLEDGE_ID_MAX);
        requireIdentity(planId, GUEST_KNOWLEDGE_ID_MAX);
        const result = await send({ ...envelope2, type: "knowledge-read-plan", id: nextId2(), payload: { projectId, planId } });
        if (!result || !("id" in result) || result.id !== planId || !("title" in result) || String(result.title) !== result.title || !("body" in result) || String(result.body) !== result.body) {
          throw new HostRequestError("HOST_REJECTED", "Host did not return a project plan.");
        }
        return { id: result.id, title: result.title, body: result.body };
      },
      openKnowledgePlan: async (projectId, planId) => {
        requireIdentity(projectId, GUEST_KNOWLEDGE_ID_MAX);
        requireIdentity(planId, GUEST_KNOWLEDGE_ID_MAX);
        await send({ ...envelope2, type: "knowledge-open-plan", id: nextId2(), payload: { projectId, planId } });
      }
    };
    return {
      calls,
      push: ({ payload }) => {
        const listener = listeners.get(payload.subscriptionId);
        if (listener)
          emit([listener], payload.snapshot);
      },
      dispose: () => {
        for (const subscriptionId of listeners.keys()) {
          post({ ...envelope2, type: "knowledge-unsubscribe", id: nextId2(), payload: { subscriptionId } });
        }
        listeners.clear();
      }
    };
  };

  // node_modules/@openchamber/sdk/dist/workflows-client.js
  var envelope3 = { channel: OPENCHAMBER_SDK_CHANNEL, v: OPENCHAMBER_SDK_API_VERSION };
  var snapshotFor = (value, sessionId) => Boolean(value && "kind" in value && value.kind === "workflow-runs" && value.sessionId === sessionId && Array.isArray(value.runs) && Number.isSafeInteger(value.runsTotal) && value.runsTotal >= 0 && (value.complete === true || value.complete === false) && ["loading", "ready", "error", "unavailable"].includes(value.state));
  var guestWorkflowsCalls = ({ send, post, nextId: nextId2, isDisposed, emit }) => {
    const listeners = /* @__PURE__ */ new Map();
    const postUnsubscribe = (subscriptionId) => post({
      ...envelope3,
      type: "workflow-runs-unsubscribe",
      id: nextId2(),
      payload: { subscriptionId }
    });
    const calls = {
      listWorkflowRuns: async (sessionId, options) => {
        requireIdentity(sessionId, GUEST_WORKFLOW_ID_MAX);
        const { runsOffset } = options ?? {};
        if (runsOffset !== void 0 && (!Number.isSafeInteger(runsOffset) || runsOffset < 0)) {
          throw new HostRequestError("HOST_REJECTED", "Workflow run offset must be a non-negative safe integer.");
        }
        const result = await send({ ...envelope3, type: "workflow-runs-list", id: nextId2(), payload: { sessionId, runsOffset } });
        if (!snapshotFor(result, sessionId)) {
          throw new HostRequestError("HOST_REJECTED", "Host did not return workflow runs for that session.");
        }
        return result;
      },
      onWorkflowRuns: async (sessionId, listener) => {
        requireIdentity(sessionId, GUEST_WORKFLOW_ID_MAX);
        const subscriptionId = nextId2();
        const unsubscribe = () => {
          if (listeners.delete(subscriptionId) && !isDisposed())
            postUnsubscribe(subscriptionId);
        };
        listeners.set(subscriptionId, { sessionId, listener });
        try {
          await send({ ...envelope3, type: "workflow-runs-subscribe", id: nextId2(), payload: { subscriptionId, sessionId } });
        } catch (error) {
          unsubscribe();
          throw error;
        }
        return unsubscribe;
      },
      openWorkflowRun: async (sessionId, runId) => {
        requireIdentity(sessionId, GUEST_WORKFLOW_ID_MAX);
        requireIdentity(runId, GUEST_WORKFLOW_ID_MAX);
        await send({ ...envelope3, type: "workflow-run-open", id: nextId2(), payload: { sessionId, runId } });
      }
    };
    return {
      calls,
      push: ({ payload }) => {
        const entry = listeners.get(payload.subscriptionId);
        if (!entry || !snapshotFor(payload.snapshot, entry.sessionId))
          return;
        if (payload.terminal === true)
          listeners.delete(payload.subscriptionId);
        emit([entry.listener], payload.snapshot);
      },
      dispose: () => {
        for (const subscriptionId of listeners.keys())
          postUnsubscribe(subscriptionId);
        listeners.clear();
      }
    };
  };

  // node_modules/@openchamber/sdk/dist/host-read-client.js
  var guestReadCalls = (transport) => {
    const knowledge = guestKnowledgeCalls(transport);
    const workflows = guestWorkflowsCalls(transport);
    return {
      calls: { ...knowledge.calls, ...workflows.calls },
      push: (message) => {
        if (message.type === "knowledge")
          knowledge.push(message);
        else
          workflows.push(message);
      },
      dispose: () => {
        knowledge.dispose();
        workflows.dispose();
      }
    };
  };

  // node_modules/@openchamber/sdk/dist/tracker-provider-items.js
  var TRACKER_PROVIDER_LIST_MAX = 100;
  var TRACKER_PROVIDER_FIELDS_MAX = 20;
  var TRACKER_PROVIDER_FIELD_LABEL_MAX = 128;
  var TRACKER_PROVIDER_FIELD_VALUE_MAX = 1024;

  // node_modules/@openchamber/sdk/dist/tracker-reads.js
  var isPeopleFilter = (value) => value === "any" || value === "me" || value === "created";
  var isPriorityFilter = (value) => value === "all" || value === "none" || value === "urgent" || value === "high" || value === "medium" || value === "low";
  var readTrackerText = (value, maximum, label) => {
    const text = value.trim();
    if (!text || text.length > maximum) {
      throw new HostRequestError("HOST_REJECTED", `${label} must contain 1 to ${maximum} characters.`);
    }
    return text;
  };
  var readOptionalText = (value, maximum, label) => value === void 0 ? void 0 : readTrackerText(value, maximum, label);
  var clampListOptions = (options) => {
    const clamped = {};
    const query = readOptionalText(options.query, GUEST_TRACKER_QUERY_MAX, "Query");
    if (query !== void 0)
      clamped.query = query;
    const cursor = readOptionalText(options.cursor, GUEST_TRACKER_CURSOR_MAX, "Cursor");
    if (cursor !== void 0)
      clamped.cursor = cursor;
    const state2 = readOptionalText(options.state, GUEST_TRACKER_STATE_MAX, "State filter");
    if (state2 !== void 0)
      clamped.state = state2;
    if (options.people !== void 0) {
      if (!isPeopleFilter(options.people))
        throw new HostRequestError("HOST_REJECTED", `Unknown people filter: ${String(options.people)}`);
      clamped.people = options.people;
    }
    if (options.priority !== void 0) {
      if (!isPriorityFilter(options.priority))
        throw new HostRequestError("HOST_REJECTED", `Unknown priority filter: ${String(options.priority)}`);
      clamped.priority = options.priority;
    }
    if (options.containerId === null)
      clamped.containerId = null;
    else if (options.containerId !== void 0)
      clamped.containerId = readTrackerText(options.containerId, GUEST_TRACKER_ID_MAX, "Container id");
    return clamped;
  };
  var isTrackerCategory = (value) => value === "triage" || value === "backlog" || value === "todo" || value === "in-progress" || value === "done" || value === "canceled";
  var isTrackerPriority = (value) => value === "none" || value === "urgent" || value === "high" || value === "medium" || value === "low";
  var isTrackerContainerKind = (value) => value === "project" || value === "board" || value === "sprint";
  var isText = (value, maximum) => String(value) === value && value.length >= 1 && value.length <= maximum;
  var isBoundedText2 = (value, maximum) => String(value) === value && value.length <= maximum;
  var isNullableText = (value, maximum) => value === null || value === void 0 || isBoundedText2(value, maximum);
  var isUrl = (value) => isText(value, 2048) && /^https?:\/\//i.test(value) && URL.canParse(value);
  var isTrackerPerson = (person) => Object(person) === person && !Array.isArray(person) && isNullableText(person.name, 256) && isNullableText(person.avatarUrl, 2048);
  var isTrackerState = (state2) => Object(state2) === state2 && !Array.isArray(state2) && (state2.id === null || isText(state2.id, 1024)) && isBoundedText2(state2.name, 256) && (state2.category === null || isTrackerCategory(state2.category));
  var isTrackerLabel = (label) => Object(label) === label && !Array.isArray(label) && isText(label.id, 1024) && isText(label.name, 256) && isNullableText(label.color, 32);
  var isTrackerField = (field2) => Object(field2) === field2 && !Array.isArray(field2) && isText(field2.id, 1024) && isText(field2.label, TRACKER_PROVIDER_FIELD_LABEL_MAX) && isBoundedText2(field2.value, TRACKER_PROVIDER_FIELD_VALUE_MAX);
  var isTrackerProgress = (progress) => Object(progress) === progress && !Array.isArray(progress) && Number.isInteger(progress.total) && progress.total >= 0 && Number.isInteger(progress.done) && progress.done >= 0 && (progress.more === true || progress.more === false);
  var isTrackerContainerParent = (parent) => Object(parent) === parent && !Array.isArray(parent) && isText(parent.id, 1024) && isNullableText(parent.key, 64) && isText(parent.name, 256);
  var isTrackerContainer = (container) => Object(container) === container && !Array.isArray(container) && isText(container.id, 1024) && isNullableText(container.key, 64) && isText(container.name, 256) && (container.kind === void 0 || isTrackerContainerKind(container.kind)) && (container.parent === void 0 || container.parent === null || isTrackerContainerParent(container.parent));
  var isTrackerItemSummary = (item) => Object(item) === item && !Array.isArray(item) && isText(item.provider, 256) && isText(item.id, 1024) && isText(item.identifier, 128) && isBoundedText2(item.title, 4096) && isUrl(item.url) && (item.state === null || isTrackerState(item.state)) && (item.priority === void 0 || item.priority === null || isTrackerPriority(item.priority)) && (item.labels === void 0 || Array.isArray(item.labels) && item.labels.length <= TRACKER_PROVIDER_LIST_MAX && item.labels.every(isTrackerLabel)) && (item.fields === void 0 || Array.isArray(item.fields) && item.fields.length <= TRACKER_PROVIDER_FIELDS_MAX && item.fields.every(isTrackerField)) && (item.assignee === void 0 || item.assignee === null || isTrackerPerson(item.assignee)) && (item.container === void 0 || item.container === null || isTrackerContainer(item.container)) && (item.progress === void 0 || item.progress === null || isTrackerProgress(item.progress)) && isNullableText(item.updatedAt, 64) && (item.parent === void 0 || item.parent === null || isTrackerItemSummary(item.parent));
  var isTrackerComment = (comment) => Object(comment) === comment && !Array.isArray(comment) && isText(comment.id, 1024) && isBoundedText2(comment.body, 65536) && isNullableText(comment.createdAt, 64) && (comment.author === null || isTrackerPerson(comment.author));
  var isTrackerItem = (item) => isTrackerItemSummary(item) && isNullableText(item.description, 262144) && (item.comments === void 0 || Array.isArray(item.comments) && item.comments.length <= TRACKER_PROVIDER_LIST_MAX && item.comments.every(isTrackerComment)) && (item.children === void 0 || Array.isArray(item.children) && item.children.length <= TRACKER_PROVIDER_LIST_MAX && item.children.every(isTrackerItemSummary)) && (item.childrenMore === void 0 || item.childrenMore === true || item.childrenMore === false);
  var isTrackerListResult = (result) => {
    if (Object(result) !== result || Array.isArray(result))
      return false;
    if (result.connected === false)
      return true;
    return result.connected === true && Array.isArray(result.items) && result.items.length <= TRACKER_PROVIDER_LIST_MAX && result.items.every(isTrackerItemSummary) && isNullableText(result.cursor, GUEST_TRACKER_CURSOR_MAX) && (result.hasMore === true || result.hasMore === false);
  };
  var isTrackerItemResult = (result) => {
    if (Object(result) !== result || Array.isArray(result))
      return false;
    if (result.connected === false)
      return true;
    return result.connected === true && (result.item === null || isTrackerItem(result.item));
  };
  var isTrackerFilterOptions = (result) => Object(result) === result && !Array.isArray(result) && isText(result.name, 256) && Array.isArray(result.stateFilters) && result.stateFilters.length <= GUEST_TRACKER_STATE_MAX && result.stateFilters.every((state2) => isText(state2, GUEST_TRACKER_STATE_MAX)) && (result.people === true || result.people === false) && (result.priority === true || result.priority === false);
  var isGuestTrackerResult = (value, op) => {
    if (!value || !("op" in value) || !("result" in value) || op !== void 0 && value.op !== op)
      return false;
    if (value.op === "list")
      return isTrackerListResult(value.result);
    if (value.op === "get")
      return isTrackerItemResult(value.result);
    if (value.op === "filters")
      return isTrackerFilterOptions(value.result);
    return false;
  };
  var createGuestTrackerReadClient = ({ envelope: envelope4, nextId: nextId2, send }) => {
    const call = async (payload) => {
      const answer = await send({ ...envelope4, type: "tracker", id: nextId2(), payload });
      if (!isGuestTrackerResult(answer, payload.op)) {
        throw new HostRequestError("HOST_REJECTED", "Host did not return tracker data.");
      }
      return answer;
    };
    return {
      list: async (options = {}) => {
        const answer = await call({ op: "list", options: clampListOptions(options) });
        if (answer.op !== "list")
          throw new HostRequestError("HOST_REJECTED", "Host did not return tracker items.");
        return answer.result;
      },
      get: async (id) => {
        const answer = await call({ op: "get", id: readTrackerText(id, GUEST_TRACKER_ID_MAX, "Item id") });
        if (answer.op !== "get")
          throw new HostRequestError("HOST_REJECTED", "Host did not return the tracker item.");
        return answer.result;
      },
      filters: async () => {
        const answer = await call({ op: "filters" });
        if (answer.op !== "filters")
          throw new HostRequestError("HOST_REJECTED", "Host did not return tracker filters.");
        return answer.result;
      }
    };
  };

  // node_modules/@openchamber/sdk/dist/host.js
  var isKeyEvent = (event) => "key" in event && "metaKey" in event && "ctrlKey" in event;
  var isSaveShortcut = (event) => (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "s";
  var rejectBadPath = () => Promise.reject(new HostRequestError("BAD_PATH", 'Request path must start with "/" and stay on the declared origin.'));
  var rejectBadFilePath = () => Promise.reject(new HostRequestError("BAD_PATH", `File path must be 1 to ${GUEST_FILE_PATH_MAX} characters without NUL or backslash.`));
  var deviceStorageScope = (options) => {
    if (options === void 0)
      return void 0;
    if (Object(options) !== options || Array.isArray(options) || options.scope !== void 0 && options.scope !== "instance" && options.scope !== "device") {
      throw new HostRequestError("HOST_REJECTED", 'Storage scope must be "instance" or "device".');
    }
    return options.scope === "device" ? "device" : void 0;
  };
  var nextId = (n) => {
    n.value += 1;
    return `oc-${n.value}`;
  };
  var connectHost = (options = {}) => {
    const target = options.target ?? ("window" in globalThis ? window : null);
    if (!target) {
      throw new HostRequestError("HOST_UNAVAILABLE", "No window. connectHost runs in a browser frame.");
    }
    const acceptSource = options.acceptSource ?? ((source) => source === target.parent);
    const requestTimeoutMs = options.requestTimeoutMs ?? GUEST_REQUEST_TIMEOUT_MS;
    const trackerTimeoutMs = options.trackerTimeoutMs ?? GUEST_TRACKER_TIMEOUT_MS;
    const readyListeners = /* @__PURE__ */ new Set();
    const directoryListeners = /* @__PURE__ */ new Set();
    const sessionListeners = /* @__PURE__ */ new Set();
    const lifecycleListeners = /* @__PURE__ */ new Set();
    const connectionListeners = /* @__PURE__ */ new Set();
    const settingsListeners = /* @__PURE__ */ new Set();
    const itemListeners = /* @__PURE__ */ new Set();
    const blockListeners = /* @__PURE__ */ new Set();
    const serviceEventListeners = /* @__PURE__ */ new Set();
    const statusControlListeners = /* @__PURE__ */ new Set();
    const popoverClosedListeners = /* @__PURE__ */ new Set();
    const lateGenerateListeners = /* @__PURE__ */ new Set();
    const unclaimedLateGenerate = [];
    let resolveHandler = null;
    let actionHandler = null;
    const fileOpenListeners = /* @__PURE__ */ new Set();
    const fileSavedListeners = /* @__PURE__ */ new Set();
    let fileSnapshotHandler = null;
    let lastFile = null;
    let saveShortcutInstalled = false;
    const pending = /* @__PURE__ */ new Map();
    const workspaceListeners = /* @__PURE__ */ new Map();
    const shellsListeners = /* @__PURE__ */ new Map();
    let disposed = false;
    const ids = { value: 0 };
    let lastReady = null;
    let lastLifecycle = null;
    let popoverPointerActive = false;
    let popoverFocusActive = false;
    let popoverActivityReported = null;
    const lifecycleFromSession = (session) => {
      if (!session)
        return null;
      return {
        sessionId: session.id,
        phase: session.busy ? "started" : "completed"
      };
    };
    const post = (message) => {
      target.parent.postMessage(message, "*");
    };
    const listenForLateGenerate = () => {
      if (disposed || target.parent === target || lateGenerateListeners.size === 0 || lastReady?.features?.lateGenerateResults !== true)
        return;
      post({ channel: OPENCHAMBER_SDK_CHANNEL, v: OPENCHAMBER_SDK_API_VERSION, type: "generate-late-listen" });
    };
    const emit = (listeners, value) => {
      for (const listener of listeners) {
        try {
          listener(value);
        } catch (error) {
          console.error(error);
        }
      }
    };
    const onMessage = (event) => {
      if (!(event instanceof MessageEvent))
        return;
      if (!acceptSource(event.source))
        return;
      const message = readHostMessage(event.data);
      if (!message)
        return;
      if (message.type === "workspace") {
        const listener = workspaceListeners.get(message.payload.subscriptionId);
        if (listener)
          emit([listener], message.payload.snapshot);
        return;
      }
      if (message.type === "shells") {
        const listener = shellsListeners.get(message.payload.subscriptionId);
        if (listener)
          emit([listener], message.payload.snapshot);
        return;
      }
      if (message.type === "knowledge" || message.type === "workflow-runs")
        return readers.push(message);
      if (message.type === "opencode-plugin-options")
        return opencodePluginOptions.push(message);
      if (message.type === "microphone-audio" || message.type === "microphone-ended") {
        microphone.handleMessage(message);
        return;
      }
      if (message.type === "ready") {
        lastReady = message.payload;
        lastLifecycle = lifecycleFromSession(message.payload.session);
        pageDirty.onReady(message.payload.features?.pageDirtyGuard === true);
        emit(readyListeners, message.payload);
        emit(directoryListeners, message.payload.directory);
        emit(sessionListeners, message.payload.session);
        if (lastLifecycle) {
          emit(lifecycleListeners, lastLifecycle);
        }
        emit(connectionListeners, message.payload.connection);
        emit(settingsListeners, message.payload.settings);
        emit(itemListeners, message.payload.item);
        if (message.payload.block)
          emit(blockListeners, message.payload.block);
        listenForLateGenerate();
        return;
      }
      if (message.type === "service-event") {
        emit(serviceEventListeners, message.payload);
        return;
      }
      if (message.type === "generate-late") {
        if (lateGenerateListeners.size === 0)
          unclaimedLateGenerate.push(message.payload);
        else
          emit(lateGenerateListeners, message.payload);
        return;
      }
      if (message.type === "directory") {
        if (lastReady) {
          lastReady = { ...lastReady, directory: message.payload.directory };
        }
        emit(directoryListeners, message.payload.directory);
        return;
      }
      if (message.type === "session") {
        if (lastReady) {
          lastReady = { ...lastReady, session: message.payload.session };
        }
        if (!message.payload.session) {
          lastLifecycle = null;
        } else if (lastLifecycle?.sessionId !== message.payload.session.id) {
          lastLifecycle = lifecycleFromSession(message.payload.session);
        }
        emit(sessionListeners, message.payload.session);
        return;
      }
      if (message.type === "session-lifecycle") {
        lastLifecycle = message.payload;
        emit(lifecycleListeners, message.payload);
        return;
      }
      if (message.type === "connection") {
        if (lastReady) {
          lastReady = { ...lastReady, connection: message.payload.connection };
        }
        emit(connectionListeners, message.payload.connection);
        return;
      }
      if (message.type === "settings") {
        if (lastReady) {
          lastReady = { ...lastReady, settings: message.payload.settings };
        }
        emit(settingsListeners, message.payload.settings);
        return;
      }
      if (message.type === "item") {
        if (lastReady) {
          lastReady = { ...lastReady, item: message.payload.item };
        }
        emit(itemListeners, message.payload.item);
        const receipt = event.ports[0];
        receipt?.postMessage(null);
        receipt?.close();
        return;
      }
      if (message.type === "status-control-event") {
        emit(statusControlListeners, message.payload);
        return;
      }
      if (message.type === "popover-closed") {
        emit(popoverClosedListeners, message.payload);
        return;
      }
      if (message.type === "action") {
        const answer = (payload) => {
          if (!disposed)
            post({
              channel: OPENCHAMBER_SDK_CHANNEL,
              v: OPENCHAMBER_SDK_API_VERSION,
              type: "action-result",
              id: message.id,
              payload
            });
        };
        const handler = actionHandler;
        if (!handler) {
          answer({ ok: false, error: "This extension does not handle background actions." });
          return;
        }
        Promise.resolve().then(() => handler(message.payload)).then(() => answer({ ok: true }), (error) => {
          const text = (error instanceof Error ? error.message : String(error)).trim();
          answer({ ok: false, error: (text || "Action failed.").slice(0, GUEST_RESOLVE_ERROR_MAX) });
        });
        return;
      }
      if (message.type === "file-open") {
        const next = message.payload;
        if (lastFile && sameFileEditorDocument(lastFile, next))
          return;
        lastFile = next;
        emit(fileOpenListeners, message.payload);
        return;
      }
      if (message.type === "file-saved") {
        emit(fileSavedListeners, message.payload.version);
        return;
      }
      if (message.type === "file-snapshot") {
        const answer = (payload) => {
          if (!disposed)
            post({
              channel: OPENCHAMBER_SDK_CHANNEL,
              v: OPENCHAMBER_SDK_API_VERSION,
              type: "file-snapshot-result",
              id: message.id,
              payload
            });
        };
        const fail = (text) => answer({ error: (text.trim() || "Could not read the edited file.").slice(0, GUEST_RESOLVE_ERROR_MAX) });
        const handler = fileSnapshotHandler;
        if (!handler) {
          fail("This extension does not edit files.");
          return;
        }
        Promise.resolve().then(() => handler(message.payload.purpose)).then((snapshot) => {
          if (fileEditorPayloadSize(snapshot) > GUEST_FILE_EDITOR_CONTENT_MAX) {
            fail(`The file is over ${GUEST_FILE_EDITOR_CONTENT_MAX} ${"bytes" in snapshot ? "bytes" : "characters"}.`);
            return;
          }
          if (snapshot.version.length > GUEST_FILE_EDITOR_VERSION_MAX) {
            fail(`The snapshot version is over ${GUEST_FILE_EDITOR_VERSION_MAX} characters.`);
            return;
          }
          answer({ snapshot: "bytes" in snapshot ? { bytes: snapshot.bytes, version: snapshot.version } : { content: snapshot.content, version: snapshot.version } });
        }, (error) => fail(error instanceof Error ? error.message : String(error)));
        return;
      }
      if (message.type === "resolve") {
        const answer = (payload) => {
          post({
            channel: OPENCHAMBER_SDK_CHANNEL,
            v: OPENCHAMBER_SDK_API_VERSION,
            type: "resolve-result",
            id: message.id,
            payload
          });
        };
        const handler = resolveHandler;
        if (!handler) {
          answer({ error: "This extension does not resolve commands." });
          return;
        }
        Promise.resolve().then(() => handler(message.payload)).then((item) => answer({ item: item ? clampAttachRequest(item) : null }), (error) => {
          const text = (error instanceof Error ? error.message : String(error)).trim();
          answer({ error: (text || "Command failed.").slice(0, GUEST_RESOLVE_ERROR_MAX) });
        });
        return;
      }
      const waiter = pending.get(message.id);
      if (!waiter)
        return;
      clearTimeout(waiter.timer);
      pending.delete(message.id);
      if (message.ok) {
        waiter.resolve(message.payload);
        return;
      }
      waiter.reject(new HostRequestError(message.code, message.error));
    };
    const send = (message, timeoutMs = requestTimeoutMs) => {
      if (disposed || target.parent === target) {
        return Promise.reject(new HostRequestError("HOST_UNAVAILABLE", "No host frame. This page is not in an iframe."));
      }
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(message.id);
          reject(new HostRequestError("HOST_TIMEOUT", "Host did not answer in time."));
        }, timeoutMs);
        pending.set(message.id, { resolve, reject, timer });
        post(message);
      });
    };
    const request = (message) => send(message).then(() => void 0);
    const envelope4 = { channel: OPENCHAMBER_SDK_CHANNEL, v: OPENCHAMBER_SDK_API_VERSION };
    const notify = (message) => {
      if (!disposed && target.parent !== target)
        post(message);
    };
    const pageDirty = createPageDirtyClient({ envelope: envelope4, canPost: () => !disposed && target.parent !== target, hasReady: () => lastReady !== null, isSupported: () => lastReady?.features?.pageDirtyGuard === true, post: notify });
    const requestFileSave = () => notify({ ...envelope4, type: "file-save" });
    const microphone = createGuestMicrophoneHost({
      isEnabled: () => lastReady?.features?.microphone === true,
      envelope: envelope4,
      nextId: () => nextId(ids),
      send,
      postClose: () => {
        if (!disposed && target.parent !== target)
          post({ ...envelope4, type: "microphone-close", id: nextId(ids) });
      }
    });
    const onSaveShortcut = (event) => {
      if (!isKeyEvent(event) || !isSaveShortcut(event))
        return;
      event.preventDefault();
      requestFileSave();
    };
    const onPopoverEscape = (event) => {
      if (!isKeyEvent(event) || event.key !== "Escape" || lastReady?.surface !== "popover" || !lastReady.popover)
        return;
      event.preventDefault();
      void closePopover(lastReady.popover.id, "escape").catch(() => void 0);
    };
    const reportPopoverActivity = () => {
      const popover = lastReady?.surface === "popover" ? lastReady.popover : void 0;
      if (!popover)
        return;
      const active2 = popoverPointerActive || popoverFocusActive;
      if (popoverActivityReported === active2)
        return;
      popoverActivityReported = active2;
      void setPopoverAnchorActive(popover.id, active2).catch(() => void 0);
    };
    const onPopoverPointerOver = () => {
      if (lastReady?.surface !== "popover" || popoverPointerActive)
        return;
      popoverPointerActive = true;
      reportPopoverActivity();
    };
    const onPopoverPointerOut = (event) => {
      if (lastReady?.surface !== "popover" || event.relatedTarget !== null || !popoverPointerActive)
        return;
      popoverPointerActive = false;
      reportPopoverActivity();
    };
    const onPopoverFocus = () => {
      if (lastReady?.surface !== "popover" || popoverFocusActive)
        return;
      popoverFocusActive = true;
      reportPopoverActivity();
    };
    const onPopoverBlur = () => {
      if (lastReady?.surface !== "popover" || !popoverFocusActive)
        return;
      popoverFocusActive = false;
      reportPopoverActivity();
    };
    const subscribeWorkspace = async (query, listener) => {
      if (query.kind !== "projects")
        requireIdentity(query.projectId);
      const subscriptionId = nextId(ids);
      workspaceListeners.set(subscriptionId, listener);
      try {
        await request({ ...envelope4, type: "workspace-subscribe", id: nextId(ids), payload: { subscriptionId, query } });
      } catch (error) {
        workspaceListeners.delete(subscriptionId);
        if (!disposed)
          post({ ...envelope4, type: "workspace-unsubscribe", id: nextId(ids), payload: { subscriptionId } });
        throw error;
      }
      return () => {
        if (!workspaceListeners.delete(subscriptionId) || disposed)
          return;
        post({ ...envelope4, type: "workspace-unsubscribe", id: nextId(ids), payload: { subscriptionId } });
      };
    };
    const subscribeShells = async (scope, listener) => {
      if (scope.kind === "session")
        requireIdentity(scope.sessionId);
      if (scope.kind === "project")
        requireIdentity(scope.projectId);
      const subscriptionId = nextId(ids);
      shellsListeners.set(subscriptionId, listener);
      try {
        await request({ ...envelope4, type: "shells-subscribe", id: nextId(ids), payload: { subscriptionId, scope } });
      } catch (error) {
        shellsListeners.delete(subscriptionId);
        if (!disposed)
          post({ ...envelope4, type: "shells-unsubscribe", id: nextId(ids), payload: { subscriptionId } });
        throw error;
      }
      return () => {
        if (!shellsListeners.delete(subscriptionId) || disposed)
          return;
        post({ ...envelope4, type: "shells-unsubscribe", id: nextId(ids), payload: { subscriptionId } });
      };
    };
    const storage = async (payload) => {
      if ("key" in payload && (payload.key.length === 0 || payload.key.length > GUEST_STORAGE_KEY_MAX)) {
        throw new HostRequestError("HOST_REJECTED", "Storage key must contain 1 to 128 characters.");
      }
      if (payload.op === "set" && !isJsonValue(payload.value)) {
        throw new HostRequestError("HOST_REJECTED", "Storage values must be JSON.");
      }
      if (payload.op === "set" && new TextEncoder().encode(JSON.stringify(payload.value)).length > GUEST_STORAGE_VALUE_BYTES) {
        throw new HostRequestError("HOST_REJECTED", "Storage value exceeds 64 KiB.");
      }
      if (payload.scope === "device" && lastReady?.features?.deviceStorage !== true) {
        throw new HostRequestError("UNSUPPORTED", "This host does not support device storage.");
      }
      const result = await send({ ...envelope4, type: "storage", id: nextId(ids), payload });
      if (!result || !("storage" in result) || result.op !== payload.op)
        throw new HostRequestError("HOST_REJECTED", "Host did not return storage data.");
      return result;
    };
    const closePopover = (id, reason) => lastReady?.features?.popovers !== true && !(lastReady?.surface === "popover" && lastReady.popover?.id === id) ? Promise.reject(new HostRequestError("UNSUPPORTED", "This host does not support popovers.")) : request({ ...envelope4, type: "popover-close", id: nextId(ids), payload: reason ? { id, reason } : { id } });
    const setPopoverAnchorActive = (id, active2) => lastReady?.features?.popovers !== true && !(lastReady?.surface === "popover" && lastReady.popover?.id === id) ? Promise.reject(new HostRequestError("UNSUPPORTED", "This host does not support popovers.")) : request({ ...envelope4, type: "popover-anchor", id: nextId(ids), payload: { id, active: active2 } });
    const readers = guestReadCalls({ send, post, emit, nextId: () => nextId(ids), isDisposed: () => disposed });
    const opencodePluginOptions = guestOpenCodePluginOptionsCalls({ send, emit, nextId: () => nextId(ids), refuse: (code, message) => Promise.reject(new HostRequestError(code, message)), hostSupportsOptions: () => lastReady?.features?.opencodePluginOptions === true });
    target.addEventListener("message", onMessage);
    post({ ...envelope4, type: "hello" });
    target.addEventListener("keydown", onPopoverEscape, true);
    target.addEventListener("pointerover", onPopoverPointerOver);
    target.addEventListener("pointermove", onPopoverPointerOver);
    target.addEventListener("pointerout", onPopoverPointerOut);
    target.addEventListener("focus", onPopoverFocus);
    target.addEventListener("blur", onPopoverBlur);
    return {
      onAction: (handler) => {
        actionHandler = handler;
        return () => {
          if (actionHandler === handler)
            actionHandler = null;
        };
      },
      ...guestWorkspaceCalls(send, () => nextId(ids), requireIdentity, (message) => Promise.reject(new HostRequestError("HOST_REJECTED", message))),
      onProjects: (listener) => subscribeWorkspace({ kind: "projects" }, (snapshot) => {
        if (snapshot.kind === "projects")
          listener(snapshot);
      }),
      onWorktrees: (projectId, listener) => subscribeWorkspace({ kind: "worktrees", projectId }, (snapshot) => {
        if (snapshot.kind === "worktrees")
          listener(snapshot);
      }),
      onSessions: (projectId, listener) => subscribeWorkspace({ kind: "sessions", projectId }, (snapshot) => {
        if (snapshot.kind === "sessions")
          listener(snapshot);
      }),
      onRunningShells: (scope, listener) => subscribeShells(scope, listener),
      ...readers.calls,
      readShellOutput: async (shellId, options2) => {
        requireIdentity(shellId, GUEST_SHELL_ID_MAX);
        const cursor = options2?.cursor;
        if (cursor !== void 0 && (!Number.isInteger(cursor) || cursor < 0)) {
          throw new HostRequestError("HOST_REJECTED", "Shell output cursor must be a non-negative integer.");
        }
        const tailBytes = options2?.tailBytes;
        if (tailBytes !== void 0 && (!Number.isInteger(tailBytes) || tailBytes < 1 || tailBytes > GUEST_SHELL_OUTPUT_TAIL_MAX)) {
          throw new HostRequestError("HOST_REJECTED", `Shell output tailBytes must be an integer between 1 and ${GUEST_SHELL_OUTPUT_TAIL_MAX}.`);
        }
        const result = await send({ ...envelope4, type: "shell-output", id: nextId(ids), payload: { shellId, cursor, tailBytes } });
        const output = result;
        if (!output || typeof output.output !== "string" || !Number.isFinite(output.cursor)) {
          throw new HostRequestError("HOST_REJECTED", "Host did not return shell output.");
        }
        return output;
      },
      stopShell: async (shellId) => {
        requireIdentity(shellId, GUEST_SHELL_ID_MAX);
        const result = await send({ ...envelope4, type: "shell-stop", id: nextId(ids), payload: { shellId } });
        if (result?.stopped !== true)
          throw new HostRequestError("HOST_REJECTED", "Host did not stop the shell.");
        return { stopped: true };
      },
      openSession: async (sessionId, options2) => {
        requireIdentity(sessionId);
        await request({ ...envelope4, type: "open-session", id: nextId(ids), payload: { sessionId, messageId: options2?.messageId } });
      },
      storage: {
        get: async (key, options2) => {
          const scope = deviceStorageScope(options2);
          const payload = { op: "get", key };
          if (scope)
            payload.scope = scope;
          const result = await storage(payload);
          return result.op === "get" && result.found ? result.value : void 0;
        },
        set: async (key, value, options2) => {
          const scope = deviceStorageScope(options2);
          const payload = { op: "set", key, value };
          if (scope)
            payload.scope = scope;
          await storage(payload);
        },
        delete: async (key, options2) => {
          const scope = deviceStorageScope(options2);
          const payload = { op: "delete", key };
          if (scope)
            payload.scope = scope;
          await storage(payload);
        },
        keys: async (options2) => {
          const scope = deviceStorageScope(options2);
          const payload = { op: "keys" };
          if (scope)
            payload.scope = scope;
          const result = await storage(payload);
          if (result.op !== "keys")
            throw new HostRequestError("HOST_REJECTED", "Expected storage keys.");
          return result.keys;
        }
      },
      ...guestReadyCalls(readyListeners, () => lastReady),
      onDirectory: (listener) => {
        directoryListeners.add(listener);
        if (lastReady)
          listener(lastReady.directory);
        return () => {
          directoryListeners.delete(listener);
        };
      },
      onSession: (listener) => {
        sessionListeners.add(listener);
        if (lastReady)
          listener(lastReady.session);
        return () => {
          sessionListeners.delete(listener);
        };
      },
      onSessionLifecycle: (listener) => {
        lifecycleListeners.add(listener);
        if (lastLifecycle)
          listener(lastLifecycle);
        return () => {
          lifecycleListeners.delete(listener);
        };
      },
      onConnection: (listener) => {
        connectionListeners.add(listener);
        if (lastReady)
          listener(lastReady.connection);
        return () => {
          connectionListeners.delete(listener);
        };
      },
      onSettings: (listener) => {
        settingsListeners.add(listener);
        if (lastReady)
          listener(lastReady.settings);
        return () => {
          settingsListeners.delete(listener);
        };
      },
      onItem: (listener) => {
        itemListeners.add(listener);
        if (lastReady)
          listener(lastReady.item);
        return () => {
          itemListeners.delete(listener);
        };
      },
      onBlock: (listener) => {
        blockListeners.add(listener);
        if (lastReady?.block)
          listener(lastReady.block);
        return () => {
          blockListeners.delete(listener);
        };
      },
      onServiceEvent: (listener) => {
        serviceEventListeners.add(listener);
        return () => {
          serviceEventListeners.delete(listener);
        };
      },
      onStatusControl: (listener) => {
        statusControlListeners.add(listener);
        return () => {
          statusControlListeners.delete(listener);
        };
      },
      onPopoverClosed: (listener) => {
        popoverClosedListeners.add(listener);
        return () => {
          popoverClosedListeners.delete(listener);
        };
      },
      setStatusControls: (controls) => {
        if (lastReady?.features?.statusControls !== true) {
          return Promise.reject(new HostRequestError("UNSUPPORTED", "This host does not support status controls."));
        }
        if (!isGuestStatusControls(controls)) {
          return Promise.reject(new HostRequestError("HOST_REJECTED", "Status controls must have unique bounded ids and valid selected options."));
        }
        return request({ ...envelope4, type: "status-controls", id: nextId(ids), payload: { controls } });
      },
      openPopover: (payload) => {
        if (lastReady?.features?.popovers !== true) {
          return Promise.reject(new HostRequestError("UNSUPPORTED", "This host does not support popovers."));
        }
        if (!isGuestPopoverRequest(payload)) {
          return Promise.reject(new HostRequestError("HOST_REJECTED", "Popover requests need bounded geometry and JSON data."));
        }
        return request({ ...envelope4, type: "popover-open", id: nextId(ids), payload });
      },
      closePopover,
      setPopoverAnchorActive,
      onResolve: (handler) => {
        resolveHandler = handler;
        return () => {
          if (resolveHandler === handler)
            resolveHandler = null;
        };
      },
      toast: (payload) => {
        const message = payload.message.trim();
        if (!message || message.length > GUEST_TOAST_MAX) {
          return Promise.reject(new HostRequestError("HOST_REJECTED", `Toast message must contain 1 to ${GUEST_TOAST_MAX} characters.`));
        }
        if (payload.copy && payload.copy !== true && (!payload.copy.text.length || payload.copy.text.length > GUEST_CLIPBOARD_TEXT_MAX)) {
          return Promise.reject(new HostRequestError("HOST_REJECTED", `Toast copy text must contain 1 to ${GUEST_CLIPBOARD_TEXT_MAX} characters.`));
        }
        return request({
          channel: OPENCHAMBER_SDK_CHANNEL,
          v: OPENCHAMBER_SDK_API_VERSION,
          type: "toast",
          id: nextId(ids),
          payload: { ...payload, message }
        });
      },
      openUrl: (url) => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "open-url",
        id: nextId(ids),
        payload: { url }
      }),
      ...guestNavigationCalls(request, () => nextId(ids), (message) => Promise.reject(new HostRequestError("HOST_REJECTED", message))),
      answerBlock: (text) => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "block-answer",
        id: nextId(ids),
        payload: { text: text.trim().slice(0, GUEST_BLOCK_ANSWER_MAX) }
      }),
      writeClipboard: (text) => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "clipboard-write",
        id: nextId(ids),
        payload: { text }
      }),
      compose: (payload) => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "compose",
        id: nextId(ids),
        payload
      }),
      attach: (payload) => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "attach",
        id: nextId(ids),
        payload: clampAttachRequest(payload)
      }),
      startSession: async (payload) => {
        if (payload.projectId !== void 0)
          requireIdentity(payload.projectId);
        const worktree = payload.worktree;
        if (worktree && worktree !== true) {
          if (worktree.kind === "existing")
            requireIdentity(worktree.directory);
          else {
            if (worktree.name !== void 0)
              requireIdentity(worktree.name, 200);
            if (worktree.baseBranch !== void 0)
              requireIdentity(worktree.baseBranch, 200);
          }
        }
        const result = await send({
          channel: OPENCHAMBER_SDK_CHANNEL,
          v: OPENCHAMBER_SDK_API_VERSION,
          type: "start-session",
          id: nextId(ids),
          payload: clampStartSessionRequest(payload)
        }, options.requestTimeoutMs ?? 18e4);
        if (!isStartSessionResult(result)) {
          throw new HostRequestError("HOST_REJECTED", "Host did not return a session.");
        }
        return result;
      },
      prompt: (payload) => send({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "prompt",
        id: nextId(ids),
        payload: clampPromptRequest(payload)
      }).then((result) => {
        if (!isPromptResult(result)) {
          throw new HostRequestError("HOST_REJECTED", "Host did not return a prompt result.");
        }
        return result;
      }),
      ...guestSessionLinkCalls(request, () => nextId(ids), (code, message) => Promise.reject(new HostRequestError(code, message)), () => lastReady?.features?.sessionLinks === true),
      ...guestModelPickerCalls(send, () => nextId(ids), (code, message) => Promise.reject(new HostRequestError(code, message)), () => lastReady?.features?.modelPicker === true),
      ...guestNotifyCalls(send, () => nextId(ids), (code, message) => Promise.reject(new HostRequestError(code, message)), () => lastReady?.features?.notify === true),
      ...opencodePluginOptions.calls,
      close: () => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "close",
        id: nextId(ids)
      }),
      oauthStart: () => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "oauth-start",
        id: nextId(ids)
      }),
      oauthDisconnect: () => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "oauth-disconnect",
        id: nextId(ids)
      }),
      request: (payload) => (isGuestRequestPath(payload.path) ? send({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "request",
        id: nextId(ids),
        payload
      }) : rejectBadPath()).then((result) => {
        if (!isGuestRequestResult(result)) {
          throw new HostRequestError("HOST_REJECTED", "Host request result was empty.");
        }
        return result;
      }),
      serviceRequest: guestServiceRequestCall(send, () => nextId(ids), (code, message) => Promise.reject(new HostRequestError(code, message)), rejectBadPath, () => lastReady?.features?.serviceBytes === true),
      serviceStatus: () => send({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "service-status",
        id: nextId(ids)
      }).then((result) => {
        if (!isServiceStatusResult(result)) {
          throw new HostRequestError("HOST_REJECTED", "Host did not return service status.");
        }
        return result;
      }),
      tracker: createGuestTrackerReadClient({
        envelope: envelope4,
        nextId: () => nextId(ids),
        send: (message) => send(message, trackerTimeoutMs)
      }),
      readFile: (path) => (isGuestFilePath(path) ? send({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "file-read",
        id: nextId(ids),
        payload: { path }
      }) : rejectBadFilePath()).then((result) => {
        if (!isFileReadResult(result)) {
          throw new HostRequestError("HOST_REJECTED", "Host did not return file content.");
        }
        return result;
      }),
      writeFile: (path, content) => {
        if (!isGuestFilePath(path)) {
          return rejectBadFilePath();
        }
        if (content.length > GUEST_FILE_CONTENT_MAX) {
          return Promise.reject(new HostRequestError("FILE_TOO_LARGE", `Content is over ${GUEST_FILE_CONTENT_MAX} characters.`));
        }
        return send({
          channel: OPENCHAMBER_SDK_CHANNEL,
          v: OPENCHAMBER_SDK_API_VERSION,
          type: "file-write",
          id: nextId(ids),
          payload: { path, content }
        }).then((result) => {
          if (!isFileWriteResult(result)) {
            throw new HostRequestError("HOST_REJECTED", "Host did not confirm the write.");
          }
          return result;
        });
      },
      listDir: (path) => (isGuestFilePath(path) ? send({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "file-list",
        id: nextId(ids),
        payload: { path }
      }) : rejectBadFilePath()).then((result) => {
        if (!isFileListResult(result)) {
          throw new HostRequestError("HOST_REJECTED", "Host did not return directory entries.");
        }
        return result;
      }),
      stat: (path) => (isGuestFilePath(path) ? send({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "file-stat",
        id: nextId(ids),
        payload: { path }
      }) : rejectBadFilePath()).then((result) => {
        if (!isFileStatResult(result)) {
          throw new HostRequestError("HOST_REJECTED", "Host did not return file status.");
        }
        return result;
      }),
      generate: (input) => {
        const prompt = input.prompt.trim();
        const system = input.system?.trim();
        if (prompt.length === 0 || prompt.length > GUEST_GENERATE_PROMPT_MAX) {
          return Promise.reject(new HostRequestError("HOST_REJECTED", `Prompt must be 1 to ${GUEST_GENERATE_PROMPT_MAX} characters.`));
        }
        if (system !== void 0 && (system.length === 0 || system.length > GUEST_GENERATE_SYSTEM_MAX)) {
          return Promise.reject(new HostRequestError("HOST_REJECTED", `System prompt must be 1 to ${GUEST_GENERATE_SYSTEM_MAX} characters.`));
        }
        const maxOutputTokens = input.maxOutputTokens === void 0 ? void 0 : Math.min(GUEST_GENERATE_OUTPUT_TOKENS_MAX, Math.max(1, Math.floor(input.maxOutputTokens)));
        if (maxOutputTokens !== void 0 && !Number.isFinite(maxOutputTokens)) {
          return Promise.reject(new HostRequestError("HOST_REJECTED", "maxOutputTokens must be a number."));
        }
        const payload = { prompt };
        if (system !== void 0)
          payload.system = system;
        if (maxOutputTokens !== void 0)
          payload.maxOutputTokens = maxOutputTokens;
        return send({
          channel: OPENCHAMBER_SDK_CHANNEL,
          v: OPENCHAMBER_SDK_API_VERSION,
          type: "generate",
          id: nextId(ids),
          payload
        }, options.requestTimeoutMs ?? GUEST_GENERATE_TIMEOUT_MS).then((result) => {
          if (!isGenerateResult(result)) {
            throw new HostRequestError("HOST_REJECTED", "Host did not return generated text.");
          }
          return result;
        });
      },
      onLateGenerateResult: (listener) => {
        lateGenerateListeners.add(listener);
        for (const result of unclaimedLateGenerate.splice(0))
          emit([listener], result);
        listenForLateGenerate();
        return () => {
          lateGenerateListeners.delete(listener);
        };
      },
      openMicrophone: microphone.open,
      setBadge: (count) => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "badge",
        id: nextId(ids),
        payload: { count: clampBadgeCount(count) }
      }),
      setHeight: (height) => request({
        channel: OPENCHAMBER_SDK_CHANNEL,
        v: OPENCHAMBER_SDK_API_VERSION,
        type: "resize",
        id: nextId(ids),
        payload: { height: clampFrameHeight(height) }
      }),
      onFileOpen: (listener) => {
        fileOpenListeners.add(listener);
        if (!saveShortcutInstalled) {
          saveShortcutInstalled = true;
          target.addEventListener("keydown", onSaveShortcut, true);
        }
        if (lastFile)
          listener(lastFile);
        return () => {
          fileOpenListeners.delete(listener);
        };
      },
      onFileSnapshot: (handler) => {
        fileSnapshotHandler = handler;
        return () => {
          if (fileSnapshotHandler === handler)
            fileSnapshotHandler = null;
        };
      },
      onFileSaved: (listener) => {
        fileSavedListeners.add(listener);
        return () => {
          fileSavedListeners.delete(listener);
        };
      },
      reportFileChange: (change) => notify({ ...envelope4, type: "file-change", payload: { dirty: change.dirty, edited: change.edited } }),
      requestFileSave,
      reportFileUnsupported: () => notify({ ...envelope4, type: "file-unsupported" }),
      reportPageDirty: pageDirty.report,
      dispose: () => {
        pageDirty.dispose();
        for (const subscriptionId of workspaceListeners.keys())
          post({ ...envelope4, type: "workspace-unsubscribe", id: nextId(ids), payload: { subscriptionId } });
        workspaceListeners.clear();
        for (const subscriptionId of shellsListeners.keys())
          post({ ...envelope4, type: "shells-unsubscribe", id: nextId(ids), payload: { subscriptionId } });
        shellsListeners.clear();
        readers.dispose();
        opencodePluginOptions.dispose();
        microphone.release();
        disposed = true;
        resolveHandler = null;
        actionHandler = null;
        fileSnapshotHandler = null;
        fileOpenListeners.clear();
        fileSavedListeners.clear();
        if (saveShortcutInstalled)
          target.removeEventListener("keydown", onSaveShortcut, true);
        target.removeEventListener("message", onMessage);
        target.removeEventListener("keydown", onPopoverEscape, true);
        target.removeEventListener("pointerover", onPopoverPointerOver);
        target.removeEventListener("pointermove", onPopoverPointerOver);
        target.removeEventListener("pointerout", onPopoverPointerOut);
        target.removeEventListener("focus", onPopoverFocus);
        target.removeEventListener("blur", onPopoverBlur);
        for (const waiter of pending.values()) {
          clearTimeout(waiter.timer);
          waiter.reject(new HostRequestError("HOST_UNAVAILABLE", "Host client was disposed."));
        }
        pending.clear();
        readyListeners.clear();
        directoryListeners.clear();
        sessionListeners.clear();
        lifecycleListeners.clear();
        connectionListeners.clear();
        settingsListeners.clear();
        itemListeners.clear();
        blockListeners.clear();
        serviceEventListeners.clear();
        statusControlListeners.clear();
        popoverClosedListeners.clear();
        lateGenerateListeners.clear();
        unclaimedLateGenerate.length = 0;
      }
    };
  };

  // node_modules/@openchamber/sdk/dist/service-providers.js
  var BROWSER_CONTROL_ACTIONS = [
    "browser.open",
    "browser.snapshot",
    "browser.click",
    "browser.type",
    "browser.select",
    "browser.scroll",
    "browser.back",
    "browser.forward",
    "browser.inspect",
    "browser.capture",
    "browser.resize",
    "browser.close"
  ];
  var BROWSER_PROVIDER_IDLE_MS = 10 * 6e4;
  var CONTROL_ACTIONS = new Set(BROWSER_CONTROL_ACTIONS);
  var SOURCE_CONTROL_PROVIDER_IDLE_MS = 10 * 6e4;
  var NOTIFICATIONS_PROVIDER_IDLE_MS = 10 * 6e4;
  var TRACKER_PROVIDER_IDLE_MS = 10 * 6e4;
  var QUOTA_PROVIDER_IDLE_MS = 10 * 6e4;

  // node_modules/@openchamber/sdk/dist/service-surface.js
  var SURFACE_CONTROLLERS = ["none", "agent", "user"];
  var CONTROLLERS = new Set(SURFACE_CONTROLLERS);

  // node_modules/@openchamber/sdk/dist/ui/theme.js
  var TOKEN_VARS = [
    ["--oc-bg", "background"],
    ["--oc-elevated", "elevated"],
    ["--oc-fg", "foreground"],
    ["--oc-muted", "muted"],
    ["--oc-subtle", "subtle"],
    ["--oc-border", "border"],
    ["--oc-hover", "hover"],
    ["--oc-selection", "selection"],
    ["--oc-focus", "focus"],
    ["--oc-primary", "primary"],
    ["--oc-muted-surface", "mutedSurface"],
    ["--oc-elevated-fg", "elevatedForeground"],
    ["--oc-active", "active"],
    ["--oc-selection-fg", "selectionForeground"],
    ["--oc-primary-fg", "primaryForeground"],
    ["--oc-primary-text", "primaryText"],
    ["--oc-success-text", "successText"],
    ["--oc-warning-text", "warningText"],
    ["--oc-error-text", "errorText"],
    ["--oc-info-text", "infoText"],
    ["--oc-success", "success"],
    ["--oc-warning", "warning"],
    ["--oc-error", "error"],
    ["--oc-info", "info"],
    ["--oc-font", "font"],
    ["--oc-mono", "mono"],
    ["--oc-radius", "radius"],
    ["--surface-background", "background"],
    ["--surface-elevated", "elevated"],
    ["--surface-foreground", "foreground"],
    ["--surface-muted-foreground", "muted"],
    ["--surface-subtle", "subtle"],
    ["--interactive-border", "border"],
    ["--interactive-hover", "hover"],
    ["--interactive-selection", "selection"],
    ["--interactive-focus-ring", "focus"],
    ["--primary", "primary"],
    ["--surface-muted", "mutedSurface"],
    ["--surface-elevated-foreground", "elevatedForeground"],
    ["--interactive-active", "active"],
    ["--interactive-selection-foreground", "selectionForeground"],
    ["--primary-foreground", "primaryForeground"],
    ["--primary-text", "primaryText"],
    ["--success-text", "successText"],
    ["--warning-text", "warningText"],
    ["--error-text", "errorText"],
    ["--info-text", "infoText"],
    ["--status-success", "success"],
    ["--status-warning", "warning"],
    ["--status-error", "error"],
    ["--status-info", "info"],
    ["--font-sans", "font"],
    ["--font-mono", "mono"],
    ["--radius", "radius"]
  ];
  var SYNTAX_TOKEN_VARS = [
    ["--oc-syntax-keyword", "--syntax-keyword", "syntaxKeyword"],
    ["--oc-syntax-string", "--syntax-string", "syntaxString"],
    ["--oc-syntax-number", "--syntax-number", "syntaxNumber"],
    ["--oc-syntax-function", "--syntax-function", "syntaxFunction"],
    ["--oc-syntax-type", "--syntax-type", "syntaxType"],
    ["--oc-syntax-comment", "--syntax-comment", "syntaxComment"],
    ["--oc-syntax-variable", "--syntax-variable", "syntaxVariable"],
    ["--oc-syntax-operator", "--syntax-operator", "syntaxOperator"]
  ];
  var applyHostTheme = (theme, root) => {
    root.style.colorScheme = theme.mode;
    for (const [name, key] of TOKEN_VARS) {
      root.style.setProperty(name, theme.tokens[key]);
    }
    for (const [alias, hostName, key] of SYNTAX_TOKEN_VARS) {
      const value = theme.tokens[key] ?? "";
      root.style.setProperty(alias, value);
      root.style.setProperty(hostName, value);
    }
    root.style.setProperty("font-family", theme.tokens.font);
    root.style.setProperty("font-size", theme.tokens.fontSize ?? "0.875rem");
    root.style.setProperty("line-height", "1.45");
    root.style.setProperty("color", theme.tokens.foreground);
  };
  var applyHostReady = (ctx, root) => {
    applyHostTheme(ctx.theme, root);
    if (root.dataset) {
      root.dataset.ocSurface = ctx.surface;
      root.dataset.ocTheme = ctx.theme.mode;
    }
  };

  // node_modules/@openchamber/sdk/dist/ui/style.js
  var OC_ALIAS = {
    "surface-background": "bg",
    "surface-elevated": "elevated",
    "surface-elevated-foreground": "elevated-fg",
    "surface-foreground": "fg",
    "surface-muted-foreground": "muted",
    "surface-muted": "muted-surface",
    "surface-subtle": "subtle",
    "interactive-border": "border",
    "interactive-hover": "hover",
    "interactive-active": "active",
    "interactive-selection": "selection",
    "interactive-selection-foreground": "selection-fg",
    "interactive-focus-ring": "focus",
    "primary": "primary",
    "primary-foreground": "primary-fg",
    "primary-text": "primary-text",
    "success-text": "success-text",
    "warning-text": "warning-text",
    "error-text": "error-text",
    "info-text": "info-text",
    "status-success": "success",
    "status-warning": "warning",
    "status-error": "error",
    "status-info": "info",
    "font-sans": "font",
    "font-mono": "mono",
    "radius": "radius"
  };
  var v = (name, fallback) => `var(--${name}, var(--oc-${OC_ALIAS[name]}, ${fallback}))`;
  var bg = v("surface-background", "transparent");
  var elevated = v("surface-elevated", "transparent");
  var elevatedFg = v("surface-elevated-foreground", "inherit");
  var fg = v("surface-foreground", "inherit");
  var muted = v("surface-muted-foreground", "gray");
  var secondary = v("surface-muted", "transparent");
  var border = v("interactive-border", "currentColor");
  var hover = v("interactive-hover", "transparent");
  var active = v("interactive-active", "transparent");
  var selection = v("interactive-selection", "transparent");
  var selectionFg = v("interactive-selection-foreground", "inherit");
  var primary = v("primary", "currentColor");
  var primaryText = v("primary-text", "inherit");
  var errorText = v("error-text", "inherit");
  var font = v("font-sans", "inherit");
  var mono = v("font-mono", "monospace");
  var radius = v("radius", "9px");
  var controlRadius = `calc(${radius} - 2px)`;
  var smallRadius = `calc(${radius} - 4px)`;
  var mix = (color, pct, base = "transparent") => `color-mix(in srgb, ${color} ${pct}%, ${base})`;
  var focusFill = `background-image: linear-gradient(${hover}, ${hover});`;
  var field = (edge, width = "0.5px") => `box-shadow: inset 0 0 0 ${width} ${edge}, var(--oc-sdk-field-lift);`;
  var raised = "border-color: var(--oc-sdk-edge); box-shadow: var(--oc-sdk-raised-lift);";
  var litButton = "box-shadow: var(--oc-sdk-lit);";
  var darkLift = `inset 0 0.5px 0 0 ${mix(fg, 8)}, 0 1px 2px 0 rgb(0 0 0 / 0.4)`;
  var THEME_VARS = `
:root {
  --oc-sdk-edge: ${mix(fg, 16)};
  --oc-sdk-field-bg: ${elevated};
  --oc-sdk-raised-bg: ${bg};
  --oc-sdk-field-lift: inset 0 1px 2px 0 rgb(0 0 0 / 0.04);
  --oc-sdk-raised-lift: 0 1px 1.5px 0 rgb(0 0 0 / 0.08);
  --oc-sdk-lit: inset 0 1px 0 0 rgb(255 255 255 / 0.2), 0 1px 1.5px 0 rgb(0 0 0 / 0.1);
  --oc-sdk-float-edge: rgb(0 0 0 / 0.14);
  --oc-sdk-float: inset 0 1px 0 0 rgb(255 255 255 / 0.7), 0 1px 2px -0.5px rgb(0 0 0 / 0.06), 0 4px 8px -2px rgb(0 0 0 / 0.08), 0 12px 20px -4px rgb(0 0 0 / 0.06);
}
:root[data-oc-theme="dark"] {
  --oc-sdk-edge: ${mix(fg, 14)};
  --oc-sdk-field-bg: ${mix(bg, 50, elevated)};
  --oc-sdk-raised-bg: ${elevated};
  --oc-sdk-field-lift: ${darkLift};
  --oc-sdk-raised-lift: ${darkLift};
  --oc-sdk-lit: ${darkLift};
  --oc-sdk-float-edge: rgb(0 0 0 / 0.55);
  --oc-sdk-float: inset 0 1px 0 0 rgb(255 255 255 / 0.04), inset 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 8px 16px 0 rgb(0 0 0 / 0.25), 0 4px 8px 0 rgb(0 0 0 / 0.25);
}`;
  var tone = (name) => {
    const color = v(`status-${name}`, "currentColor");
    return `
.oc-sdk[data-tone="${name}"], .oc-sdk [data-tone="${name}"] { --oc-sdk-tone: ${color}; --oc-sdk-tone-text: ${v(`${name}-text`, "inherit")}; }`;
  };
  var len = (px) => `calc(${px}rem / 14)`;
  var UI_SIZE_CSS = `
.oc-sdk { box-sizing: border-box; font-size: 0.875rem; line-height: 1.45; }
.oc-sdk *, .oc-sdk *::before, .oc-sdk *::after { box-sizing: border-box; }
/* :where() keeps the reset at zero specificity so every primitive class below overrides it. */
:where(.oc-sdk) :where(button, input, textarea), :where(button.oc-sdk, input.oc-sdk, textarea.oc-sdk) { font: inherit; color: inherit; margin: 0; }
:where(.oc-sdk) :where(button), :where(button.oc-sdk) { cursor: pointer; background: none; border: 0; padding: 0; }
.oc-sdk button:disabled, button.oc-sdk:disabled, .oc-sdk[aria-disabled="true"], .oc-sdk [aria-disabled="true"] { opacity: .5; pointer-events: none; }

.oc-sdk-btn { display: inline-flex; align-items: center; justify-content: center; gap: ${len(8)}; height: ${len(32)}; padding: 0 ${len(12)}; border: 1px solid transparent; font-size: 0.875rem; font-weight: 500; line-height: 1; white-space: nowrap; }
.oc-sdk-btn[data-size="sm"] { gap: ${len(6)}; height: ${len(28)}; padding: 0 ${len(10)}; font-size: 0.8125rem; }
.oc-sdk-btn[data-size="xs"] { gap: ${len(4)}; height: ${len(24)}; padding: 0 ${len(8)}; font-size: 0.75rem; }
.oc-sdk-btn[data-loading="true"] { opacity: .5; pointer-events: none; }
.oc-sdk-btn > .oc-sdk-spinner-ring { width: ${len(14)}; height: ${len(14)}; }

.oc-sdk-field { display: flex; flex-direction: column; gap: ${len(4)}; min-width: 0; }
.oc-sdk-field-label { font-size: 0.8125rem; font-weight: 500; }
.oc-sdk-field-note { font-size: 0.75rem; }
.oc-sdk-input { display: block; width: 100%; min-width: 0; height: ${len(32)}; padding: 0 ${len(10)}; border: 0; font-size: 0.875rem; line-height: 1.45; appearance: none; }
textarea.oc-sdk-input { height: auto; padding: ${len(8)} ${len(10)}; resize: vertical; }

.oc-sdk-search { position: relative; min-width: 0; }
.oc-sdk-search .oc-sdk-input { padding-left: ${len(34)}; padding-right: ${len(34)}; }
.oc-sdk-search-icon { position: absolute; left: ${len(11)}; top: 50%; transform: translateY(-50%); pointer-events: none; }
.oc-sdk-search-clear { position: absolute; right: ${len(6)}; top: 50%; transform: translateY(-50%); display: none; align-items: center; justify-content: center; width: ${len(24)}; height: ${len(24)}; }
.oc-sdk-search[data-active="true"] .oc-sdk-search-clear { display: inline-flex; }

.oc-sdk-select { position: relative; display: flex; flex-direction: column; gap: ${len(4)}; min-width: 0; }
.oc-sdk-trigger { display: inline-flex; align-items: center; gap: ${len(6)}; align-self: flex-start; width: auto; max-width: 100%; min-width: 0; height: ${len(28)}; padding: 0 ${len(10)}; border: 1px solid transparent; font-size: 0.8125rem; text-align: left; }
.oc-sdk-trigger-value { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oc-sdk-trigger-chevron { flex: 0 0 auto; }
.oc-sdk-popup { position: fixed; z-index: 50; display: flex; flex-direction: column; gap: ${len(2)}; min-width: ${len(160)}; max-width: calc(100vw - ${len(16)}); max-height: min(${len(320)}, calc(100vh - ${len(16)})); overflow: auto; padding: ${len(4)}; border: 1px solid transparent; }
.oc-sdk-popup-search { flex: 0 0 auto; padding: ${len(2)} ${len(2)} ${len(4)}; }
.oc-sdk-popup-search .oc-sdk-input { height: ${len(28)}; font-size: 0.8125rem; }
.oc-sdk-option { display: flex; align-items: center; gap: ${len(8)}; width: 100%; padding: ${len(6)} ${len(8)}; font-size: 0.8125rem; text-align: left; }
.oc-sdk-option-label { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oc-sdk-option-hint { flex: 0 0 auto; font-size: 0.75rem; }
.oc-sdk-option-check { flex: 0 0 auto; display: inline-flex; width: ${len(14)}; visibility: hidden; }
.oc-sdk-option[aria-selected="true"] > .oc-sdk-option-check { visibility: visible; }
.oc-sdk-popup-empty { padding: ${len(8)}; font-size: 0.8125rem; }

.oc-sdk-check { display: inline-flex; align-items: flex-start; gap: ${len(8)}; width: 100%; text-align: left; }
.oc-sdk-check-box { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; width: ${len(14)}; height: ${len(14)}; margin-top: ${len(3)}; border: 1px solid transparent; }
.oc-sdk-check-box > svg { display: none; }
.oc-sdk-check[aria-checked="true"] .oc-sdk-check-box > svg { display: block; }
.oc-sdk-check-thumb { flex: 0 0 auto; position: relative; width: ${len(36)}; height: ${len(20)}; --oc-sdk-thumb-travel: ${len(16)}; }
.oc-sdk-check-thumb::after { content: ""; position: absolute; top: ${len(2)}; left: ${len(2)}; width: ${len(16)}; height: ${len(16)}; }
.oc-sdk-check-text { display: flex; flex-direction: column; min-width: 0; }
.oc-sdk-check-label { font-size: 0.875rem; }
.oc-sdk-check-desc { font-size: 0.75rem; }

.oc-sdk-tabs { display: inline-flex; gap: ${len(2)}; padding: ${len(2)}; max-width: 100%; overflow: auto; }
.oc-sdk-tab { display: inline-flex; align-items: center; gap: ${len(6)}; height: ${len(28)}; padding: 0 ${len(10)}; border: 1px solid transparent; font-size: 0.8125rem; font-weight: 500; white-space: nowrap; }
.oc-sdk-tab-count { font-size: 0.75rem; font-variant-numeric: tabular-nums; }

.oc-sdk-badge { display: inline-flex; align-items: center; padding: ${len(1)} ${len(6)}; font-size: ${len(11)}; font-weight: 500; line-height: ${len(16)}; white-space: nowrap; }

.oc-sdk-list { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.oc-sdk-row { display: flex; align-items: center; gap: ${len(8)}; width: 100%; padding: ${len(6)} ${len(8)}; text-align: left; }
.oc-sdk-row-lead { flex: 0 0 auto; width: ${len(64)}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.75rem; }
.oc-sdk-row-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
.oc-sdk-row-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oc-sdk-row-sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.75rem; }
.oc-sdk-row-meta { flex: 0 0 auto; font-size: 0.75rem; font-variant-numeric: tabular-nums; }
.oc-sdk-list-empty { padding: ${len(16)} ${len(8)}; text-align: center; font-size: 0.8125rem; }

.oc-sdk-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: ${len(4)}; padding: ${len(40)} ${len(16)}; text-align: center; }
.oc-sdk-empty-title { margin: 0; font-size: 0.8125rem; font-weight: 600; }
.oc-sdk-empty-body { margin: 0; max-width: 32rem; font-size: 0.8125rem; }
.oc-sdk-empty-action { margin-top: ${len(12)}; }

@keyframes oc-sdk-spin { to { transform: rotate(360deg); } }
.oc-sdk-spinner { display: inline-flex; align-items: center; gap: ${len(8)}; font-size: 0.8125rem; }
.oc-sdk-spinner-ring { width: ${len(16)}; height: ${len(16)}; border: 2px solid transparent; animation: oc-sdk-spin .8s linear infinite; }
.oc-sdk-spinner[data-size="sm"] .oc-sdk-spinner-ring { width: ${len(12)}; height: ${len(12)}; }

.oc-sdk-banner { display: flex; align-items: flex-start; gap: ${len(12)}; padding: ${len(8)} ${len(12)}; border: 1px solid transparent; }
.oc-sdk-banner-text { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: ${len(2)}; }
.oc-sdk-banner-title { font-size: 0.8125rem; font-weight: 500; }
.oc-sdk-banner-body { font-size: 0.8125rem; }
.oc-sdk-banner-action { flex: 0 0 auto; }

.oc-sdk-separator { display: flex; align-items: center; gap: ${len(8)}; width: 100%; margin: ${len(8)} 0; font-size: 0.75rem; }
.oc-sdk-separator::before, .oc-sdk-separator::after { content: ""; flex: 1 1 auto; height: 1px; }
.oc-sdk-separator[data-labeled="false"]::after { display: none; }
.oc-sdk-popup > .oc-sdk-separator { margin: ${len(4)} 0; }

.oc-sdk-progress { display: flex; flex-direction: column; gap: ${len(4)}; min-width: 0; }
.oc-sdk-progress-label { display: flex; justify-content: space-between; font-size: 0.75rem; font-variant-numeric: tabular-nums; }
.oc-sdk-progress-track { height: ${len(6)}; overflow: hidden; }
.oc-sdk-progress-fill { height: 100%; transform-origin: left; transition: transform 200ms ease-out; }
.oc-sdk-progress-value { display: inline-flex; align-items: center; gap: ${len(2)}; }
.oc-sdk-progress[data-done="true"] .oc-sdk-progress-value { font-weight: 600; }

.oc-sdk-menu { position: relative; display: inline-flex; }

.oc-sdk-text { white-space: pre-wrap; overflow-wrap: anywhere; }
.oc-sdk-text img { display: block; max-width: 100%; margin: ${len(8)} 0; }

/* Under a finger the controls reach the app's touch sizes: rows and options 44px like its sheets, every other
   control at least 36px. Inputs keep 16px text, below which iOS zooms the page on focus. */
@media (pointer: coarse) {
  .oc-sdk-btn, .oc-sdk-input { height: ${len(40)}; }
  .oc-sdk-btn[data-size="sm"], .oc-sdk-btn[data-size="xs"], .oc-sdk-trigger, .oc-sdk-tab, .oc-sdk-popup-search .oc-sdk-input { height: ${len(36)}; }
  .oc-sdk-input, .oc-sdk-popup-search .oc-sdk-input { font-size: max(16px, 0.875rem); }
  .oc-sdk-search-clear { width: ${len(36)}; height: ${len(36)}; right: 0; }
  .oc-sdk-row, .oc-sdk-option { min-height: ${len(44)}; }
  .oc-sdk-check { min-height: ${len(36)}; padding: ${len(8)} 0; }
}
`;
  var GUEST_UI_LOOK_CSS = `${THEME_VARS}
.oc-sdk { color: ${fg}; font-family: ${font}; }
.oc-sdk :focus-visible, .oc-sdk:focus-visible { outline: none; }
.oc-sdk :where(button, a[href], [role="button"], [role="tab"], [role="option"]):focus-visible, button.oc-sdk:focus-visible { ${focusFill} }
.oc-sdk-mono { font-family: ${mono}; }
.oc-sdk-muted { color: ${muted}; }
${tone("success")}${tone("warning")}${tone("error")}${tone("info")}
.oc-sdk[data-tone="primary"], .oc-sdk [data-tone="primary"] { --oc-sdk-tone: ${primary}; --oc-sdk-tone-text: ${primaryText}; }

.oc-sdk-btn { border-radius: ${controlRadius}; transition: background 150ms ease-out, color 150ms ease-out; }
.oc-sdk-btn[data-size="xs"] { border-radius: ${smallRadius}; }
.oc-sdk-btn[data-variant="default"] { color: ${primaryText}; background: ${mix(primary, 10, bg)}; border-color: ${mix(primary, 12)}; ${litButton} }
.oc-sdk-btn[data-variant="default"]:hover { background: ${mix(primary, 16, bg)}; }
.oc-sdk-btn[data-variant="default"]:active { background: ${mix(primary, 22, bg)}; box-shadow: none; }
.oc-sdk-btn[data-variant="secondary"] { background: ${secondary}; color: var(--oc-fg); }
.oc-sdk-btn[data-variant="secondary"]:hover { background-image: linear-gradient(${hover}, ${hover}); }
.oc-sdk-btn[data-variant="secondary"]:active { background-image: linear-gradient(${active}, ${active}); }
.oc-sdk-btn[data-variant="outline"] { background: var(--oc-sdk-raised-bg); color: ${elevatedFg}; ${raised} }
.oc-sdk-btn[data-variant="outline"]:hover { background-image: linear-gradient(${hover}, ${hover}); }
.oc-sdk-btn[data-variant="outline"]:active { background-image: linear-gradient(${active}, ${active}); box-shadow: none; }
.oc-sdk-btn[data-variant="ghost"] { background: transparent; }
.oc-sdk-btn[data-variant="ghost"]:hover { background: ${hover}; }
.oc-sdk-btn[data-variant="ghost"]:active { background: ${active}; }
.oc-sdk-btn[data-variant="destructive"] { --oc-sdk-tone: ${v("status-error", "red")}; color: ${errorText}; background: ${mix("var(--oc-sdk-tone)", 7, bg)}; border-color: ${mix("var(--oc-sdk-tone)", 12)}; ${litButton} }
.oc-sdk-btn[data-variant="destructive"]:hover { background: ${mix("var(--oc-sdk-tone)", 9, bg)}; }
.oc-sdk-btn[data-variant="destructive"]:active { background: ${mix("var(--oc-sdk-tone)", 11, bg)}; box-shadow: none; }

.oc-sdk-field-note { color: ${muted}; }
.oc-sdk-field[data-invalid="true"] .oc-sdk-field-note { color: ${errorText}; }
.oc-sdk-input { border-radius: ${controlRadius}; background: var(--oc-sdk-field-bg); color: ${elevatedFg}; ${field("var(--oc-sdk-edge)")} transition: background 150ms ease-out; }
.oc-sdk-input::placeholder { color: ${muted}; }
.oc-sdk-input:hover:not(:focus) { background-image: linear-gradient(${hover}, ${hover}); }
.oc-sdk-input:focus, .oc-sdk-input:focus-visible { ${field(mix(fg, 26), "1px")} }
.oc-sdk-field[data-invalid="true"] .oc-sdk-input, .oc-sdk-field[data-invalid="true"] .oc-sdk-input:focus { ${field(v("status-error", "red"), "1px")} }
.oc-sdk-input[data-mono="true"] { font-family: ${mono}; }

.oc-sdk-search-icon { color: ${muted}; }
.oc-sdk-search[data-active="true"] .oc-sdk-search-icon { color: ${primary}; }
.oc-sdk-search-clear { border-radius: ${smallRadius}; color: ${muted}; }
.oc-sdk-search-clear:hover { background: ${hover}; color: ${fg}; }

.oc-sdk-trigger { border-radius: ${controlRadius}; background: var(--oc-sdk-raised-bg); color: ${elevatedFg}; ${raised} transition: background 150ms ease-out; }
.oc-sdk-trigger:hover { background-image: linear-gradient(${hover}, ${hover}); }
.oc-sdk-trigger[aria-expanded="true"] { background-image: linear-gradient(${active}, ${active}); }
.oc-sdk-trigger-value[data-empty="true"] { color: ${muted}; }
.oc-sdk-trigger-chevron { color: ${muted}; }
/* The app's floating level: the glass edge (a hairline ring and a lit top line, dark outside and light inside in dark themes) over soft shadows. The outer ring is the border, over the page like the app's. */
.oc-sdk-popup { --surface-foreground: ${elevatedFg}; border-color: var(--oc-sdk-float-edge); border-radius: 12px; background: ${elevated}; background-clip: padding-box; color: ${elevatedFg}; box-shadow: var(--oc-sdk-float); }
.oc-sdk-option { border-radius: 8px; }
.oc-sdk-option[data-active="true"] { background: ${hover}; }
/* A selected option shows a check mark in the text colour, like the app's own pickers. Options without the mark come
   from bundles built before it existed and keep the selection fill as their only sign of the choice. */
.oc-sdk-option[aria-selected="true"]:not([data-mark]) { background: ${selection}; color: ${selectionFg}; }
.oc-sdk-option-check { color: ${fg}; }
.oc-sdk-option[data-destructive="true"] { color: ${errorText}; }
.oc-sdk-option[data-destructive="true"][data-active="true"] { background: ${mix(v("status-error", "red"), 10)}; }
.oc-sdk-option-hint { color: ${muted}; }
.oc-sdk-popup-empty { color: ${muted}; }

/* Checked stays neutral: the mark carries the state, and the primary colour stays with primary actions. */
.oc-sdk-check-box { border-color: ${border}; border-radius: 4px; color: ${fg}; transition: border-color 150ms ease-out; }
.oc-sdk-check[aria-checked="true"] .oc-sdk-check-box { border-color: ${mix(fg, 60, border)}; }
.oc-sdk-check-thumb { border-radius: 9999px; background: ${border}; transition: background 150ms ease-out; }
.oc-sdk-check-thumb::after { border-radius: 9999px; background: ${bg}; transition: transform 150ms ease-out; }
.oc-sdk-check[aria-checked="true"] .oc-sdk-check-thumb { background: ${primary}; }
.oc-sdk-check[aria-checked="true"] .oc-sdk-check-thumb::after { transform: translateX(var(--oc-sdk-thumb-travel, 16px)); }
.oc-sdk-check:focus-visible { box-shadow: none; }
.oc-sdk-check:focus-visible .oc-sdk-check-box, .oc-sdk-check:focus-visible .oc-sdk-check-thumb { ${focusFill} }
.oc-sdk-check-desc { color: ${muted}; }

.oc-sdk-tabs { border-radius: 10px; }
.oc-sdk-tabs[data-track="true"] { background: ${mix(fg, 4)}; box-shadow: inset 0 1px 2px 0 rgb(0 0 0 / 0.16); }
.oc-sdk-tab { border-radius: 8px; color: ${muted}; transition: color 150ms ease-out, background 150ms ease-out; }
.oc-sdk-tab:hover { color: ${fg}; }
.oc-sdk-tab[aria-selected="true"] { color: ${selectionFg}; background: ${selection}; border-color: ${border}; }
.oc-sdk-tabs[data-track="true"] .oc-sdk-tab[aria-selected="true"] { color: ${elevatedFg}; background: var(--oc-sdk-raised-bg); ${raised} }
.oc-sdk-tab-count { color: ${muted}; }

/* The app's neutral badge: a step of the text colour, the same in every theme. */
.oc-sdk-badge { border-radius: 9999px; background: ${mix(fg, 6)}; color: ${muted}; }
.oc-sdk-badge[data-tone] { color: var(--oc-sdk-tone-text, var(--oc-sdk-tone)); background: ${mix("var(--oc-sdk-tone)", 15)}; }

.oc-sdk-row { border-radius: 6px; transition: background 120ms ease-out; }
.oc-sdk-row:hover, .oc-sdk-row[data-active="true"] { background: ${hover}; }
.oc-sdk-row[aria-selected="true"] { background: ${selection}; color: ${selectionFg}; }
.oc-sdk-row-lead { font-family: ${mono}; color: ${muted}; }
.oc-sdk-row-sub { color: ${muted}; }
.oc-sdk-row-meta { color: ${muted}; }
.oc-sdk-row[aria-selected="true"] .oc-sdk-row-lead, .oc-sdk-row[aria-selected="true"] .oc-sdk-row-sub, .oc-sdk-row[aria-selected="true"] .oc-sdk-row-meta { color: inherit; opacity: .75; }
.oc-sdk-list-empty { color: ${muted}; }

.oc-sdk-empty-body { color: ${muted}; }

.oc-sdk-spinner { color: ${muted}; }
.oc-sdk-spinner-ring { border-color: ${border}; border-top-color: ${primary}; border-radius: 9999px; }

/* Set apart by its tint alone, like the app's banners. */
.oc-sdk-banner { border-color: transparent; border-radius: 8px; background: ${mix("var(--oc-sdk-tone)", 10)}; }
.oc-sdk-banner-title { color: var(--oc-sdk-tone-text, var(--oc-sdk-tone)); }
.oc-sdk-banner-body { color: ${muted}; }

.oc-sdk-separator { color: ${muted}; }
.oc-sdk-separator::before, .oc-sdk-separator::after { background: ${mix(border, 40)}; }

.oc-sdk-progress-label { color: ${muted}; }
/* The app's progress: a groove a step of the text colour, green once done. Older bundles mark done only through aria-valuenow. */
.oc-sdk-progress-track { border-radius: 9999px; background: ${mix(fg, 6)}; }
.oc-sdk-progress-fill { border-radius: 9999px; background: var(--oc-sdk-tone, ${primary}); }
.oc-sdk-progress-track[aria-valuenow="100"] > .oc-sdk-progress-fill:not([data-tone]) { background: ${v("status-success", "currentColor")}; }
.oc-sdk-progress[data-done="true"] .oc-sdk-progress-value { color: ${v("success-text", "inherit")}; }

.oc-sdk-text a { color: ${primaryText}; text-decoration: underline; text-underline-offset: 2px; }
.oc-sdk-text img { border-radius: 8px; border: 1px solid ${mix(border, 60)}; }
`;
  var UI_CSS = `
${GUEST_SCROLLBAR_CSS}
${UI_SIZE_CSS}
${GUEST_UI_LOOK_CSS}`;

  // src/infrastructure/openchamber-host.js
  function createOpenChamberHost() {
    return connectHost();
  }

  // node_modules/jsonc-parser/lib/esm/impl/scanner.js
  function createScanner(text, ignoreTrivia = false) {
    const len2 = text.length;
    let pos = 0, value = "", tokenOffset = 0, token = 16, lineNumber = 0, lineStartOffset = 0, tokenLineStartOffset = 0, prevTokenLineStartOffset = 0, scanError = 0;
    function scanHexDigits(count, exact) {
      let digits = 0;
      let value2 = 0;
      while (digits < count || !exact) {
        let ch = text.charCodeAt(pos);
        if (ch >= 48 && ch <= 57) {
          value2 = value2 * 16 + ch - 48;
        } else if (ch >= 65 && ch <= 70) {
          value2 = value2 * 16 + ch - 65 + 10;
        } else if (ch >= 97 && ch <= 102) {
          value2 = value2 * 16 + ch - 97 + 10;
        } else {
          break;
        }
        pos++;
        digits++;
      }
      if (digits < count) {
        value2 = -1;
      }
      return value2;
    }
    function setPosition(newPosition) {
      pos = newPosition;
      value = "";
      tokenOffset = 0;
      token = 16;
      scanError = 0;
    }
    function scanNumber() {
      let start = pos;
      if (text.charCodeAt(pos) === 48) {
        pos++;
      } else {
        pos++;
        while (pos < text.length && isDigit(text.charCodeAt(pos))) {
          pos++;
        }
      }
      if (pos < text.length && text.charCodeAt(pos) === 46) {
        pos++;
        if (pos < text.length && isDigit(text.charCodeAt(pos))) {
          pos++;
          while (pos < text.length && isDigit(text.charCodeAt(pos))) {
            pos++;
          }
        } else {
          scanError = 3;
          return text.substring(start, pos);
        }
      }
      let end = pos;
      if (pos < text.length && (text.charCodeAt(pos) === 69 || text.charCodeAt(pos) === 101)) {
        pos++;
        if (pos < text.length && text.charCodeAt(pos) === 43 || text.charCodeAt(pos) === 45) {
          pos++;
        }
        if (pos < text.length && isDigit(text.charCodeAt(pos))) {
          pos++;
          while (pos < text.length && isDigit(text.charCodeAt(pos))) {
            pos++;
          }
          end = pos;
        } else {
          scanError = 3;
        }
      }
      return text.substring(start, end);
    }
    function scanString() {
      let result = "", start = pos;
      while (true) {
        if (pos >= len2) {
          result += text.substring(start, pos);
          scanError = 2;
          break;
        }
        const ch = text.charCodeAt(pos);
        if (ch === 34) {
          result += text.substring(start, pos);
          pos++;
          break;
        }
        if (ch === 92) {
          result += text.substring(start, pos);
          pos++;
          if (pos >= len2) {
            scanError = 2;
            break;
          }
          const ch2 = text.charCodeAt(pos++);
          switch (ch2) {
            case 34:
              result += '"';
              break;
            case 92:
              result += "\\";
              break;
            case 47:
              result += "/";
              break;
            case 98:
              result += "\b";
              break;
            case 102:
              result += "\f";
              break;
            case 110:
              result += "\n";
              break;
            case 114:
              result += "\r";
              break;
            case 116:
              result += "	";
              break;
            case 117:
              const ch3 = scanHexDigits(4, true);
              if (ch3 >= 0) {
                result += String.fromCharCode(ch3);
              } else {
                scanError = 4;
              }
              break;
            default:
              scanError = 5;
          }
          start = pos;
          continue;
        }
        if (ch >= 0 && ch <= 31) {
          if (isLineBreak(ch)) {
            result += text.substring(start, pos);
            scanError = 2;
            break;
          } else {
            scanError = 6;
          }
        }
        pos++;
      }
      return result;
    }
    function scanNext() {
      value = "";
      scanError = 0;
      tokenOffset = pos;
      lineStartOffset = lineNumber;
      prevTokenLineStartOffset = tokenLineStartOffset;
      if (pos >= len2) {
        tokenOffset = len2;
        return token = 17;
      }
      let code = text.charCodeAt(pos);
      if (isWhiteSpace(code)) {
        do {
          pos++;
          value += String.fromCharCode(code);
          code = text.charCodeAt(pos);
        } while (isWhiteSpace(code));
        return token = 15;
      }
      if (isLineBreak(code)) {
        pos++;
        value += String.fromCharCode(code);
        if (code === 13 && text.charCodeAt(pos) === 10) {
          pos++;
          value += "\n";
        }
        lineNumber++;
        tokenLineStartOffset = pos;
        return token = 14;
      }
      switch (code) {
        // tokens: []{}:,
        case 123:
          pos++;
          return token = 1;
        case 125:
          pos++;
          return token = 2;
        case 91:
          pos++;
          return token = 3;
        case 93:
          pos++;
          return token = 4;
        case 58:
          pos++;
          return token = 6;
        case 44:
          pos++;
          return token = 5;
        // strings
        case 34:
          pos++;
          value = scanString();
          return token = 10;
        // comments
        case 47:
          const start = pos - 1;
          if (text.charCodeAt(pos + 1) === 47) {
            pos += 2;
            while (pos < len2) {
              if (isLineBreak(text.charCodeAt(pos))) {
                break;
              }
              pos++;
            }
            value = text.substring(start, pos);
            return token = 12;
          }
          if (text.charCodeAt(pos + 1) === 42) {
            pos += 2;
            const safeLength = len2 - 1;
            let commentClosed = false;
            while (pos < safeLength) {
              const ch = text.charCodeAt(pos);
              if (ch === 42 && text.charCodeAt(pos + 1) === 47) {
                pos += 2;
                commentClosed = true;
                break;
              }
              pos++;
              if (isLineBreak(ch)) {
                if (ch === 13 && text.charCodeAt(pos) === 10) {
                  pos++;
                }
                lineNumber++;
                tokenLineStartOffset = pos;
              }
            }
            if (!commentClosed) {
              pos++;
              scanError = 1;
            }
            value = text.substring(start, pos);
            return token = 13;
          }
          value += String.fromCharCode(code);
          pos++;
          return token = 16;
        // numbers
        case 45:
          value += String.fromCharCode(code);
          pos++;
          if (pos === len2 || !isDigit(text.charCodeAt(pos))) {
            return token = 16;
          }
        // found a minus, followed by a number so
        // we fall through to proceed with scanning
        // numbers
        case 48:
        case 49:
        case 50:
        case 51:
        case 52:
        case 53:
        case 54:
        case 55:
        case 56:
        case 57:
          value += scanNumber();
          return token = 11;
        // literals and unknown symbols
        default:
          while (pos < len2 && isUnknownContentCharacter(code)) {
            pos++;
            code = text.charCodeAt(pos);
          }
          if (tokenOffset !== pos) {
            value = text.substring(tokenOffset, pos);
            switch (value) {
              case "true":
                return token = 8;
              case "false":
                return token = 9;
              case "null":
                return token = 7;
            }
            return token = 16;
          }
          value += String.fromCharCode(code);
          pos++;
          return token = 16;
      }
    }
    function isUnknownContentCharacter(code) {
      if (isWhiteSpace(code) || isLineBreak(code)) {
        return false;
      }
      switch (code) {
        case 125:
        case 93:
        case 123:
        case 91:
        case 34:
        case 58:
        case 44:
        case 47:
          return false;
      }
      return true;
    }
    function scanNextNonTrivia() {
      let result;
      do {
        result = scanNext();
      } while (result >= 12 && result <= 15);
      return result;
    }
    return {
      setPosition,
      getPosition: () => pos,
      scan: ignoreTrivia ? scanNextNonTrivia : scanNext,
      getToken: () => token,
      getTokenValue: () => value,
      getTokenOffset: () => tokenOffset,
      getTokenLength: () => pos - tokenOffset,
      getTokenStartLine: () => lineStartOffset,
      getTokenStartCharacter: () => tokenOffset - prevTokenLineStartOffset,
      getTokenError: () => scanError
    };
  }
  function isWhiteSpace(ch) {
    return ch === 32 || ch === 9;
  }
  function isLineBreak(ch) {
    return ch === 10 || ch === 13;
  }
  function isDigit(ch) {
    return ch >= 48 && ch <= 57;
  }
  var CharacterCodes;
  (function(CharacterCodes2) {
    CharacterCodes2[CharacterCodes2["lineFeed"] = 10] = "lineFeed";
    CharacterCodes2[CharacterCodes2["carriageReturn"] = 13] = "carriageReturn";
    CharacterCodes2[CharacterCodes2["space"] = 32] = "space";
    CharacterCodes2[CharacterCodes2["_0"] = 48] = "_0";
    CharacterCodes2[CharacterCodes2["_1"] = 49] = "_1";
    CharacterCodes2[CharacterCodes2["_2"] = 50] = "_2";
    CharacterCodes2[CharacterCodes2["_3"] = 51] = "_3";
    CharacterCodes2[CharacterCodes2["_4"] = 52] = "_4";
    CharacterCodes2[CharacterCodes2["_5"] = 53] = "_5";
    CharacterCodes2[CharacterCodes2["_6"] = 54] = "_6";
    CharacterCodes2[CharacterCodes2["_7"] = 55] = "_7";
    CharacterCodes2[CharacterCodes2["_8"] = 56] = "_8";
    CharacterCodes2[CharacterCodes2["_9"] = 57] = "_9";
    CharacterCodes2[CharacterCodes2["a"] = 97] = "a";
    CharacterCodes2[CharacterCodes2["b"] = 98] = "b";
    CharacterCodes2[CharacterCodes2["c"] = 99] = "c";
    CharacterCodes2[CharacterCodes2["d"] = 100] = "d";
    CharacterCodes2[CharacterCodes2["e"] = 101] = "e";
    CharacterCodes2[CharacterCodes2["f"] = 102] = "f";
    CharacterCodes2[CharacterCodes2["g"] = 103] = "g";
    CharacterCodes2[CharacterCodes2["h"] = 104] = "h";
    CharacterCodes2[CharacterCodes2["i"] = 105] = "i";
    CharacterCodes2[CharacterCodes2["j"] = 106] = "j";
    CharacterCodes2[CharacterCodes2["k"] = 107] = "k";
    CharacterCodes2[CharacterCodes2["l"] = 108] = "l";
    CharacterCodes2[CharacterCodes2["m"] = 109] = "m";
    CharacterCodes2[CharacterCodes2["n"] = 110] = "n";
    CharacterCodes2[CharacterCodes2["o"] = 111] = "o";
    CharacterCodes2[CharacterCodes2["p"] = 112] = "p";
    CharacterCodes2[CharacterCodes2["q"] = 113] = "q";
    CharacterCodes2[CharacterCodes2["r"] = 114] = "r";
    CharacterCodes2[CharacterCodes2["s"] = 115] = "s";
    CharacterCodes2[CharacterCodes2["t"] = 116] = "t";
    CharacterCodes2[CharacterCodes2["u"] = 117] = "u";
    CharacterCodes2[CharacterCodes2["v"] = 118] = "v";
    CharacterCodes2[CharacterCodes2["w"] = 119] = "w";
    CharacterCodes2[CharacterCodes2["x"] = 120] = "x";
    CharacterCodes2[CharacterCodes2["y"] = 121] = "y";
    CharacterCodes2[CharacterCodes2["z"] = 122] = "z";
    CharacterCodes2[CharacterCodes2["A"] = 65] = "A";
    CharacterCodes2[CharacterCodes2["B"] = 66] = "B";
    CharacterCodes2[CharacterCodes2["C"] = 67] = "C";
    CharacterCodes2[CharacterCodes2["D"] = 68] = "D";
    CharacterCodes2[CharacterCodes2["E"] = 69] = "E";
    CharacterCodes2[CharacterCodes2["F"] = 70] = "F";
    CharacterCodes2[CharacterCodes2["G"] = 71] = "G";
    CharacterCodes2[CharacterCodes2["H"] = 72] = "H";
    CharacterCodes2[CharacterCodes2["I"] = 73] = "I";
    CharacterCodes2[CharacterCodes2["J"] = 74] = "J";
    CharacterCodes2[CharacterCodes2["K"] = 75] = "K";
    CharacterCodes2[CharacterCodes2["L"] = 76] = "L";
    CharacterCodes2[CharacterCodes2["M"] = 77] = "M";
    CharacterCodes2[CharacterCodes2["N"] = 78] = "N";
    CharacterCodes2[CharacterCodes2["O"] = 79] = "O";
    CharacterCodes2[CharacterCodes2["P"] = 80] = "P";
    CharacterCodes2[CharacterCodes2["Q"] = 81] = "Q";
    CharacterCodes2[CharacterCodes2["R"] = 82] = "R";
    CharacterCodes2[CharacterCodes2["S"] = 83] = "S";
    CharacterCodes2[CharacterCodes2["T"] = 84] = "T";
    CharacterCodes2[CharacterCodes2["U"] = 85] = "U";
    CharacterCodes2[CharacterCodes2["V"] = 86] = "V";
    CharacterCodes2[CharacterCodes2["W"] = 87] = "W";
    CharacterCodes2[CharacterCodes2["X"] = 88] = "X";
    CharacterCodes2[CharacterCodes2["Y"] = 89] = "Y";
    CharacterCodes2[CharacterCodes2["Z"] = 90] = "Z";
    CharacterCodes2[CharacterCodes2["asterisk"] = 42] = "asterisk";
    CharacterCodes2[CharacterCodes2["backslash"] = 92] = "backslash";
    CharacterCodes2[CharacterCodes2["closeBrace"] = 125] = "closeBrace";
    CharacterCodes2[CharacterCodes2["closeBracket"] = 93] = "closeBracket";
    CharacterCodes2[CharacterCodes2["colon"] = 58] = "colon";
    CharacterCodes2[CharacterCodes2["comma"] = 44] = "comma";
    CharacterCodes2[CharacterCodes2["dot"] = 46] = "dot";
    CharacterCodes2[CharacterCodes2["doubleQuote"] = 34] = "doubleQuote";
    CharacterCodes2[CharacterCodes2["minus"] = 45] = "minus";
    CharacterCodes2[CharacterCodes2["openBrace"] = 123] = "openBrace";
    CharacterCodes2[CharacterCodes2["openBracket"] = 91] = "openBracket";
    CharacterCodes2[CharacterCodes2["plus"] = 43] = "plus";
    CharacterCodes2[CharacterCodes2["slash"] = 47] = "slash";
    CharacterCodes2[CharacterCodes2["formFeed"] = 12] = "formFeed";
    CharacterCodes2[CharacterCodes2["tab"] = 9] = "tab";
  })(CharacterCodes || (CharacterCodes = {}));

  // node_modules/jsonc-parser/lib/esm/impl/string-intern.js
  var cachedSpaces = new Array(20).fill(0).map((_, index) => {
    return " ".repeat(index);
  });
  var maxCachedValues = 200;
  var cachedBreakLinesWithSpaces = {
    " ": {
      "\n": new Array(maxCachedValues).fill(0).map((_, index) => {
        return "\n" + " ".repeat(index);
      }),
      "\r": new Array(maxCachedValues).fill(0).map((_, index) => {
        return "\r" + " ".repeat(index);
      }),
      "\r\n": new Array(maxCachedValues).fill(0).map((_, index) => {
        return "\r\n" + " ".repeat(index);
      })
    },
    "	": {
      "\n": new Array(maxCachedValues).fill(0).map((_, index) => {
        return "\n" + "	".repeat(index);
      }),
      "\r": new Array(maxCachedValues).fill(0).map((_, index) => {
        return "\r" + "	".repeat(index);
      }),
      "\r\n": new Array(maxCachedValues).fill(0).map((_, index) => {
        return "\r\n" + "	".repeat(index);
      })
    }
  };
  var supportedEols = ["\n", "\r", "\r\n"];

  // node_modules/jsonc-parser/lib/esm/impl/format.js
  function format(documentText, range, options) {
    let initialIndentLevel;
    let formatText;
    let formatTextStart;
    let rangeStart;
    let rangeEnd;
    if (range) {
      rangeStart = range.offset;
      rangeEnd = rangeStart + range.length;
      formatTextStart = rangeStart;
      while (formatTextStart > 0 && !isEOL(documentText, formatTextStart - 1)) {
        formatTextStart--;
      }
      let endOffset = rangeEnd;
      while (endOffset < documentText.length && !isEOL(documentText, endOffset)) {
        endOffset++;
      }
      formatText = documentText.substring(formatTextStart, endOffset);
      initialIndentLevel = computeIndentLevel(formatText, options);
    } else {
      formatText = documentText;
      initialIndentLevel = 0;
      formatTextStart = 0;
      rangeStart = 0;
      rangeEnd = documentText.length;
    }
    const eol = getEOL(options, documentText);
    const eolFastPathSupported = supportedEols.includes(eol);
    let numberLineBreaks = 0;
    let indentLevel = 0;
    let indentValue;
    if (options.insertSpaces) {
      indentValue = cachedSpaces[options.tabSize || 4] ?? repeat(cachedSpaces[1], options.tabSize || 4);
    } else {
      indentValue = "	";
    }
    const indentType = indentValue === "	" ? "	" : " ";
    let scanner = createScanner(formatText, false);
    let hasError = false;
    function newLinesAndIndent() {
      if (numberLineBreaks > 1) {
        return repeat(eol, numberLineBreaks) + repeat(indentValue, initialIndentLevel + indentLevel);
      }
      const amountOfSpaces = indentValue.length * (initialIndentLevel + indentLevel);
      if (!eolFastPathSupported || amountOfSpaces > cachedBreakLinesWithSpaces[indentType][eol].length) {
        return eol + repeat(indentValue, initialIndentLevel + indentLevel);
      }
      if (amountOfSpaces <= 0) {
        return eol;
      }
      return cachedBreakLinesWithSpaces[indentType][eol][amountOfSpaces];
    }
    function scanNext() {
      let token = scanner.scan();
      numberLineBreaks = 0;
      while (token === 15 || token === 14) {
        if (token === 14 && options.keepLines) {
          numberLineBreaks += 1;
        } else if (token === 14) {
          numberLineBreaks = 1;
        }
        token = scanner.scan();
      }
      hasError = token === 16 || scanner.getTokenError() !== 0;
      return token;
    }
    const editOperations = [];
    function addEdit(text, startOffset, endOffset) {
      if (!hasError && (!range || startOffset < rangeEnd && endOffset > rangeStart) && documentText.substring(startOffset, endOffset) !== text) {
        editOperations.push({ offset: startOffset, length: endOffset - startOffset, content: text });
      }
    }
    let firstToken = scanNext();
    if (options.keepLines && numberLineBreaks > 0) {
      addEdit(repeat(eol, numberLineBreaks), 0, 0);
    }
    if (firstToken !== 17) {
      let firstTokenStart = scanner.getTokenOffset() + formatTextStart;
      let initialIndent = indentValue.length * initialIndentLevel < 20 && options.insertSpaces ? cachedSpaces[indentValue.length * initialIndentLevel] : repeat(indentValue, initialIndentLevel);
      addEdit(initialIndent, formatTextStart, firstTokenStart);
    }
    while (firstToken !== 17) {
      let firstTokenEnd = scanner.getTokenOffset() + scanner.getTokenLength() + formatTextStart;
      let secondToken = scanNext();
      let replaceContent = "";
      let needsLineBreak = false;
      while (numberLineBreaks === 0 && (secondToken === 12 || secondToken === 13)) {
        let commentTokenStart = scanner.getTokenOffset() + formatTextStart;
        addEdit(cachedSpaces[1], firstTokenEnd, commentTokenStart);
        firstTokenEnd = scanner.getTokenOffset() + scanner.getTokenLength() + formatTextStart;
        needsLineBreak = secondToken === 12;
        replaceContent = needsLineBreak ? newLinesAndIndent() : "";
        secondToken = scanNext();
      }
      if (secondToken === 2) {
        if (firstToken !== 1) {
          indentLevel--;
        }
        ;
        if (options.keepLines && numberLineBreaks > 0 || !options.keepLines && firstToken !== 1) {
          replaceContent = newLinesAndIndent();
        } else if (options.keepLines) {
          replaceContent = cachedSpaces[1];
        }
      } else if (secondToken === 4) {
        if (firstToken !== 3) {
          indentLevel--;
        }
        ;
        if (options.keepLines && numberLineBreaks > 0 || !options.keepLines && firstToken !== 3) {
          replaceContent = newLinesAndIndent();
        } else if (options.keepLines) {
          replaceContent = cachedSpaces[1];
        }
      } else {
        switch (firstToken) {
          case 3:
          case 1:
            indentLevel++;
            if (options.keepLines && numberLineBreaks > 0 || !options.keepLines) {
              replaceContent = newLinesAndIndent();
            } else {
              replaceContent = cachedSpaces[1];
            }
            break;
          case 5:
            if (options.keepLines && numberLineBreaks > 0 || !options.keepLines) {
              replaceContent = newLinesAndIndent();
            } else {
              replaceContent = cachedSpaces[1];
            }
            break;
          case 12:
            replaceContent = newLinesAndIndent();
            break;
          case 13:
            if (numberLineBreaks > 0) {
              replaceContent = newLinesAndIndent();
            } else if (!needsLineBreak) {
              replaceContent = cachedSpaces[1];
            }
            break;
          case 6:
            if (options.keepLines && numberLineBreaks > 0) {
              replaceContent = newLinesAndIndent();
            } else if (!needsLineBreak) {
              replaceContent = cachedSpaces[1];
            }
            break;
          case 10:
            if (options.keepLines && numberLineBreaks > 0) {
              replaceContent = newLinesAndIndent();
            } else if (secondToken === 6 && !needsLineBreak) {
              replaceContent = "";
            }
            break;
          case 7:
          case 8:
          case 9:
          case 11:
          case 2:
          case 4:
            if (options.keepLines && numberLineBreaks > 0) {
              replaceContent = newLinesAndIndent();
            } else {
              if ((secondToken === 12 || secondToken === 13) && !needsLineBreak) {
                replaceContent = cachedSpaces[1];
              } else if (secondToken !== 5 && secondToken !== 17) {
                hasError = true;
              }
            }
            break;
          case 16:
            hasError = true;
            break;
        }
        if (numberLineBreaks > 0 && (secondToken === 12 || secondToken === 13)) {
          replaceContent = newLinesAndIndent();
        }
      }
      if (secondToken === 17) {
        if (options.keepLines && numberLineBreaks > 0) {
          replaceContent = newLinesAndIndent();
        } else {
          replaceContent = options.insertFinalNewline ? eol : "";
        }
      }
      const secondTokenStart = scanner.getTokenOffset() + formatTextStart;
      addEdit(replaceContent, firstTokenEnd, secondTokenStart);
      firstToken = secondToken;
    }
    return editOperations;
  }
  function repeat(s, count) {
    let result = "";
    for (let i = 0; i < count; i++) {
      result += s;
    }
    return result;
  }
  function computeIndentLevel(content, options) {
    let i = 0;
    let nChars = 0;
    const tabSize = options.tabSize || 4;
    while (i < content.length) {
      let ch = content.charAt(i);
      if (ch === cachedSpaces[1]) {
        nChars++;
      } else if (ch === "	") {
        nChars += tabSize;
      } else {
        break;
      }
      i++;
    }
    return Math.floor(nChars / tabSize);
  }
  function getEOL(options, text) {
    for (let i = 0; i < text.length; i++) {
      const ch = text.charAt(i);
      if (ch === "\r") {
        if (i + 1 < text.length && text.charAt(i + 1) === "\n") {
          return "\r\n";
        }
        return "\r";
      } else if (ch === "\n") {
        return "\n";
      }
    }
    return options && options.eol || "\n";
  }
  function isEOL(text, offset) {
    return "\r\n".indexOf(text.charAt(offset)) !== -1;
  }

  // node_modules/jsonc-parser/lib/esm/impl/parser.js
  var ParseOptions;
  (function(ParseOptions2) {
    ParseOptions2.DEFAULT = {
      allowTrailingComma: false
    };
  })(ParseOptions || (ParseOptions = {}));
  function parse(text, errors = [], options = ParseOptions.DEFAULT) {
    let currentProperty = null;
    let currentParent = [];
    const previousParents = [];
    function onValue(value) {
      if (Array.isArray(currentParent)) {
        currentParent.push(value);
      } else if (currentProperty !== null) {
        currentParent[currentProperty] = value;
      }
    }
    const visitor = {
      onObjectBegin: () => {
        const object = {};
        onValue(object);
        previousParents.push(currentParent);
        currentParent = object;
        currentProperty = null;
      },
      onObjectProperty: (name) => {
        currentProperty = name;
      },
      onObjectEnd: () => {
        currentParent = previousParents.pop();
      },
      onArrayBegin: () => {
        const array = [];
        onValue(array);
        previousParents.push(currentParent);
        currentParent = array;
        currentProperty = null;
      },
      onArrayEnd: () => {
        currentParent = previousParents.pop();
      },
      onLiteralValue: onValue,
      onError: (error, offset, length) => {
        errors.push({ error, offset, length });
      }
    };
    visit(text, visitor, options);
    return currentParent[0];
  }
  function parseTree(text, errors = [], options = ParseOptions.DEFAULT) {
    let currentParent = { type: "array", offset: -1, length: -1, children: [], parent: void 0 };
    function ensurePropertyComplete(endOffset) {
      if (currentParent.type === "property") {
        currentParent.length = endOffset - currentParent.offset;
        currentParent = currentParent.parent;
      }
    }
    function onValue(valueNode) {
      currentParent.children.push(valueNode);
      return valueNode;
    }
    const visitor = {
      onObjectBegin: (offset) => {
        currentParent = onValue({ type: "object", offset, length: -1, parent: currentParent, children: [] });
      },
      onObjectProperty: (name, offset, length) => {
        currentParent = onValue({ type: "property", offset, length: -1, parent: currentParent, children: [] });
        currentParent.children.push({ type: "string", value: name, offset, length, parent: currentParent });
      },
      onObjectEnd: (offset, length) => {
        ensurePropertyComplete(offset + length);
        currentParent.length = offset + length - currentParent.offset;
        currentParent = currentParent.parent;
        ensurePropertyComplete(offset + length);
      },
      onArrayBegin: (offset, length) => {
        currentParent = onValue({ type: "array", offset, length: -1, parent: currentParent, children: [] });
      },
      onArrayEnd: (offset, length) => {
        currentParent.length = offset + length - currentParent.offset;
        currentParent = currentParent.parent;
        ensurePropertyComplete(offset + length);
      },
      onLiteralValue: (value, offset, length) => {
        onValue({ type: getNodeType(value), offset, length, parent: currentParent, value });
        ensurePropertyComplete(offset + length);
      },
      onSeparator: (sep, offset, length) => {
        if (currentParent.type === "property") {
          if (sep === ":") {
            currentParent.colonOffset = offset;
          } else if (sep === ",") {
            ensurePropertyComplete(offset);
          }
        }
      },
      onError: (error, offset, length) => {
        errors.push({ error, offset, length });
      }
    };
    visit(text, visitor, options);
    const result = currentParent.children[0];
    if (result) {
      delete result.parent;
    }
    return result;
  }
  function findNodeAtLocation(root, path) {
    if (!root) {
      return void 0;
    }
    let node = root;
    for (let segment of path) {
      if (typeof segment === "string") {
        if (node.type !== "object" || !Array.isArray(node.children)) {
          return void 0;
        }
        let found = false;
        for (const propertyNode of node.children) {
          if (Array.isArray(propertyNode.children) && propertyNode.children[0].value === segment && propertyNode.children.length === 2) {
            node = propertyNode.children[1];
            found = true;
            break;
          }
        }
        if (!found) {
          return void 0;
        }
      } else {
        const index = segment;
        if (node.type !== "array" || index < 0 || !Array.isArray(node.children) || index >= node.children.length) {
          return void 0;
        }
        node = node.children[index];
      }
    }
    return node;
  }
  function visit(text, visitor, options = ParseOptions.DEFAULT) {
    const _scanner = createScanner(text, false);
    const _jsonPath = [];
    let suppressedCallbacks = 0;
    function toNoArgVisit(visitFunction) {
      return visitFunction ? () => suppressedCallbacks === 0 && visitFunction(_scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter()) : () => true;
    }
    function toOneArgVisit(visitFunction) {
      return visitFunction ? (arg) => suppressedCallbacks === 0 && visitFunction(arg, _scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter()) : () => true;
    }
    function toOneArgVisitWithPath(visitFunction) {
      return visitFunction ? (arg) => suppressedCallbacks === 0 && visitFunction(arg, _scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter(), () => _jsonPath.slice()) : () => true;
    }
    function toBeginVisit(visitFunction) {
      return visitFunction ? () => {
        if (suppressedCallbacks > 0) {
          suppressedCallbacks++;
        } else {
          let cbReturn = visitFunction(_scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter(), () => _jsonPath.slice());
          if (cbReturn === false) {
            suppressedCallbacks = 1;
          }
        }
      } : () => true;
    }
    function toEndVisit(visitFunction) {
      return visitFunction ? () => {
        if (suppressedCallbacks > 0) {
          suppressedCallbacks--;
        }
        if (suppressedCallbacks === 0) {
          visitFunction(_scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter());
        }
      } : () => true;
    }
    const onObjectBegin = toBeginVisit(visitor.onObjectBegin), onObjectProperty = toOneArgVisitWithPath(visitor.onObjectProperty), onObjectEnd = toEndVisit(visitor.onObjectEnd), onArrayBegin = toBeginVisit(visitor.onArrayBegin), onArrayEnd = toEndVisit(visitor.onArrayEnd), onLiteralValue = toOneArgVisitWithPath(visitor.onLiteralValue), onSeparator = toOneArgVisit(visitor.onSeparator), onComment = toNoArgVisit(visitor.onComment), onError = toOneArgVisit(visitor.onError);
    const disallowComments = options && options.disallowComments;
    const allowTrailingComma = options && options.allowTrailingComma;
    function scanNext() {
      while (true) {
        const token = _scanner.scan();
        switch (_scanner.getTokenError()) {
          case 4:
            handleError(
              14
              /* ParseErrorCode.InvalidUnicode */
            );
            break;
          case 5:
            handleError(
              15
              /* ParseErrorCode.InvalidEscapeCharacter */
            );
            break;
          case 3:
            handleError(
              13
              /* ParseErrorCode.UnexpectedEndOfNumber */
            );
            break;
          case 1:
            if (!disallowComments) {
              handleError(
                11
                /* ParseErrorCode.UnexpectedEndOfComment */
              );
            }
            break;
          case 2:
            handleError(
              12
              /* ParseErrorCode.UnexpectedEndOfString */
            );
            break;
          case 6:
            handleError(
              16
              /* ParseErrorCode.InvalidCharacter */
            );
            break;
        }
        switch (token) {
          case 12:
          case 13:
            if (disallowComments) {
              handleError(
                10
                /* ParseErrorCode.InvalidCommentToken */
              );
            } else {
              onComment();
            }
            break;
          case 16:
            handleError(
              1
              /* ParseErrorCode.InvalidSymbol */
            );
            break;
          case 15:
          case 14:
            break;
          default:
            return token;
        }
      }
    }
    function handleError(error, skipUntilAfter = [], skipUntil = []) {
      onError(error);
      if (skipUntilAfter.length + skipUntil.length > 0) {
        let token = _scanner.getToken();
        while (token !== 17) {
          if (skipUntilAfter.indexOf(token) !== -1) {
            scanNext();
            break;
          } else if (skipUntil.indexOf(token) !== -1) {
            break;
          }
          token = scanNext();
        }
      }
    }
    function parseString(isValue2) {
      const value = _scanner.getTokenValue();
      if (isValue2) {
        onLiteralValue(value);
      } else {
        onObjectProperty(value);
        _jsonPath.push(value);
      }
      scanNext();
      return true;
    }
    function parseLiteral() {
      switch (_scanner.getToken()) {
        case 11:
          const tokenValue = _scanner.getTokenValue();
          let value = Number(tokenValue);
          if (isNaN(value)) {
            handleError(
              2
              /* ParseErrorCode.InvalidNumberFormat */
            );
            value = 0;
          }
          onLiteralValue(value);
          break;
        case 7:
          onLiteralValue(null);
          break;
        case 8:
          onLiteralValue(true);
          break;
        case 9:
          onLiteralValue(false);
          break;
        default:
          return false;
      }
      scanNext();
      return true;
    }
    function parseProperty() {
      if (_scanner.getToken() !== 10) {
        handleError(3, [], [
          2,
          5
          /* SyntaxKind.CommaToken */
        ]);
        return false;
      }
      parseString(false);
      if (_scanner.getToken() === 6) {
        onSeparator(":");
        scanNext();
        if (!parseValue()) {
          handleError(4, [], [
            2,
            5
            /* SyntaxKind.CommaToken */
          ]);
        }
      } else {
        handleError(5, [], [
          2,
          5
          /* SyntaxKind.CommaToken */
        ]);
      }
      _jsonPath.pop();
      return true;
    }
    function parseObject() {
      onObjectBegin();
      scanNext();
      let needsComma = false;
      while (_scanner.getToken() !== 2 && _scanner.getToken() !== 17) {
        if (_scanner.getToken() === 5) {
          if (!needsComma) {
            handleError(4, [], []);
          }
          onSeparator(",");
          scanNext();
          if (_scanner.getToken() === 2 && allowTrailingComma) {
            break;
          }
        } else if (needsComma) {
          handleError(6, [], []);
        }
        if (!parseProperty()) {
          handleError(4, [], [
            2,
            5
            /* SyntaxKind.CommaToken */
          ]);
        }
        needsComma = true;
      }
      onObjectEnd();
      if (_scanner.getToken() !== 2) {
        handleError(7, [
          2
          /* SyntaxKind.CloseBraceToken */
        ], []);
      } else {
        scanNext();
      }
      return true;
    }
    function parseArray() {
      onArrayBegin();
      scanNext();
      let isFirstElement = true;
      let needsComma = false;
      while (_scanner.getToken() !== 4 && _scanner.getToken() !== 17) {
        if (_scanner.getToken() === 5) {
          if (!needsComma) {
            handleError(4, [], []);
          }
          onSeparator(",");
          scanNext();
          if (_scanner.getToken() === 4 && allowTrailingComma) {
            break;
          }
        } else if (needsComma) {
          handleError(6, [], []);
        }
        if (isFirstElement) {
          _jsonPath.push(0);
          isFirstElement = false;
        } else {
          _jsonPath[_jsonPath.length - 1]++;
        }
        if (!parseValue()) {
          handleError(4, [], [
            4,
            5
            /* SyntaxKind.CommaToken */
          ]);
        }
        needsComma = true;
      }
      onArrayEnd();
      if (!isFirstElement) {
        _jsonPath.pop();
      }
      if (_scanner.getToken() !== 4) {
        handleError(8, [
          4
          /* SyntaxKind.CloseBracketToken */
        ], []);
      } else {
        scanNext();
      }
      return true;
    }
    function parseValue() {
      switch (_scanner.getToken()) {
        case 3:
          return parseArray();
        case 1:
          return parseObject();
        case 10:
          return parseString(true);
        default:
          return parseLiteral();
      }
    }
    scanNext();
    if (_scanner.getToken() === 17) {
      if (options.allowEmptyContent) {
        return true;
      }
      handleError(4, [], []);
      return false;
    }
    if (!parseValue()) {
      handleError(4, [], []);
      return false;
    }
    if (_scanner.getToken() !== 17) {
      handleError(9, [], []);
    }
    return true;
  }
  function getNodeType(value) {
    switch (typeof value) {
      case "boolean":
        return "boolean";
      case "number":
        return "number";
      case "string":
        return "string";
      case "object": {
        if (!value) {
          return "null";
        } else if (Array.isArray(value)) {
          return "array";
        }
        return "object";
      }
      default:
        return "null";
    }
  }

  // node_modules/jsonc-parser/lib/esm/impl/edit.js
  function setProperty(text, originalPath, value, options) {
    const path = originalPath.slice();
    const errors = [];
    const root = parseTree(text, errors);
    let parent = void 0;
    let lastSegment = void 0;
    while (path.length > 0) {
      lastSegment = path.pop();
      parent = findNodeAtLocation(root, path);
      if (parent === void 0 && value !== void 0) {
        if (typeof lastSegment === "string") {
          value = { [lastSegment]: value };
        } else {
          value = [value];
        }
      } else {
        break;
      }
    }
    if (!parent) {
      if (value === void 0) {
        throw new Error("Can not delete in empty document");
      }
      return withFormatting(text, { offset: root ? root.offset : 0, length: root ? root.length : 0, content: JSON.stringify(value) }, options);
    } else if (parent.type === "object" && typeof lastSegment === "string" && Array.isArray(parent.children)) {
      const existing = findNodeAtLocation(parent, [lastSegment]);
      if (existing !== void 0) {
        if (value === void 0) {
          if (!existing.parent) {
            throw new Error("Malformed AST");
          }
          const propertyIndex = parent.children.indexOf(existing.parent);
          let removeBegin;
          let removeEnd = existing.parent.offset + existing.parent.length;
          if (propertyIndex > 0) {
            let previous = parent.children[propertyIndex - 1];
            removeBegin = previous.offset + previous.length;
          } else {
            removeBegin = parent.offset + 1;
            if (parent.children.length > 1) {
              let next = parent.children[1];
              removeEnd = next.offset;
            }
          }
          return withFormatting(text, { offset: removeBegin, length: removeEnd - removeBegin, content: "" }, options);
        } else {
          return withFormatting(text, { offset: existing.offset, length: existing.length, content: JSON.stringify(value) }, options);
        }
      } else {
        if (value === void 0) {
          return [];
        }
        const newProperty = `${JSON.stringify(lastSegment)}: ${JSON.stringify(value)}`;
        const index = options.getInsertionIndex ? options.getInsertionIndex(parent.children.map((p) => p.children[0].value)) : parent.children.length;
        let edit;
        if (index > 0) {
          let previous = parent.children[index - 1];
          edit = { offset: previous.offset + previous.length, length: 0, content: "," + newProperty };
        } else if (parent.children.length === 0) {
          edit = { offset: parent.offset + 1, length: 0, content: newProperty };
        } else {
          edit = { offset: parent.offset + 1, length: 0, content: newProperty + "," };
        }
        return withFormatting(text, edit, options);
      }
    } else if (parent.type === "array" && typeof lastSegment === "number" && Array.isArray(parent.children)) {
      const insertIndex = lastSegment;
      if (insertIndex === -1) {
        const newProperty = `${JSON.stringify(value)}`;
        let edit;
        if (parent.children.length === 0) {
          edit = { offset: parent.offset + 1, length: 0, content: newProperty };
        } else {
          const previous = parent.children[parent.children.length - 1];
          edit = { offset: previous.offset + previous.length, length: 0, content: "," + newProperty };
        }
        return withFormatting(text, edit, options);
      } else if (value === void 0 && parent.children.length >= 0) {
        const removalIndex = lastSegment;
        const toRemove = parent.children[removalIndex];
        let edit;
        if (parent.children.length === 1) {
          edit = { offset: parent.offset + 1, length: parent.length - 2, content: "" };
        } else if (parent.children.length - 1 === removalIndex) {
          let previous = parent.children[removalIndex - 1];
          let offset = previous.offset + previous.length;
          let parentEndOffset = parent.offset + parent.length;
          edit = { offset, length: parentEndOffset - 2 - offset, content: "" };
        } else {
          edit = { offset: toRemove.offset, length: parent.children[removalIndex + 1].offset - toRemove.offset, content: "" };
        }
        return withFormatting(text, edit, options);
      } else if (value !== void 0) {
        let edit;
        const newProperty = `${JSON.stringify(value)}`;
        if (!options.isArrayInsertion && parent.children.length > lastSegment) {
          const toModify = parent.children[lastSegment];
          edit = { offset: toModify.offset, length: toModify.length, content: newProperty };
        } else if (parent.children.length === 0 || lastSegment === 0) {
          edit = { offset: parent.offset + 1, length: 0, content: parent.children.length === 0 ? newProperty : newProperty + "," };
        } else {
          const index = lastSegment > parent.children.length ? parent.children.length : lastSegment;
          const previous = parent.children[index - 1];
          edit = { offset: previous.offset + previous.length, length: 0, content: "," + newProperty };
        }
        return withFormatting(text, edit, options);
      } else {
        throw new Error(`Can not ${value === void 0 ? "remove" : options.isArrayInsertion ? "insert" : "modify"} Array index ${insertIndex} as length is not sufficient`);
      }
    } else {
      throw new Error(`Can not add ${typeof lastSegment !== "number" ? "index" : "property"} to parent of type ${parent.type}`);
    }
  }
  function withFormatting(text, edit, options) {
    if (!options.formattingOptions) {
      return [edit];
    }
    let newText = applyEdit(text, edit);
    let begin = edit.offset;
    let end = edit.offset + edit.content.length;
    if (edit.length === 0 || edit.content.length === 0) {
      while (begin > 0 && !isEOL(newText, begin - 1)) {
        begin--;
      }
      while (end < newText.length && !isEOL(newText, end)) {
        end++;
      }
    }
    const edits = format(newText, { offset: begin, length: end - begin }, { ...options.formattingOptions, keepLines: false });
    for (let i = edits.length - 1; i >= 0; i--) {
      const edit2 = edits[i];
      newText = applyEdit(newText, edit2);
      begin = Math.min(begin, edit2.offset);
      end = Math.max(end, edit2.offset + edit2.length);
      end += edit2.content.length - edit2.length;
    }
    const editLength = text.length - (newText.length - end) - begin;
    return [{ offset: begin, length: editLength, content: newText.substring(begin, end) }];
  }
  function applyEdit(text, edit) {
    return text.substring(0, edit.offset) + edit.content + text.substring(edit.offset + edit.length);
  }

  // node_modules/jsonc-parser/lib/esm/main.js
  var ScanError;
  (function(ScanError2) {
    ScanError2[ScanError2["None"] = 0] = "None";
    ScanError2[ScanError2["UnexpectedEndOfComment"] = 1] = "UnexpectedEndOfComment";
    ScanError2[ScanError2["UnexpectedEndOfString"] = 2] = "UnexpectedEndOfString";
    ScanError2[ScanError2["UnexpectedEndOfNumber"] = 3] = "UnexpectedEndOfNumber";
    ScanError2[ScanError2["InvalidUnicode"] = 4] = "InvalidUnicode";
    ScanError2[ScanError2["InvalidEscapeCharacter"] = 5] = "InvalidEscapeCharacter";
    ScanError2[ScanError2["InvalidCharacter"] = 6] = "InvalidCharacter";
  })(ScanError || (ScanError = {}));
  var SyntaxKind;
  (function(SyntaxKind2) {
    SyntaxKind2[SyntaxKind2["OpenBraceToken"] = 1] = "OpenBraceToken";
    SyntaxKind2[SyntaxKind2["CloseBraceToken"] = 2] = "CloseBraceToken";
    SyntaxKind2[SyntaxKind2["OpenBracketToken"] = 3] = "OpenBracketToken";
    SyntaxKind2[SyntaxKind2["CloseBracketToken"] = 4] = "CloseBracketToken";
    SyntaxKind2[SyntaxKind2["CommaToken"] = 5] = "CommaToken";
    SyntaxKind2[SyntaxKind2["ColonToken"] = 6] = "ColonToken";
    SyntaxKind2[SyntaxKind2["NullKeyword"] = 7] = "NullKeyword";
    SyntaxKind2[SyntaxKind2["TrueKeyword"] = 8] = "TrueKeyword";
    SyntaxKind2[SyntaxKind2["FalseKeyword"] = 9] = "FalseKeyword";
    SyntaxKind2[SyntaxKind2["StringLiteral"] = 10] = "StringLiteral";
    SyntaxKind2[SyntaxKind2["NumericLiteral"] = 11] = "NumericLiteral";
    SyntaxKind2[SyntaxKind2["LineCommentTrivia"] = 12] = "LineCommentTrivia";
    SyntaxKind2[SyntaxKind2["BlockCommentTrivia"] = 13] = "BlockCommentTrivia";
    SyntaxKind2[SyntaxKind2["LineBreakTrivia"] = 14] = "LineBreakTrivia";
    SyntaxKind2[SyntaxKind2["Trivia"] = 15] = "Trivia";
    SyntaxKind2[SyntaxKind2["Unknown"] = 16] = "Unknown";
    SyntaxKind2[SyntaxKind2["EOF"] = 17] = "EOF";
  })(SyntaxKind || (SyntaxKind = {}));
  var parse2 = parse;
  var ParseErrorCode;
  (function(ParseErrorCode2) {
    ParseErrorCode2[ParseErrorCode2["InvalidSymbol"] = 1] = "InvalidSymbol";
    ParseErrorCode2[ParseErrorCode2["InvalidNumberFormat"] = 2] = "InvalidNumberFormat";
    ParseErrorCode2[ParseErrorCode2["PropertyNameExpected"] = 3] = "PropertyNameExpected";
    ParseErrorCode2[ParseErrorCode2["ValueExpected"] = 4] = "ValueExpected";
    ParseErrorCode2[ParseErrorCode2["ColonExpected"] = 5] = "ColonExpected";
    ParseErrorCode2[ParseErrorCode2["CommaExpected"] = 6] = "CommaExpected";
    ParseErrorCode2[ParseErrorCode2["CloseBraceExpected"] = 7] = "CloseBraceExpected";
    ParseErrorCode2[ParseErrorCode2["CloseBracketExpected"] = 8] = "CloseBracketExpected";
    ParseErrorCode2[ParseErrorCode2["EndOfFileExpected"] = 9] = "EndOfFileExpected";
    ParseErrorCode2[ParseErrorCode2["InvalidCommentToken"] = 10] = "InvalidCommentToken";
    ParseErrorCode2[ParseErrorCode2["UnexpectedEndOfComment"] = 11] = "UnexpectedEndOfComment";
    ParseErrorCode2[ParseErrorCode2["UnexpectedEndOfString"] = 12] = "UnexpectedEndOfString";
    ParseErrorCode2[ParseErrorCode2["UnexpectedEndOfNumber"] = 13] = "UnexpectedEndOfNumber";
    ParseErrorCode2[ParseErrorCode2["InvalidUnicode"] = 14] = "InvalidUnicode";
    ParseErrorCode2[ParseErrorCode2["InvalidEscapeCharacter"] = 15] = "InvalidEscapeCharacter";
    ParseErrorCode2[ParseErrorCode2["InvalidCharacter"] = 16] = "InvalidCharacter";
  })(ParseErrorCode || (ParseErrorCode = {}));
  function modify(text, path, value, options) {
    return setProperty(text, path, value, options);
  }
  function applyEdits(text, edits) {
    let sortedEdits = edits.slice(0).sort((a, b) => {
      const diff = a.offset - b.offset;
      if (diff === 0) {
        return a.length - b.length;
      }
      return diff;
    });
    let lastModifiedOffset = text.length;
    for (let i = sortedEdits.length - 1; i >= 0; i--) {
      let e = sortedEdits[i];
      if (e.offset + e.length <= lastModifiedOffset) {
        text = applyEdit(text, e);
      } else {
        throw new Error("Overlapping edit");
      }
      lastModifiedOffset = e.offset;
    }
    return text;
  }

  // src/domain/config.js
  var MANAGED_SKILLS_SUFFIX = "/opencode-skills/skills";
  var BANK_PATTERNS = [/^~\/Documents\/opencode-skills\/?$/, /^~\/opencode-skills\/?$/];
  var SKILL_POLICY_ACTION = "skill.use";
  function normalizeBankPath(input) {
    const raw = String(input || "").trim().replace(/\\/g, "/").replace(/\/+$/, "");
    if (!BANK_PATTERNS.some((re) => re.test(raw))) {
      throw new Error(
        "Ruta no permitida. El banco debe estar en ~/Documents/opencode-skills o ~/opencode-skills (patrones aprobados de la extensi\xF3n)."
      );
    }
    return raw;
  }
  function emptyConfigText() {
    return '{\n  "$schema": "https://opencode.ai/config.json"\n}\n';
  }
  function parseConfigText(text) {
    const errors = [];
    const value = parse2(text, errors, { allowTrailingComma: true, disallowComments: false });
    if (errors.length || !value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("No se pudo interpretar la configuraci\xF3n del proyecto como JSONC v\xE1lido.");
    }
    return value;
  }
  function matchesSkillResource(pattern, id) {
    if (pattern === id || pattern === "*") return true;
    if (!pattern.includes("*") && !pattern.includes("?")) return false;
    const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
    return new RegExp(`^${escaped}$`).test(id);
  }
  function isSkillPolicyRule(rule) {
    return Boolean(rule) && (rule.action === SKILL_POLICY_ACTION || rule.action === "skill") && typeof rule.resource === "string";
  }
  function collectSkillRules(config) {
    const rules = [];
    if (Array.isArray(config?.permissions)) {
      for (const rule of config.permissions) {
        if (!rule || rule.action !== "skill" || typeof rule.resource !== "string") continue;
        if (rule.effect === "allow" || rule.effect === "ask" || rule.effect === "deny") rules.push(rule);
      }
    }
    for (const list of [config?.experimental?.policies, config?.policies]) {
      if (!Array.isArray(list)) continue;
      for (const rule of list) {
        if (!isSkillPolicyRule(rule)) continue;
        if (rule.effect === "allow" || rule.effect === "ask" || rule.effect === "deny") rules.push(rule);
      }
    }
    return rules;
  }
  function skillEffect(config, id) {
    const rules = collectSkillRules(config);
    let effect = null;
    for (const rule of rules) {
      if (!matchesSkillResource(rule.resource, id)) continue;
      if (rule.effect === "allow" || rule.effect === "ask" || rule.effect === "deny") {
        effect = rule.effect;
      }
    }
    return effect;
  }
  function activeFromConfig(config, skillIds = null) {
    const rules = collectSkillRules(config);
    const states = /* @__PURE__ */ new Map();
    for (const rule of rules) {
      if (rule.resource.includes("*") || rule.resource.includes("?")) {
        if (rule.resource === "*" && rule.effect === "deny") states.clear();
        continue;
      }
      states.set(rule.resource, rule.effect === "allow");
    }
    if (Array.isArray(skillIds)) {
      for (const id of skillIds) {
        if (typeof id !== "string" || !id || id === "*") continue;
        const effect = skillEffect(config, id);
        if (effect !== null) states.set(id, effect === "allow");
      }
    }
    return new Set([...states.entries()].filter(([, active2]) => active2).map(([id]) => id));
  }
  function buildNextConfig(config, bankPath, activeIds, managedIds = activeIds, removeRuleIds = []) {
    const currentSkills = Array.isArray(config.skills) ? config.skills.slice() : [];
    const source = `${bankPath}/skills`;
    const nextSkills = currentSkills.filter((entry) => {
      if (typeof entry !== "string") return true;
      if (entry === source) return false;
      return !entry.replace(/\\/g, "/").endsWith(MANAGED_SKILLS_SUFFIX);
    });
    nextSkills.push(source);
    const active2 = new Set(activeIds);
    const managed = [...new Set(managedIds)].filter((id) => typeof id === "string" && id && id !== "*").sort();
    const managedSet = new Set(managed);
    const removeSet = new Set(removeRuleIds);
    const currentPermissions = Array.isArray(config.permissions) ? config.permissions : [];
    const keptPermissions = [];
    const convertedFromPermissions = [];
    for (const rule of currentPermissions) {
      if (!rule || rule.action !== "skill") {
        keptPermissions.push(rule);
        continue;
      }
      if (typeof rule.resource !== "string") continue;
      if (rule.resource === "*" || managedSet.has(rule.resource) || removeSet.has(rule.resource)) continue;
      if (rule.effect === "allow" || rule.effect === "deny") {
        convertedFromPermissions.push({ action: SKILL_POLICY_ACTION, resource: rule.resource, effect: rule.effect });
      }
    }
    const currentPolicies = Array.isArray(config.policies) ? config.policies : [];
    const keptPolicies = [];
    const keptPolicyResources = /* @__PURE__ */ new Set();
    for (const rule of currentPolicies) {
      if (!rule || rule.action !== SKILL_POLICY_ACTION) {
        keptPolicies.push(rule);
        continue;
      }
      if (typeof rule.resource !== "string") continue;
      if (rule.resource === "*" || managedSet.has(rule.resource) || removeSet.has(rule.resource)) continue;
      if (rule.effect !== "allow" && rule.effect !== "deny") continue;
      keptPolicies.push(rule);
      keptPolicyResources.add(rule.resource);
    }
    const convertedFromExperimental = [];
    let nextExperimental = config.experimental;
    if (config.experimental && Array.isArray(config.experimental.policies)) {
      const keptExperimentalPolicies = [];
      for (const rule of config.experimental.policies) {
        if (!isSkillPolicyRule(rule)) {
          keptExperimentalPolicies.push(rule);
          continue;
        }
        if (rule.resource === "*" || managedSet.has(rule.resource) || removeSet.has(rule.resource)) continue;
        if (rule.effect === "allow" || rule.effect === "deny") {
          convertedFromExperimental.push({ action: SKILL_POLICY_ACTION, resource: rule.resource, effect: rule.effect });
        }
      }
      nextExperimental = { ...config.experimental, policies: keptExperimentalPolicies };
    }
    const converted = [...convertedFromPermissions, ...convertedFromExperimental].filter(
      (rule) => !keptPolicyResources.has(rule.resource)
    );
    const nextPolicies = [
      ...converted,
      ...keptPolicies,
      ...managed.map((id) => ({
        action: SKILL_POLICY_ACTION,
        resource: id,
        effect: active2.has(id) ? "allow" : "deny"
      }))
    ];
    const nextConfig = { ...config, skills: nextSkills, policies: nextPolicies };
    if (config.permissions !== void 0) nextConfig.permissions = keptPermissions;
    if (nextExperimental !== void 0) nextConfig.experimental = nextExperimental;
    return nextConfig;
  }
  function applyConfigEdits(originalText, nextConfig) {
    const options = { formattingOptions: { insertSpaces: true, tabSize: 2, eol: "\n" } };
    let text = originalText;
    text = applyEdits(text, modify(text, ["skills"], nextConfig.skills, options));
    text = applyEdits(text, modify(text, ["policies"], nextConfig.policies, options));
    if (Object.prototype.hasOwnProperty.call(nextConfig, "permissions")) {
      text = applyEdits(text, modify(text, ["permissions"], nextConfig.permissions, options));
    }
    if (nextConfig.experimental && Array.isArray(nextConfig.experimental.policies)) {
      text = applyEdits(text, modify(text, ["experimental", "policies"], nextConfig.experimental.policies, options));
    }
    return text;
  }

  // src/domain/usage.js
  var USAGE_RETENTION_DAYS = 90;
  var MAX_EXT_EVENTS = 1500;
  function normalizeProjectPath(value) {
    return String(value || "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
  }
  function sameProject(a, b) {
    if (!a || !b) return false;
    return normalizeProjectPath(a) === normalizeProjectPath(b);
  }
  function parseEventLines(text) {
    const result = [];
    for (const line of String(text || "").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const event = JSON.parse(trimmed);
        if (event && typeof event === "object" && typeof event.ts === "string" && typeof event.event === "string") {
          result.push(event);
        }
      } catch {
      }
    }
    return result;
  }
  function trimEvents(events, now = Date.now(), retentionDays = USAGE_RETENTION_DAYS, maxEvents = MAX_EXT_EVENTS) {
    const minTs = now - retentionDays * 24 * 60 * 60 * 1e3;
    const kept = events.filter((event) => {
      const ts = Date.parse(event.ts);
      return Number.isFinite(ts) && ts >= minTs;
    }).sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
    return kept.slice(Math.max(0, kept.length - maxEvents));
  }
  function dedupeEvents(events) {
    const seenCalls = /* @__PURE__ */ new Set();
    const seenExact = /* @__PURE__ */ new Set();
    const result = [];
    for (const event of events) {
      if (event.event === "skill_loaded" && typeof event.callId === "string" && event.callId) {
        const key = `${event.callId}|${event.skillId}`;
        if (seenCalls.has(key)) continue;
        seenCalls.add(key);
      } else {
        const key = `${event.ts}|${event.event}|${event.project || ""}|${event.skillId || ""}|${event.trigger || ""}`;
        if (seenExact.has(key)) continue;
        seenExact.add(key);
      }
      result.push(event);
    }
    return result.sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  }
  function localDayKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  function aggregateUsage(events, options = {}) {
    const {
      skillsById = {},
      project = null,
      scope = "project",
      rangeDays = 30,
      now = Date.now(),
      slot = null,
      day = null
    } = options;
    const end = new Date(now);
    const start = now - rangeDays * 24 * 60 * 60 * 1e3;
    const filterProject = scope === "project" && project;
    const filterSlot = slot && Number.isInteger(slot.day) && Number.isInteger(slot.hour) ? slot : null;
    const filterDay = typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
    const bySkill = /* @__PURE__ */ new Map();
    const heatmap = Array.from({ length: 7 }, () => Array(24).fill(0));
    const trendDays = Math.min(Math.max(1, rangeDays), 30);
    const dayKeys = [];
    for (let i = trendDays - 1; i >= 0; i--) {
      dayKeys.push(localDayKey(new Date(now - i * 24 * 60 * 60 * 1e3)));
    }
    const daily = Object.fromEntries(dayKeys.map((key) => [key, 0]));
    let totalLoads = 0;
    let autoCount = 0;
    let manualCount = 0;
    const projectSet = /* @__PURE__ */ new Set();
    for (const event of events) {
      if (event.event !== "skill_loaded" || typeof event.skillId !== "string") continue;
      const ts = Date.parse(event.ts);
      if (!Number.isFinite(ts) || ts < start || ts > now + 6e4) continue;
      if (filterProject && !sameProject(event.project, project)) continue;
      const date = new Date(ts);
      const dayIndex = (date.getDay() + 6) % 7;
      const hour = date.getHours();
      const key = localDayKey(date);
      if (filterSlot && (dayIndex !== filterSlot.day || hour !== filterSlot.hour)) continue;
      if (filterDay && key !== filterDay) continue;
      const trigger = event.trigger === "manual" ? "manual" : "auto";
      const skill = skillsById[event.skillId];
      const bodyTokens = Number(skill?.bodyTokens) || 0;
      const entry = bySkill.get(event.skillId) || {
        id: event.skillId,
        total: 0,
        auto: 0,
        manual: 0,
        lastUsed: 0,
        estTokens: 0
      };
      entry.total += 1;
      if (trigger === "manual") entry.manual += 1;
      else entry.auto += 1;
      entry.lastUsed = Math.max(entry.lastUsed, ts);
      entry.estTokens = entry.total * bodyTokens;
      bySkill.set(event.skillId, entry);
      totalLoads += 1;
      if (trigger === "manual") manualCount += 1;
      else autoCount += 1;
      if (event.project) projectSet.add(event.project);
      heatmap[dayIndex][hour] += 1;
      if (key in daily) daily[key] += 1;
    }
    const ranking = [...bySkill.values()].sort((a, b) => b.total - a.total || a.id.localeCompare(b.id));
    return {
      rangeDays,
      scope,
      project,
      totalLoads,
      autoCount,
      manualCount,
      ranking,
      topSkills: ranking.slice(0, 10),
      bySkill,
      heatmap,
      trend: dayKeys.map((key) => ({ day: key, count: daily[key] })),
      projects: [...projectSet].sort(),
      generatedAt: now,
      endDate: end
    };
  }

  // src/domain/packages.js
  function uniqueIds(value) {
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter((id) => typeof id === "string" && id))];
  }
  function normalizePackageRecords(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const normalized = {};
    for (const [name, record] of Object.entries(raw)) {
      if (!record || typeof record !== "object" || Array.isArray(record)) continue;
      const ids = uniqueIds(record.ids);
      if (!ids.length) continue;
      normalized[name] = {
        mode: record.mode === "replace" ? "replace" : "add",
        ids,
        beforeActive: uniqueIds(record.beforeActive),
        appliedAt: typeof record.appliedAt === "string" ? record.appliedAt : ""
      };
    }
    return normalized;
  }
  function planApplyPackage({ appliedPackages = {}, name, mode, ids, bankIds, activeIds, now = "" }) {
    const bankSet = new Set(bankIds.filter((id) => typeof id === "string" && id));
    const packageIds = uniqueIds(ids).filter((id) => bankSet.has(id));
    const active2 = new Set([...activeIds].filter((id) => typeof id === "string" && id));
    const beforeBankActive = [...active2].filter((id) => bankSet.has(id));
    const previousRecord = appliedPackages && typeof appliedPackages === "object" ? appliedPackages[name] : null;
    const beforeActive = previousRecord ? uniqueIds(previousRecord.beforeActive) : beforeBankActive;
    const nextActive = new Set(active2);
    if (mode === "replace") {
      for (const id of bankSet) nextActive.delete(id);
      for (const id of packageIds) nextActive.add(id);
    } else {
      for (const id of packageIds) nextActive.add(id);
    }
    const nextApplied = {
      ...appliedPackages && typeof appliedPackages === "object" ? appliedPackages : {},
      [name]: {
        mode: mode === "replace" ? "replace" : "add",
        ids: packageIds,
        beforeActive,
        appliedAt: now
      }
    };
    return { nextActive, nextApplied, record: nextApplied[name] };
  }
  function planRemovePackage({ name, appliedPackages = {}, activeIds, bankIds }) {
    const records = appliedPackages && typeof appliedPackages === "object" ? appliedPackages : {};
    const record = records[name];
    if (!record) {
      return {
        nextActive: new Set(activeIds),
        nextApplied: { ...records },
        deactivated: [],
        restored: [],
        preserved: []
      };
    }
    const bankSet = new Set(bankIds.filter((id) => typeof id === "string" && id));
    const active2 = new Set([...activeIds].filter((id) => typeof id === "string" && id));
    const otherIds = /* @__PURE__ */ new Set();
    for (const [otherName, otherRecord] of Object.entries(records)) {
      if (otherName === name || !otherRecord || typeof otherRecord !== "object") continue;
      for (const id of uniqueIds(otherRecord.ids)) otherIds.add(id);
    }
    const deactivated = [];
    const restored = [];
    if (record.mode === "replace") {
      for (const id of uniqueIds(record.ids)) {
        if (!bankSet.has(id) || otherIds.has(id)) continue;
        if (active2.delete(id)) deactivated.push(id);
      }
      for (const id of uniqueIds(record.beforeActive)) {
        if (!bankSet.has(id) || active2.has(id)) continue;
        active2.add(id);
        restored.push(id);
      }
    } else {
      const before = new Set(uniqueIds(record.beforeActive));
      for (const id of uniqueIds(record.ids)) {
        if (!bankSet.has(id) || before.has(id) || otherIds.has(id)) continue;
        if (active2.delete(id)) deactivated.push(id);
      }
    }
    const nextApplied = { ...records };
    delete nextApplied[name];
    const preserved = uniqueIds(record.beforeActive).filter((id) => active2.has(id));
    return { nextActive: active2, nextApplied, deactivated, restored, preserved };
  }

  // src/application/project-service.js
  function hashString(value) {
    let hash = 2166136261;
    for (let i = 0; i < value.length; i++) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
  }
  function consentKey(directory) {
    return `consent:${hashString(normalizeProjectPath(directory))}`;
  }
  function packageStateKey(directory) {
    return `packageState:${hashString(normalizeProjectPath(directory))}`;
  }
  async function findConfigPath(host2) {
    for (const p of [".opencode/opencode.jsonc", ".opencode/opencode.json"]) {
      try {
        const info = await host2.stat(p);
        if (info.kind === "file") return p;
      } catch {
      }
    }
    return ".opencode/opencode.json";
  }
  async function readProjectConfig(host2) {
    const path = await findConfigPath(host2);
    let text = emptyConfigText();
    let exists = false;
    try {
      const { content } = await host2.readFile(path);
      text = content;
      exists = true;
    } catch (error) {
      if (error?.code !== "NOT_FOUND") throw error;
    }
    let config;
    try {
      config = parseConfigText(text);
    } catch (error) {
      if (!exists) config = { $schema: "https://opencode.ai/config.json" };
      else throw error;
    }
    return { path, text, config };
  }
  async function persistProjectConfig(host2, state2, nextActive, managedExternal, removeRuleIds = []) {
    const projectConfig = await readProjectConfig(host2);
    const bankIds = state2.skills.map((s) => s.id);
    const managedIds = [.../* @__PURE__ */ new Set([...bankIds, ...managedExternal])];
    const nextConfig = buildNextConfig(
      projectConfig.config,
      state2.bankPath,
      [...nextActive],
      managedIds,
      removeRuleIds
    );
    const nextText = applyConfigEdits(projectConfig.text, nextConfig);
    await host2.writeFile(projectConfig.path, nextText);
    return { path: projectConfig.path, text: nextText, config: parseConfigText(nextText) };
  }
  async function loadConsent(host2, directory) {
    if (!directory) return /* @__PURE__ */ new Set();
    try {
      const saved = await host2.storage.get(consentKey(directory));
      if (Array.isArray(saved)) return new Set(saved.filter((id) => typeof id === "string"));
    } catch {
    }
    return /* @__PURE__ */ new Set();
  }
  async function saveConsent(host2, directory, ids) {
    if (!directory) return;
    try {
      await host2.storage.set(consentKey(directory), [...ids]);
    } catch {
    }
  }
  async function loadPackageState(host2, directory) {
    if (!directory) return {};
    try {
      const saved = await host2.storage.get(packageStateKey(directory));
      return normalizePackageRecords(saved);
    } catch {
    }
    return {};
  }
  async function savePackageState(host2, directory, appliedPackages) {
    if (!directory) return;
    try {
      await host2.storage.set(packageStateKey(directory), normalizePackageRecords(appliedPackages));
    } catch {
    }
  }

  // node_modules/yaml/browser/dist/nodes/identity.js
  var ALIAS = /* @__PURE__ */ Symbol.for("yaml.alias");
  var DOC = /* @__PURE__ */ Symbol.for("yaml.document");
  var MAP = /* @__PURE__ */ Symbol.for("yaml.map");
  var PAIR = /* @__PURE__ */ Symbol.for("yaml.pair");
  var SCALAR = /* @__PURE__ */ Symbol.for("yaml.scalar");
  var SEQ = /* @__PURE__ */ Symbol.for("yaml.seq");
  var NODE_TYPE = /* @__PURE__ */ Symbol.for("yaml.node.type");
  var isAlias = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === ALIAS;
  var isDocument = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === DOC;
  var isMap = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === MAP;
  var isPair = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === PAIR;
  var isScalar = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === SCALAR;
  var isSeq = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === SEQ;
  function isCollection(node) {
    if (node && typeof node === "object")
      switch (node[NODE_TYPE]) {
        case MAP:
        case SEQ:
          return true;
      }
    return false;
  }
  function isNode(node) {
    if (node && typeof node === "object")
      switch (node[NODE_TYPE]) {
        case ALIAS:
        case MAP:
        case SCALAR:
        case SEQ:
          return true;
      }
    return false;
  }
  var hasAnchor = (node) => (isScalar(node) || isCollection(node)) && !!node.anchor;

  // node_modules/yaml/browser/dist/visit.js
  var BREAK = /* @__PURE__ */ Symbol("break visit");
  var SKIP = /* @__PURE__ */ Symbol("skip children");
  var REMOVE = /* @__PURE__ */ Symbol("remove node");
  function visit2(node, visitor) {
    const visitor_ = initVisitor(visitor);
    if (isDocument(node)) {
      const cd = visit_(null, node.contents, visitor_, Object.freeze([node]));
      if (cd === REMOVE)
        node.contents = null;
    } else
      visit_(null, node, visitor_, Object.freeze([]));
  }
  visit2.BREAK = BREAK;
  visit2.SKIP = SKIP;
  visit2.REMOVE = REMOVE;
  function visit_(key, node, visitor, path) {
    const ctrl = callVisitor(key, node, visitor, path);
    if (isNode(ctrl) || isPair(ctrl)) {
      replaceNode(key, path, ctrl);
      return visit_(key, ctrl, visitor, path);
    }
    if (typeof ctrl !== "symbol") {
      if (isCollection(node)) {
        path = Object.freeze(path.concat(node));
        for (let i = 0; i < node.items.length; ++i) {
          const ci = visit_(i, node.items[i], visitor, path);
          if (typeof ci === "number")
            i = ci - 1;
          else if (ci === BREAK)
            return BREAK;
          else if (ci === REMOVE) {
            node.items.splice(i, 1);
            i -= 1;
          }
        }
      } else if (isPair(node)) {
        path = Object.freeze(path.concat(node));
        const ck = visit_("key", node.key, visitor, path);
        if (ck === BREAK)
          return BREAK;
        else if (ck === REMOVE)
          node.key = null;
        const cv = visit_("value", node.value, visitor, path);
        if (cv === BREAK)
          return BREAK;
        else if (cv === REMOVE)
          node.value = null;
      }
    }
    return ctrl;
  }
  async function visitAsync(node, visitor) {
    const visitor_ = initVisitor(visitor);
    if (isDocument(node)) {
      const cd = await visitAsync_(null, node.contents, visitor_, Object.freeze([node]));
      if (cd === REMOVE)
        node.contents = null;
    } else
      await visitAsync_(null, node, visitor_, Object.freeze([]));
  }
  visitAsync.BREAK = BREAK;
  visitAsync.SKIP = SKIP;
  visitAsync.REMOVE = REMOVE;
  async function visitAsync_(key, node, visitor, path) {
    const ctrl = await callVisitor(key, node, visitor, path);
    if (isNode(ctrl) || isPair(ctrl)) {
      replaceNode(key, path, ctrl);
      return visitAsync_(key, ctrl, visitor, path);
    }
    if (typeof ctrl !== "symbol") {
      if (isCollection(node)) {
        path = Object.freeze(path.concat(node));
        for (let i = 0; i < node.items.length; ++i) {
          const ci = await visitAsync_(i, node.items[i], visitor, path);
          if (typeof ci === "number")
            i = ci - 1;
          else if (ci === BREAK)
            return BREAK;
          else if (ci === REMOVE) {
            node.items.splice(i, 1);
            i -= 1;
          }
        }
      } else if (isPair(node)) {
        path = Object.freeze(path.concat(node));
        const ck = await visitAsync_("key", node.key, visitor, path);
        if (ck === BREAK)
          return BREAK;
        else if (ck === REMOVE)
          node.key = null;
        const cv = await visitAsync_("value", node.value, visitor, path);
        if (cv === BREAK)
          return BREAK;
        else if (cv === REMOVE)
          node.value = null;
      }
    }
    return ctrl;
  }
  function initVisitor(visitor) {
    if (typeof visitor === "object" && (visitor.Collection || visitor.Node || visitor.Value)) {
      return Object.assign({
        Alias: visitor.Node,
        Map: visitor.Node,
        Scalar: visitor.Node,
        Seq: visitor.Node
      }, visitor.Value && {
        Map: visitor.Value,
        Scalar: visitor.Value,
        Seq: visitor.Value
      }, visitor.Collection && {
        Map: visitor.Collection,
        Seq: visitor.Collection
      }, visitor);
    }
    return visitor;
  }
  function callVisitor(key, node, visitor, path) {
    if (typeof visitor === "function")
      return visitor(key, node, path);
    if (isMap(node))
      return visitor.Map?.(key, node, path);
    if (isSeq(node))
      return visitor.Seq?.(key, node, path);
    if (isPair(node))
      return visitor.Pair?.(key, node, path);
    if (isScalar(node))
      return visitor.Scalar?.(key, node, path);
    if (isAlias(node))
      return visitor.Alias?.(key, node, path);
    return void 0;
  }
  function replaceNode(key, path, node) {
    const parent = path[path.length - 1];
    if (isCollection(parent)) {
      parent.items[key] = node;
    } else if (isPair(parent)) {
      if (key === "key")
        parent.key = node;
      else
        parent.value = node;
    } else if (isDocument(parent)) {
      parent.contents = node;
    } else {
      const pt = isAlias(parent) ? "alias" : "scalar";
      throw new Error(`Cannot replace node with ${pt} parent`);
    }
  }

  // node_modules/yaml/browser/dist/doc/directives.js
  var escapeChars = {
    "!": "%21",
    ",": "%2C",
    "[": "%5B",
    "]": "%5D",
    "{": "%7B",
    "}": "%7D"
  };
  var escapeTagName = (tn) => tn.replace(/[!,[\]{}]/g, (ch) => escapeChars[ch]);
  var Directives = class _Directives {
    constructor(yaml, tags) {
      this.docStart = null;
      this.docEnd = false;
      this.yaml = Object.assign({}, _Directives.defaultYaml, yaml);
      this.tags = Object.assign({}, _Directives.defaultTags, tags);
    }
    clone() {
      const copy = new _Directives(this.yaml, this.tags);
      copy.docStart = this.docStart;
      return copy;
    }
    /**
     * During parsing, get a Directives instance for the current document and
     * update the stream state according to the current version's spec.
     */
    atDocument() {
      const res = new _Directives(this.yaml, this.tags);
      switch (this.yaml.version) {
        case "1.1":
          this.atNextDocument = true;
          break;
        case "1.2":
          this.atNextDocument = false;
          this.yaml = {
            explicit: _Directives.defaultYaml.explicit,
            version: "1.2"
          };
          this.tags = Object.assign({}, _Directives.defaultTags);
          break;
      }
      return res;
    }
    /**
     * @param onError - May be called even if the action was successful
     * @returns `true` on success
     */
    add(line, onError) {
      if (this.atNextDocument) {
        this.yaml = { explicit: _Directives.defaultYaml.explicit, version: "1.1" };
        this.tags = Object.assign({}, _Directives.defaultTags);
        this.atNextDocument = false;
      }
      const parts = line.trim().split(/[ \t]+/);
      const name = parts.shift();
      switch (name) {
        case "%TAG": {
          if (parts.length !== 2) {
            onError(0, "%TAG directive should contain exactly two parts");
            if (parts.length < 2)
              return false;
          }
          const [handle, prefix] = parts;
          this.tags[handle] = prefix;
          return true;
        }
        case "%YAML": {
          this.yaml.explicit = true;
          if (parts.length !== 1) {
            onError(0, "%YAML directive should contain exactly one part");
            return false;
          }
          const [version] = parts;
          if (version === "1.1" || version === "1.2") {
            this.yaml.version = version;
            return true;
          } else {
            const isValid = /^\d+\.\d+$/.test(version);
            onError(6, `Unsupported YAML version ${version}`, isValid);
            return false;
          }
        }
        default:
          onError(0, `Unknown directive ${name}`, true);
          return false;
      }
    }
    /**
     * Resolves a tag, matching handles to those defined in %TAG directives.
     *
     * @returns Resolved tag, which may also be the non-specific tag `'!'` or a
     *   `'!local'` tag, or `null` if unresolvable.
     */
    tagName(source, onError) {
      if (source === "!")
        return "!";
      if (source[0] !== "!") {
        onError(`Not a valid tag: ${source}`);
        return null;
      }
      if (source[1] === "<") {
        const verbatim = source.slice(2, -1);
        if (verbatim === "!" || verbatim === "!!") {
          onError(`Verbatim tags aren't resolved, so ${source} is invalid.`);
          return null;
        }
        if (source[source.length - 1] !== ">")
          onError("Verbatim tags must end with a >");
        return verbatim;
      }
      const [, handle, suffix] = source.match(/^(.*!)([^!]*)$/s);
      if (!suffix)
        onError(`The ${source} tag has no suffix`);
      const prefix = this.tags[handle];
      if (prefix) {
        try {
          return prefix + decodeURIComponent(suffix);
        } catch (error) {
          onError(String(error));
          return null;
        }
      }
      if (handle === "!")
        return source;
      onError(`Could not resolve tag: ${source}`);
      return null;
    }
    /**
     * Given a fully resolved tag, returns its printable string form,
     * taking into account current tag prefixes and defaults.
     */
    tagString(tag) {
      for (const [handle, prefix] of Object.entries(this.tags)) {
        if (tag.startsWith(prefix))
          return handle + escapeTagName(tag.substring(prefix.length));
      }
      return tag[0] === "!" ? tag : `!<${tag}>`;
    }
    toString(doc) {
      const lines = this.yaml.explicit ? [`%YAML ${this.yaml.version || "1.2"}`] : [];
      const tagEntries = Object.entries(this.tags);
      let tagNames;
      if (doc && tagEntries.length > 0 && isNode(doc.contents)) {
        const tags = {};
        visit2(doc.contents, (_key, node) => {
          if (isNode(node) && node.tag)
            tags[node.tag] = true;
        });
        tagNames = Object.keys(tags);
      } else
        tagNames = [];
      for (const [handle, prefix] of tagEntries) {
        if (handle === "!!" && prefix === "tag:yaml.org,2002:")
          continue;
        if (!doc || tagNames.some((tn) => tn.startsWith(prefix)))
          lines.push(`%TAG ${handle} ${prefix}`);
      }
      return lines.join("\n");
    }
  };
  Directives.defaultYaml = { explicit: false, version: "1.2" };
  Directives.defaultTags = { "!!": "tag:yaml.org,2002:" };

  // node_modules/yaml/browser/dist/doc/anchors.js
  function anchorIsValid(anchor) {
    if (/[\x00-\x19\s,[\]{}]/.test(anchor)) {
      const sa = JSON.stringify(anchor);
      const msg = `Anchor must not contain whitespace or control characters: ${sa}`;
      throw new Error(msg);
    }
    return true;
  }
  function anchorNames(root) {
    const anchors = /* @__PURE__ */ new Set();
    visit2(root, {
      Value(_key, node) {
        if (node.anchor)
          anchors.add(node.anchor);
      }
    });
    return anchors;
  }
  function findNewAnchor(prefix, exclude) {
    for (let i = 1; true; ++i) {
      const name = `${prefix}${i}`;
      if (!exclude.has(name))
        return name;
    }
  }
  function createNodeAnchors(doc, prefix) {
    const aliasObjects = [];
    const sourceObjects = /* @__PURE__ */ new Map();
    let prevAnchors = null;
    return {
      onAnchor: (source) => {
        aliasObjects.push(source);
        prevAnchors ?? (prevAnchors = anchorNames(doc));
        const anchor = findNewAnchor(prefix, prevAnchors);
        prevAnchors.add(anchor);
        return anchor;
      },
      /**
       * With circular references, the source node is only resolved after all
       * of its child nodes are. This is why anchors are set only after all of
       * the nodes have been created.
       */
      setAnchors: () => {
        for (const source of aliasObjects) {
          const ref = sourceObjects.get(source);
          if (typeof ref === "object" && ref.anchor && (isScalar(ref.node) || isCollection(ref.node))) {
            ref.node.anchor = ref.anchor;
          } else {
            const error = new Error("Failed to resolve repeated object (this should not happen)");
            error.source = source;
            throw error;
          }
        }
      },
      sourceObjects
    };
  }

  // node_modules/yaml/browser/dist/doc/applyReviver.js
  function applyReviver(reviver, obj, key, val) {
    if (val && typeof val === "object") {
      if (Array.isArray(val)) {
        for (let i = 0, len2 = val.length; i < len2; ++i) {
          const v0 = val[i];
          const v1 = applyReviver(reviver, val, String(i), v0);
          if (v1 === void 0)
            delete val[i];
          else if (v1 !== v0)
            val[i] = v1;
        }
      } else if (val instanceof Map) {
        for (const k of Array.from(val.keys())) {
          const v0 = val.get(k);
          const v1 = applyReviver(reviver, val, k, v0);
          if (v1 === void 0)
            val.delete(k);
          else if (v1 !== v0)
            val.set(k, v1);
        }
      } else if (val instanceof Set) {
        for (const v0 of Array.from(val)) {
          const v1 = applyReviver(reviver, val, v0, v0);
          if (v1 === void 0)
            val.delete(v0);
          else if (v1 !== v0) {
            val.delete(v0);
            val.add(v1);
          }
        }
      } else {
        for (const [k, v0] of Object.entries(val)) {
          const v1 = applyReviver(reviver, val, k, v0);
          if (v1 === void 0)
            delete val[k];
          else if (v1 !== v0)
            val[k] = v1;
        }
      }
    }
    return reviver.call(obj, key, val);
  }

  // node_modules/yaml/browser/dist/nodes/toJS.js
  function toJS(value, arg, ctx) {
    if (Array.isArray(value))
      return value.map((v2, i) => toJS(v2, String(i), ctx));
    if (value && typeof value.toJSON === "function") {
      if (!ctx || !hasAnchor(value))
        return value.toJSON(arg, ctx);
      const data = { aliasCount: 0, count: 1, res: void 0 };
      ctx.anchors.set(value, data);
      ctx.onCreate = (res2) => {
        data.res = res2;
        delete ctx.onCreate;
      };
      const res = value.toJSON(arg, ctx);
      if (ctx.onCreate)
        ctx.onCreate(res);
      return res;
    }
    if (typeof value === "bigint" && !ctx?.keep)
      return Number(value);
    return value;
  }

  // node_modules/yaml/browser/dist/nodes/Node.js
  var NodeBase = class {
    constructor(type) {
      Object.defineProperty(this, NODE_TYPE, { value: type });
    }
    /** Create a copy of this node.  */
    clone() {
      const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
      if (this.range)
        copy.range = this.range.slice();
      return copy;
    }
    /** A plain JavaScript representation of this node. */
    toJS(doc, { mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
      if (!isDocument(doc))
        throw new TypeError("A document argument is required");
      const ctx = {
        anchors: /* @__PURE__ */ new Map(),
        doc,
        keep: true,
        mapAsMap: mapAsMap === true,
        mapKeyWarned: false,
        maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
      };
      const res = toJS(this, "", ctx);
      if (typeof onAnchor === "function")
        for (const { count, res: res2 } of ctx.anchors.values())
          onAnchor(res2, count);
      return typeof reviver === "function" ? applyReviver(reviver, { "": res }, "", res) : res;
    }
  };

  // node_modules/yaml/browser/dist/nodes/Alias.js
  var Alias = class extends NodeBase {
    constructor(source) {
      super(ALIAS);
      this.source = source;
      Object.defineProperty(this, "tag", {
        set() {
          throw new Error("Alias nodes cannot have tags");
        }
      });
    }
    /**
     * Resolve the value of this alias within `doc`, finding the last
     * instance of the `source` anchor before this node.
     */
    resolve(doc, ctx) {
      if (ctx?.maxAliasCount === 0)
        throw new ReferenceError("Alias resolution is disabled");
      let nodes;
      if (ctx?.aliasResolveCache) {
        nodes = ctx.aliasResolveCache;
      } else {
        nodes = [];
        visit2(doc, {
          Node: (_key, node) => {
            if (isAlias(node) || hasAnchor(node))
              nodes.push(node);
          }
        });
        if (ctx)
          ctx.aliasResolveCache = nodes;
      }
      let found = void 0;
      for (const node of nodes) {
        if (node === this)
          break;
        if (node.anchor === this.source)
          found = node;
      }
      if (found && ctx) {
        const { anchors, doc: doc2, maxAliasCount } = ctx;
        let data = anchors.get(found);
        if (!data) {
          toJS(found, null, ctx);
          data = anchors.get(found);
        }
        if (data?.res === void 0) {
          const msg = "This should not happen: Alias anchor was not resolved?";
          throw new ReferenceError(msg);
        }
        if (maxAliasCount >= 0) {
          data.count += 1;
          if (data.aliasCount === 0)
            data.aliasCount = getAliasCount(doc2, found, anchors);
          if (data.count * data.aliasCount > maxAliasCount) {
            const msg = "Excessive alias count indicates a resource exhaustion attack";
            throw new ReferenceError(msg);
          }
        }
      }
      return found;
    }
    toJSON(_arg, ctx) {
      if (!ctx)
        return { source: this.source };
      const source = this.resolve(ctx.doc, ctx);
      if (!source) {
        const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
        throw new ReferenceError(msg);
      }
      return ctx.anchors.get(source).res;
    }
    toString(ctx, _onComment, _onChompKeep) {
      const src = `*${this.source}`;
      if (ctx) {
        anchorIsValid(this.source);
        if (ctx.options.verifyAliasOrder && !ctx.anchors.has(this.source)) {
          const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
          throw new Error(msg);
        }
        if (ctx.implicitKey)
          return `${src} `;
      }
      return src;
    }
  };
  function getAliasCount(doc, node, anchors) {
    if (isAlias(node)) {
      const source = node.resolve(doc);
      const anchor = anchors && source && anchors.get(source);
      return anchor ? anchor.count * anchor.aliasCount : 0;
    } else if (isCollection(node)) {
      let count = 0;
      for (const item of node.items) {
        const c = getAliasCount(doc, item, anchors);
        if (c > count)
          count = c;
      }
      return count;
    } else if (isPair(node)) {
      const kc = getAliasCount(doc, node.key, anchors);
      const vc = getAliasCount(doc, node.value, anchors);
      return Math.max(kc, vc);
    }
    return 1;
  }

  // node_modules/yaml/browser/dist/nodes/Scalar.js
  var isScalarValue = (value) => !value || typeof value !== "function" && typeof value !== "object";
  var Scalar = class extends NodeBase {
    constructor(value) {
      super(SCALAR);
      this.value = value;
    }
    toJSON(arg, ctx) {
      return ctx?.keep ? this.value : toJS(this.value, arg, ctx);
    }
    toString() {
      return String(this.value);
    }
  };
  Scalar.BLOCK_FOLDED = "BLOCK_FOLDED";
  Scalar.BLOCK_LITERAL = "BLOCK_LITERAL";
  Scalar.PLAIN = "PLAIN";
  Scalar.QUOTE_DOUBLE = "QUOTE_DOUBLE";
  Scalar.QUOTE_SINGLE = "QUOTE_SINGLE";

  // node_modules/yaml/browser/dist/doc/createNode.js
  var defaultTagPrefix = "tag:yaml.org,2002:";
  function findTagObject(value, tagName, tags) {
    if (tagName) {
      const match = tags.filter((t2) => t2.tag === tagName);
      const tagObj = match.find((t2) => !t2.format) ?? match[0];
      if (!tagObj)
        throw new Error(`Tag ${tagName} not found`);
      return tagObj;
    }
    return tags.find((t2) => t2.identify?.(value) && !t2.format);
  }
  function createNode(value, tagName, ctx) {
    if (isDocument(value))
      value = value.contents;
    if (isNode(value))
      return value;
    if (isPair(value)) {
      const map2 = ctx.schema[MAP].createNode?.(ctx.schema, null, ctx);
      map2.items.push(value);
      return map2;
    }
    if (value instanceof String || value instanceof Number || value instanceof Boolean || typeof BigInt !== "undefined" && value instanceof BigInt) {
      value = value.valueOf();
    }
    const { aliasDuplicateObjects, onAnchor, onTagObj, schema: schema4, sourceObjects } = ctx;
    let ref = void 0;
    if (aliasDuplicateObjects && value && typeof value === "object") {
      ref = sourceObjects.get(value);
      if (ref) {
        ref.anchor ?? (ref.anchor = onAnchor(value));
        return new Alias(ref.anchor);
      } else {
        ref = { anchor: null, node: null };
        sourceObjects.set(value, ref);
      }
    }
    if (tagName?.startsWith("!!"))
      tagName = defaultTagPrefix + tagName.slice(2);
    let tagObj = findTagObject(value, tagName, schema4.tags);
    if (!tagObj) {
      if (value && typeof value.toJSON === "function") {
        value = value.toJSON();
      }
      if (!value || typeof value !== "object") {
        const node2 = new Scalar(value);
        if (ref)
          ref.node = node2;
        return node2;
      }
      tagObj = value instanceof Map ? schema4[MAP] : Symbol.iterator in Object(value) ? schema4[SEQ] : schema4[MAP];
    }
    if (onTagObj) {
      onTagObj(tagObj);
      delete ctx.onTagObj;
    }
    const node = tagObj?.createNode ? tagObj.createNode(ctx.schema, value, ctx) : typeof tagObj?.nodeClass?.from === "function" ? tagObj.nodeClass.from(ctx.schema, value, ctx) : new Scalar(value);
    if (tagName)
      node.tag = tagName;
    else if (!tagObj.default)
      node.tag = tagObj.tag;
    if (ref)
      ref.node = node;
    return node;
  }

  // node_modules/yaml/browser/dist/nodes/Collection.js
  function collectionFromPath(schema4, path, value) {
    let v2 = value;
    for (let i = path.length - 1; i >= 0; --i) {
      const k = path[i];
      if (typeof k === "number" && Number.isInteger(k) && k >= 0) {
        const a = [];
        a[k] = v2;
        v2 = a;
      } else {
        v2 = /* @__PURE__ */ new Map([[k, v2]]);
      }
    }
    return createNode(v2, void 0, {
      aliasDuplicateObjects: false,
      keepUndefined: false,
      onAnchor: () => {
        throw new Error("This should not happen, please report a bug.");
      },
      schema: schema4,
      sourceObjects: /* @__PURE__ */ new Map()
    });
  }
  var isEmptyPath = (path) => path == null || typeof path === "object" && !!path[Symbol.iterator]().next().done;
  var Collection = class extends NodeBase {
    constructor(type, schema4) {
      super(type);
      Object.defineProperty(this, "schema", {
        value: schema4,
        configurable: true,
        enumerable: false,
        writable: true
      });
    }
    /**
     * Create a copy of this collection.
     *
     * @param schema - If defined, overwrites the original's schema
     */
    clone(schema4) {
      const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
      if (schema4)
        copy.schema = schema4;
      copy.items = copy.items.map((it) => isNode(it) || isPair(it) ? it.clone(schema4) : it);
      if (this.range)
        copy.range = this.range.slice();
      return copy;
    }
    /**
     * Adds a value to the collection. For `!!map` and `!!omap` the value must
     * be a Pair instance or a `{ key, value }` object, which may not have a key
     * that already exists in the map.
     */
    addIn(path, value) {
      if (isEmptyPath(path))
        this.add(value);
      else {
        const [key, ...rest] = path;
        const node = this.get(key, true);
        if (isCollection(node))
          node.addIn(rest, value);
        else if (node === void 0 && this.schema)
          this.set(key, collectionFromPath(this.schema, rest, value));
        else
          throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
      }
    }
    /**
     * Removes a value from the collection.
     * @returns `true` if the item was found and removed.
     */
    deleteIn(path) {
      const [key, ...rest] = path;
      if (rest.length === 0)
        return this.delete(key);
      const node = this.get(key, true);
      if (isCollection(node))
        return node.deleteIn(rest);
      else
        throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
    }
    /**
     * Returns item at `key`, or `undefined` if not found. By default unwraps
     * scalar values from their surrounding node; to disable set `keepScalar` to
     * `true` (collections are always returned intact).
     */
    getIn(path, keepScalar) {
      const [key, ...rest] = path;
      const node = this.get(key, true);
      if (rest.length === 0)
        return !keepScalar && isScalar(node) ? node.value : node;
      else
        return isCollection(node) ? node.getIn(rest, keepScalar) : void 0;
    }
    hasAllNullValues(allowScalar) {
      return this.items.every((node) => {
        if (!isPair(node))
          return false;
        const n = node.value;
        return n == null || allowScalar && isScalar(n) && n.value == null && !n.commentBefore && !n.comment && !n.tag;
      });
    }
    /**
     * Checks if the collection includes a value with the key `key`.
     */
    hasIn(path) {
      const [key, ...rest] = path;
      if (rest.length === 0)
        return this.has(key);
      const node = this.get(key, true);
      return isCollection(node) ? node.hasIn(rest) : false;
    }
    /**
     * Sets a value in this collection. For `!!set`, `value` needs to be a
     * boolean to add/remove the item from the set.
     */
    setIn(path, value) {
      const [key, ...rest] = path;
      if (rest.length === 0) {
        this.set(key, value);
      } else {
        const node = this.get(key, true);
        if (isCollection(node))
          node.setIn(rest, value);
        else if (node === void 0 && this.schema)
          this.set(key, collectionFromPath(this.schema, rest, value));
        else
          throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
      }
    }
  };

  // node_modules/yaml/browser/dist/stringify/stringifyComment.js
  var stringifyComment = (str) => str.replace(/^(?!$)(?: $)?/gm, "#");
  function indentComment(comment, indent) {
    if (/^\n+$/.test(comment))
      return comment.substring(1);
    return indent ? comment.replace(/^(?! *$)/gm, indent) : comment;
  }
  var lineComment = (str, indent, comment) => str.endsWith("\n") ? indentComment(comment, indent) : comment.includes("\n") ? "\n" + indentComment(comment, indent) : (str.endsWith(" ") ? "" : " ") + comment;

  // node_modules/yaml/browser/dist/stringify/foldFlowLines.js
  var FOLD_FLOW = "flow";
  var FOLD_BLOCK = "block";
  var FOLD_QUOTED = "quoted";
  function foldFlowLines(text, indent, mode = "flow", { indentAtStart, lineWidth = 80, minContentWidth = 20, onFold, onOverflow } = {}) {
    if (!lineWidth || lineWidth < 0)
      return text;
    if (lineWidth < minContentWidth)
      minContentWidth = 0;
    const endStep = Math.max(1 + minContentWidth, 1 + lineWidth - indent.length);
    if (text.length <= endStep)
      return text;
    const folds = [];
    const escapedFolds = {};
    let end = lineWidth - indent.length;
    if (typeof indentAtStart === "number") {
      if (indentAtStart > lineWidth - Math.max(2, minContentWidth))
        folds.push(0);
      else
        end = lineWidth - indentAtStart;
    }
    let split = void 0;
    let prev = void 0;
    let overflow = false;
    let i = -1;
    let escStart = -1;
    let escEnd = -1;
    if (mode === FOLD_BLOCK) {
      i = consumeMoreIndentedLines(text, i, indent.length);
      if (i !== -1)
        end = i + endStep;
    }
    for (let ch; ch = text[i += 1]; ) {
      if (mode === FOLD_QUOTED && ch === "\\") {
        escStart = i;
        switch (text[i + 1]) {
          case "x":
            i += 3;
            break;
          case "u":
            i += 5;
            break;
          case "U":
            i += 9;
            break;
          default:
            i += 1;
        }
        escEnd = i;
      }
      if (ch === "\n") {
        if (mode === FOLD_BLOCK)
          i = consumeMoreIndentedLines(text, i, indent.length);
        end = i + indent.length + endStep;
        split = void 0;
      } else {
        if (ch === " " && prev && prev !== " " && prev !== "\n" && prev !== "	") {
          const next = text[i + 1];
          if (next && next !== " " && next !== "\n" && next !== "	")
            split = i;
        }
        if (i >= end) {
          if (split) {
            folds.push(split);
            end = split + endStep;
            split = void 0;
          } else if (mode === FOLD_QUOTED) {
            while (prev === " " || prev === "	") {
              prev = ch;
              ch = text[i += 1];
              overflow = true;
            }
            const j = i > escEnd + 1 ? i - 2 : escStart - 1;
            if (escapedFolds[j])
              return text;
            folds.push(j);
            escapedFolds[j] = true;
            end = j + endStep;
            split = void 0;
          } else {
            overflow = true;
          }
        }
      }
      prev = ch;
    }
    if (overflow && onOverflow)
      onOverflow();
    if (folds.length === 0)
      return text;
    if (onFold)
      onFold();
    let res = text.slice(0, folds[0]);
    for (let i2 = 0; i2 < folds.length; ++i2) {
      const fold = folds[i2];
      const end2 = folds[i2 + 1] || text.length;
      if (fold === 0)
        res = `
${indent}${text.slice(0, end2)}`;
      else {
        if (mode === FOLD_QUOTED && escapedFolds[fold])
          res += `${text[fold]}\\`;
        res += `
${indent}${text.slice(fold + 1, end2)}`;
      }
    }
    return res;
  }
  function consumeMoreIndentedLines(text, i, indent) {
    let end = i;
    let start = i + 1;
    let ch = text[start];
    while (ch === " " || ch === "	") {
      if (i < start + indent) {
        ch = text[++i];
      } else {
        do {
          ch = text[++i];
        } while (ch && ch !== "\n");
        end = i;
        start = i + 1;
        ch = text[start];
      }
    }
    return end;
  }

  // node_modules/yaml/browser/dist/stringify/stringifyString.js
  var getFoldOptions = (ctx, isBlock2) => ({
    indentAtStart: isBlock2 ? ctx.indent.length : ctx.indentAtStart,
    lineWidth: ctx.options.lineWidth,
    minContentWidth: ctx.options.minContentWidth
  });
  var containsDocumentMarker = (str) => /^(%|---|\.\.\.)/m.test(str);
  function lineLengthOverLimit(str, lineWidth, indentLength) {
    if (!lineWidth || lineWidth < 0)
      return false;
    const limit = lineWidth - indentLength;
    const strLen = str.length;
    if (strLen <= limit)
      return false;
    for (let i = 0, start = 0; i < strLen; ++i) {
      if (str[i] === "\n") {
        if (i - start > limit)
          return true;
        start = i + 1;
        if (strLen - start <= limit)
          return false;
      }
    }
    return true;
  }
  function doubleQuotedString(value, ctx) {
    const json = JSON.stringify(value);
    if (ctx.options.doubleQuotedAsJSON)
      return json;
    const { implicitKey } = ctx;
    const minMultiLineLength = ctx.options.doubleQuotedMinMultiLineLength;
    const indent = ctx.indent || (containsDocumentMarker(value) ? "  " : "");
    let str = "";
    let start = 0;
    for (let i = 0, ch = json[i]; ch; ch = json[++i]) {
      if (ch === " " && json[i + 1] === "\\" && json[i + 2] === "n") {
        str += json.slice(start, i) + "\\ ";
        i += 1;
        start = i;
        ch = "\\";
      }
      if (ch === "\\")
        switch (json[i + 1]) {
          case "u":
            {
              str += json.slice(start, i);
              const code = json.substr(i + 2, 4);
              switch (code) {
                case "0000":
                  str += "\\0";
                  break;
                case "0007":
                  str += "\\a";
                  break;
                case "000b":
                  str += "\\v";
                  break;
                case "001b":
                  str += "\\e";
                  break;
                case "0085":
                  str += "\\N";
                  break;
                case "00a0":
                  str += "\\_";
                  break;
                case "2028":
                  str += "\\L";
                  break;
                case "2029":
                  str += "\\P";
                  break;
                default:
                  if (code.substr(0, 2) === "00")
                    str += "\\x" + code.substr(2);
                  else
                    str += json.substr(i, 6);
              }
              i += 5;
              start = i + 1;
            }
            break;
          case "n":
            if (implicitKey || json[i + 2] === '"' || json.length < minMultiLineLength) {
              i += 1;
            } else {
              str += json.slice(start, i) + "\n\n";
              while (json[i + 2] === "\\" && json[i + 3] === "n" && json[i + 4] !== '"') {
                str += "\n";
                i += 2;
              }
              str += indent;
              if (json[i + 2] === " ")
                str += "\\";
              i += 1;
              start = i + 1;
            }
            break;
          default:
            i += 1;
        }
    }
    str = start ? str + json.slice(start) : json;
    return implicitKey ? str : foldFlowLines(str, indent, FOLD_QUOTED, getFoldOptions(ctx, false));
  }
  function singleQuotedString(value, ctx) {
    if (ctx.options.singleQuote === false || ctx.implicitKey && value.includes("\n") || /[ \t]\n|\n[ \t]/.test(value))
      return doubleQuotedString(value, ctx);
    const indent = ctx.indent || (containsDocumentMarker(value) ? "  " : "");
    const res = "'" + value.replace(/'/g, "''").replace(/\n+/g, `$&
${indent}`) + "'";
    return ctx.implicitKey ? res : foldFlowLines(res, indent, FOLD_FLOW, getFoldOptions(ctx, false));
  }
  function quotedString(value, ctx) {
    const { singleQuote } = ctx.options;
    let qs;
    if (singleQuote === false)
      qs = doubleQuotedString;
    else {
      const hasDouble = value.includes('"');
      const hasSingle = value.includes("'");
      if (hasDouble && !hasSingle)
        qs = singleQuotedString;
      else if (hasSingle && !hasDouble)
        qs = doubleQuotedString;
      else
        qs = singleQuote ? singleQuotedString : doubleQuotedString;
    }
    return qs(value, ctx);
  }
  var blockEndNewlines;
  try {
    blockEndNewlines = new RegExp("(^|(?<!\n))\n+(?!\n|$)", "g");
  } catch {
    blockEndNewlines = /\n+(?!\n|$)/g;
  }
  function blockString({ comment, type, value }, ctx, onComment, onChompKeep) {
    const { blockQuote, commentString, lineWidth } = ctx.options;
    if (!blockQuote || /\n[\t ]+$/.test(value)) {
      return quotedString(value, ctx);
    }
    const indent = ctx.indent || (ctx.forceBlockIndent || containsDocumentMarker(value) ? "  " : "");
    const literal = blockQuote === "literal" ? true : blockQuote === "folded" || type === Scalar.BLOCK_FOLDED ? false : type === Scalar.BLOCK_LITERAL ? true : !lineLengthOverLimit(value, lineWidth, indent.length);
    if (!value)
      return literal ? "|\n" : ">\n";
    let chomp;
    let endStart;
    for (endStart = value.length; endStart > 0; --endStart) {
      const ch = value[endStart - 1];
      if (ch !== "\n" && ch !== "	" && ch !== " ")
        break;
    }
    let end = value.substring(endStart);
    const endNlPos = end.indexOf("\n");
    if (endNlPos === -1) {
      chomp = "-";
    } else if (value === end || endNlPos !== end.length - 1) {
      chomp = "+";
      if (onChompKeep)
        onChompKeep();
    } else {
      chomp = "";
    }
    if (end) {
      value = value.slice(0, -end.length);
      if (end[end.length - 1] === "\n")
        end = end.slice(0, -1);
      end = end.replace(blockEndNewlines, `$&${indent}`);
    }
    let startWithSpace = false;
    let startEnd;
    let startNlPos = -1;
    for (startEnd = 0; startEnd < value.length; ++startEnd) {
      const ch = value[startEnd];
      if (ch === " ")
        startWithSpace = true;
      else if (ch === "\n")
        startNlPos = startEnd;
      else
        break;
    }
    let start = value.substring(0, startNlPos < startEnd ? startNlPos + 1 : startEnd);
    if (start) {
      value = value.substring(start.length);
      start = start.replace(/\n+/g, `$&${indent}`);
    }
    const indentSize = indent ? "2" : "1";
    let header = (startWithSpace ? indentSize : "") + chomp;
    if (comment) {
      header += " " + commentString(comment.replace(/ ?[\r\n]+/g, " "));
      if (onComment)
        onComment();
    }
    if (!literal) {
      const foldedValue = value.replace(/\n+/g, "\n$&").replace(/(?:^|\n)([\t ].*)(?:([\n\t ]*)\n(?![\n\t ]))?/g, "$1$2").replace(/\n+/g, `$&${indent}`);
      let literalFallback = false;
      const foldOptions = getFoldOptions(ctx, true);
      if (blockQuote !== "folded" && type !== Scalar.BLOCK_FOLDED) {
        foldOptions.onOverflow = () => {
          literalFallback = true;
        };
      }
      const body = foldFlowLines(`${start}${foldedValue}${end}`, indent, FOLD_BLOCK, foldOptions);
      if (!literalFallback)
        return `>${header}
${indent}${body}`;
    }
    value = value.replace(/\n+/g, `$&${indent}`);
    return `|${header}
${indent}${start}${value}${end}`;
  }
  function plainString(item, ctx, onComment, onChompKeep) {
    const { type, value } = item;
    const { actualString, implicitKey, indent, indentStep, inFlow } = ctx;
    if (implicitKey && value.includes("\n") || inFlow && /[[\]{},]/.test(value)) {
      return quotedString(value, ctx);
    }
    if (/^[\n\t ,[\]{}#&*!|>'"%@`]|^[?-]$|^[?-][ \t]|[\n:][ \t]|[ \t]\n|[\n\t ]#|[\n\t :]$/.test(value)) {
      return implicitKey || inFlow || !value.includes("\n") ? quotedString(value, ctx) : blockString(item, ctx, onComment, onChompKeep);
    }
    if (!implicitKey && !inFlow && type !== Scalar.PLAIN && value.includes("\n")) {
      return blockString(item, ctx, onComment, onChompKeep);
    }
    if (containsDocumentMarker(value)) {
      if (indent === "") {
        ctx.forceBlockIndent = true;
        return blockString(item, ctx, onComment, onChompKeep);
      } else if (implicitKey && indent === indentStep) {
        return quotedString(value, ctx);
      }
    }
    const str = value.replace(/\n+/g, `$&
${indent}`);
    if (actualString) {
      const test = (tag) => tag.default && tag.tag !== "tag:yaml.org,2002:str" && tag.test?.test(str);
      const { compat, tags } = ctx.doc.schema;
      if (tags.some(test) || compat?.some(test))
        return quotedString(value, ctx);
    }
    return implicitKey ? str : foldFlowLines(str, indent, FOLD_FLOW, getFoldOptions(ctx, false));
  }
  function stringifyString(item, ctx, onComment, onChompKeep) {
    const { implicitKey, inFlow } = ctx;
    const ss = typeof item.value === "string" ? item : Object.assign({}, item, { value: String(item.value) });
    let { type } = item;
    if (type !== Scalar.QUOTE_DOUBLE) {
      if (/[\x00-\x08\x0b-\x1f\x7f-\x9f\u{D800}-\u{DFFF}]/u.test(ss.value))
        type = Scalar.QUOTE_DOUBLE;
    }
    const _stringify = (_type) => {
      switch (_type) {
        case Scalar.BLOCK_FOLDED:
        case Scalar.BLOCK_LITERAL:
          return implicitKey || inFlow ? quotedString(ss.value, ctx) : blockString(ss, ctx, onComment, onChompKeep);
        case Scalar.QUOTE_DOUBLE:
          return doubleQuotedString(ss.value, ctx);
        case Scalar.QUOTE_SINGLE:
          return singleQuotedString(ss.value, ctx);
        case Scalar.PLAIN:
          return plainString(ss, ctx, onComment, onChompKeep);
        default:
          return null;
      }
    };
    let res = _stringify(type);
    if (res === null) {
      const { defaultKeyType, defaultStringType } = ctx.options;
      const t2 = implicitKey && defaultKeyType || defaultStringType;
      res = _stringify(t2);
      if (res === null)
        throw new Error(`Unsupported default string type ${t2}`);
    }
    return res;
  }

  // node_modules/yaml/browser/dist/stringify/stringify.js
  function createStringifyContext(doc, options) {
    const opt = Object.assign({
      blockQuote: true,
      commentString: stringifyComment,
      defaultKeyType: null,
      defaultStringType: "PLAIN",
      directives: null,
      doubleQuotedAsJSON: false,
      doubleQuotedMinMultiLineLength: 40,
      falseStr: "false",
      flowCollectionPadding: true,
      indentSeq: true,
      lineWidth: 80,
      minContentWidth: 20,
      nullStr: "null",
      simpleKeys: false,
      singleQuote: null,
      trailingComma: false,
      trueStr: "true",
      verifyAliasOrder: true
    }, doc.schema.toStringOptions, options);
    let inFlow;
    switch (opt.collectionStyle) {
      case "block":
        inFlow = false;
        break;
      case "flow":
        inFlow = true;
        break;
      default:
        inFlow = null;
    }
    return {
      anchors: /* @__PURE__ */ new Set(),
      doc,
      flowCollectionPadding: opt.flowCollectionPadding ? " " : "",
      indent: "",
      indentStep: typeof opt.indent === "number" ? " ".repeat(opt.indent) : "  ",
      inFlow,
      options: opt
    };
  }
  function getTagObject(tags, item) {
    if (item.tag) {
      const match = tags.filter((t2) => t2.tag === item.tag);
      if (match.length > 0)
        return match.find((t2) => t2.format === item.format) ?? match[0];
    }
    let tagObj = void 0;
    let obj;
    if (isScalar(item)) {
      obj = item.value;
      let match = tags.filter((t2) => t2.identify?.(obj));
      if (match.length > 1) {
        const testMatch = match.filter((t2) => t2.test);
        if (testMatch.length > 0)
          match = testMatch;
      }
      tagObj = match.find((t2) => t2.format === item.format) ?? match.find((t2) => !t2.format);
    } else {
      obj = item;
      tagObj = tags.find((t2) => t2.nodeClass && obj instanceof t2.nodeClass);
    }
    if (!tagObj) {
      const name = obj?.constructor?.name ?? (obj === null ? "null" : typeof obj);
      throw new Error(`Tag not resolved for ${name} value`);
    }
    return tagObj;
  }
  function stringifyProps(node, tagObj, { anchors, doc }) {
    if (!doc.directives)
      return "";
    const props = [];
    const anchor = (isScalar(node) || isCollection(node)) && node.anchor;
    if (anchor && anchorIsValid(anchor)) {
      anchors.add(anchor);
      props.push(`&${anchor}`);
    }
    const tag = node.tag ?? (tagObj.default ? null : tagObj.tag);
    if (tag)
      props.push(doc.directives.tagString(tag));
    return props.join(" ");
  }
  function stringify(item, ctx, onComment, onChompKeep) {
    if (isPair(item))
      return item.toString(ctx, onComment, onChompKeep);
    if (isAlias(item)) {
      if (ctx.doc.directives)
        return item.toString(ctx);
      if (ctx.resolvedAliases?.has(item)) {
        throw new TypeError(`Cannot stringify circular structure without alias nodes`);
      } else {
        if (ctx.resolvedAliases)
          ctx.resolvedAliases.add(item);
        else
          ctx.resolvedAliases = /* @__PURE__ */ new Set([item]);
        item = item.resolve(ctx.doc);
      }
    }
    let tagObj = void 0;
    const node = isNode(item) ? item : ctx.doc.createNode(item, { onTagObj: (o) => tagObj = o });
    tagObj ?? (tagObj = getTagObject(ctx.doc.schema.tags, node));
    const props = stringifyProps(node, tagObj, ctx);
    if (props.length > 0)
      ctx.indentAtStart = (ctx.indentAtStart ?? 0) + props.length + 1;
    const str = typeof tagObj.stringify === "function" ? tagObj.stringify(node, ctx, onComment, onChompKeep) : isScalar(node) ? stringifyString(node, ctx, onComment, onChompKeep) : node.toString(ctx, onComment, onChompKeep);
    if (!props)
      return str;
    return isScalar(node) || str[0] === "{" || str[0] === "[" ? `${props} ${str}` : `${props}
${ctx.indent}${str}`;
  }

  // node_modules/yaml/browser/dist/stringify/stringifyPair.js
  function stringifyPair({ key, value }, ctx, onComment, onChompKeep) {
    const { allNullValues, doc, indent, indentStep, options: { commentString, indentSeq, simpleKeys } } = ctx;
    let keyComment = isNode(key) && key.comment || null;
    if (simpleKeys) {
      if (keyComment) {
        throw new Error("With simple keys, key nodes cannot have comments");
      }
      if (isCollection(key) || !isNode(key) && typeof key === "object") {
        const msg = "With simple keys, collection cannot be used as a key value";
        throw new Error(msg);
      }
    }
    let explicitKey = !simpleKeys && (!key || keyComment && value == null && !ctx.inFlow || isCollection(key) || (isScalar(key) ? key.type === Scalar.BLOCK_FOLDED || key.type === Scalar.BLOCK_LITERAL : typeof key === "object"));
    ctx = Object.assign({}, ctx, {
      allNullValues: false,
      implicitKey: !explicitKey && (simpleKeys || !allNullValues),
      indent: indent + indentStep
    });
    let keyCommentDone = false;
    let chompKeep = false;
    let str = stringify(key, ctx, () => keyCommentDone = true, () => chompKeep = true);
    if (!explicitKey && !ctx.inFlow && str.length > 1024) {
      if (simpleKeys)
        throw new Error("With simple keys, single line scalar must not span more than 1024 characters");
      explicitKey = true;
    }
    if (ctx.inFlow) {
      if (allNullValues || value == null) {
        if (keyCommentDone && onComment)
          onComment();
        return str === "" ? "?" : explicitKey ? `? ${str}` : str;
      }
    } else if (allNullValues && !simpleKeys || value == null && explicitKey) {
      str = `? ${str}`;
      if (keyComment && !keyCommentDone) {
        str += lineComment(str, ctx.indent, commentString(keyComment));
      } else if (chompKeep && onChompKeep)
        onChompKeep();
      return str;
    }
    if (keyCommentDone)
      keyComment = null;
    if (explicitKey) {
      if (keyComment)
        str += lineComment(str, ctx.indent, commentString(keyComment));
      str = `? ${str}
${indent}:`;
    } else {
      str = `${str}:`;
      if (keyComment)
        str += lineComment(str, ctx.indent, commentString(keyComment));
    }
    let vsb, vcb, valueComment;
    if (isNode(value)) {
      vsb = !!value.spaceBefore;
      vcb = value.commentBefore;
      valueComment = value.comment;
    } else {
      vsb = false;
      vcb = null;
      valueComment = null;
      if (value && typeof value === "object")
        value = doc.createNode(value);
    }
    ctx.implicitKey = false;
    if (!explicitKey && !keyComment && isScalar(value))
      ctx.indentAtStart = str.length + 1;
    chompKeep = false;
    if (!indentSeq && indentStep.length >= 2 && !ctx.inFlow && !explicitKey && isSeq(value) && !value.flow && !value.tag && !value.anchor) {
      ctx.indent = ctx.indent.substring(2);
    }
    let valueCommentDone = false;
    const valueStr = stringify(value, ctx, () => valueCommentDone = true, () => chompKeep = true);
    let ws = " ";
    if (keyComment || vsb || vcb) {
      ws = vsb ? "\n" : "";
      if (vcb) {
        const cs = commentString(vcb);
        ws += `
${indentComment(cs, ctx.indent)}`;
      }
      if (valueStr === "" && !ctx.inFlow) {
        if (ws === "\n" && valueComment)
          ws = "\n\n";
      } else {
        ws += `
${ctx.indent}`;
      }
    } else if (!explicitKey && isCollection(value)) {
      const vs0 = valueStr[0];
      const nl0 = valueStr.indexOf("\n");
      const hasNewline = nl0 !== -1;
      const flow = ctx.inFlow ?? value.flow ?? value.items.length === 0;
      if (hasNewline || !flow) {
        let hasPropsLine = false;
        if (hasNewline && (vs0 === "&" || vs0 === "!")) {
          let sp0 = valueStr.indexOf(" ");
          if (vs0 === "&" && sp0 !== -1 && sp0 < nl0 && valueStr[sp0 + 1] === "!") {
            sp0 = valueStr.indexOf(" ", sp0 + 1);
          }
          if (sp0 === -1 || nl0 < sp0)
            hasPropsLine = true;
        }
        if (!hasPropsLine)
          ws = `
${ctx.indent}`;
      }
    } else if (valueStr === "" || valueStr[0] === "\n") {
      ws = "";
    }
    str += ws + valueStr;
    if (ctx.inFlow) {
      if (valueCommentDone && onComment)
        onComment();
    } else if (valueComment && !valueCommentDone) {
      str += lineComment(str, ctx.indent, commentString(valueComment));
    } else if (chompKeep && onChompKeep) {
      onChompKeep();
    }
    return str;
  }

  // node_modules/yaml/browser/dist/log.js
  function warn(logLevel, warning) {
    if (logLevel === "debug" || logLevel === "warn") {
      console.warn(warning);
    }
  }

  // node_modules/yaml/browser/dist/schema/yaml-1.1/merge.js
  var MERGE_KEY = "<<";
  var merge = {
    identify: (value) => value === MERGE_KEY || typeof value === "symbol" && value.description === MERGE_KEY,
    default: "key",
    tag: "tag:yaml.org,2002:merge",
    test: /^<<$/,
    resolve: () => Object.assign(new Scalar(Symbol(MERGE_KEY)), {
      addToJSMap: addMergeToJSMap
    }),
    stringify: () => MERGE_KEY
  };
  var isMergeKey = (ctx, key) => (merge.identify(key) || isScalar(key) && (!key.type || key.type === Scalar.PLAIN) && merge.identify(key.value)) && ctx?.doc.schema.tags.some((tag) => tag.tag === merge.tag && tag.default);
  function addMergeToJSMap(ctx, map2, value) {
    const source = resolveAliasValue(ctx, value);
    if (isSeq(source))
      for (const it of source.items)
        mergeValue(ctx, map2, it);
    else if (Array.isArray(source))
      for (const it of source)
        mergeValue(ctx, map2, it);
    else
      mergeValue(ctx, map2, source);
  }
  function mergeValue(ctx, map2, value) {
    const source = resolveAliasValue(ctx, value);
    if (!isMap(source))
      throw new Error("Merge sources must be maps or map aliases");
    const srcMap = source.toJSON(null, ctx, Map);
    for (const [key, value2] of srcMap) {
      if (map2 instanceof Map) {
        if (!map2.has(key))
          map2.set(key, value2);
      } else if (map2 instanceof Set) {
        map2.add(key);
      } else if (!Object.prototype.hasOwnProperty.call(map2, key)) {
        Object.defineProperty(map2, key, {
          value: value2,
          writable: true,
          enumerable: true,
          configurable: true
        });
      }
    }
    return map2;
  }
  function resolveAliasValue(ctx, value) {
    return ctx && isAlias(value) ? value.resolve(ctx.doc, ctx) : value;
  }

  // node_modules/yaml/browser/dist/nodes/addPairToJSMap.js
  function addPairToJSMap(ctx, map2, { key, value }) {
    if (isNode(key) && key.addToJSMap)
      key.addToJSMap(ctx, map2, value);
    else if (isMergeKey(ctx, key))
      addMergeToJSMap(ctx, map2, value);
    else {
      const jsKey = toJS(key, "", ctx);
      if (map2 instanceof Map) {
        map2.set(jsKey, toJS(value, jsKey, ctx));
      } else if (map2 instanceof Set) {
        map2.add(jsKey);
      } else {
        const stringKey = stringifyKey(key, jsKey, ctx);
        const jsValue = toJS(value, stringKey, ctx);
        if (stringKey in map2)
          Object.defineProperty(map2, stringKey, {
            value: jsValue,
            writable: true,
            enumerable: true,
            configurable: true
          });
        else
          map2[stringKey] = jsValue;
      }
    }
    return map2;
  }
  function stringifyKey(key, jsKey, ctx) {
    if (jsKey === null)
      return "";
    if (typeof jsKey !== "object")
      return String(jsKey);
    if (isNode(key) && ctx?.doc) {
      const strCtx = createStringifyContext(ctx.doc, {});
      strCtx.anchors = /* @__PURE__ */ new Set();
      for (const node of ctx.anchors.keys())
        strCtx.anchors.add(node.anchor);
      strCtx.inFlow = true;
      strCtx.inStringifyKey = true;
      const strKey = key.toString(strCtx);
      if (!ctx.mapKeyWarned) {
        let jsonStr = JSON.stringify(strKey);
        if (jsonStr.length > 40)
          jsonStr = jsonStr.substring(0, 36) + '..."';
        warn(ctx.doc.options.logLevel, `Keys with collection values will be stringified due to JS Object restrictions: ${jsonStr}. Set mapAsMap: true to use object keys.`);
        ctx.mapKeyWarned = true;
      }
      return strKey;
    }
    return JSON.stringify(jsKey);
  }

  // node_modules/yaml/browser/dist/nodes/Pair.js
  function createPair(key, value, ctx) {
    const k = createNode(key, void 0, ctx);
    const v2 = createNode(value, void 0, ctx);
    return new Pair(k, v2);
  }
  var Pair = class _Pair {
    constructor(key, value = null) {
      Object.defineProperty(this, NODE_TYPE, { value: PAIR });
      this.key = key;
      this.value = value;
    }
    clone(schema4) {
      let { key, value } = this;
      if (isNode(key))
        key = key.clone(schema4);
      if (isNode(value))
        value = value.clone(schema4);
      return new _Pair(key, value);
    }
    toJSON(_, ctx) {
      const pair = ctx?.mapAsMap ? /* @__PURE__ */ new Map() : {};
      return addPairToJSMap(ctx, pair, this);
    }
    toString(ctx, onComment, onChompKeep) {
      return ctx?.doc ? stringifyPair(this, ctx, onComment, onChompKeep) : JSON.stringify(this);
    }
  };

  // node_modules/yaml/browser/dist/stringify/stringifyCollection.js
  function stringifyCollection(collection, ctx, options) {
    const flow = ctx.inFlow ?? collection.flow;
    const stringify4 = flow ? stringifyFlowCollection : stringifyBlockCollection;
    return stringify4(collection, ctx, options);
  }
  function stringifyBlockCollection({ comment, items }, ctx, { blockItemPrefix, flowChars, itemIndent, onChompKeep, onComment }) {
    const { indent, options: { commentString } } = ctx;
    const itemCtx = Object.assign({}, ctx, { indent: itemIndent, type: null });
    let chompKeep = false;
    const lines = [];
    for (let i = 0; i < items.length; ++i) {
      const item = items[i];
      let comment2 = null;
      if (isNode(item)) {
        if (!chompKeep && item.spaceBefore)
          lines.push("");
        addCommentBefore(ctx, lines, item.commentBefore, chompKeep);
        if (item.comment)
          comment2 = item.comment;
      } else if (isPair(item)) {
        const ik = isNode(item.key) ? item.key : null;
        if (ik) {
          if (!chompKeep && ik.spaceBefore)
            lines.push("");
          addCommentBefore(ctx, lines, ik.commentBefore, chompKeep);
        }
      }
      chompKeep = false;
      let str2 = stringify(item, itemCtx, () => comment2 = null, () => chompKeep = true);
      if (comment2)
        str2 += lineComment(str2, itemIndent, commentString(comment2));
      if (chompKeep && comment2)
        chompKeep = false;
      lines.push(blockItemPrefix + str2);
    }
    let str;
    if (lines.length === 0) {
      str = flowChars.start + flowChars.end;
    } else {
      str = lines[0];
      for (let i = 1; i < lines.length; ++i) {
        const line = lines[i];
        str += line ? `
${indent}${line}` : "\n";
      }
    }
    if (comment) {
      str += "\n" + indentComment(commentString(comment), indent);
      if (onComment)
        onComment();
    } else if (chompKeep && onChompKeep)
      onChompKeep();
    return str;
  }
  function stringifyFlowCollection({ items }, ctx, { flowChars, itemIndent }) {
    const { indent, indentStep, flowCollectionPadding: fcPadding, options: { commentString } } = ctx;
    itemIndent += indentStep;
    const itemCtx = Object.assign({}, ctx, {
      indent: itemIndent,
      inFlow: true,
      type: null
    });
    let reqNewline = false;
    let linesAtValue = 0;
    const lines = [];
    for (let i = 0; i < items.length; ++i) {
      const item = items[i];
      let comment = null;
      if (isNode(item)) {
        if (item.spaceBefore)
          lines.push("");
        addCommentBefore(ctx, lines, item.commentBefore, false);
        if (item.comment)
          comment = item.comment;
      } else if (isPair(item)) {
        const ik = isNode(item.key) ? item.key : null;
        if (ik) {
          if (ik.spaceBefore)
            lines.push("");
          addCommentBefore(ctx, lines, ik.commentBefore, false);
          if (ik.comment)
            reqNewline = true;
        }
        const iv = isNode(item.value) ? item.value : null;
        if (iv) {
          if (iv.comment)
            comment = iv.comment;
          if (iv.commentBefore)
            reqNewline = true;
        } else if (item.value == null && ik?.comment) {
          comment = ik.comment;
        }
      }
      if (comment)
        reqNewline = true;
      let str = stringify(item, itemCtx, () => comment = null);
      reqNewline || (reqNewline = lines.length > linesAtValue || str.includes("\n"));
      if (i < items.length - 1) {
        str += ",";
      } else if (ctx.options.trailingComma) {
        if (ctx.options.lineWidth > 0) {
          reqNewline || (reqNewline = lines.reduce((sum, line) => sum + line.length + 2, 2) + (str.length + 2) > ctx.options.lineWidth);
        }
        if (reqNewline) {
          str += ",";
        }
      }
      if (comment)
        str += lineComment(str, itemIndent, commentString(comment));
      lines.push(str);
      linesAtValue = lines.length;
    }
    const { start, end } = flowChars;
    if (lines.length === 0) {
      return start + end;
    } else {
      if (!reqNewline) {
        const len2 = lines.reduce((sum, line) => sum + line.length + 2, 2);
        reqNewline = ctx.options.lineWidth > 0 && len2 > ctx.options.lineWidth;
      }
      if (reqNewline) {
        let str = start;
        for (const line of lines)
          str += line ? `
${indentStep}${indent}${line}` : "\n";
        return `${str}
${indent}${end}`;
      } else {
        return `${start}${fcPadding}${lines.join(" ")}${fcPadding}${end}`;
      }
    }
  }
  function addCommentBefore({ indent, options: { commentString } }, lines, comment, chompKeep) {
    if (comment && chompKeep)
      comment = comment.replace(/^\n+/, "");
    if (comment) {
      const ic = indentComment(commentString(comment), indent);
      lines.push(ic.trimStart());
    }
  }

  // node_modules/yaml/browser/dist/nodes/YAMLMap.js
  function findPair(items, key) {
    const k = isScalar(key) ? key.value : key;
    for (const it of items) {
      if (isPair(it)) {
        if (it.key === key || it.key === k)
          return it;
        if (isScalar(it.key) && it.key.value === k)
          return it;
      }
    }
    return void 0;
  }
  var YAMLMap = class extends Collection {
    static get tagName() {
      return "tag:yaml.org,2002:map";
    }
    constructor(schema4) {
      super(MAP, schema4);
      this.items = [];
    }
    /**
     * A generic collection parsing method that can be extended
     * to other node classes that inherit from YAMLMap
     */
    static from(schema4, obj, ctx) {
      const { keepUndefined, replacer } = ctx;
      const map2 = new this(schema4);
      const add = (key, value) => {
        if (typeof replacer === "function")
          value = replacer.call(obj, key, value);
        else if (Array.isArray(replacer) && !replacer.includes(key))
          return;
        if (value !== void 0 || keepUndefined)
          map2.items.push(createPair(key, value, ctx));
      };
      if (obj instanceof Map) {
        for (const [key, value] of obj)
          add(key, value);
      } else if (obj && typeof obj === "object") {
        for (const key of Object.keys(obj))
          add(key, obj[key]);
      }
      if (typeof schema4.sortMapEntries === "function") {
        map2.items.sort(schema4.sortMapEntries);
      }
      return map2;
    }
    /**
     * Adds a value to the collection.
     *
     * @param overwrite - If not set `true`, using a key that is already in the
     *   collection will throw. Otherwise, overwrites the previous value.
     */
    add(pair, overwrite) {
      let _pair;
      if (isPair(pair))
        _pair = pair;
      else if (!pair || typeof pair !== "object" || !("key" in pair)) {
        _pair = new Pair(pair, pair?.value);
      } else
        _pair = new Pair(pair.key, pair.value);
      const prev = findPair(this.items, _pair.key);
      const sortEntries = this.schema?.sortMapEntries;
      if (prev) {
        if (!overwrite)
          throw new Error(`Key ${_pair.key} already set`);
        if (isScalar(prev.value) && isScalarValue(_pair.value))
          prev.value.value = _pair.value;
        else
          prev.value = _pair.value;
      } else if (sortEntries) {
        const i = this.items.findIndex((item) => sortEntries(_pair, item) < 0);
        if (i === -1)
          this.items.push(_pair);
        else
          this.items.splice(i, 0, _pair);
      } else {
        this.items.push(_pair);
      }
    }
    delete(key) {
      const it = findPair(this.items, key);
      if (!it)
        return false;
      const del = this.items.splice(this.items.indexOf(it), 1);
      return del.length > 0;
    }
    get(key, keepScalar) {
      const it = findPair(this.items, key);
      const node = it?.value;
      return (!keepScalar && isScalar(node) ? node.value : node) ?? void 0;
    }
    has(key) {
      return !!findPair(this.items, key);
    }
    set(key, value) {
      this.add(new Pair(key, value), true);
    }
    /**
     * @param ctx - Conversion context, originally set in Document#toJS()
     * @param {Class} Type - If set, forces the returned collection type
     * @returns Instance of Type, Map, or Object
     */
    toJSON(_, ctx, Type) {
      const map2 = Type ? new Type() : ctx?.mapAsMap ? /* @__PURE__ */ new Map() : {};
      if (ctx?.onCreate)
        ctx.onCreate(map2);
      for (const item of this.items)
        addPairToJSMap(ctx, map2, item);
      return map2;
    }
    toString(ctx, onComment, onChompKeep) {
      if (!ctx)
        return JSON.stringify(this);
      for (const item of this.items) {
        if (!isPair(item))
          throw new Error(`Map items must all be pairs; found ${JSON.stringify(item)} instead`);
      }
      if (!ctx.allNullValues && this.hasAllNullValues(false))
        ctx = Object.assign({}, ctx, { allNullValues: true });
      return stringifyCollection(this, ctx, {
        blockItemPrefix: "",
        flowChars: { start: "{", end: "}" },
        itemIndent: ctx.indent || "",
        onChompKeep,
        onComment
      });
    }
  };

  // node_modules/yaml/browser/dist/schema/common/map.js
  var map = {
    collection: "map",
    default: true,
    nodeClass: YAMLMap,
    tag: "tag:yaml.org,2002:map",
    resolve(map2, onError) {
      if (!isMap(map2))
        onError("Expected a mapping for this tag");
      return map2;
    },
    createNode: (schema4, obj, ctx) => YAMLMap.from(schema4, obj, ctx)
  };

  // node_modules/yaml/browser/dist/nodes/YAMLSeq.js
  var YAMLSeq = class extends Collection {
    static get tagName() {
      return "tag:yaml.org,2002:seq";
    }
    constructor(schema4) {
      super(SEQ, schema4);
      this.items = [];
    }
    add(value) {
      this.items.push(value);
    }
    /**
     * Removes a value from the collection.
     *
     * `key` must contain a representation of an integer for this to succeed.
     * It may be wrapped in a `Scalar`.
     *
     * @returns `true` if the item was found and removed.
     */
    delete(key) {
      const idx = asItemIndex(key);
      if (typeof idx !== "number")
        return false;
      const del = this.items.splice(idx, 1);
      return del.length > 0;
    }
    get(key, keepScalar) {
      const idx = asItemIndex(key);
      if (typeof idx !== "number")
        return void 0;
      const it = this.items[idx];
      return !keepScalar && isScalar(it) ? it.value : it;
    }
    /**
     * Checks if the collection includes a value with the key `key`.
     *
     * `key` must contain a representation of an integer for this to succeed.
     * It may be wrapped in a `Scalar`.
     */
    has(key) {
      const idx = asItemIndex(key);
      return typeof idx === "number" && idx < this.items.length;
    }
    /**
     * Sets a value in this collection. For `!!set`, `value` needs to be a
     * boolean to add/remove the item from the set.
     *
     * If `key` does not contain a representation of an integer, this will throw.
     * It may be wrapped in a `Scalar`.
     */
    set(key, value) {
      const idx = asItemIndex(key);
      if (typeof idx !== "number")
        throw new Error(`Expected a valid index, not ${key}.`);
      const prev = this.items[idx];
      if (isScalar(prev) && isScalarValue(value))
        prev.value = value;
      else
        this.items[idx] = value;
    }
    toJSON(_, ctx) {
      const seq2 = [];
      if (ctx?.onCreate)
        ctx.onCreate(seq2);
      let i = 0;
      for (const item of this.items)
        seq2.push(toJS(item, String(i++), ctx));
      return seq2;
    }
    toString(ctx, onComment, onChompKeep) {
      if (!ctx)
        return JSON.stringify(this);
      return stringifyCollection(this, ctx, {
        blockItemPrefix: "- ",
        flowChars: { start: "[", end: "]" },
        itemIndent: (ctx.indent || "") + "  ",
        onChompKeep,
        onComment
      });
    }
    static from(schema4, obj, ctx) {
      const { replacer } = ctx;
      const seq2 = new this(schema4);
      if (obj && Symbol.iterator in Object(obj)) {
        let i = 0;
        for (let it of obj) {
          if (typeof replacer === "function") {
            const key = obj instanceof Set ? it : String(i++);
            it = replacer.call(obj, key, it);
          }
          seq2.items.push(createNode(it, void 0, ctx));
        }
      }
      return seq2;
    }
  };
  function asItemIndex(key) {
    let idx = isScalar(key) ? key.value : key;
    if (idx && typeof idx === "string")
      idx = Number(idx);
    return typeof idx === "number" && Number.isInteger(idx) && idx >= 0 ? idx : null;
  }

  // node_modules/yaml/browser/dist/schema/common/seq.js
  var seq = {
    collection: "seq",
    default: true,
    nodeClass: YAMLSeq,
    tag: "tag:yaml.org,2002:seq",
    resolve(seq2, onError) {
      if (!isSeq(seq2))
        onError("Expected a sequence for this tag");
      return seq2;
    },
    createNode: (schema4, obj, ctx) => YAMLSeq.from(schema4, obj, ctx)
  };

  // node_modules/yaml/browser/dist/schema/common/string.js
  var string = {
    identify: (value) => typeof value === "string",
    default: true,
    tag: "tag:yaml.org,2002:str",
    resolve: (str) => str,
    stringify(item, ctx, onComment, onChompKeep) {
      ctx = Object.assign({ actualString: true }, ctx);
      return stringifyString(item, ctx, onComment, onChompKeep);
    }
  };

  // node_modules/yaml/browser/dist/schema/common/null.js
  var nullTag = {
    identify: (value) => value == null,
    createNode: () => new Scalar(null),
    default: true,
    tag: "tag:yaml.org,2002:null",
    test: /^(?:~|[Nn]ull|NULL)?$/,
    resolve: () => new Scalar(null),
    stringify: ({ source }, ctx) => typeof source === "string" && nullTag.test.test(source) ? source : ctx.options.nullStr
  };

  // node_modules/yaml/browser/dist/schema/core/bool.js
  var boolTag = {
    identify: (value) => typeof value === "boolean",
    default: true,
    tag: "tag:yaml.org,2002:bool",
    test: /^(?:[Tt]rue|TRUE|[Ff]alse|FALSE)$/,
    resolve: (str) => new Scalar(str[0] === "t" || str[0] === "T"),
    stringify({ source, value }, ctx) {
      if (source && boolTag.test.test(source)) {
        const sv = source[0] === "t" || source[0] === "T";
        if (value === sv)
          return source;
      }
      return value ? ctx.options.trueStr : ctx.options.falseStr;
    }
  };

  // node_modules/yaml/browser/dist/stringify/stringifyNumber.js
  function stringifyNumber({ format: format2, minFractionDigits, tag, value }) {
    if (typeof value === "bigint")
      return String(value);
    const num = typeof value === "number" ? value : Number(value);
    if (!isFinite(num))
      return isNaN(num) ? ".nan" : num < 0 ? "-.inf" : ".inf";
    let n = Object.is(value, -0) ? "-0" : JSON.stringify(value);
    if (!format2 && minFractionDigits && (!tag || tag === "tag:yaml.org,2002:float") && /^-?\d/.test(n) && !n.includes("e")) {
      let i = n.indexOf(".");
      if (i < 0) {
        i = n.length;
        n += ".";
      }
      let d = minFractionDigits - (n.length - i - 1);
      while (d-- > 0)
        n += "0";
    }
    return n;
  }

  // node_modules/yaml/browser/dist/schema/core/float.js
  var floatNaN = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
    resolve: (str) => str.slice(-3).toLowerCase() === "nan" ? NaN : str[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
    stringify: stringifyNumber
  };
  var floatExp = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    format: "EXP",
    test: /^[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)[eE][-+]?[0-9]+$/,
    resolve: (str) => parseFloat(str),
    stringify(node) {
      const num = Number(node.value);
      return isFinite(num) ? num.toExponential() : stringifyNumber(node);
    }
  };
  var float = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    test: /^[-+]?(?:\.[0-9]+|[0-9]+\.[0-9]*)$/,
    resolve(str) {
      const node = new Scalar(parseFloat(str));
      const dot = str.indexOf(".");
      if (dot !== -1 && str[str.length - 1] === "0")
        node.minFractionDigits = str.length - dot - 1;
      return node;
    },
    stringify: stringifyNumber
  };

  // node_modules/yaml/browser/dist/schema/core/int.js
  var intIdentify = (value) => typeof value === "bigint" || Number.isInteger(value);
  var intResolve = (str, offset, radix, { intAsBigInt }) => intAsBigInt ? BigInt(str) : parseInt(str.substring(offset), radix);
  function intStringify(node, radix, prefix) {
    const { value } = node;
    if (intIdentify(value) && value >= 0)
      return prefix + value.toString(radix);
    return stringifyNumber(node);
  }
  var intOct = {
    identify: (value) => intIdentify(value) && value >= 0,
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "OCT",
    test: /^0o[0-7]+$/,
    resolve: (str, _onError, opt) => intResolve(str, 2, 8, opt),
    stringify: (node) => intStringify(node, 8, "0o")
  };
  var int = {
    identify: intIdentify,
    default: true,
    tag: "tag:yaml.org,2002:int",
    test: /^[-+]?[0-9]+$/,
    resolve: (str, _onError, opt) => intResolve(str, 0, 10, opt),
    stringify: stringifyNumber
  };
  var intHex = {
    identify: (value) => intIdentify(value) && value >= 0,
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "HEX",
    test: /^0x[0-9a-fA-F]+$/,
    resolve: (str, _onError, opt) => intResolve(str, 2, 16, opt),
    stringify: (node) => intStringify(node, 16, "0x")
  };

  // node_modules/yaml/browser/dist/schema/core/schema.js
  var schema = [
    map,
    seq,
    string,
    nullTag,
    boolTag,
    intOct,
    int,
    intHex,
    floatNaN,
    floatExp,
    float
  ];

  // node_modules/yaml/browser/dist/schema/json/schema.js
  function intIdentify2(value) {
    return typeof value === "bigint" || Number.isInteger(value);
  }
  var stringifyJSON = ({ value }) => JSON.stringify(value);
  var jsonScalars = [
    {
      identify: (value) => typeof value === "string",
      default: true,
      tag: "tag:yaml.org,2002:str",
      resolve: (str) => str,
      stringify: stringifyJSON
    },
    {
      identify: (value) => value == null,
      createNode: () => new Scalar(null),
      default: true,
      tag: "tag:yaml.org,2002:null",
      test: /^null$/,
      resolve: () => null,
      stringify: stringifyJSON
    },
    {
      identify: (value) => typeof value === "boolean",
      default: true,
      tag: "tag:yaml.org,2002:bool",
      test: /^true$|^false$/,
      resolve: (str) => str === "true",
      stringify: stringifyJSON
    },
    {
      identify: intIdentify2,
      default: true,
      tag: "tag:yaml.org,2002:int",
      test: /^-?(?:0|[1-9][0-9]*)$/,
      resolve: (str, _onError, { intAsBigInt }) => intAsBigInt ? BigInt(str) : parseInt(str, 10),
      stringify: ({ value }) => intIdentify2(value) ? value.toString() : JSON.stringify(value)
    },
    {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]*)?(?:[eE][-+]?[0-9]+)?$/,
      resolve: (str) => parseFloat(str),
      stringify: stringifyJSON
    }
  ];
  var jsonError = {
    default: true,
    tag: "",
    test: /^/,
    resolve(str, onError) {
      onError(`Unresolved plain scalar ${JSON.stringify(str)}`);
      return str;
    }
  };
  var schema2 = [map, seq].concat(jsonScalars, jsonError);

  // node_modules/yaml/browser/dist/schema/yaml-1.1/binary.js
  var binary = {
    identify: (value) => value instanceof Uint8Array,
    // Buffer inherits from Uint8Array
    default: false,
    tag: "tag:yaml.org,2002:binary",
    /**
     * Returns a Buffer in node and an Uint8Array in browsers
     *
     * To use the resulting buffer as an image, you'll want to do something like:
     *
     *   const blob = new Blob([buffer], { type: 'image/jpeg' })
     *   document.querySelector('#photo').src = URL.createObjectURL(blob)
     */
    resolve(src, onError) {
      if (typeof atob === "function") {
        const str = atob(src.replace(/[\n\r]/g, ""));
        const buffer = new Uint8Array(str.length);
        for (let i = 0; i < str.length; ++i)
          buffer[i] = str.charCodeAt(i);
        return buffer;
      } else {
        onError("This environment does not support reading binary tags; either Buffer or atob is required");
        return src;
      }
    },
    stringify({ comment, type, value }, ctx, onComment, onChompKeep) {
      if (!value)
        return "";
      const buf = value;
      let str;
      if (typeof btoa === "function") {
        let s = "";
        for (let i = 0; i < buf.length; ++i)
          s += String.fromCharCode(buf[i]);
        str = btoa(s);
      } else {
        throw new Error("This environment does not support writing binary tags; either Buffer or btoa is required");
      }
      type ?? (type = Scalar.BLOCK_LITERAL);
      if (type !== Scalar.QUOTE_DOUBLE) {
        const lineWidth = Math.max(ctx.options.lineWidth - ctx.indent.length, ctx.options.minContentWidth);
        const n = Math.ceil(str.length / lineWidth);
        const lines = new Array(n);
        for (let i = 0, o = 0; i < n; ++i, o += lineWidth) {
          lines[i] = str.substr(o, lineWidth);
        }
        str = lines.join(type === Scalar.BLOCK_LITERAL ? "\n" : " ");
      }
      return stringifyString({ comment, type, value: str }, ctx, onComment, onChompKeep);
    }
  };

  // node_modules/yaml/browser/dist/schema/yaml-1.1/pairs.js
  function resolvePairs(seq2, onError) {
    if (isSeq(seq2)) {
      for (let i = 0; i < seq2.items.length; ++i) {
        let item = seq2.items[i];
        if (isPair(item))
          continue;
        else if (isMap(item)) {
          if (item.items.length > 1)
            onError("Each pair must have its own sequence indicator");
          const pair = item.items[0] || new Pair(new Scalar(null));
          if (item.commentBefore)
            pair.key.commentBefore = pair.key.commentBefore ? `${item.commentBefore}
${pair.key.commentBefore}` : item.commentBefore;
          if (item.comment) {
            const cn = pair.value ?? pair.key;
            cn.comment = cn.comment ? `${item.comment}
${cn.comment}` : item.comment;
          }
          item = pair;
        }
        seq2.items[i] = isPair(item) ? item : new Pair(item);
      }
    } else
      onError("Expected a sequence for this tag");
    return seq2;
  }
  function createPairs(schema4, iterable, ctx) {
    const { replacer } = ctx;
    const pairs2 = new YAMLSeq(schema4);
    pairs2.tag = "tag:yaml.org,2002:pairs";
    let i = 0;
    if (iterable && Symbol.iterator in Object(iterable))
      for (let it of iterable) {
        if (typeof replacer === "function")
          it = replacer.call(iterable, String(i++), it);
        let key, value;
        if (Array.isArray(it)) {
          if (it.length === 2) {
            key = it[0];
            value = it[1];
          } else
            throw new TypeError(`Expected [key, value] tuple: ${it}`);
        } else if (it && it instanceof Object) {
          const keys = Object.keys(it);
          if (keys.length === 1) {
            key = keys[0];
            value = it[key];
          } else {
            throw new TypeError(`Expected tuple with one key, not ${keys.length} keys`);
          }
        } else {
          key = it;
        }
        pairs2.items.push(createPair(key, value, ctx));
      }
    return pairs2;
  }
  var pairs = {
    collection: "seq",
    default: false,
    tag: "tag:yaml.org,2002:pairs",
    resolve: resolvePairs,
    createNode: createPairs
  };

  // node_modules/yaml/browser/dist/schema/yaml-1.1/omap.js
  var YAMLOMap = class _YAMLOMap extends YAMLSeq {
    constructor() {
      super();
      this.add = YAMLMap.prototype.add.bind(this);
      this.delete = YAMLMap.prototype.delete.bind(this);
      this.get = YAMLMap.prototype.get.bind(this);
      this.has = YAMLMap.prototype.has.bind(this);
      this.set = YAMLMap.prototype.set.bind(this);
      this.tag = _YAMLOMap.tag;
    }
    /**
     * If `ctx` is given, the return type is actually `Map<unknown, unknown>`,
     * but TypeScript won't allow widening the signature of a child method.
     */
    toJSON(_, ctx) {
      if (!ctx)
        return super.toJSON(_);
      const map2 = /* @__PURE__ */ new Map();
      if (ctx?.onCreate)
        ctx.onCreate(map2);
      for (const pair of this.items) {
        let key, value;
        if (isPair(pair)) {
          key = toJS(pair.key, "", ctx);
          value = toJS(pair.value, key, ctx);
        } else {
          key = toJS(pair, "", ctx);
        }
        if (map2.has(key))
          throw new Error("Ordered maps must not include duplicate keys");
        map2.set(key, value);
      }
      return map2;
    }
    static from(schema4, iterable, ctx) {
      const pairs2 = createPairs(schema4, iterable, ctx);
      const omap2 = new this();
      omap2.items = pairs2.items;
      return omap2;
    }
  };
  YAMLOMap.tag = "tag:yaml.org,2002:omap";
  var omap = {
    collection: "seq",
    identify: (value) => value instanceof Map,
    nodeClass: YAMLOMap,
    default: false,
    tag: "tag:yaml.org,2002:omap",
    resolve(seq2, onError) {
      const pairs2 = resolvePairs(seq2, onError);
      const seenKeys = [];
      for (const { key } of pairs2.items) {
        if (isScalar(key)) {
          if (seenKeys.includes(key.value)) {
            onError(`Ordered maps must not include duplicate keys: ${key.value}`);
          } else {
            seenKeys.push(key.value);
          }
        }
      }
      return Object.assign(new YAMLOMap(), pairs2);
    },
    createNode: (schema4, iterable, ctx) => YAMLOMap.from(schema4, iterable, ctx)
  };

  // node_modules/yaml/browser/dist/schema/yaml-1.1/bool.js
  function boolStringify({ value, source }, ctx) {
    const boolObj = value ? trueTag : falseTag;
    if (source && boolObj.test.test(source))
      return source;
    return value ? ctx.options.trueStr : ctx.options.falseStr;
  }
  var trueTag = {
    identify: (value) => value === true,
    default: true,
    tag: "tag:yaml.org,2002:bool",
    test: /^(?:Y|y|[Yy]es|YES|[Tt]rue|TRUE|[Oo]n|ON)$/,
    resolve: () => new Scalar(true),
    stringify: boolStringify
  };
  var falseTag = {
    identify: (value) => value === false,
    default: true,
    tag: "tag:yaml.org,2002:bool",
    test: /^(?:N|n|[Nn]o|NO|[Ff]alse|FALSE|[Oo]ff|OFF)$/,
    resolve: () => new Scalar(false),
    stringify: boolStringify
  };

  // node_modules/yaml/browser/dist/schema/yaml-1.1/float.js
  var floatNaN2 = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
    resolve: (str) => str.slice(-3).toLowerCase() === "nan" ? NaN : str[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
    stringify: stringifyNumber
  };
  var floatExp2 = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    format: "EXP",
    test: /^[-+]?(?:[0-9][0-9_]*)?(?:\.[0-9_]*)?[eE][-+]?[0-9]+$/,
    resolve: (str) => parseFloat(str.replace(/_/g, "")),
    stringify(node) {
      const num = Number(node.value);
      return isFinite(num) ? num.toExponential() : stringifyNumber(node);
    }
  };
  var float2 = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    test: /^[-+]?(?:[0-9][0-9_]*)?\.[0-9_]*$/,
    resolve(str) {
      const node = new Scalar(parseFloat(str.replace(/_/g, "")));
      const dot = str.indexOf(".");
      if (dot !== -1) {
        const f = str.substring(dot + 1).replace(/_/g, "");
        if (f[f.length - 1] === "0")
          node.minFractionDigits = f.length;
      }
      return node;
    },
    stringify: stringifyNumber
  };

  // node_modules/yaml/browser/dist/schema/yaml-1.1/int.js
  var intIdentify3 = (value) => typeof value === "bigint" || Number.isInteger(value);
  function intResolve2(str, offset, radix, { intAsBigInt }) {
    const sign = str[0];
    if (sign === "-" || sign === "+")
      offset += 1;
    str = str.substring(offset).replace(/_/g, "");
    if (intAsBigInt) {
      switch (radix) {
        case 2:
          str = `0b${str}`;
          break;
        case 8:
          str = `0o${str}`;
          break;
        case 16:
          str = `0x${str}`;
          break;
      }
      const n2 = BigInt(str);
      return sign === "-" ? BigInt(-1) * n2 : n2;
    }
    const n = parseInt(str, radix);
    return sign === "-" ? -1 * n : n;
  }
  function intStringify2(node, radix, prefix) {
    const { value } = node;
    if (intIdentify3(value)) {
      const str = value.toString(radix);
      return value < 0 ? "-" + prefix + str.substr(1) : prefix + str;
    }
    return stringifyNumber(node);
  }
  var intBin = {
    identify: intIdentify3,
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "BIN",
    test: /^[-+]?0b[0-1_]+$/,
    resolve: (str, _onError, opt) => intResolve2(str, 2, 2, opt),
    stringify: (node) => intStringify2(node, 2, "0b")
  };
  var intOct2 = {
    identify: intIdentify3,
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "OCT",
    test: /^[-+]?0[0-7_]+$/,
    resolve: (str, _onError, opt) => intResolve2(str, 1, 8, opt),
    stringify: (node) => intStringify2(node, 8, "0")
  };
  var int2 = {
    identify: intIdentify3,
    default: true,
    tag: "tag:yaml.org,2002:int",
    test: /^[-+]?[0-9][0-9_]*$/,
    resolve: (str, _onError, opt) => intResolve2(str, 0, 10, opt),
    stringify: stringifyNumber
  };
  var intHex2 = {
    identify: intIdentify3,
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "HEX",
    test: /^[-+]?0x[0-9a-fA-F_]+$/,
    resolve: (str, _onError, opt) => intResolve2(str, 2, 16, opt),
    stringify: (node) => intStringify2(node, 16, "0x")
  };

  // node_modules/yaml/browser/dist/schema/yaml-1.1/set.js
  var YAMLSet = class _YAMLSet extends YAMLMap {
    constructor(schema4) {
      super(schema4);
      this.tag = _YAMLSet.tag;
    }
    add(key) {
      let pair;
      if (isPair(key))
        pair = key;
      else if (key && typeof key === "object" && "key" in key && "value" in key && key.value === null)
        pair = new Pair(key.key, null);
      else
        pair = new Pair(key, null);
      const prev = findPair(this.items, pair.key);
      if (!prev)
        this.items.push(pair);
    }
    /**
     * If `keepPair` is `true`, returns the Pair matching `key`.
     * Otherwise, returns the value of that Pair's key.
     */
    get(key, keepPair) {
      const pair = findPair(this.items, key);
      return !keepPair && isPair(pair) ? isScalar(pair.key) ? pair.key.value : pair.key : pair;
    }
    set(key, value) {
      if (typeof value !== "boolean")
        throw new Error(`Expected boolean value for set(key, value) in a YAML set, not ${typeof value}`);
      const prev = findPair(this.items, key);
      if (prev && !value) {
        this.items.splice(this.items.indexOf(prev), 1);
      } else if (!prev && value) {
        this.items.push(new Pair(key));
      }
    }
    toJSON(_, ctx) {
      return super.toJSON(_, ctx, Set);
    }
    toString(ctx, onComment, onChompKeep) {
      if (!ctx)
        return JSON.stringify(this);
      if (this.hasAllNullValues(true))
        return super.toString(Object.assign({}, ctx, { allNullValues: true }), onComment, onChompKeep);
      else
        throw new Error("Set items must all have null values");
    }
    static from(schema4, iterable, ctx) {
      const { replacer } = ctx;
      const set2 = new this(schema4);
      if (iterable && Symbol.iterator in Object(iterable))
        for (let value of iterable) {
          if (typeof replacer === "function")
            value = replacer.call(iterable, value, value);
          set2.items.push(createPair(value, null, ctx));
        }
      return set2;
    }
  };
  YAMLSet.tag = "tag:yaml.org,2002:set";
  var set = {
    collection: "map",
    identify: (value) => value instanceof Set,
    nodeClass: YAMLSet,
    default: false,
    tag: "tag:yaml.org,2002:set",
    createNode: (schema4, iterable, ctx) => YAMLSet.from(schema4, iterable, ctx),
    resolve(map2, onError) {
      if (isMap(map2)) {
        if (map2.hasAllNullValues(true))
          return Object.assign(new YAMLSet(), map2);
        else
          onError("Set items must all have null values");
      } else
        onError("Expected a mapping for this tag");
      return map2;
    }
  };

  // node_modules/yaml/browser/dist/schema/yaml-1.1/timestamp.js
  function parseSexagesimal(str, asBigInt) {
    const sign = str[0];
    const parts = sign === "-" || sign === "+" ? str.substring(1) : str;
    const num = (n) => asBigInt ? BigInt(n) : Number(n);
    const res = parts.replace(/_/g, "").split(":").reduce((res2, p) => res2 * num(60) + num(p), num(0));
    return sign === "-" ? num(-1) * res : res;
  }
  function stringifySexagesimal(node) {
    let { value } = node;
    let num = (n) => n;
    if (typeof value === "bigint")
      num = (n) => BigInt(n);
    else if (isNaN(value) || !isFinite(value))
      return stringifyNumber(node);
    let sign = "";
    if (value < 0) {
      sign = "-";
      value *= num(-1);
    }
    const _60 = num(60);
    const parts = [value % _60];
    if (value < 60) {
      parts.unshift(0);
    } else {
      value = (value - parts[0]) / _60;
      parts.unshift(value % _60);
      if (value >= 60) {
        value = (value - parts[0]) / _60;
        parts.unshift(value);
      }
    }
    return sign + parts.map((n) => String(n).padStart(2, "0")).join(":").replace(/000000\d*$/, "");
  }
  var intTime = {
    identify: (value) => typeof value === "bigint" || Number.isInteger(value),
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "TIME",
    test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+$/,
    resolve: (str, _onError, { intAsBigInt }) => parseSexagesimal(str, intAsBigInt),
    stringify: stringifySexagesimal
  };
  var floatTime = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    format: "TIME",
    test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*$/,
    resolve: (str) => parseSexagesimal(str, false),
    stringify: stringifySexagesimal
  };
  var timestamp = {
    identify: (value) => value instanceof Date,
    default: true,
    tag: "tag:yaml.org,2002:timestamp",
    // If the time zone is omitted, the timestamp is assumed to be specified in UTC. The time part
    // may be omitted altogether, resulting in a date format. In such a case, the time part is
    // assumed to be 00:00:00Z (start of day, UTC).
    test: RegExp("^([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})(?:(?:t|T|[ \\t]+)([0-9]{1,2}):([0-9]{1,2}):([0-9]{1,2}(\\.[0-9]+)?)(?:[ \\t]*(Z|[-+][012]?[0-9](?::[0-9]{2})?))?)?$"),
    resolve(str) {
      const match = str.match(timestamp.test);
      if (!match)
        throw new Error("!!timestamp expects a date, starting with yyyy-mm-dd");
      const [, year, month, day, hour, minute, second] = match.map(Number);
      const millisec = match[7] ? Number((match[7] + "00").substr(1, 3)) : 0;
      let date = Date.UTC(year, month - 1, day, hour || 0, minute || 0, second || 0, millisec);
      const tz = match[8];
      if (tz && tz !== "Z") {
        let d = parseSexagesimal(tz, false);
        if (Math.abs(d) < 30)
          d *= 60;
        date -= 6e4 * d;
      }
      return new Date(date);
    },
    stringify: ({ value }) => value?.toISOString().replace(/(T00:00:00)?\.000Z$/, "") ?? ""
  };

  // node_modules/yaml/browser/dist/schema/yaml-1.1/schema.js
  var schema3 = [
    map,
    seq,
    string,
    nullTag,
    trueTag,
    falseTag,
    intBin,
    intOct2,
    int2,
    intHex2,
    floatNaN2,
    floatExp2,
    float2,
    binary,
    merge,
    omap,
    pairs,
    set,
    intTime,
    floatTime,
    timestamp
  ];

  // node_modules/yaml/browser/dist/schema/tags.js
  var schemas = /* @__PURE__ */ new Map([
    ["core", schema],
    ["failsafe", [map, seq, string]],
    ["json", schema2],
    ["yaml11", schema3],
    ["yaml-1.1", schema3]
  ]);
  var tagsByName = {
    binary,
    bool: boolTag,
    float,
    floatExp,
    floatNaN,
    floatTime,
    int,
    intHex,
    intOct,
    intTime,
    map,
    merge,
    null: nullTag,
    omap,
    pairs,
    seq,
    set,
    timestamp
  };
  var coreKnownTags = {
    "tag:yaml.org,2002:binary": binary,
    "tag:yaml.org,2002:merge": merge,
    "tag:yaml.org,2002:omap": omap,
    "tag:yaml.org,2002:pairs": pairs,
    "tag:yaml.org,2002:set": set,
    "tag:yaml.org,2002:timestamp": timestamp
  };
  function getTags(customTags, schemaName, addMergeTag) {
    const schemaTags = schemas.get(schemaName);
    if (schemaTags && !customTags) {
      return addMergeTag && !schemaTags.includes(merge) ? schemaTags.concat(merge) : schemaTags.slice();
    }
    let tags = schemaTags;
    if (!tags) {
      if (Array.isArray(customTags))
        tags = [];
      else {
        const keys = Array.from(schemas.keys()).filter((key) => key !== "yaml11").map((key) => JSON.stringify(key)).join(", ");
        throw new Error(`Unknown schema "${schemaName}"; use one of ${keys} or define customTags array`);
      }
    }
    if (Array.isArray(customTags)) {
      for (const tag of customTags)
        tags = tags.concat(tag);
    } else if (typeof customTags === "function") {
      tags = customTags(tags.slice());
    }
    if (addMergeTag)
      tags = tags.concat(merge);
    return tags.reduce((tags2, tag) => {
      const tagObj = typeof tag === "string" ? tagsByName[tag] : tag;
      if (!tagObj) {
        const tagName = JSON.stringify(tag);
        const keys = Object.keys(tagsByName).map((key) => JSON.stringify(key)).join(", ");
        throw new Error(`Unknown custom tag ${tagName}; use one of ${keys}`);
      }
      if (!tags2.includes(tagObj))
        tags2.push(tagObj);
      return tags2;
    }, []);
  }

  // node_modules/yaml/browser/dist/schema/Schema.js
  var sortMapEntriesByKey = (a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  var Schema = class _Schema {
    constructor({ compat, customTags, merge: merge2, resolveKnownTags, schema: schema4, sortMapEntries, toStringDefaults }) {
      this.compat = Array.isArray(compat) ? getTags(compat, "compat") : compat ? getTags(null, compat) : null;
      this.name = typeof schema4 === "string" && schema4 || "core";
      this.knownTags = resolveKnownTags ? coreKnownTags : {};
      this.tags = getTags(customTags, this.name, merge2);
      this.toStringOptions = toStringDefaults ?? null;
      Object.defineProperty(this, MAP, { value: map });
      Object.defineProperty(this, SCALAR, { value: string });
      Object.defineProperty(this, SEQ, { value: seq });
      this.sortMapEntries = typeof sortMapEntries === "function" ? sortMapEntries : sortMapEntries === true ? sortMapEntriesByKey : null;
    }
    clone() {
      const copy = Object.create(_Schema.prototype, Object.getOwnPropertyDescriptors(this));
      copy.tags = this.tags.slice();
      return copy;
    }
  };

  // node_modules/yaml/browser/dist/stringify/stringifyDocument.js
  function stringifyDocument(doc, options) {
    const lines = [];
    let hasDirectives = options.directives === true;
    if (options.directives !== false && doc.directives) {
      const dir = doc.directives.toString(doc);
      if (dir) {
        lines.push(dir);
        hasDirectives = true;
      } else if (doc.directives.docStart)
        hasDirectives = true;
    }
    if (hasDirectives)
      lines.push("---");
    const ctx = createStringifyContext(doc, options);
    const { commentString } = ctx.options;
    if (doc.commentBefore) {
      if (lines.length !== 1)
        lines.unshift("");
      const cs = commentString(doc.commentBefore);
      lines.unshift(indentComment(cs, ""));
    }
    let chompKeep = false;
    let contentComment = null;
    if (doc.contents) {
      if (isNode(doc.contents)) {
        if (doc.contents.spaceBefore && hasDirectives)
          lines.push("");
        if (doc.contents.commentBefore) {
          const cs = commentString(doc.contents.commentBefore);
          lines.push(indentComment(cs, ""));
        }
        ctx.forceBlockIndent = !!doc.comment;
        contentComment = doc.contents.comment;
      }
      const onChompKeep = contentComment ? void 0 : () => chompKeep = true;
      let body = stringify(doc.contents, ctx, () => contentComment = null, onChompKeep);
      if (contentComment)
        body += lineComment(body, "", commentString(contentComment));
      if ((body[0] === "|" || body[0] === ">") && lines[lines.length - 1] === "---") {
        lines[lines.length - 1] = `--- ${body}`;
      } else
        lines.push(body);
    } else {
      lines.push(stringify(doc.contents, ctx));
    }
    if (doc.directives?.docEnd) {
      if (doc.comment) {
        const cs = commentString(doc.comment);
        if (cs.includes("\n")) {
          lines.push("...");
          lines.push(indentComment(cs, ""));
        } else {
          lines.push(`... ${cs}`);
        }
      } else {
        lines.push("...");
      }
    } else {
      let dc = doc.comment;
      if (dc && chompKeep)
        dc = dc.replace(/^\n+/, "");
      if (dc) {
        if ((!chompKeep || contentComment) && lines[lines.length - 1] !== "")
          lines.push("");
        lines.push(indentComment(commentString(dc), ""));
      }
    }
    return lines.join("\n") + "\n";
  }

  // node_modules/yaml/browser/dist/doc/Document.js
  var Document = class _Document {
    constructor(value, replacer, options) {
      this.commentBefore = null;
      this.comment = null;
      this.errors = [];
      this.warnings = [];
      Object.defineProperty(this, NODE_TYPE, { value: DOC });
      let _replacer = null;
      if (typeof replacer === "function" || Array.isArray(replacer)) {
        _replacer = replacer;
      } else if (options === void 0 && replacer) {
        options = replacer;
        replacer = void 0;
      }
      const opt = Object.assign({
        intAsBigInt: false,
        keepSourceTokens: false,
        logLevel: "warn",
        prettyErrors: true,
        strict: true,
        stringKeys: false,
        uniqueKeys: true,
        version: "1.2"
      }, options);
      this.options = opt;
      let { version } = opt;
      if (options?._directives) {
        this.directives = options._directives.atDocument();
        if (this.directives.yaml.explicit)
          version = this.directives.yaml.version;
      } else
        this.directives = new Directives({ version });
      this.setSchema(version, options);
      this.contents = value === void 0 ? null : this.createNode(value, _replacer, options);
    }
    /**
     * Create a deep copy of this Document and its contents.
     *
     * Custom Node values that inherit from `Object` still refer to their original instances.
     */
    clone() {
      const copy = Object.create(_Document.prototype, {
        [NODE_TYPE]: { value: DOC }
      });
      copy.commentBefore = this.commentBefore;
      copy.comment = this.comment;
      copy.errors = this.errors.slice();
      copy.warnings = this.warnings.slice();
      copy.options = Object.assign({}, this.options);
      if (this.directives)
        copy.directives = this.directives.clone();
      copy.schema = this.schema.clone();
      copy.contents = isNode(this.contents) ? this.contents.clone(copy.schema) : this.contents;
      if (this.range)
        copy.range = this.range.slice();
      return copy;
    }
    /** Adds a value to the document. */
    add(value) {
      if (assertCollection(this.contents))
        this.contents.add(value);
    }
    /** Adds a value to the document. */
    addIn(path, value) {
      if (assertCollection(this.contents))
        this.contents.addIn(path, value);
    }
    /**
     * Create a new `Alias` node, ensuring that the target `node` has the required anchor.
     *
     * If `node` already has an anchor, `name` is ignored.
     * Otherwise, the `node.anchor` value will be set to `name`,
     * or if an anchor with that name is already present in the document,
     * `name` will be used as a prefix for a new unique anchor.
     * If `name` is undefined, the generated anchor will use 'a' as a prefix.
     */
    createAlias(node, name) {
      if (!node.anchor) {
        const prev = anchorNames(this);
        node.anchor = // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
        !name || prev.has(name) ? findNewAnchor(name || "a", prev) : name;
      }
      return new Alias(node.anchor);
    }
    createNode(value, replacer, options) {
      let _replacer = void 0;
      if (typeof replacer === "function") {
        value = replacer.call({ "": value }, "", value);
        _replacer = replacer;
      } else if (Array.isArray(replacer)) {
        const keyToStr = (v2) => typeof v2 === "number" || v2 instanceof String || v2 instanceof Number;
        const asStr = replacer.filter(keyToStr).map(String);
        if (asStr.length > 0)
          replacer = replacer.concat(asStr);
        _replacer = replacer;
      } else if (options === void 0 && replacer) {
        options = replacer;
        replacer = void 0;
      }
      const { aliasDuplicateObjects, anchorPrefix, flow, keepUndefined, onTagObj, tag } = options ?? {};
      const { onAnchor, setAnchors, sourceObjects } = createNodeAnchors(
        this,
        // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
        anchorPrefix || "a"
      );
      const ctx = {
        aliasDuplicateObjects: aliasDuplicateObjects ?? true,
        keepUndefined: keepUndefined ?? false,
        onAnchor,
        onTagObj,
        replacer: _replacer,
        schema: this.schema,
        sourceObjects
      };
      const node = createNode(value, tag, ctx);
      if (flow && isCollection(node))
        node.flow = true;
      setAnchors();
      return node;
    }
    /**
     * Convert a key and a value into a `Pair` using the current schema,
     * recursively wrapping all values as `Scalar` or `Collection` nodes.
     */
    createPair(key, value, options = {}) {
      const k = this.createNode(key, null, options);
      const v2 = this.createNode(value, null, options);
      return new Pair(k, v2);
    }
    /**
     * Removes a value from the document.
     * @returns `true` if the item was found and removed.
     */
    delete(key) {
      return assertCollection(this.contents) ? this.contents.delete(key) : false;
    }
    /**
     * Removes a value from the document.
     * @returns `true` if the item was found and removed.
     */
    deleteIn(path) {
      if (isEmptyPath(path)) {
        if (this.contents == null)
          return false;
        this.contents = null;
        return true;
      }
      return assertCollection(this.contents) ? this.contents.deleteIn(path) : false;
    }
    /**
     * Returns item at `key`, or `undefined` if not found. By default unwraps
     * scalar values from their surrounding node; to disable set `keepScalar` to
     * `true` (collections are always returned intact).
     */
    get(key, keepScalar) {
      return isCollection(this.contents) ? this.contents.get(key, keepScalar) : void 0;
    }
    /**
     * Returns item at `path`, or `undefined` if not found. By default unwraps
     * scalar values from their surrounding node; to disable set `keepScalar` to
     * `true` (collections are always returned intact).
     */
    getIn(path, keepScalar) {
      if (isEmptyPath(path))
        return !keepScalar && isScalar(this.contents) ? this.contents.value : this.contents;
      return isCollection(this.contents) ? this.contents.getIn(path, keepScalar) : void 0;
    }
    /**
     * Checks if the document includes a value with the key `key`.
     */
    has(key) {
      return isCollection(this.contents) ? this.contents.has(key) : false;
    }
    /**
     * Checks if the document includes a value at `path`.
     */
    hasIn(path) {
      if (isEmptyPath(path))
        return this.contents !== void 0;
      return isCollection(this.contents) ? this.contents.hasIn(path) : false;
    }
    /**
     * Sets a value in this document. For `!!set`, `value` needs to be a
     * boolean to add/remove the item from the set.
     */
    set(key, value) {
      if (this.contents == null) {
        this.contents = collectionFromPath(this.schema, [key], value);
      } else if (assertCollection(this.contents)) {
        this.contents.set(key, value);
      }
    }
    /**
     * Sets a value in this document. For `!!set`, `value` needs to be a
     * boolean to add/remove the item from the set.
     */
    setIn(path, value) {
      if (isEmptyPath(path)) {
        this.contents = value;
      } else if (this.contents == null) {
        this.contents = collectionFromPath(this.schema, Array.from(path), value);
      } else if (assertCollection(this.contents)) {
        this.contents.setIn(path, value);
      }
    }
    /**
     * Change the YAML version and schema used by the document.
     * A `null` version disables support for directives, explicit tags, anchors, and aliases.
     * It also requires the `schema` option to be given as a `Schema` instance value.
     *
     * Overrides all previously set schema options.
     */
    setSchema(version, options = {}) {
      if (typeof version === "number")
        version = String(version);
      let opt;
      switch (version) {
        case "1.1":
          if (this.directives)
            this.directives.yaml.version = "1.1";
          else
            this.directives = new Directives({ version: "1.1" });
          opt = { resolveKnownTags: false, schema: "yaml-1.1" };
          break;
        case "1.2":
        case "next":
          if (this.directives)
            this.directives.yaml.version = version;
          else
            this.directives = new Directives({ version });
          opt = { resolveKnownTags: true, schema: "core" };
          break;
        case null:
          if (this.directives)
            delete this.directives;
          opt = null;
          break;
        default: {
          const sv = JSON.stringify(version);
          throw new Error(`Expected '1.1', '1.2' or null as first argument, but found: ${sv}`);
        }
      }
      if (options.schema instanceof Object)
        this.schema = options.schema;
      else if (opt)
        this.schema = new Schema(Object.assign(opt, options));
      else
        throw new Error(`With a null YAML version, the { schema: Schema } option is required`);
    }
    // json & jsonArg are only used from toJSON()
    toJS({ json, jsonArg, mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
      const ctx = {
        anchors: /* @__PURE__ */ new Map(),
        doc: this,
        keep: !json,
        mapAsMap: mapAsMap === true,
        mapKeyWarned: false,
        maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
      };
      const res = toJS(this.contents, jsonArg ?? "", ctx);
      if (typeof onAnchor === "function")
        for (const { count, res: res2 } of ctx.anchors.values())
          onAnchor(res2, count);
      return typeof reviver === "function" ? applyReviver(reviver, { "": res }, "", res) : res;
    }
    /**
     * A JSON representation of the document `contents`.
     *
     * @param jsonArg Used by `JSON.stringify` to indicate the array index or
     *   property name.
     */
    toJSON(jsonArg, onAnchor) {
      return this.toJS({ json: true, jsonArg, mapAsMap: false, onAnchor });
    }
    /** A YAML representation of the document. */
    toString(options = {}) {
      if (this.errors.length > 0)
        throw new Error("Document with errors cannot be stringified");
      if ("indent" in options && (!Number.isInteger(options.indent) || Number(options.indent) <= 0)) {
        const s = JSON.stringify(options.indent);
        throw new Error(`"indent" option must be a positive integer, not ${s}`);
      }
      return stringifyDocument(this, options);
    }
  };
  function assertCollection(contents) {
    if (isCollection(contents))
      return true;
    throw new Error("Expected a YAML collection as document contents");
  }

  // node_modules/yaml/browser/dist/errors.js
  var YAMLError = class extends Error {
    constructor(name, pos, code, message) {
      super();
      this.name = name;
      this.code = code;
      this.message = message;
      this.pos = pos;
    }
  };
  var YAMLParseError = class extends YAMLError {
    constructor(pos, code, message) {
      super("YAMLParseError", pos, code, message);
    }
  };
  var YAMLWarning = class extends YAMLError {
    constructor(pos, code, message) {
      super("YAMLWarning", pos, code, message);
    }
  };
  var prettifyError = (src, lc) => (error) => {
    if (error.pos[0] === -1)
      return;
    error.linePos = error.pos.map((pos) => lc.linePos(pos));
    const { line, col } = error.linePos[0];
    error.message += ` at line ${line}, column ${col}`;
    let ci = col - 1;
    let lineStr = src.substring(lc.lineStarts[line - 1], lc.lineStarts[line]).replace(/[\n\r]+$/, "");
    if (ci >= 60 && lineStr.length > 80) {
      const trimStart = Math.min(ci - 39, lineStr.length - 79);
      lineStr = "\u2026" + lineStr.substring(trimStart);
      ci -= trimStart - 1;
    }
    if (lineStr.length > 80)
      lineStr = lineStr.substring(0, 79) + "\u2026";
    if (line > 1 && /^ *$/.test(lineStr.substring(0, ci))) {
      let prev = src.substring(lc.lineStarts[line - 2], lc.lineStarts[line - 1]);
      if (prev.length > 80)
        prev = prev.substring(0, 79) + "\u2026\n";
      lineStr = prev + lineStr;
    }
    if (/[^ ]/.test(lineStr)) {
      let count = 1;
      const end = error.linePos[1];
      if (end?.line === line && end.col > col) {
        count = Math.max(1, Math.min(end.col - col, 80 - ci));
      }
      const pointer = " ".repeat(ci) + "^".repeat(count);
      error.message += `:

${lineStr}
${pointer}
`;
    }
  };

  // node_modules/yaml/browser/dist/compose/resolve-props.js
  function resolveProps(tokens2, { flow, indicator, next, offset, onError, parentIndent, startOnNewline }) {
    let spaceBefore = false;
    let atNewline = startOnNewline;
    let hasSpace = startOnNewline;
    let comment = "";
    let commentSep = "";
    let hasNewline = false;
    let reqSpace = false;
    let tab = null;
    let anchor = null;
    let tag = null;
    let newlineAfterProp = null;
    let comma = null;
    let found = null;
    let start = null;
    for (const token of tokens2) {
      if (reqSpace) {
        if (token.type !== "space" && token.type !== "newline" && token.type !== "comma")
          onError(token.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
        reqSpace = false;
      }
      if (tab) {
        if (atNewline && token.type !== "comment" && token.type !== "newline") {
          onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
        }
        tab = null;
      }
      switch (token.type) {
        case "space":
          if (!flow && (indicator !== "doc-start" || next?.type !== "flow-collection") && token.source.includes("	")) {
            tab = token;
          }
          hasSpace = true;
          break;
        case "comment": {
          if (!hasSpace)
            onError(token, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
          const cb = token.source.substring(1) || " ";
          if (!comment)
            comment = cb;
          else
            comment += commentSep + cb;
          commentSep = "";
          atNewline = false;
          break;
        }
        case "newline":
          if (atNewline) {
            if (comment)
              comment += token.source;
            else if (!found || indicator !== "seq-item-ind")
              spaceBefore = true;
          } else
            commentSep += token.source;
          atNewline = true;
          hasNewline = true;
          if (anchor || tag)
            newlineAfterProp = token;
          hasSpace = true;
          break;
        case "anchor":
          if (anchor)
            onError(token, "MULTIPLE_ANCHORS", "A node can have at most one anchor");
          if (token.source.endsWith(":"))
            onError(token.offset + token.source.length - 1, "BAD_ALIAS", "Anchor ending in : is ambiguous", true);
          anchor = token;
          start ?? (start = token.offset);
          atNewline = false;
          hasSpace = false;
          reqSpace = true;
          break;
        case "tag": {
          if (tag)
            onError(token, "MULTIPLE_TAGS", "A node can have at most one tag");
          tag = token;
          start ?? (start = token.offset);
          atNewline = false;
          hasSpace = false;
          reqSpace = true;
          break;
        }
        case indicator:
          if (anchor || tag)
            onError(token, "BAD_PROP_ORDER", `Anchors and tags must be after the ${token.source} indicator`);
          if (found)
            onError(token, "UNEXPECTED_TOKEN", `Unexpected ${token.source} in ${flow ?? "collection"}`);
          found = token;
          atNewline = indicator === "seq-item-ind" || indicator === "explicit-key-ind";
          hasSpace = false;
          break;
        case "comma":
          if (flow) {
            if (comma)
              onError(token, "UNEXPECTED_TOKEN", `Unexpected , in ${flow}`);
            comma = token;
            atNewline = false;
            hasSpace = false;
            break;
          }
        // else fallthrough
        default:
          onError(token, "UNEXPECTED_TOKEN", `Unexpected ${token.type} token`);
          atNewline = false;
          hasSpace = false;
      }
    }
    const last = tokens2[tokens2.length - 1];
    const end = last ? last.offset + last.source.length : offset;
    if (reqSpace && next && next.type !== "space" && next.type !== "newline" && next.type !== "comma" && (next.type !== "scalar" || next.source !== "")) {
      onError(next.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
    }
    if (tab && (atNewline && tab.indent <= parentIndent || next?.type === "block-map" || next?.type === "block-seq"))
      onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
    return {
      comma,
      found,
      spaceBefore,
      comment,
      hasNewline,
      anchor,
      tag,
      newlineAfterProp,
      end,
      start: start ?? end
    };
  }

  // node_modules/yaml/browser/dist/compose/util-contains-newline.js
  function containsNewline(key) {
    if (!key)
      return null;
    switch (key.type) {
      case "alias":
      case "scalar":
      case "double-quoted-scalar":
      case "single-quoted-scalar":
        if (key.source.includes("\n"))
          return true;
        if (key.end) {
          for (const st of key.end)
            if (st.type === "newline")
              return true;
        }
        return false;
      case "flow-collection":
        for (const it of key.items) {
          for (const st of it.start)
            if (st.type === "newline")
              return true;
          if (it.sep) {
            for (const st of it.sep)
              if (st.type === "newline")
                return true;
          }
          if (containsNewline(it.key) || containsNewline(it.value))
            return true;
        }
        return false;
      default:
        return true;
    }
  }

  // node_modules/yaml/browser/dist/compose/util-flow-indent-check.js
  function flowIndentCheck(indent, fc, onError) {
    if (fc?.type === "flow-collection") {
      const end = fc.end[0];
      if (end.indent === indent && (end.source === "]" || end.source === "}") && containsNewline(fc)) {
        const msg = "Flow end indicator should be more indented than parent";
        onError(end, "BAD_INDENT", msg, true);
      }
    }
  }

  // node_modules/yaml/browser/dist/compose/util-map-includes.js
  function mapIncludes(ctx, items, search) {
    const { uniqueKeys } = ctx.options;
    if (uniqueKeys === false)
      return false;
    const isEqual = typeof uniqueKeys === "function" ? uniqueKeys : (a, b) => a === b || isScalar(a) && isScalar(b) && a.value === b.value;
    return items.some((pair) => isEqual(pair.key, search));
  }

  // node_modules/yaml/browser/dist/compose/resolve-block-map.js
  var startColMsg = "All mapping items must start at the same column";
  function resolveBlockMap({ composeNode: composeNode2, composeEmptyNode: composeEmptyNode2 }, ctx, bm, onError, tag) {
    const NodeClass = tag?.nodeClass ?? YAMLMap;
    const map2 = new NodeClass(ctx.schema);
    if (ctx.atRoot)
      ctx.atRoot = false;
    let offset = bm.offset;
    let commentEnd = null;
    for (const collItem of bm.items) {
      const { start, key, sep, value } = collItem;
      const keyProps = resolveProps(start, {
        indicator: "explicit-key-ind",
        next: key ?? sep?.[0],
        offset,
        onError,
        parentIndent: bm.indent,
        startOnNewline: true
      });
      const implicitKey = !keyProps.found;
      if (implicitKey) {
        if (key) {
          if (key.type === "block-seq")
            onError(offset, "BLOCK_AS_IMPLICIT_KEY", "A block sequence may not be used as an implicit map key");
          else if ("indent" in key && key.indent !== bm.indent)
            onError(offset, "BAD_INDENT", startColMsg);
        }
        if (!keyProps.anchor && !keyProps.tag && !sep) {
          commentEnd = keyProps.end;
          if (keyProps.comment) {
            if (map2.comment)
              map2.comment += "\n" + keyProps.comment;
            else
              map2.comment = keyProps.comment;
          }
          continue;
        }
        if (keyProps.newlineAfterProp || containsNewline(key)) {
          onError(key ?? start[start.length - 1], "MULTILINE_IMPLICIT_KEY", "Implicit keys need to be on a single line");
        }
      } else if (keyProps.found?.indent !== bm.indent) {
        onError(offset, "BAD_INDENT", startColMsg);
      }
      ctx.atKey = true;
      const keyStart = keyProps.end;
      const keyNode = key ? composeNode2(ctx, key, keyProps, onError) : composeEmptyNode2(ctx, keyStart, start, null, keyProps, onError);
      if (ctx.schema.compat)
        flowIndentCheck(bm.indent, key, onError);
      ctx.atKey = false;
      if (mapIncludes(ctx, map2.items, keyNode))
        onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
      const valueProps = resolveProps(sep ?? [], {
        indicator: "map-value-ind",
        next: value,
        offset: keyNode.range[2],
        onError,
        parentIndent: bm.indent,
        startOnNewline: !key || key.type === "block-scalar"
      });
      offset = valueProps.end;
      if (valueProps.found) {
        if (implicitKey) {
          if (value?.type === "block-map" && !valueProps.hasNewline)
            onError(offset, "BLOCK_AS_IMPLICIT_KEY", "Nested mappings are not allowed in compact mappings");
          if (ctx.options.strict && keyProps.start < valueProps.found.offset - 1024)
            onError(keyNode.range, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit block mapping key");
        }
        const valueNode = value ? composeNode2(ctx, value, valueProps, onError) : composeEmptyNode2(ctx, offset, sep, null, valueProps, onError);
        if (ctx.schema.compat)
          flowIndentCheck(bm.indent, value, onError);
        offset = valueNode.range[2];
        const pair = new Pair(keyNode, valueNode);
        if (ctx.options.keepSourceTokens)
          pair.srcToken = collItem;
        map2.items.push(pair);
      } else {
        if (implicitKey)
          onError(keyNode.range, "MISSING_CHAR", "Implicit map keys need to be followed by map values");
        if (valueProps.comment) {
          if (keyNode.comment)
            keyNode.comment += "\n" + valueProps.comment;
          else
            keyNode.comment = valueProps.comment;
        }
        const pair = new Pair(keyNode);
        if (ctx.options.keepSourceTokens)
          pair.srcToken = collItem;
        map2.items.push(pair);
      }
    }
    if (commentEnd && commentEnd < offset)
      onError(commentEnd, "IMPOSSIBLE", "Map comment with trailing content");
    map2.range = [bm.offset, offset, commentEnd ?? offset];
    return map2;
  }

  // node_modules/yaml/browser/dist/compose/resolve-block-seq.js
  function resolveBlockSeq({ composeNode: composeNode2, composeEmptyNode: composeEmptyNode2 }, ctx, bs, onError, tag) {
    const NodeClass = tag?.nodeClass ?? YAMLSeq;
    const seq2 = new NodeClass(ctx.schema);
    if (ctx.atRoot)
      ctx.atRoot = false;
    if (ctx.atKey)
      ctx.atKey = false;
    let offset = bs.offset;
    let commentEnd = null;
    for (const { start, value } of bs.items) {
      const props = resolveProps(start, {
        indicator: "seq-item-ind",
        next: value,
        offset,
        onError,
        parentIndent: bs.indent,
        startOnNewline: true
      });
      if (!props.found) {
        if (props.anchor || props.tag || value) {
          if (value?.type === "block-seq")
            onError(props.end, "BAD_INDENT", "All sequence items must start at the same column");
          else
            onError(offset, "MISSING_CHAR", "Sequence item without - indicator");
        } else {
          commentEnd = props.end;
          if (props.comment)
            seq2.comment = props.comment;
          continue;
        }
      }
      const node = value ? composeNode2(ctx, value, props, onError) : composeEmptyNode2(ctx, props.end, start, null, props, onError);
      if (ctx.schema.compat)
        flowIndentCheck(bs.indent, value, onError);
      offset = node.range[2];
      seq2.items.push(node);
    }
    seq2.range = [bs.offset, offset, commentEnd ?? offset];
    return seq2;
  }

  // node_modules/yaml/browser/dist/compose/resolve-end.js
  function resolveEnd(end, offset, reqSpace, onError) {
    let comment = "";
    if (end) {
      let hasSpace = false;
      let sep = "";
      for (const token of end) {
        const { source, type } = token;
        switch (type) {
          case "space":
            hasSpace = true;
            break;
          case "comment": {
            if (reqSpace && !hasSpace)
              onError(token, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
            const cb = source.substring(1) || " ";
            if (!comment)
              comment = cb;
            else
              comment += sep + cb;
            sep = "";
            break;
          }
          case "newline":
            if (comment)
              sep += source;
            hasSpace = true;
            break;
          default:
            onError(token, "UNEXPECTED_TOKEN", `Unexpected ${type} at node end`);
        }
        offset += source.length;
      }
    }
    return { comment, offset };
  }

  // node_modules/yaml/browser/dist/compose/resolve-flow-collection.js
  var blockMsg = "Block collections are not allowed within flow collections";
  var isBlock = (token) => token && (token.type === "block-map" || token.type === "block-seq");
  function resolveFlowCollection({ composeNode: composeNode2, composeEmptyNode: composeEmptyNode2 }, ctx, fc, onError, tag) {
    const isMap2 = fc.start.source === "{";
    const fcName = isMap2 ? "flow map" : "flow sequence";
    const NodeClass = tag?.nodeClass ?? (isMap2 ? YAMLMap : YAMLSeq);
    const coll = new NodeClass(ctx.schema);
    coll.flow = true;
    const atRoot = ctx.atRoot;
    if (atRoot)
      ctx.atRoot = false;
    if (ctx.atKey)
      ctx.atKey = false;
    let offset = fc.offset + fc.start.source.length;
    for (let i = 0; i < fc.items.length; ++i) {
      const collItem = fc.items[i];
      const { start, key, sep, value } = collItem;
      const props = resolveProps(start, {
        flow: fcName,
        indicator: "explicit-key-ind",
        next: key ?? sep?.[0],
        offset,
        onError,
        parentIndent: fc.indent,
        startOnNewline: false
      });
      if (!props.found) {
        if (!props.anchor && !props.tag && !sep && !value) {
          if (i === 0 && props.comma)
            onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
          else if (i < fc.items.length - 1)
            onError(props.start, "UNEXPECTED_TOKEN", `Unexpected empty item in ${fcName}`);
          if (props.comment) {
            if (coll.comment)
              coll.comment += "\n" + props.comment;
            else
              coll.comment = props.comment;
          }
          offset = props.end;
          continue;
        }
        if (!isMap2 && ctx.options.strict && containsNewline(key))
          onError(
            key,
            // checked by containsNewline()
            "MULTILINE_IMPLICIT_KEY",
            "Implicit keys of flow sequence pairs need to be on a single line"
          );
      }
      if (i === 0) {
        if (props.comma)
          onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
      } else {
        if (!props.comma)
          onError(props.start, "MISSING_CHAR", `Missing , between ${fcName} items`);
        if (props.comment) {
          let prevItemComment = "";
          loop: for (const st of start) {
            switch (st.type) {
              case "comma":
              case "space":
                break;
              case "comment":
                prevItemComment = st.source.substring(1);
                break loop;
              default:
                break loop;
            }
          }
          if (prevItemComment) {
            let prev = coll.items[coll.items.length - 1];
            if (isPair(prev))
              prev = prev.value ?? prev.key;
            if (prev.comment)
              prev.comment += "\n" + prevItemComment;
            else
              prev.comment = prevItemComment;
            props.comment = props.comment.substring(prevItemComment.length + 1);
          }
        }
      }
      if (!isMap2 && !sep && !props.found) {
        const valueNode = value ? composeNode2(ctx, value, props, onError) : composeEmptyNode2(ctx, props.end, sep, null, props, onError);
        coll.items.push(valueNode);
        offset = valueNode.range[2];
        if (isBlock(value))
          onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
      } else {
        ctx.atKey = true;
        const keyStart = props.end;
        const keyNode = key ? composeNode2(ctx, key, props, onError) : composeEmptyNode2(ctx, keyStart, start, null, props, onError);
        if (isBlock(key))
          onError(keyNode.range, "BLOCK_IN_FLOW", blockMsg);
        ctx.atKey = false;
        const valueProps = resolveProps(sep ?? [], {
          flow: fcName,
          indicator: "map-value-ind",
          next: value,
          offset: keyNode.range[2],
          onError,
          parentIndent: fc.indent,
          startOnNewline: false
        });
        if (valueProps.found) {
          if (!isMap2 && !props.found && ctx.options.strict) {
            if (sep)
              for (const st of sep) {
                if (st === valueProps.found)
                  break;
                if (st.type === "newline") {
                  onError(st, "MULTILINE_IMPLICIT_KEY", "Implicit keys of flow sequence pairs need to be on a single line");
                  break;
                }
              }
            if (props.start < valueProps.found.offset - 1024)
              onError(valueProps.found, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit flow sequence key");
          }
        } else if (value) {
          if ("source" in value && value.source?.[0] === ":")
            onError(value, "MISSING_CHAR", `Missing space after : in ${fcName}`);
          else
            onError(valueProps.start, "MISSING_CHAR", `Missing , or : between ${fcName} items`);
        }
        const valueNode = value ? composeNode2(ctx, value, valueProps, onError) : valueProps.found ? composeEmptyNode2(ctx, valueProps.end, sep, null, valueProps, onError) : null;
        if (valueNode) {
          if (isBlock(value))
            onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
        } else if (valueProps.comment) {
          if (keyNode.comment)
            keyNode.comment += "\n" + valueProps.comment;
          else
            keyNode.comment = valueProps.comment;
        }
        const pair = new Pair(keyNode, valueNode);
        if (ctx.options.keepSourceTokens)
          pair.srcToken = collItem;
        if (isMap2) {
          const map2 = coll;
          if (mapIncludes(ctx, map2.items, keyNode))
            onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
          map2.items.push(pair);
        } else {
          const map2 = new YAMLMap(ctx.schema);
          map2.flow = true;
          map2.items.push(pair);
          const endRange = (valueNode ?? keyNode).range;
          map2.range = [keyNode.range[0], endRange[1], endRange[2]];
          coll.items.push(map2);
        }
        offset = valueNode ? valueNode.range[2] : valueProps.end;
      }
    }
    const expectedEnd = isMap2 ? "}" : "]";
    const [ce, ...ee] = fc.end;
    let cePos = offset;
    if (ce?.source === expectedEnd)
      cePos = ce.offset + ce.source.length;
    else {
      const name = fcName[0].toUpperCase() + fcName.substring(1);
      const msg = atRoot ? `${name} must end with a ${expectedEnd}` : `${name} in block collection must be sufficiently indented and end with a ${expectedEnd}`;
      onError(offset, atRoot ? "MISSING_CHAR" : "BAD_INDENT", msg);
      if (ce && ce.source.length !== 1)
        ee.unshift(ce);
    }
    if (ee.length > 0) {
      const end = resolveEnd(ee, cePos, ctx.options.strict, onError);
      if (end.comment) {
        if (coll.comment)
          coll.comment += "\n" + end.comment;
        else
          coll.comment = end.comment;
      }
      coll.range = [fc.offset, cePos, end.offset];
    } else {
      coll.range = [fc.offset, cePos, cePos];
    }
    return coll;
  }

  // node_modules/yaml/browser/dist/compose/compose-collection.js
  function resolveCollection(CN2, ctx, token, onError, tagName, tag) {
    const coll = token.type === "block-map" ? resolveBlockMap(CN2, ctx, token, onError, tag) : token.type === "block-seq" ? resolveBlockSeq(CN2, ctx, token, onError, tag) : resolveFlowCollection(CN2, ctx, token, onError, tag);
    const Coll = coll.constructor;
    if (tagName === "!" || tagName === Coll.tagName) {
      coll.tag = Coll.tagName;
      return coll;
    }
    if (tagName)
      coll.tag = tagName;
    return coll;
  }
  function composeCollection(CN2, ctx, token, props, onError) {
    const tagToken = props.tag;
    const tagName = !tagToken ? null : ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg));
    if (token.type === "block-seq") {
      const { anchor, newlineAfterProp: nl } = props;
      const lastProp = anchor && tagToken ? anchor.offset > tagToken.offset ? anchor : tagToken : anchor ?? tagToken;
      if (lastProp && (!nl || nl.offset < lastProp.offset)) {
        const message = "Missing newline after block sequence props";
        onError(lastProp, "MISSING_CHAR", message);
      }
    }
    const expType = token.type === "block-map" ? "map" : token.type === "block-seq" ? "seq" : token.start.source === "{" ? "map" : "seq";
    if (!tagToken || !tagName || tagName === "!" || tagName === YAMLMap.tagName && expType === "map" || tagName === YAMLSeq.tagName && expType === "seq") {
      return resolveCollection(CN2, ctx, token, onError, tagName);
    }
    let tag = ctx.schema.tags.find((t2) => t2.tag === tagName && t2.collection === expType);
    if (!tag) {
      const kt = ctx.schema.knownTags[tagName];
      if (kt?.collection === expType) {
        ctx.schema.tags.push(Object.assign({}, kt, { default: false }));
        tag = kt;
      } else {
        if (kt) {
          onError(tagToken, "BAD_COLLECTION_TYPE", `${kt.tag} used for ${expType} collection, but expects ${kt.collection ?? "scalar"}`, true);
        } else {
          onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, true);
        }
        return resolveCollection(CN2, ctx, token, onError, tagName);
      }
    }
    const coll = resolveCollection(CN2, ctx, token, onError, tagName, tag);
    const res = tag.resolve?.(coll, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg), ctx.options) ?? coll;
    const node = isNode(res) ? res : new Scalar(res);
    node.range = coll.range;
    node.tag = tagName;
    if (tag?.format)
      node.format = tag.format;
    return node;
  }

  // node_modules/yaml/browser/dist/compose/resolve-block-scalar.js
  function resolveBlockScalar(ctx, scalar, onError) {
    const start = scalar.offset;
    const header = parseBlockScalarHeader(scalar, ctx.options.strict, onError);
    if (!header)
      return { value: "", type: null, comment: "", range: [start, start, start] };
    const type = header.mode === ">" ? Scalar.BLOCK_FOLDED : Scalar.BLOCK_LITERAL;
    const lines = scalar.source ? splitLines(scalar.source) : [];
    let chompStart = lines.length;
    for (let i = lines.length - 1; i >= 0; --i) {
      const content = lines[i][1];
      if (content === "" || content === "\r")
        chompStart = i;
      else
        break;
    }
    if (chompStart === 0) {
      const value2 = header.chomp === "+" && lines.length > 0 ? "\n".repeat(Math.max(1, lines.length - 1)) : "";
      let end2 = start + header.length;
      if (scalar.source)
        end2 += scalar.source.length;
      return { value: value2, type, comment: header.comment, range: [start, end2, end2] };
    }
    let trimIndent = scalar.indent + header.indent;
    let offset = scalar.offset + header.length;
    let contentStart = 0;
    for (let i = 0; i < chompStart; ++i) {
      const [indent, content] = lines[i];
      if (content === "" || content === "\r") {
        if (header.indent === 0 && indent.length > trimIndent)
          trimIndent = indent.length;
      } else {
        if (indent.length < trimIndent) {
          const message = "Block scalars with more-indented leading empty lines must use an explicit indentation indicator";
          onError(offset + indent.length, "MISSING_CHAR", message);
        }
        if (header.indent === 0)
          trimIndent = indent.length;
        contentStart = i;
        if (trimIndent === 0 && !ctx.atRoot) {
          const message = "Block scalar values in collections must be indented";
          onError(offset, "BAD_INDENT", message);
        }
        break;
      }
      offset += indent.length + content.length + 1;
    }
    for (let i = lines.length - 1; i >= chompStart; --i) {
      if (lines[i][0].length > trimIndent)
        chompStart = i + 1;
    }
    let value = "";
    let sep = "";
    let prevMoreIndented = false;
    for (let i = 0; i < contentStart; ++i)
      value += lines[i][0].slice(trimIndent) + "\n";
    for (let i = contentStart; i < chompStart; ++i) {
      let [indent, content] = lines[i];
      offset += indent.length + content.length + 1;
      const crlf = content[content.length - 1] === "\r";
      if (crlf)
        content = content.slice(0, -1);
      if (content && indent.length < trimIndent) {
        const src = header.indent ? "explicit indentation indicator" : "first line";
        const message = `Block scalar lines must not be less indented than their ${src}`;
        onError(offset - content.length - (crlf ? 2 : 1), "BAD_INDENT", message);
        indent = "";
      }
      if (type === Scalar.BLOCK_LITERAL) {
        value += sep + indent.slice(trimIndent) + content;
        sep = "\n";
      } else if (indent.length > trimIndent || content[0] === "	") {
        if (sep === " ")
          sep = "\n";
        else if (!prevMoreIndented && sep === "\n")
          sep = "\n\n";
        value += sep + indent.slice(trimIndent) + content;
        sep = "\n";
        prevMoreIndented = true;
      } else if (content === "") {
        if (sep === "\n")
          value += "\n";
        else
          sep = "\n";
      } else {
        value += sep + content;
        sep = " ";
        prevMoreIndented = false;
      }
    }
    switch (header.chomp) {
      case "-":
        break;
      case "+":
        for (let i = chompStart; i < lines.length; ++i)
          value += "\n" + lines[i][0].slice(trimIndent);
        if (value[value.length - 1] !== "\n")
          value += "\n";
        break;
      default:
        value += "\n";
    }
    const end = start + header.length + scalar.source.length;
    return { value, type, comment: header.comment, range: [start, end, end] };
  }
  function parseBlockScalarHeader({ offset, props }, strict, onError) {
    if (props[0].type !== "block-scalar-header") {
      onError(props[0], "IMPOSSIBLE", "Block scalar header not found");
      return null;
    }
    const { source } = props[0];
    const mode = source[0];
    let indent = 0;
    let chomp = "";
    let error = -1;
    for (let i = 1; i < source.length; ++i) {
      const ch = source[i];
      if (!chomp && (ch === "-" || ch === "+"))
        chomp = ch;
      else {
        const n = Number(ch);
        if (!indent && n)
          indent = n;
        else if (error === -1)
          error = offset + i;
      }
    }
    if (error !== -1)
      onError(error, "UNEXPECTED_TOKEN", `Block scalar header includes extra characters: ${source}`);
    let hasSpace = false;
    let comment = "";
    let length = source.length;
    for (let i = 1; i < props.length; ++i) {
      const token = props[i];
      switch (token.type) {
        case "space":
          hasSpace = true;
        // fallthrough
        case "newline":
          length += token.source.length;
          break;
        case "comment":
          if (strict && !hasSpace) {
            const message = "Comments must be separated from other tokens by white space characters";
            onError(token, "MISSING_CHAR", message);
          }
          length += token.source.length;
          comment = token.source.substring(1);
          break;
        case "error":
          onError(token, "UNEXPECTED_TOKEN", token.message);
          length += token.source.length;
          break;
        /* istanbul ignore next should not happen */
        default: {
          const message = `Unexpected token in block scalar header: ${token.type}`;
          onError(token, "UNEXPECTED_TOKEN", message);
          const ts = token.source;
          if (ts && typeof ts === "string")
            length += ts.length;
        }
      }
    }
    return { mode, indent, chomp, comment, length };
  }
  function splitLines(source) {
    const split = source.split(/\n( *)/);
    const first = split[0];
    const m = first.match(/^( *)/);
    const line0 = m?.[1] ? [m[1], first.slice(m[1].length)] : ["", first];
    const lines = [line0];
    for (let i = 1; i < split.length; i += 2)
      lines.push([split[i], split[i + 1]]);
    return lines;
  }

  // node_modules/yaml/browser/dist/compose/resolve-flow-scalar.js
  function resolveFlowScalar(scalar, strict, onError) {
    const { offset, type, source, end } = scalar;
    let _type;
    let value;
    const _onError = (rel, code, msg) => onError(offset + rel, code, msg);
    switch (type) {
      case "scalar":
        _type = Scalar.PLAIN;
        value = plainValue(source, _onError);
        break;
      case "single-quoted-scalar":
        _type = Scalar.QUOTE_SINGLE;
        value = singleQuotedValue(source, _onError);
        break;
      case "double-quoted-scalar":
        _type = Scalar.QUOTE_DOUBLE;
        value = doubleQuotedValue(source, _onError);
        break;
      /* istanbul ignore next should not happen */
      default:
        onError(scalar, "UNEXPECTED_TOKEN", `Expected a flow scalar value, but found: ${type}`);
        return {
          value: "",
          type: null,
          comment: "",
          range: [offset, offset + source.length, offset + source.length]
        };
    }
    const valueEnd = offset + source.length;
    const re = resolveEnd(end, valueEnd, strict, onError);
    return {
      value,
      type: _type,
      comment: re.comment,
      range: [offset, valueEnd, re.offset]
    };
  }
  function plainValue(source, onError) {
    let badChar = "";
    switch (source[0]) {
      /* istanbul ignore next should not happen */
      case "	":
        badChar = "a tab character";
        break;
      case ",":
        badChar = "flow indicator character ,";
        break;
      case "%":
        badChar = "directive indicator character %";
        break;
      case "|":
      case ">": {
        badChar = `block scalar indicator ${source[0]}`;
        break;
      }
      case "@":
      case "`": {
        badChar = `reserved character ${source[0]}`;
        break;
      }
    }
    if (badChar)
      onError(0, "BAD_SCALAR_START", `Plain value cannot start with ${badChar}`);
    return unfoldLines(source);
  }
  function singleQuotedValue(source, onError) {
    if (source[source.length - 1] !== "'" || source.length === 1)
      onError(source.length, "MISSING_CHAR", "Missing closing 'quote");
    return unfoldLines(source.slice(1, -1)).replace(/''/g, "'");
  }
  function unfoldLines(source) {
    const line = /(.*?)\r?\n/sy;
    let match = line.exec(source);
    if (!match)
      return source;
    let trimEnd, trimBoth;
    try {
      trimEnd = new RegExp("(?<![ 	])[ 	]+$");
      trimBoth = new RegExp("^[ 	]+|(?<![ 	])[ 	]+$", "g");
    } catch {
      trimEnd = /[ \t]+$/;
      trimBoth = /^[ \t]+|[ \t]+$/g;
    }
    let res = match[1].replace(trimEnd, "");
    let sep = " ";
    let pos = line.lastIndex;
    while (match = line.exec(source)) {
      const lm = match[1].replace(trimBoth, "");
      if (lm === "") {
        if (sep === "\n")
          res += sep;
        else
          sep = "\n";
      } else {
        res += sep + lm;
        sep = " ";
      }
      pos = line.lastIndex;
    }
    const last = /[ \t]*(.*)/sy;
    last.lastIndex = pos;
    match = last.exec(source);
    return res + sep + (match?.[1] ?? "");
  }
  function doubleQuotedValue(source, onError) {
    let res = "";
    for (let i = 1; i < source.length - 1; ++i) {
      const ch = source[i];
      if (ch === "\r" && source[i + 1] === "\n")
        continue;
      if (ch === "\n") {
        const { fold, offset } = foldNewline(source, i);
        res += fold;
        i = offset;
      } else if (ch === "\\") {
        let next = source[++i];
        const cc = escapeCodes[next];
        if (cc)
          res += cc;
        else if (next === "\n") {
          next = source[i + 1];
          while (next === " " || next === "	")
            next = source[++i + 1];
        } else if (next === "\r" && source[i + 1] === "\n") {
          next = source[++i + 1];
          while (next === " " || next === "	")
            next = source[++i + 1];
        } else if (next === "x" || next === "u" || next === "U") {
          const length = next === "x" ? 2 : next === "u" ? 4 : 8;
          res += parseCharCode(source, i + 1, length, onError);
          i += length;
        } else {
          const raw = source.substr(i - 1, 2);
          onError(i - 1, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
          res += raw;
        }
      } else if (ch === " " || ch === "	") {
        const wsStart = i;
        let next = source[i + 1];
        while (next === " " || next === "	")
          next = source[++i + 1];
        if (next !== "\n" && !(next === "\r" && source[i + 2] === "\n"))
          res += i > wsStart ? source.slice(wsStart, i + 1) : ch;
      } else {
        res += ch;
      }
    }
    if (source[source.length - 1] !== '"' || source.length === 1)
      onError(source.length, "MISSING_CHAR", 'Missing closing "quote');
    return res;
  }
  function foldNewline(source, offset) {
    let fold = "";
    let ch = source[offset + 1];
    while (ch === " " || ch === "	" || ch === "\n" || ch === "\r") {
      if (ch === "\r" && source[offset + 2] !== "\n")
        break;
      if (ch === "\n")
        fold += "\n";
      offset += 1;
      ch = source[offset + 1];
    }
    if (!fold)
      fold = " ";
    return { fold, offset };
  }
  var escapeCodes = {
    "0": "\0",
    // null character
    a: "\x07",
    // bell character
    b: "\b",
    // backspace
    e: "\x1B",
    // escape character
    f: "\f",
    // form feed
    n: "\n",
    // line feed
    r: "\r",
    // carriage return
    t: "	",
    // horizontal tab
    v: "\v",
    // vertical tab
    N: "\x85",
    // Unicode next line
    _: "\xA0",
    // Unicode non-breaking space
    L: "\u2028",
    // Unicode line separator
    P: "\u2029",
    // Unicode paragraph separator
    " ": " ",
    '"': '"',
    "/": "/",
    "\\": "\\",
    "	": "	"
  };
  function parseCharCode(source, offset, length, onError) {
    const cc = source.substr(offset, length);
    const ok = cc.length === length && /^[0-9a-fA-F]+$/.test(cc);
    const code = ok ? parseInt(cc, 16) : NaN;
    try {
      return String.fromCodePoint(code);
    } catch {
      const raw = source.substr(offset - 2, length + 2);
      onError(offset - 2, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
      return raw;
    }
  }

  // node_modules/yaml/browser/dist/compose/compose-scalar.js
  function composeScalar(ctx, token, tagToken, onError) {
    const { value, type, comment, range } = token.type === "block-scalar" ? resolveBlockScalar(ctx, token, onError) : resolveFlowScalar(token, ctx.options.strict, onError);
    const tagName = tagToken ? ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg)) : null;
    let tag;
    if (ctx.options.stringKeys && ctx.atKey) {
      tag = ctx.schema[SCALAR];
    } else if (tagName)
      tag = findScalarTagByName(ctx.schema, value, tagName, tagToken, onError);
    else if (token.type === "scalar")
      tag = findScalarTagByTest(ctx, value, token, onError);
    else
      tag = ctx.schema[SCALAR];
    let scalar;
    try {
      const res = tag.resolve(value, (msg) => onError(tagToken ?? token, "TAG_RESOLVE_FAILED", msg), ctx.options);
      scalar = isScalar(res) ? res : new Scalar(res);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      onError(tagToken ?? token, "TAG_RESOLVE_FAILED", msg);
      scalar = new Scalar(value);
    }
    scalar.range = range;
    scalar.source = value;
    if (type)
      scalar.type = type;
    if (tagName)
      scalar.tag = tagName;
    if (tag.format)
      scalar.format = tag.format;
    if (comment)
      scalar.comment = comment;
    return scalar;
  }
  function findScalarTagByName(schema4, value, tagName, tagToken, onError) {
    if (tagName === "!")
      return schema4[SCALAR];
    const matchWithTest = [];
    for (const tag of schema4.tags) {
      if (!tag.collection && tag.tag === tagName) {
        if (tag.default && tag.test)
          matchWithTest.push(tag);
        else
          return tag;
      }
    }
    for (const tag of matchWithTest)
      if (tag.test?.test(value))
        return tag;
    const kt = schema4.knownTags[tagName];
    if (kt && !kt.collection) {
      schema4.tags.push(Object.assign({}, kt, { default: false, test: void 0 }));
      return kt;
    }
    onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, tagName !== "tag:yaml.org,2002:str");
    return schema4[SCALAR];
  }
  function findScalarTagByTest({ atKey, directives, schema: schema4 }, value, token, onError) {
    const tag = schema4.tags.find((tag2) => (tag2.default === true || atKey && tag2.default === "key") && tag2.test?.test(value)) || schema4[SCALAR];
    if (schema4.compat) {
      const compat = schema4.compat.find((tag2) => tag2.default && tag2.test?.test(value)) ?? schema4[SCALAR];
      if (tag.tag !== compat.tag) {
        const ts = directives.tagString(tag.tag);
        const cs = directives.tagString(compat.tag);
        const msg = `Value may be parsed as either ${ts} or ${cs}`;
        onError(token, "TAG_RESOLVE_FAILED", msg, true);
      }
    }
    return tag;
  }

  // node_modules/yaml/browser/dist/compose/util-empty-scalar-position.js
  function emptyScalarPosition(offset, before, pos) {
    if (before) {
      pos ?? (pos = before.length);
      for (let i = pos - 1; i >= 0; --i) {
        let st = before[i];
        switch (st.type) {
          case "space":
          case "comment":
          case "newline":
            offset -= st.source.length;
            continue;
        }
        st = before[++i];
        while (st?.type === "space") {
          offset += st.source.length;
          st = before[++i];
        }
        break;
      }
    }
    return offset;
  }

  // node_modules/yaml/browser/dist/compose/compose-node.js
  var CN = { composeNode, composeEmptyNode };
  function composeNode(ctx, token, props, onError) {
    const atKey = ctx.atKey;
    const { spaceBefore, comment, anchor, tag } = props;
    let node;
    let isSrcToken = true;
    switch (token.type) {
      case "alias":
        node = composeAlias(ctx, token, onError);
        if (anchor || tag)
          onError(token, "ALIAS_PROPS", "An alias node must not specify any properties");
        break;
      case "scalar":
      case "single-quoted-scalar":
      case "double-quoted-scalar":
      case "block-scalar":
        node = composeScalar(ctx, token, tag, onError);
        if (anchor)
          node.anchor = anchor.source.substring(1);
        break;
      case "block-map":
      case "block-seq":
      case "flow-collection":
        try {
          node = composeCollection(CN, ctx, token, props, onError);
          if (anchor)
            node.anchor = anchor.source.substring(1);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          onError(token, "RESOURCE_EXHAUSTION", message);
        }
        break;
      default: {
        const message = token.type === "error" ? token.message : `Unsupported token (type: ${token.type})`;
        onError(token, "UNEXPECTED_TOKEN", message);
        isSrcToken = false;
      }
    }
    node ?? (node = composeEmptyNode(ctx, token.offset, void 0, null, props, onError));
    if (anchor && node.anchor === "")
      onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
    if (atKey && ctx.options.stringKeys && (!isScalar(node) || typeof node.value !== "string" || node.tag && node.tag !== "tag:yaml.org,2002:str")) {
      const msg = "With stringKeys, all keys must be strings";
      onError(tag ?? token, "NON_STRING_KEY", msg);
    }
    if (spaceBefore)
      node.spaceBefore = true;
    if (comment) {
      if (token.type === "scalar" && token.source === "")
        node.comment = comment;
      else
        node.commentBefore = comment;
    }
    if (ctx.options.keepSourceTokens && isSrcToken)
      node.srcToken = token;
    return node;
  }
  function composeEmptyNode(ctx, offset, before, pos, { spaceBefore, comment, anchor, tag, end }, onError) {
    const token = {
      type: "scalar",
      offset: emptyScalarPosition(offset, before, pos),
      indent: -1,
      source: ""
    };
    const node = composeScalar(ctx, token, tag, onError);
    if (anchor) {
      node.anchor = anchor.source.substring(1);
      if (node.anchor === "")
        onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
    }
    if (spaceBefore)
      node.spaceBefore = true;
    if (comment) {
      node.comment = comment;
      node.range[2] = end;
    }
    return node;
  }
  function composeAlias({ options }, { offset, source, end }, onError) {
    const alias = new Alias(source.substring(1));
    if (alias.source === "")
      onError(offset, "BAD_ALIAS", "Alias cannot be an empty string");
    if (alias.source.endsWith(":"))
      onError(offset + source.length - 1, "BAD_ALIAS", "Alias ending in : is ambiguous", true);
    const valueEnd = offset + source.length;
    const re = resolveEnd(end, valueEnd, options.strict, onError);
    alias.range = [offset, valueEnd, re.offset];
    if (re.comment)
      alias.comment = re.comment;
    return alias;
  }

  // node_modules/yaml/browser/dist/compose/compose-doc.js
  function composeDoc(options, directives, { offset, start, value, end }, onError) {
    const opts = Object.assign({ _directives: directives }, options);
    const doc = new Document(void 0, opts);
    const ctx = {
      atKey: false,
      atRoot: true,
      directives: doc.directives,
      options: doc.options,
      schema: doc.schema
    };
    const props = resolveProps(start, {
      indicator: "doc-start",
      next: value ?? end?.[0],
      offset,
      onError,
      parentIndent: 0,
      startOnNewline: true
    });
    if (props.found) {
      doc.directives.docStart = true;
      if (value && (value.type === "block-map" || value.type === "block-seq") && !props.hasNewline)
        onError(props.end, "MISSING_CHAR", "Block collection cannot start on same line with directives-end marker");
    }
    doc.contents = value ? composeNode(ctx, value, props, onError) : composeEmptyNode(ctx, props.end, start, null, props, onError);
    const contentEnd = doc.contents.range[2];
    const re = resolveEnd(end, contentEnd, false, onError);
    if (re.comment)
      doc.comment = re.comment;
    doc.range = [offset, contentEnd, re.offset];
    return doc;
  }

  // node_modules/yaml/browser/dist/compose/composer.js
  function getErrorPos(src) {
    if (typeof src === "number")
      return [src, src + 1];
    if (Array.isArray(src))
      return src.length === 2 ? src : [src[0], src[1]];
    const { offset, source } = src;
    return [offset, offset + (typeof source === "string" ? source.length : 1)];
  }
  function parsePrelude(prelude) {
    let comment = "";
    let atComment = false;
    let afterEmptyLine = false;
    for (let i = 0; i < prelude.length; ++i) {
      const source = prelude[i];
      switch (source[0]) {
        case "#":
          comment += (comment === "" ? "" : afterEmptyLine ? "\n\n" : "\n") + (source.substring(1) || " ");
          atComment = true;
          afterEmptyLine = false;
          break;
        case "%":
          if (prelude[i + 1]?.[0] !== "#")
            i += 1;
          atComment = false;
          break;
        default:
          if (!atComment)
            afterEmptyLine = true;
          atComment = false;
      }
    }
    return { comment, afterEmptyLine };
  }
  var Composer = class {
    constructor(options = {}) {
      this.doc = null;
      this.atDirectives = false;
      this.prelude = [];
      this.errors = [];
      this.warnings = [];
      this.onError = (source, code, message, warning) => {
        const pos = getErrorPos(source);
        if (warning)
          this.warnings.push(new YAMLWarning(pos, code, message));
        else
          this.errors.push(new YAMLParseError(pos, code, message));
      };
      this.directives = new Directives({ version: options.version || "1.2" });
      this.options = options;
    }
    decorate(doc, afterDoc) {
      const { comment, afterEmptyLine } = parsePrelude(this.prelude);
      if (comment) {
        const dc = doc.contents;
        if (afterDoc) {
          doc.comment = doc.comment ? `${doc.comment}
${comment}` : comment;
        } else if (afterEmptyLine || doc.directives.docStart || !dc) {
          doc.commentBefore = comment;
        } else if (isCollection(dc) && !dc.flow && dc.items.length > 0) {
          let it = dc.items[0];
          if (isPair(it))
            it = it.key;
          const cb = it.commentBefore;
          it.commentBefore = cb ? `${comment}
${cb}` : comment;
        } else {
          const cb = dc.commentBefore;
          dc.commentBefore = cb ? `${comment}
${cb}` : comment;
        }
      }
      if (afterDoc) {
        for (let i = 0; i < this.errors.length; ++i)
          doc.errors.push(this.errors[i]);
        for (let i = 0; i < this.warnings.length; ++i)
          doc.warnings.push(this.warnings[i]);
      } else {
        doc.errors = this.errors;
        doc.warnings = this.warnings;
      }
      this.prelude = [];
      this.errors = [];
      this.warnings = [];
    }
    /**
     * Current stream status information.
     *
     * Mostly useful at the end of input for an empty stream.
     */
    streamInfo() {
      return {
        comment: parsePrelude(this.prelude).comment,
        directives: this.directives,
        errors: this.errors,
        warnings: this.warnings
      };
    }
    /**
     * Compose tokens into documents.
     *
     * @param forceDoc - If the stream contains no document, still emit a final document including any comments and directives that would be applied to a subsequent document.
     * @param endOffset - Should be set if `forceDoc` is also set, to set the document range end and to indicate errors correctly.
     */
    *compose(tokens2, forceDoc = false, endOffset = -1) {
      for (const token of tokens2)
        yield* this.next(token);
      yield* this.end(forceDoc, endOffset);
    }
    /** Advance the composer by one CST token. */
    *next(token) {
      switch (token.type) {
        case "directive":
          this.directives.add(token.source, (offset, message, warning) => {
            const pos = getErrorPos(token);
            pos[0] += offset;
            this.onError(pos, "BAD_DIRECTIVE", message, warning);
          });
          this.prelude.push(token.source);
          this.atDirectives = true;
          break;
        case "document": {
          const doc = composeDoc(this.options, this.directives, token, this.onError);
          if (this.atDirectives && !doc.directives.docStart)
            this.onError(token, "MISSING_CHAR", "Missing directives-end/doc-start indicator line");
          this.decorate(doc, false);
          if (this.doc)
            yield this.doc;
          this.doc = doc;
          this.atDirectives = false;
          break;
        }
        case "byte-order-mark":
        case "space":
          break;
        case "comment":
        case "newline":
          this.prelude.push(token.source);
          break;
        case "error": {
          const msg = token.source ? `${token.message}: ${JSON.stringify(token.source)}` : token.message;
          const error = new YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", msg);
          if (this.atDirectives || !this.doc)
            this.errors.push(error);
          else
            this.doc.errors.push(error);
          break;
        }
        case "doc-end": {
          if (!this.doc) {
            const msg = "Unexpected doc-end without preceding document";
            this.errors.push(new YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", msg));
            break;
          }
          this.doc.directives.docEnd = true;
          const end = resolveEnd(token.end, token.offset + token.source.length, this.doc.options.strict, this.onError);
          this.decorate(this.doc, true);
          if (end.comment) {
            const dc = this.doc.comment;
            this.doc.comment = dc ? `${dc}
${end.comment}` : end.comment;
          }
          this.doc.range[2] = end.offset;
          break;
        }
        default:
          this.errors.push(new YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", `Unsupported token ${token.type}`));
      }
    }
    /**
     * Call at end of input to yield any remaining document.
     *
     * @param forceDoc - If the stream contains no document, still emit a final document including any comments and directives that would be applied to a subsequent document.
     * @param endOffset - Should be set if `forceDoc` is also set, to set the document range end and to indicate errors correctly.
     */
    *end(forceDoc = false, endOffset = -1) {
      if (this.doc) {
        this.decorate(this.doc, true);
        yield this.doc;
        this.doc = null;
      } else if (forceDoc) {
        const opts = Object.assign({ _directives: this.directives }, this.options);
        const doc = new Document(void 0, opts);
        if (this.atDirectives)
          this.onError(endOffset, "MISSING_CHAR", "Missing directives-end indicator line");
        doc.range = [0, endOffset, endOffset];
        this.decorate(doc, false);
        yield doc;
      }
    }
  };

  // node_modules/yaml/browser/dist/parse/cst-visit.js
  var BREAK2 = /* @__PURE__ */ Symbol("break visit");
  var SKIP2 = /* @__PURE__ */ Symbol("skip children");
  var REMOVE2 = /* @__PURE__ */ Symbol("remove item");
  function visit3(cst, visitor) {
    if ("type" in cst && cst.type === "document")
      cst = { start: cst.start, value: cst.value };
    _visit(Object.freeze([]), cst, visitor);
  }
  visit3.BREAK = BREAK2;
  visit3.SKIP = SKIP2;
  visit3.REMOVE = REMOVE2;
  visit3.itemAtPath = (cst, path) => {
    let item = cst;
    for (const [field2, index] of path) {
      const tok = item?.[field2];
      if (tok && "items" in tok) {
        item = tok.items[index];
      } else
        return void 0;
    }
    return item;
  };
  visit3.parentCollection = (cst, path) => {
    const parent = visit3.itemAtPath(cst, path.slice(0, -1));
    const field2 = path[path.length - 1][0];
    const coll = parent?.[field2];
    if (coll && "items" in coll)
      return coll;
    throw new Error("Parent collection not found");
  };
  function _visit(path, item, visitor) {
    let ctrl = visitor(item, path);
    if (typeof ctrl === "symbol")
      return ctrl;
    for (const field2 of ["key", "value"]) {
      const token = item[field2];
      if (token && "items" in token) {
        for (let i = 0; i < token.items.length; ++i) {
          const ci = _visit(Object.freeze(path.concat([[field2, i]])), token.items[i], visitor);
          if (typeof ci === "number")
            i = ci - 1;
          else if (ci === BREAK2)
            return BREAK2;
          else if (ci === REMOVE2) {
            token.items.splice(i, 1);
            i -= 1;
          }
        }
        if (typeof ctrl === "function" && field2 === "key")
          ctrl = ctrl(item, path);
      }
    }
    return typeof ctrl === "function" ? ctrl(item, path) : ctrl;
  }

  // node_modules/yaml/browser/dist/parse/cst.js
  var BOM = "\uFEFF";
  var DOCUMENT = "";
  var FLOW_END = "";
  var SCALAR2 = "";
  function tokenType(source) {
    switch (source) {
      case BOM:
        return "byte-order-mark";
      case DOCUMENT:
        return "doc-mode";
      case FLOW_END:
        return "flow-error-end";
      case SCALAR2:
        return "scalar";
      case "---":
        return "doc-start";
      case "...":
        return "doc-end";
      case "":
      case "\n":
      case "\r\n":
        return "newline";
      case "-":
        return "seq-item-ind";
      case "?":
        return "explicit-key-ind";
      case ":":
        return "map-value-ind";
      case "{":
        return "flow-map-start";
      case "}":
        return "flow-map-end";
      case "[":
        return "flow-seq-start";
      case "]":
        return "flow-seq-end";
      case ",":
        return "comma";
    }
    switch (source[0]) {
      case " ":
      case "	":
        return "space";
      case "#":
        return "comment";
      case "%":
        return "directive-line";
      case "*":
        return "alias";
      case "&":
        return "anchor";
      case "!":
        return "tag";
      case "'":
        return "single-quoted-scalar";
      case '"':
        return "double-quoted-scalar";
      case "|":
      case ">":
        return "block-scalar-header";
    }
    return null;
  }

  // node_modules/yaml/browser/dist/parse/lexer.js
  function isEmpty(ch) {
    switch (ch) {
      case void 0:
      case " ":
      case "\n":
      case "\r":
      case "	":
        return true;
      default:
        return false;
    }
  }
  var hexDigits = new Set("0123456789ABCDEFabcdef");
  var tagChars = new Set("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-#;/?:@&=+$_.!~*'()");
  var flowIndicatorChars = new Set(",[]{}");
  var invalidAnchorChars = new Set(" ,[]{}\n\r	");
  var isNotAnchorChar = (ch) => !ch || invalidAnchorChars.has(ch);
  var Lexer = class {
    constructor() {
      this.atEnd = false;
      this.blockScalarIndent = -1;
      this.blockScalarKeep = false;
      this.buffer = "";
      this.flowKey = false;
      this.flowLevel = 0;
      this.indentNext = 0;
      this.indentValue = 0;
      this.lineEndPos = null;
      this.next = null;
      this.pos = 0;
    }
    /**
     * Generate YAML tokens from the `source` string. If `incomplete`,
     * a part of the last line may be left as a buffer for the next call.
     *
     * @returns A generator of lexical tokens
     */
    *lex(source, incomplete = false) {
      if (source) {
        if (typeof source !== "string")
          throw TypeError("source is not a string");
        this.buffer = this.buffer ? this.buffer + source : source;
        this.lineEndPos = null;
      }
      this.atEnd = !incomplete;
      let next = this.next ?? "stream";
      while (next && (incomplete || this.hasChars(1)))
        next = yield* this.parseNext(next);
    }
    atLineEnd() {
      let i = this.pos;
      let ch = this.buffer[i];
      while (ch === " " || ch === "	")
        ch = this.buffer[++i];
      if (!ch || ch === "#" || ch === "\n")
        return true;
      if (ch === "\r")
        return this.buffer[i + 1] === "\n";
      return false;
    }
    charAt(n) {
      return this.buffer[this.pos + n];
    }
    continueScalar(offset) {
      let ch = this.buffer[offset];
      if (this.indentNext > 0) {
        let indent = 0;
        while (ch === " ")
          ch = this.buffer[++indent + offset];
        if (ch === "\r") {
          const next = this.buffer[indent + offset + 1];
          if (next === "\n" || !next && !this.atEnd)
            return offset + indent + 1;
        }
        return ch === "\n" || indent >= this.indentNext || !ch && !this.atEnd ? offset + indent : -1;
      }
      if (ch === "-" || ch === ".") {
        const dt = this.buffer.substr(offset, 3);
        if ((dt === "---" || dt === "...") && isEmpty(this.buffer[offset + 3]))
          return -1;
      }
      return offset;
    }
    getLine() {
      let end = this.lineEndPos;
      if (typeof end !== "number" || end !== -1 && end < this.pos) {
        end = this.buffer.indexOf("\n", this.pos);
        this.lineEndPos = end;
      }
      if (end === -1)
        return this.atEnd ? this.buffer.substring(this.pos) : null;
      if (this.buffer[end - 1] === "\r")
        end -= 1;
      return this.buffer.substring(this.pos, end);
    }
    hasChars(n) {
      return this.pos + n <= this.buffer.length;
    }
    setNext(state2) {
      this.buffer = this.buffer.substring(this.pos);
      this.pos = 0;
      this.lineEndPos = null;
      this.next = state2;
      return null;
    }
    peek(n) {
      return this.buffer.substr(this.pos, n);
    }
    *parseNext(next) {
      switch (next) {
        case "stream":
          return yield* this.parseStream();
        case "line-start":
          return yield* this.parseLineStart();
        case "block-start":
          return yield* this.parseBlockStart();
        case "doc":
          return yield* this.parseDocument();
        case "flow":
          return yield* this.parseFlowCollection();
        case "quoted-scalar":
          return yield* this.parseQuotedScalar();
        case "block-scalar":
          return yield* this.parseBlockScalar();
        case "plain-scalar":
          return yield* this.parsePlainScalar();
      }
    }
    *parseStream() {
      let line = this.getLine();
      if (line === null)
        return this.setNext("stream");
      if (line[0] === BOM) {
        yield* this.pushCount(1);
        line = line.substring(1);
      }
      if (line[0] === "%") {
        let dirEnd = line.length;
        let cs = line.indexOf("#");
        while (cs !== -1) {
          const ch = line[cs - 1];
          if (ch === " " || ch === "	") {
            dirEnd = cs - 1;
            break;
          } else {
            cs = line.indexOf("#", cs + 1);
          }
        }
        while (true) {
          const ch = line[dirEnd - 1];
          if (ch === " " || ch === "	")
            dirEnd -= 1;
          else
            break;
        }
        const n = (yield* this.pushCount(dirEnd)) + (yield* this.pushSpaces(true));
        yield* this.pushCount(line.length - n);
        this.pushNewline();
        return "stream";
      }
      if (this.atLineEnd()) {
        const sp = yield* this.pushSpaces(true);
        yield* this.pushCount(line.length - sp);
        yield* this.pushNewline();
        return "stream";
      }
      yield DOCUMENT;
      return yield* this.parseLineStart();
    }
    *parseLineStart() {
      const ch = this.charAt(0);
      if (!ch && !this.atEnd)
        return this.setNext("line-start");
      if (ch === "-" || ch === ".") {
        if (!this.atEnd && !this.hasChars(4))
          return this.setNext("line-start");
        const s = this.peek(3);
        if ((s === "---" || s === "...") && isEmpty(this.charAt(3))) {
          yield* this.pushCount(3);
          this.indentValue = 0;
          this.indentNext = 0;
          return s === "---" ? "doc" : "stream";
        }
      }
      this.indentValue = yield* this.pushSpaces(false);
      if (this.indentNext > this.indentValue && !isEmpty(this.charAt(1)))
        this.indentNext = this.indentValue;
      return yield* this.parseBlockStart();
    }
    *parseBlockStart() {
      const [ch0, ch1] = this.peek(2);
      if (!ch1 && !this.atEnd)
        return this.setNext("block-start");
      if ((ch0 === "-" || ch0 === "?" || ch0 === ":") && isEmpty(ch1)) {
        const n = (yield* this.pushCount(1)) + (yield* this.pushSpaces(true));
        this.indentNext = this.indentValue + 1;
        this.indentValue += n;
        return "block-start";
      }
      return "doc";
    }
    *parseDocument() {
      yield* this.pushSpaces(true);
      const line = this.getLine();
      if (line === null)
        return this.setNext("doc");
      let n = yield* this.pushIndicators();
      switch (line[n]) {
        case "#":
          yield* this.pushCount(line.length - n);
        // fallthrough
        case void 0:
          yield* this.pushNewline();
          return yield* this.parseLineStart();
        case "{":
        case "[":
          yield* this.pushCount(1);
          this.flowKey = false;
          this.flowLevel = 1;
          return "flow";
        case "}":
        case "]":
          yield* this.pushCount(1);
          return "doc";
        case "*":
          yield* this.pushUntil(isNotAnchorChar);
          return "doc";
        case '"':
        case "'":
          return yield* this.parseQuotedScalar();
        case "|":
        case ">":
          n += yield* this.parseBlockScalarHeader();
          n += yield* this.pushSpaces(true);
          yield* this.pushCount(line.length - n);
          yield* this.pushNewline();
          return yield* this.parseBlockScalar();
        default:
          return yield* this.parsePlainScalar();
      }
    }
    *parseFlowCollection() {
      let nl, sp;
      let indent = -1;
      do {
        nl = yield* this.pushNewline();
        if (nl > 0) {
          sp = yield* this.pushSpaces(false);
          this.indentValue = indent = sp;
        } else {
          sp = 0;
        }
        sp += yield* this.pushSpaces(true);
      } while (nl + sp > 0);
      const line = this.getLine();
      if (line === null)
        return this.setNext("flow");
      if (indent !== -1 && indent < this.indentNext && line[0] !== "#" || indent === 0 && (line.startsWith("---") || line.startsWith("...")) && isEmpty(line[3])) {
        const atFlowEndMarker = indent === this.indentNext - 1 && this.flowLevel === 1 && (line[0] === "]" || line[0] === "}");
        if (!atFlowEndMarker) {
          this.flowLevel = 0;
          yield FLOW_END;
          return yield* this.parseLineStart();
        }
      }
      let n = 0;
      while (line[n] === ",") {
        n += yield* this.pushCount(1);
        n += yield* this.pushSpaces(true);
        this.flowKey = false;
      }
      n += yield* this.pushIndicators();
      switch (line[n]) {
        case void 0:
          return "flow";
        case "#":
          yield* this.pushCount(line.length - n);
          return "flow";
        case "{":
        case "[":
          yield* this.pushCount(1);
          this.flowKey = false;
          this.flowLevel += 1;
          return "flow";
        case "}":
        case "]":
          yield* this.pushCount(1);
          this.flowKey = true;
          this.flowLevel -= 1;
          return this.flowLevel ? "flow" : "doc";
        case "*":
          yield* this.pushUntil(isNotAnchorChar);
          return "flow";
        case '"':
        case "'":
          this.flowKey = true;
          return yield* this.parseQuotedScalar();
        case ":": {
          const next = this.charAt(1);
          if (this.flowKey || isEmpty(next) || next === ",") {
            this.flowKey = false;
            yield* this.pushCount(1);
            yield* this.pushSpaces(true);
            return "flow";
          }
        }
        // fallthrough
        default:
          this.flowKey = false;
          return yield* this.parsePlainScalar();
      }
    }
    *parseQuotedScalar() {
      const quote = this.charAt(0);
      let end = this.buffer.indexOf(quote, this.pos + 1);
      if (quote === "'") {
        while (end !== -1 && this.buffer[end + 1] === "'")
          end = this.buffer.indexOf("'", end + 2);
      } else {
        while (end !== -1) {
          let n = 0;
          while (this.buffer[end - 1 - n] === "\\")
            n += 1;
          if (n % 2 === 0)
            break;
          end = this.buffer.indexOf('"', end + 1);
        }
      }
      const qb = this.buffer.substring(0, end);
      let nl = qb.indexOf("\n", this.pos);
      if (nl !== -1) {
        while (nl !== -1) {
          const cs = this.continueScalar(nl + 1);
          if (cs === -1)
            break;
          nl = qb.indexOf("\n", cs);
        }
        if (nl !== -1) {
          end = nl - (qb[nl - 1] === "\r" ? 2 : 1);
        }
      }
      if (end === -1) {
        if (!this.atEnd)
          return this.setNext("quoted-scalar");
        end = this.buffer.length;
      }
      yield* this.pushToIndex(end + 1, false);
      return this.flowLevel ? "flow" : "doc";
    }
    *parseBlockScalarHeader() {
      this.blockScalarIndent = -1;
      this.blockScalarKeep = false;
      let i = this.pos;
      while (true) {
        const ch = this.buffer[++i];
        if (ch === "+")
          this.blockScalarKeep = true;
        else if (ch > "0" && ch <= "9")
          this.blockScalarIndent = Number(ch) - 1;
        else if (ch !== "-")
          break;
      }
      return yield* this.pushUntil((ch) => isEmpty(ch) || ch === "#");
    }
    *parseBlockScalar() {
      let nl = this.pos - 1;
      let indent = 0;
      let ch;
      loop: for (let i2 = this.pos; ch = this.buffer[i2]; ++i2) {
        switch (ch) {
          case " ":
            indent += 1;
            break;
          case "\n":
            nl = i2;
            indent = 0;
            break;
          case "\r": {
            const next = this.buffer[i2 + 1];
            if (!next && !this.atEnd)
              return this.setNext("block-scalar");
            if (next === "\n")
              break;
          }
          // fallthrough
          default:
            break loop;
        }
      }
      if (!ch && !this.atEnd)
        return this.setNext("block-scalar");
      if (indent >= this.indentNext) {
        if (this.blockScalarIndent === -1)
          this.indentNext = indent;
        else {
          this.indentNext = this.blockScalarIndent + (this.indentNext === 0 ? 1 : this.indentNext);
        }
        do {
          const cs = this.continueScalar(nl + 1);
          if (cs === -1)
            break;
          nl = this.buffer.indexOf("\n", cs);
        } while (nl !== -1);
        if (nl === -1) {
          if (!this.atEnd)
            return this.setNext("block-scalar");
          nl = this.buffer.length;
        }
      }
      let i = nl + 1;
      ch = this.buffer[i];
      while (ch === " ")
        ch = this.buffer[++i];
      if (ch === "	") {
        while (ch === "	" || ch === " " || ch === "\r" || ch === "\n")
          ch = this.buffer[++i];
        nl = i - 1;
      } else if (!this.blockScalarKeep) {
        do {
          let i2 = nl - 1;
          let ch2 = this.buffer[i2];
          if (ch2 === "\r")
            ch2 = this.buffer[--i2];
          const lastChar = i2;
          while (ch2 === " ")
            ch2 = this.buffer[--i2];
          if (ch2 === "\n" && i2 >= this.pos && i2 + 1 + indent > lastChar)
            nl = i2;
          else
            break;
        } while (true);
      }
      yield SCALAR2;
      yield* this.pushToIndex(nl + 1, true);
      return yield* this.parseLineStart();
    }
    *parsePlainScalar() {
      const inFlow = this.flowLevel > 0;
      let end = this.pos - 1;
      let i = this.pos - 1;
      let ch;
      while (ch = this.buffer[++i]) {
        if (ch === ":") {
          const next = this.buffer[i + 1];
          if (isEmpty(next) || inFlow && flowIndicatorChars.has(next))
            break;
          end = i;
        } else if (isEmpty(ch)) {
          let next = this.buffer[i + 1];
          if (ch === "\r") {
            if (next === "\n") {
              i += 1;
              ch = "\n";
              next = this.buffer[i + 1];
            } else
              end = i;
          }
          if (next === "#" || inFlow && flowIndicatorChars.has(next))
            break;
          if (ch === "\n") {
            const cs = this.continueScalar(i + 1);
            if (cs === -1)
              break;
            i = Math.max(i, cs - 2);
          }
        } else {
          if (inFlow && flowIndicatorChars.has(ch))
            break;
          end = i;
        }
      }
      if (!ch && !this.atEnd)
        return this.setNext("plain-scalar");
      yield SCALAR2;
      yield* this.pushToIndex(end + 1, true);
      return inFlow ? "flow" : "doc";
    }
    *pushCount(n) {
      if (n > 0) {
        yield this.buffer.substr(this.pos, n);
        this.pos += n;
        return n;
      }
      return 0;
    }
    *pushToIndex(i, allowEmpty) {
      const s = this.buffer.slice(this.pos, i);
      if (s) {
        yield s;
        this.pos += s.length;
        return s.length;
      } else if (allowEmpty)
        yield "";
      return 0;
    }
    *pushIndicators() {
      let n = 0;
      loop: while (true) {
        switch (this.charAt(0)) {
          case "!":
            n += yield* this.pushTag();
            n += yield* this.pushSpaces(true);
            continue loop;
          case "&":
            n += yield* this.pushUntil(isNotAnchorChar);
            n += yield* this.pushSpaces(true);
            continue loop;
          case "-":
          // this is an error
          case "?":
          // this is an error outside flow collections
          case ":": {
            const inFlow = this.flowLevel > 0;
            const ch1 = this.charAt(1);
            if (isEmpty(ch1) || inFlow && flowIndicatorChars.has(ch1)) {
              if (!inFlow)
                this.indentNext = this.indentValue + 1;
              else if (this.flowKey)
                this.flowKey = false;
              n += yield* this.pushCount(1);
              n += yield* this.pushSpaces(true);
              continue loop;
            }
          }
        }
        break loop;
      }
      return n;
    }
    *pushTag() {
      if (this.charAt(1) === "<") {
        let i = this.pos + 2;
        let ch = this.buffer[i];
        while (!isEmpty(ch) && ch !== ">")
          ch = this.buffer[++i];
        return yield* this.pushToIndex(ch === ">" ? i + 1 : i, false);
      } else {
        let i = this.pos + 1;
        let ch = this.buffer[i];
        while (ch) {
          if (tagChars.has(ch))
            ch = this.buffer[++i];
          else if (ch === "%" && hexDigits.has(this.buffer[i + 1]) && hexDigits.has(this.buffer[i + 2])) {
            ch = this.buffer[i += 3];
          } else
            break;
        }
        return yield* this.pushToIndex(i, false);
      }
    }
    *pushNewline() {
      const ch = this.buffer[this.pos];
      if (ch === "\n")
        return yield* this.pushCount(1);
      else if (ch === "\r" && this.charAt(1) === "\n")
        return yield* this.pushCount(2);
      else
        return 0;
    }
    *pushSpaces(allowTabs) {
      let i = this.pos - 1;
      let ch;
      do {
        ch = this.buffer[++i];
      } while (ch === " " || allowTabs && ch === "	");
      const n = i - this.pos;
      if (n > 0) {
        yield this.buffer.substr(this.pos, n);
        this.pos = i;
      }
      return n;
    }
    *pushUntil(test) {
      let i = this.pos;
      let ch = this.buffer[i];
      while (!test(ch))
        ch = this.buffer[++i];
      return yield* this.pushToIndex(i, false);
    }
  };

  // node_modules/yaml/browser/dist/parse/line-counter.js
  var LineCounter = class {
    constructor() {
      this.lineStarts = [];
      this.addNewLine = (offset) => this.lineStarts.push(offset);
      this.linePos = (offset) => {
        let low = 0;
        let high = this.lineStarts.length;
        while (low < high) {
          const mid = low + high >> 1;
          if (this.lineStarts[mid] < offset)
            low = mid + 1;
          else
            high = mid;
        }
        if (this.lineStarts[low] === offset)
          return { line: low + 1, col: 1 };
        if (low === 0)
          return { line: 0, col: offset };
        const start = this.lineStarts[low - 1];
        return { line: low, col: offset - start + 1 };
      };
    }
  };

  // node_modules/yaml/browser/dist/parse/parser.js
  function includesToken(list, type) {
    for (let i = 0; i < list.length; ++i)
      if (list[i].type === type)
        return true;
    return false;
  }
  function findNonEmptyIndex(list) {
    for (let i = 0; i < list.length; ++i) {
      switch (list[i].type) {
        case "space":
        case "comment":
        case "newline":
          break;
        default:
          return i;
      }
    }
    return -1;
  }
  function isFlowToken(token) {
    switch (token?.type) {
      case "alias":
      case "scalar":
      case "single-quoted-scalar":
      case "double-quoted-scalar":
      case "flow-collection":
        return true;
      default:
        return false;
    }
  }
  function getPrevProps(parent) {
    switch (parent.type) {
      case "document":
        return parent.start;
      case "block-map": {
        const it = parent.items[parent.items.length - 1];
        return it.sep ?? it.start;
      }
      case "block-seq":
        return parent.items[parent.items.length - 1].start;
      /* istanbul ignore next should not happen */
      default:
        return [];
    }
  }
  function getFirstKeyStartProps(prev) {
    if (prev.length === 0)
      return [];
    let i = prev.length;
    loop: while (--i >= 0) {
      switch (prev[i].type) {
        case "doc-start":
        case "explicit-key-ind":
        case "map-value-ind":
        case "seq-item-ind":
        case "newline":
          break loop;
      }
    }
    while (prev[++i]?.type === "space") {
    }
    return prev.splice(i, prev.length);
  }
  function arrayPushArray(target, source) {
    if (source.length < 1e5)
      Array.prototype.push.apply(target, source);
    else
      for (let i = 0; i < source.length; ++i)
        target.push(source[i]);
  }
  function fixFlowSeqItems(fc) {
    if (fc.start.type === "flow-seq-start") {
      for (const it of fc.items) {
        if (it.sep && !it.value && !includesToken(it.start, "explicit-key-ind") && !includesToken(it.sep, "map-value-ind")) {
          if (it.key)
            it.value = it.key;
          delete it.key;
          if (isFlowToken(it.value)) {
            if (it.value.end)
              arrayPushArray(it.value.end, it.sep);
            else
              it.value.end = it.sep;
          } else
            arrayPushArray(it.start, it.sep);
          delete it.sep;
        }
      }
    }
  }
  var Parser = class {
    /**
     * @param onNewLine - If defined, called separately with the start position of
     *   each new line (in `parse()`, including the start of input).
     */
    constructor(onNewLine) {
      this.atNewLine = true;
      this.atScalar = false;
      this.indent = 0;
      this.offset = 0;
      this.onKeyLine = false;
      this.stack = [];
      this.source = "";
      this.type = "";
      this.lexer = new Lexer();
      this.onNewLine = onNewLine;
    }
    /**
     * Parse `source` as a YAML stream.
     * If `incomplete`, a part of the last line may be left as a buffer for the next call.
     *
     * Errors are not thrown, but yielded as `{ type: 'error', message }` tokens.
     *
     * @returns A generator of tokens representing each directive, document, and other structure.
     */
    *parse(source, incomplete = false) {
      if (this.onNewLine && this.offset === 0)
        this.onNewLine(0);
      for (const lexeme of this.lexer.lex(source, incomplete))
        yield* this.next(lexeme);
      if (!incomplete)
        yield* this.end();
    }
    /**
     * Advance the parser by the `source` of one lexical token.
     */
    *next(source) {
      this.source = source;
      if (this.atScalar) {
        this.atScalar = false;
        yield* this.step();
        this.offset += source.length;
        return;
      }
      const type = tokenType(source);
      if (!type) {
        const message = `Not a YAML token: ${source}`;
        yield* this.pop({ type: "error", offset: this.offset, message, source });
        this.offset += source.length;
      } else if (type === "scalar") {
        this.atNewLine = false;
        this.atScalar = true;
        this.type = "scalar";
      } else {
        this.type = type;
        yield* this.step();
        switch (type) {
          case "newline":
            this.atNewLine = true;
            this.indent = 0;
            if (this.onNewLine)
              this.onNewLine(this.offset + source.length);
            break;
          case "space":
            if (this.atNewLine && source[0] === " ")
              this.indent += source.length;
            break;
          case "explicit-key-ind":
          case "map-value-ind":
          case "seq-item-ind":
            if (this.atNewLine)
              this.indent += source.length;
            break;
          case "doc-mode":
          case "flow-error-end":
            return;
          default:
            this.atNewLine = false;
        }
        this.offset += source.length;
      }
    }
    /** Call at end of input to push out any remaining constructions */
    *end() {
      while (this.stack.length > 0)
        yield* this.pop();
    }
    get sourceToken() {
      const st = {
        type: this.type,
        offset: this.offset,
        indent: this.indent,
        source: this.source
      };
      return st;
    }
    *step() {
      const top = this.peek(1);
      if (this.type === "doc-end" && top?.type !== "doc-end") {
        while (this.stack.length > 0)
          yield* this.pop();
        this.stack.push({
          type: "doc-end",
          offset: this.offset,
          source: this.source
        });
        return;
      }
      if (!top)
        return yield* this.stream();
      switch (top.type) {
        case "document":
          return yield* this.document(top);
        case "alias":
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
          return yield* this.scalar(top);
        case "block-scalar":
          return yield* this.blockScalar(top);
        case "block-map":
          return yield* this.blockMap(top);
        case "block-seq":
          return yield* this.blockSequence(top);
        case "flow-collection":
          return yield* this.flowCollection(top);
        case "doc-end":
          return yield* this.documentEnd(top);
      }
      yield* this.pop();
    }
    peek(n) {
      return this.stack[this.stack.length - n];
    }
    *pop(error) {
      const token = error ?? this.stack.pop();
      if (!token) {
        const message = "Tried to pop an empty stack";
        yield { type: "error", offset: this.offset, source: "", message };
      } else if (this.stack.length === 0) {
        yield token;
      } else {
        const top = this.peek(1);
        if (token.type === "block-scalar") {
          token.indent = "indent" in top ? top.indent : 0;
        } else if (token.type === "flow-collection" && top.type === "document") {
          token.indent = 0;
        }
        if (token.type === "flow-collection")
          fixFlowSeqItems(token);
        switch (top.type) {
          case "document":
            top.value = token;
            break;
          case "block-scalar":
            top.props.push(token);
            break;
          case "block-map": {
            const it = top.items[top.items.length - 1];
            if (it.value) {
              top.items.push({ start: [], key: token, sep: [] });
              this.onKeyLine = true;
              return;
            } else if (it.sep) {
              it.value = token;
            } else {
              Object.assign(it, { key: token, sep: [] });
              this.onKeyLine = !it.explicitKey;
              return;
            }
            break;
          }
          case "block-seq": {
            const it = top.items[top.items.length - 1];
            if (it.value)
              top.items.push({ start: [], value: token });
            else
              it.value = token;
            break;
          }
          case "flow-collection": {
            const it = top.items[top.items.length - 1];
            if (!it || it.value)
              top.items.push({ start: [], key: token, sep: [] });
            else if (it.sep)
              it.value = token;
            else
              Object.assign(it, { key: token, sep: [] });
            return;
          }
          /* istanbul ignore next should not happen */
          default:
            yield* this.pop();
            yield* this.pop(token);
        }
        if ((top.type === "document" || top.type === "block-map" || top.type === "block-seq") && (token.type === "block-map" || token.type === "block-seq")) {
          const last = token.items[token.items.length - 1];
          if (last && !last.sep && !last.value && last.start.length > 0 && findNonEmptyIndex(last.start) === -1 && (token.indent === 0 || last.start.every((st) => st.type !== "comment" || st.indent < token.indent))) {
            if (top.type === "document")
              top.end = last.start;
            else
              top.items.push({ start: last.start });
            token.items.splice(-1, 1);
          }
        }
      }
    }
    *stream() {
      switch (this.type) {
        case "directive-line":
          yield { type: "directive", offset: this.offset, source: this.source };
          return;
        case "byte-order-mark":
        case "space":
        case "comment":
        case "newline":
          yield this.sourceToken;
          return;
        case "doc-mode":
        case "doc-start": {
          const doc = {
            type: "document",
            offset: this.offset,
            start: []
          };
          if (this.type === "doc-start")
            doc.start.push(this.sourceToken);
          this.stack.push(doc);
          return;
        }
      }
      yield {
        type: "error",
        offset: this.offset,
        message: `Unexpected ${this.type} token in YAML stream`,
        source: this.source
      };
    }
    *document(doc) {
      if (doc.value)
        return yield* this.lineEnd(doc);
      switch (this.type) {
        case "doc-start": {
          if (findNonEmptyIndex(doc.start) !== -1) {
            yield* this.pop();
            yield* this.step();
          } else
            doc.start.push(this.sourceToken);
          return;
        }
        case "anchor":
        case "tag":
        case "space":
        case "comment":
        case "newline":
          doc.start.push(this.sourceToken);
          return;
      }
      const bv = this.startBlockValue(doc);
      if (bv)
        this.stack.push(bv);
      else {
        yield {
          type: "error",
          offset: this.offset,
          message: `Unexpected ${this.type} token in YAML document`,
          source: this.source
        };
      }
    }
    *scalar(scalar) {
      if (this.type === "map-value-ind") {
        const prev = getPrevProps(this.peek(2));
        const start = getFirstKeyStartProps(prev);
        let sep;
        if (scalar.end) {
          sep = scalar.end;
          sep.push(this.sourceToken);
          delete scalar.end;
        } else
          sep = [this.sourceToken];
        const map2 = {
          type: "block-map",
          offset: scalar.offset,
          indent: scalar.indent,
          items: [{ start, key: scalar, sep }]
        };
        this.onKeyLine = true;
        this.stack[this.stack.length - 1] = map2;
      } else
        yield* this.lineEnd(scalar);
    }
    *blockScalar(scalar) {
      switch (this.type) {
        case "space":
        case "comment":
        case "newline":
          scalar.props.push(this.sourceToken);
          return;
        case "scalar":
          scalar.source = this.source;
          this.atNewLine = true;
          this.indent = 0;
          if (this.onNewLine) {
            let nl = this.source.indexOf("\n") + 1;
            while (nl !== 0) {
              this.onNewLine(this.offset + nl);
              nl = this.source.indexOf("\n", nl) + 1;
            }
          }
          yield* this.pop();
          break;
        /* istanbul ignore next should not happen */
        default:
          yield* this.pop();
          yield* this.step();
      }
    }
    *blockMap(map2) {
      const it = map2.items[map2.items.length - 1];
      switch (this.type) {
        case "newline":
          this.onKeyLine = false;
          if (it.value) {
            const end = "end" in it.value ? it.value.end : void 0;
            const last = Array.isArray(end) ? end[end.length - 1] : void 0;
            if (last?.type === "comment")
              end?.push(this.sourceToken);
            else
              map2.items.push({ start: [this.sourceToken] });
          } else if (it.sep) {
            it.sep.push(this.sourceToken);
          } else {
            it.start.push(this.sourceToken);
          }
          return;
        case "space":
        case "comment":
          if (it.value) {
            map2.items.push({ start: [this.sourceToken] });
          } else if (it.sep) {
            it.sep.push(this.sourceToken);
          } else {
            if (this.atIndentedComment(it.start, map2.indent)) {
              const prev = map2.items[map2.items.length - 2];
              const end = prev?.value?.end;
              if (Array.isArray(end)) {
                arrayPushArray(end, it.start);
                end.push(this.sourceToken);
                map2.items.pop();
                return;
              }
            }
            it.start.push(this.sourceToken);
          }
          return;
      }
      if (this.indent >= map2.indent) {
        const atMapIndent = !this.onKeyLine && this.indent === map2.indent;
        const atNextItem = atMapIndent && (it.sep || it.explicitKey) && this.type !== "seq-item-ind";
        let start = [];
        if (atNextItem && it.sep && !it.value) {
          const nl = [];
          for (let i = 0; i < it.sep.length; ++i) {
            const st = it.sep[i];
            switch (st.type) {
              case "newline":
                nl.push(i);
                break;
              case "space":
                break;
              case "comment":
                if (st.indent > map2.indent)
                  nl.length = 0;
                break;
              default:
                nl.length = 0;
            }
          }
          if (nl.length >= 2)
            start = it.sep.splice(nl[1]);
        }
        switch (this.type) {
          case "anchor":
          case "tag":
            if (atNextItem || it.value) {
              start.push(this.sourceToken);
              map2.items.push({ start });
              this.onKeyLine = true;
            } else if (it.sep) {
              it.sep.push(this.sourceToken);
            } else {
              it.start.push(this.sourceToken);
            }
            return;
          case "explicit-key-ind":
            if (!it.sep && !it.explicitKey) {
              it.start.push(this.sourceToken);
              it.explicitKey = true;
            } else if (atNextItem || it.value) {
              start.push(this.sourceToken);
              map2.items.push({ start, explicitKey: true });
            } else {
              this.stack.push({
                type: "block-map",
                offset: this.offset,
                indent: this.indent,
                items: [{ start: [this.sourceToken], explicitKey: true }]
              });
            }
            this.onKeyLine = true;
            return;
          case "map-value-ind":
            if (it.explicitKey) {
              if (!it.sep) {
                if (includesToken(it.start, "newline")) {
                  Object.assign(it, { key: null, sep: [this.sourceToken] });
                } else {
                  const start2 = getFirstKeyStartProps(it.start);
                  this.stack.push({
                    type: "block-map",
                    offset: this.offset,
                    indent: this.indent,
                    items: [{ start: start2, key: null, sep: [this.sourceToken] }]
                  });
                }
              } else if (it.value) {
                map2.items.push({ start: [], key: null, sep: [this.sourceToken] });
              } else if (includesToken(it.sep, "map-value-ind")) {
                this.stack.push({
                  type: "block-map",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start, key: null, sep: [this.sourceToken] }]
                });
              } else if (isFlowToken(it.key) && !includesToken(it.sep, "newline")) {
                const start2 = getFirstKeyStartProps(it.start);
                const key = it.key;
                const sep = it.sep;
                sep.push(this.sourceToken);
                delete it.key;
                delete it.sep;
                this.stack.push({
                  type: "block-map",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start: start2, key, sep }]
                });
              } else if (start.length > 0) {
                it.sep = it.sep.concat(start, this.sourceToken);
              } else {
                it.sep.push(this.sourceToken);
              }
            } else {
              if (!it.sep) {
                Object.assign(it, { key: null, sep: [this.sourceToken] });
              } else if (it.value || atNextItem) {
                map2.items.push({ start, key: null, sep: [this.sourceToken] });
              } else if (includesToken(it.sep, "map-value-ind")) {
                this.stack.push({
                  type: "block-map",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start: [], key: null, sep: [this.sourceToken] }]
                });
              } else {
                it.sep.push(this.sourceToken);
              }
            }
            this.onKeyLine = true;
            return;
          case "alias":
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar": {
            const fs = this.flowScalar(this.type);
            if (atNextItem || it.value) {
              map2.items.push({ start, key: fs, sep: [] });
              this.onKeyLine = true;
            } else if (it.sep) {
              this.stack.push(fs);
            } else {
              Object.assign(it, { key: fs, sep: [] });
              this.onKeyLine = true;
            }
            return;
          }
          default: {
            const bv = this.startBlockValue(map2);
            if (bv) {
              if (bv.type === "block-seq") {
                if (!it.explicitKey && it.sep && !includesToken(it.sep, "newline")) {
                  yield* this.pop({
                    type: "error",
                    offset: this.offset,
                    message: "Unexpected block-seq-ind on same line with key",
                    source: this.source
                  });
                  return;
                }
              } else if (atMapIndent) {
                map2.items.push({ start });
              }
              this.stack.push(bv);
              return;
            }
          }
        }
      }
      yield* this.pop();
      yield* this.step();
    }
    *blockSequence(seq2) {
      const it = seq2.items[seq2.items.length - 1];
      switch (this.type) {
        case "newline":
          if (it.value) {
            const end = "end" in it.value ? it.value.end : void 0;
            const last = Array.isArray(end) ? end[end.length - 1] : void 0;
            if (last?.type === "comment")
              end?.push(this.sourceToken);
            else
              seq2.items.push({ start: [this.sourceToken] });
          } else
            it.start.push(this.sourceToken);
          return;
        case "space":
        case "comment":
          if (it.value)
            seq2.items.push({ start: [this.sourceToken] });
          else {
            if (this.atIndentedComment(it.start, seq2.indent)) {
              const prev = seq2.items[seq2.items.length - 2];
              const end = prev?.value?.end;
              if (Array.isArray(end)) {
                arrayPushArray(end, it.start);
                end.push(this.sourceToken);
                seq2.items.pop();
                return;
              }
            }
            it.start.push(this.sourceToken);
          }
          return;
        case "anchor":
        case "tag":
          if (it.value || this.indent <= seq2.indent)
            break;
          it.start.push(this.sourceToken);
          return;
        case "seq-item-ind":
          if (this.indent !== seq2.indent)
            break;
          if (it.value || includesToken(it.start, "seq-item-ind"))
            seq2.items.push({ start: [this.sourceToken] });
          else
            it.start.push(this.sourceToken);
          return;
      }
      if (this.indent > seq2.indent) {
        const bv = this.startBlockValue(seq2);
        if (bv) {
          this.stack.push(bv);
          return;
        }
      }
      yield* this.pop();
      yield* this.step();
    }
    *flowCollection(fc) {
      const it = fc.items[fc.items.length - 1];
      if (this.type === "flow-error-end") {
        let top;
        do {
          yield* this.pop();
          top = this.peek(1);
        } while (top?.type === "flow-collection");
      } else if (fc.end.length === 0) {
        switch (this.type) {
          case "comma":
          case "explicit-key-ind":
            if (!it || it.sep)
              fc.items.push({ start: [this.sourceToken] });
            else
              it.start.push(this.sourceToken);
            return;
          case "map-value-ind":
            if (!it || it.value)
              fc.items.push({ start: [], key: null, sep: [this.sourceToken] });
            else if (it.sep)
              it.sep.push(this.sourceToken);
            else
              Object.assign(it, { key: null, sep: [this.sourceToken] });
            return;
          case "space":
          case "comment":
          case "newline":
          case "anchor":
          case "tag":
            if (!it || it.value)
              fc.items.push({ start: [this.sourceToken] });
            else if (it.sep)
              it.sep.push(this.sourceToken);
            else
              it.start.push(this.sourceToken);
            return;
          case "alias":
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar": {
            const fs = this.flowScalar(this.type);
            if (!it || it.value)
              fc.items.push({ start: [], key: fs, sep: [] });
            else if (it.sep)
              this.stack.push(fs);
            else
              Object.assign(it, { key: fs, sep: [] });
            return;
          }
          case "flow-map-end":
          case "flow-seq-end":
            fc.end.push(this.sourceToken);
            return;
        }
        const bv = this.startBlockValue(fc);
        if (bv)
          this.stack.push(bv);
        else {
          yield* this.pop();
          yield* this.step();
        }
      } else {
        const parent = this.peek(2);
        if (parent.type === "block-map" && (this.type === "map-value-ind" && parent.indent === fc.indent || this.type === "newline" && !parent.items[parent.items.length - 1].sep)) {
          yield* this.pop();
          yield* this.step();
        } else if (this.type === "map-value-ind" && parent.type !== "flow-collection") {
          const prev = getPrevProps(parent);
          const start = getFirstKeyStartProps(prev);
          fixFlowSeqItems(fc);
          const sep = fc.end.splice(1, fc.end.length);
          sep.push(this.sourceToken);
          const map2 = {
            type: "block-map",
            offset: fc.offset,
            indent: fc.indent,
            items: [{ start, key: fc, sep }]
          };
          this.onKeyLine = true;
          this.stack[this.stack.length - 1] = map2;
        } else {
          yield* this.lineEnd(fc);
        }
      }
    }
    flowScalar(type) {
      if (this.onNewLine) {
        let nl = this.source.indexOf("\n") + 1;
        while (nl !== 0) {
          this.onNewLine(this.offset + nl);
          nl = this.source.indexOf("\n", nl) + 1;
        }
      }
      return {
        type,
        offset: this.offset,
        indent: this.indent,
        source: this.source
      };
    }
    startBlockValue(parent) {
      switch (this.type) {
        case "alias":
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
          return this.flowScalar(this.type);
        case "block-scalar-header":
          return {
            type: "block-scalar",
            offset: this.offset,
            indent: this.indent,
            props: [this.sourceToken],
            source: ""
          };
        case "flow-map-start":
        case "flow-seq-start":
          return {
            type: "flow-collection",
            offset: this.offset,
            indent: this.indent,
            start: this.sourceToken,
            items: [],
            end: []
          };
        case "seq-item-ind":
          return {
            type: "block-seq",
            offset: this.offset,
            indent: this.indent,
            items: [{ start: [this.sourceToken] }]
          };
        case "explicit-key-ind": {
          this.onKeyLine = true;
          const prev = getPrevProps(parent);
          const start = getFirstKeyStartProps(prev);
          start.push(this.sourceToken);
          return {
            type: "block-map",
            offset: this.offset,
            indent: this.indent,
            items: [{ start, explicitKey: true }]
          };
        }
        case "map-value-ind": {
          this.onKeyLine = true;
          const prev = getPrevProps(parent);
          const start = getFirstKeyStartProps(prev);
          return {
            type: "block-map",
            offset: this.offset,
            indent: this.indent,
            items: [{ start, key: null, sep: [this.sourceToken] }]
          };
        }
      }
      return null;
    }
    atIndentedComment(start, indent) {
      if (this.type !== "comment")
        return false;
      if (this.indent <= indent)
        return false;
      return start.every((st) => st.type === "newline" || st.type === "space");
    }
    *documentEnd(docEnd) {
      if (this.type !== "doc-mode") {
        if (docEnd.end)
          docEnd.end.push(this.sourceToken);
        else
          docEnd.end = [this.sourceToken];
        if (this.type === "newline")
          yield* this.pop();
      }
    }
    *lineEnd(token) {
      switch (this.type) {
        case "comma":
        case "doc-start":
        case "doc-end":
        case "flow-seq-end":
        case "flow-map-end":
        case "map-value-ind":
          yield* this.pop();
          yield* this.step();
          break;
        case "newline":
          this.onKeyLine = false;
        // fallthrough
        case "space":
        case "comment":
        default:
          if (token.end)
            token.end.push(this.sourceToken);
          else
            token.end = [this.sourceToken];
          if (this.type === "newline")
            yield* this.pop();
      }
    }
  };

  // node_modules/yaml/browser/dist/public-api.js
  function parseOptions(options) {
    const prettyErrors = options.prettyErrors !== false;
    const lineCounter = options.lineCounter || prettyErrors && new LineCounter() || null;
    return { lineCounter, prettyErrors };
  }
  function parseDocument(source, options = {}) {
    const { lineCounter, prettyErrors } = parseOptions(options);
    const parser = new Parser(lineCounter?.addNewLine);
    const composer = new Composer(options);
    let doc = null;
    for (const _doc of composer.compose(parser.parse(source), true, source.length)) {
      if (!doc)
        doc = _doc;
      else if (doc.options.logLevel !== "silent") {
        doc.errors.push(new YAMLParseError(_doc.range.slice(0, 2), "MULTIPLE_DOCS", "Source contains multiple documents; please use YAML.parseAllDocuments()"));
        break;
      }
    }
    if (prettyErrors && lineCounter) {
      doc.errors.forEach(prettifyError(source, lineCounter));
      doc.warnings.forEach(prettifyError(source, lineCounter));
    }
    return doc;
  }
  function parse3(src, reviver, options) {
    let _reviver = void 0;
    if (typeof reviver === "function") {
      _reviver = reviver;
    } else if (options === void 0 && reviver && typeof reviver === "object") {
      options = reviver;
    }
    const doc = parseDocument(src, options);
    if (!doc)
      return null;
    doc.warnings.forEach((warning) => warn(doc.options.logLevel, warning));
    if (doc.errors.length > 0) {
      if (doc.options.logLevel !== "silent")
        throw doc.errors[0];
      else
        doc.errors = [];
    }
    return doc.toJS(Object.assign({ reviver: _reviver }, options));
  }

  // src/domain/skills.js
  function tokens(text) {
    return Math.max(1, Math.round(String(text).length / 4));
  }
  function splitFrontmatter(raw) {
    const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
    if (!match) return { fm: {}, body: raw };
    let fm = {};
    try {
      const parsed = parse3(match[1]);
      if (parsed && typeof parsed === "object") fm = parsed;
    } catch {
      fm = {};
    }
    return { fm, body: raw.slice(match[0].length) };
  }
  function skillFromContent(raw, id, meta = {}) {
    const { fm, body } = splitFrontmatter(raw);
    const description = typeof fm.description === "string" ? fm.description : "";
    const name = typeof fm.name === "string" ? fm.name : id;
    return {
      id,
      name,
      description,
      descriptionTokens: tokens(`${id}
${description}`),
      bodyTokens: tokens(body),
      category: typeof meta.category === "string" && meta.category ? meta.category : "otros",
      license: typeof meta.license === "string" ? meta.license : "",
      origin: typeof meta.origin === "string" ? meta.origin : "",
      tip: typeof meta.tip === "string" ? meta.tip : "",
      broken: description.length > 1024 || !description,
      missingDescription: !description
    };
  }
  function categories(skills) {
    const counts = /* @__PURE__ */ new Map();
    for (const skill of skills) {
      const cat = skill.category || "otros";
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }
  function filteredSkills(state2) {
    const query = state2.query.trim().toLowerCase();
    const list = state2.skills.filter((skill) => {
      if (state2.stateFilter === "active" && !state2.active.has(skill.id)) return false;
      if (state2.stateFilter === "inactive" && state2.active.has(skill.id)) return false;
      if (state2.categoryFilter !== "all" && (skill.category || "otros") !== state2.categoryFilter) return false;
      if (!query) return true;
      return skill.id.toLowerCase().includes(query) || skill.name.toLowerCase().includes(query) || skill.description.toLowerCase().includes(query) || (skill.category || "").toLowerCase().includes(query);
    });
    if (state2.sort === "tokens") list.sort((a, b) => b.descriptionTokens - a.descriptionTokens || a.id.localeCompare(b.id));
    else if (state2.sort === "active") {
      list.sort((a, b) => Number(state2.active.has(b.id)) - Number(state2.active.has(a.id)) || a.id.localeCompare(b.id));
    } else list.sort((a, b) => a.id.localeCompare(b.id));
    return list;
  }
  function activeSkillList(state2) {
    return state2.skills.filter((skill) => state2.active.has(skill.id));
  }
  function managedExternalSkills(state2) {
    return state2.discovered.external.filter((skill) => state2.managedExternal.has(skill.id));
  }
  function allProjectSkills(state2) {
    return [...state2.skills, ...managedExternalSkills(state2)];
  }
  function activeEntries(state2) {
    return allProjectSkills(state2).filter((skill) => state2.active.has(skill.id));
  }
  function activeTokensFor(entries) {
    return entries.reduce((sum, skill) => sum + (Number(skill.descriptionTokens) || 0), 0);
  }
  function budgetInfo(tokens2) {
    if (tokens2 > 2e3) return { key: "bad", label: "Alto", labelKey: "budget.bad" };
    if (tokens2 > 1e3) return { key: "warn", label: "Cerca del l\xEDmite", labelKey: "budget.warn" };
    return { key: "ok", label: "\xD3ptimo", labelKey: "budget.ok" };
  }
  function selectedSkill(state2) {
    return state2.skills.find((skill) => skill.id === state2.selectedId) || null;
  }
  function packageCoverage(state2, name) {
    const pkg = state2.packages[name];
    if (!pkg || !Array.isArray(pkg.skills)) return { active: 0, total: 0, ids: [] };
    const valid = new Set(state2.skills.map((s) => s.id));
    const ids = pkg.skills.filter((id) => typeof id === "string" && valid.has(id));
    return { active: ids.filter((id) => state2.active.has(id)).length, total: ids.length, ids };
  }
  function skillUsageAllTime(events, id) {
    let count = 0;
    let last = 0;
    for (const event of events) {
      if (event.event === "skill_loaded" && event.skillId === id) {
        count += 1;
        const ts = Date.parse(event.ts);
        if (Number.isFinite(ts)) last = Math.max(last, ts);
      }
    }
    return { count, last };
  }

  // src/application/bank-service.js
  async function loadSkillContent(host2, bankPath, id) {
    const { content } = await host2.readFile(`${bankPath}/skills/${id}/SKILL.md`);
    return content;
  }
  async function loadBank(host2, bankPath) {
    const skillsDir = `${bankPath}/skills`;
    let entries = [];
    try {
      ({ entries } = await host2.listDir(skillsDir));
    } catch (error) {
      if (error?.code === "NOT_FOUND") {
        return { skills: [], packages: {}, missingSkillsDir: true };
      }
      throw error;
    }
    const dirs = entries.filter((entry) => entry.kind === "directory").sort((a, b) => a.name.localeCompare(b.name));
    let catalog = {};
    try {
      const { content } = await host2.readFile(`${bankPath}/catalog.json`);
      const parsed = parse2(content, [], { allowTrailingComma: true });
      if (parsed && typeof parsed === "object" && parsed.skills && typeof parsed.skills === "object") {
        catalog = parsed.skills;
      }
    } catch {
      catalog = {};
    }
    const skills = [];
    const batchSize = 12;
    for (let i = 0; i < dirs.length; i += batchSize) {
      const batch = dirs.slice(i, i + batchSize);
      const loaded = await Promise.all(
        batch.map(async (entry) => {
          const meta = catalog[entry.name] && typeof catalog[entry.name] === "object" ? catalog[entry.name] : {};
          try {
            const { content } = await host2.readFile(`${skillsDir}/${entry.name}/SKILL.md`);
            return skillFromContent(content, entry.name, meta);
          } catch {
            return skillFromContent("", entry.name, meta);
          }
        })
      );
      skills.push(...loaded);
    }
    let packages = {};
    try {
      const { content } = await host2.readFile(`${bankPath}/packages.json`);
      const parsed = parse2(content, [], { allowTrailingComma: true });
      if (parsed && typeof parsed === "object" && parsed.packages && typeof parsed.packages === "object") {
        packages = parsed.packages;
      }
    } catch {
      packages = {};
    }
    return { skills, packages };
  }

  // src/application/discovery-service.js
  var DEFAULT_SOURCES = [".claude/skills", ".agents/skills", ".opencode/skills"];
  function skillFromContent2(raw, id, source, path) {
    const { fm, body } = splitFrontmatter(raw);
    const description = typeof fm.description === "string" ? fm.description : "";
    const name = typeof fm.name === "string" ? fm.name : id;
    return {
      id,
      name,
      description,
      descriptionTokens: tokens(`${id}
${description}`),
      bodyTokens: tokens(body),
      source,
      path,
      broken: description.length > 1024 || !description,
      missingDescription: !description
    };
  }
  async function scanSource(host2, sourcePath, sourceLabel, map2) {
    let entries;
    try {
      const result = await host2.listDir(sourcePath);
      entries = Array.isArray(result?.entries) ? result.entries : [];
    } catch {
      return false;
    }
    for (const entry of entries) {
      if (!entry || typeof entry.name !== "string") continue;
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
      if (entry.kind === "directory") {
        const filePath = `${sourcePath}/${entry.name}/SKILL.md`;
        try {
          const { content } = await host2.readFile(filePath);
          map2.set(entry.name, skillFromContent2(content, entry.name, sourceLabel, filePath));
        } catch {
        }
      } else if (entry.kind === "file" && entry.name.toLowerCase().endsWith(".md")) {
        if (entry.name.toLowerCase() === "skill.md") continue;
        const id = entry.name.replace(/\.md$/i, "");
        try {
          const { content } = await host2.readFile(`${sourcePath}/${entry.name}`);
          map2.set(id, skillFromContent2(content, id, sourceLabel, `${sourcePath}/${entry.name}`));
        } catch {
        }
      }
    }
    return true;
  }
  async function scanWithService(host2, directory) {
    if (!directory) return null;
    try {
      const response = await host2.serviceRequest({
        method: "POST",
        path: "/project-skills",
        body: JSON.stringify({ directory })
      });
      if (!response || response.status >= 400) return null;
      const data = JSON.parse(response.body);
      if (!data || data.ok === false || !Array.isArray(data.skills)) return null;
      return { skills: data.skills, unreadable: Array.isArray(data.unreadable) ? data.unreadable : [] };
    } catch {
      return null;
    }
  }
  async function discoverProjectSkills(host2, { config, bankPath, bankSkillIds, directory = null }) {
    const map2 = /* @__PURE__ */ new Map();
    const unreadable = [];
    const scanned = /* @__PURE__ */ new Set();
    const bankSource = `${bankPath}/skills`.replace(/\\/g, "/").replace(/\/+$/, "");
    for (const sourcePath of DEFAULT_SOURCES) {
      await scanSource(host2, sourcePath, sourcePath, map2);
      scanned.add(sourcePath);
    }
    const configured = Array.isArray(config?.skills) ? config.skills : [];
    for (const raw of configured) {
      if (typeof raw !== "string" || !raw.trim()) continue;
      const normalized = raw.trim().replace(/\\/g, "/").replace(/\/+$/, "");
      if (!normalized || /^https?:\/\//i.test(normalized)) continue;
      if (normalized === bankSource || normalized.endsWith("/opencode-skills/skills")) continue;
      let sourcePath = normalized;
      if (sourcePath.startsWith("./")) sourcePath = sourcePath.slice(2);
      if (scanned.has(sourcePath) || scanned.has(normalized)) continue;
      const ok = await scanSource(host2, sourcePath, normalized, map2);
      if (ok) scanned.add(sourcePath);
      else unreadable.push({ source: raw, reason: "sin acceso o ruta no encontrada" });
    }
    const viaService = await scanWithService(host2, directory);
    if (viaService) {
      for (const skill of viaService.skills) {
        if (!skill || typeof skill.id !== "string") continue;
        const existing = map2.get(skill.id);
        if (!existing) {
          map2.set(skill.id, skill);
        } else if (skill.source && existing.source && skill.source.startsWith(".opencode")) {
          map2.set(skill.id, skill);
        }
      }
      for (const item of viaService.unreadable) {
        if (!unreadable.some((u) => u.source === item.source)) unreadable.push(item);
      }
    }
    const external = [];
    const matched = [];
    for (const item of [...map2.values()].sort((a, b) => a.id.localeCompare(b.id))) {
      if (bankSkillIds.has(item.id)) matched.push({ ...item, bankSkill: true });
      else external.push(item);
    }
    return { external, matched, unreadable };
  }

  // src/application/import-service.js
  async function postService(host2, path, payload) {
    const response = await host2.serviceRequest({
      method: "POST",
      path,
      body: JSON.stringify(payload)
    });
    let data = null;
    try {
      data = JSON.parse(response.body);
    } catch {
      data = null;
    }
    if (!data) throw new Error(`Respuesta inv\xE1lida del servicio local (HTTP ${response.status})`);
    if (response.status >= 400 && data.ok !== false) {
      throw new Error(data.error || `Error del servicio local (HTTP ${response.status})`);
    }
    if (response.status >= 400 && data.ok === false && data.code !== "conflict") {
      throw new Error(data.error || `Error del servicio local (HTTP ${response.status})`);
    }
    return data;
  }
  async function inspectSkillViaService(host2, { directory, sourcePath, bankPath, id }) {
    return postService(host2, "/inspect-skill", {
      directory: directory || null,
      sourcePath,
      bankPath,
      id: id || null
    });
  }
  async function importSkillViaService(host2, { directory, sourcePath, bankPath, id, mode, overwrite = false }) {
    return postService(host2, "/import-skill", {
      directory: directory || null,
      sourcePath,
      bankPath,
      id: id || null,
      mode: mode === "move" ? "move" : "copy",
      overwrite: Boolean(overwrite)
    });
  }
  async function finalizeSkillMoveViaService(host2, { directory, sourcePath, bankPath, id, expectedChecksum }) {
    return postService(host2, "/finalize-skill-move", {
      directory: directory || null,
      sourcePath,
      bankPath,
      id: id || null,
      expectedChecksum: expectedChecksum || null
    });
  }
  async function rollbackImportedSkillViaService(host2, { bankPath, id, backupPath }) {
    return postService(host2, "/rollback-skill-import", {
      bankPath,
      id,
      backupPath: backupPath || null
    });
  }
  async function registerImportedSkill(host2, bankPath, result) {
    const catalogPath = `${bankPath}/catalog.json`;
    let text = '{\n  "skills": {}\n}\n';
    let existed = false;
    try {
      const { content } = await host2.readFile(catalogPath);
      text = content;
      existed = true;
    } catch (error) {
      if (error?.code !== "NOT_FOUND") throw error;
    }
    const errors = [];
    const parsed = parse2(text, errors, { allowTrailingComma: true, disallowComments: false });
    const valid = !errors.length && parsed && typeof parsed === "object" && !Array.isArray(parsed);
    if (existed && !valid) {
      throw new Error("catalog.json existe pero no es un JSONC v\xE1lido; no se sobrescribi\xF3 el cat\xE1logo.");
    }
    if (valid && parsed.skills !== void 0 && (!parsed.skills || typeof parsed.skills !== "object" || Array.isArray(parsed.skills))) {
      throw new Error("catalog.json tiene un campo \xABskills\xBB inv\xE1lido; no se sobrescribi\xF3 el cat\xE1logo.");
    }
    const baseText = valid ? text : '{\n  "skills": {}\n}\n';
    const existingSkills = valid && parsed.skills && typeof parsed.skills === "object" && !Array.isArray(parsed.skills) ? parsed.skills : {};
    const existing = existingSkills[result.id] && typeof existingSkills[result.id] === "object" ? existingSkills[result.id] : {};
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const license = result.license || existing.license || "unverified";
    const existingCredits = existing.credits && typeof existing.credits === "object" && !Array.isArray(existing.credits) ? existing.credits : {};
    const entry = {
      ...existing,
      category: existing.category || "imported",
      origin: "imported",
      license,
      credits: {
        ...existingCredits,
        source: result.sourceDir || result.sourceInput || existingCredits.source || "importada",
        note: `Copia de respaldo importada el ${now} (${result.mode === "move" ? "movida" : "copiada"}). Licencia detectada: ${license}. Verificar t\xE9rminos antes de redistribuir.`
      },
      tip: existing.tip || "",
      importedFrom: result.sourceDir || result.sourceInput || "",
      importedAt: now,
      importMode: result.mode,
      checksum: result.checksum || "",
      licenseFiles: Array.isArray(result.licenseFiles) ? result.licenseFiles : []
    };
    const options = { formattingOptions: { insertSpaces: true, tabSize: 2, eol: "\n" } };
    let nextText = baseText;
    if (!valid || !parsed.skills || typeof parsed.skills !== "object" || Array.isArray(parsed.skills)) {
      nextText = applyEdits(nextText, modify(nextText, ["skills"], {}, options));
    }
    nextText = applyEdits(nextText, modify(nextText, ["skills", result.id], entry, options));
    await host2.writeFile(catalogPath, nextText);
  }

  // src/application/usage-service.js
  var USAGE_DIR = "~/.opencode-skills-bank/usage";
  var PLUGIN_EVENTS_PATH = `${USAGE_DIR}/events-plugin.jsonl`;
  var EXT_EVENTS_PATH = `${USAGE_DIR}/events-extension.jsonl`;
  var BACKFILL_EVENTS_PATH = `${USAGE_DIR}/events-backfill.jsonl`;
  async function readUsageEvents(host2) {
    const events = [];
    const errors = [];
    for (const path of [EXT_EVENTS_PATH, BACKFILL_EVENTS_PATH, PLUGIN_EVENTS_PATH]) {
      try {
        const { content } = await host2.readFile(path);
        events.push(...parseEventLines(content));
      } catch (error) {
        if (error?.code !== "NOT_FOUND") errors.push(`${path}: ${error?.code || error?.message || error}`);
      }
    }
    return { events: dedupeEvents(events), errors };
  }
  async function appendExtensionEvent(host2, event) {
    let existing = [];
    try {
      const { content } = await host2.readFile(EXT_EVENTS_PATH);
      existing = parseEventLines(content);
    } catch (error) {
      if (error?.code !== "NOT_FOUND") throw error;
    }
    const kept = trimEvents([...existing, event]);
    const text = kept.map((item) => JSON.stringify(item)).join("\n") + (kept.length ? "\n" : "");
    await host2.writeFile(EXT_EVENTS_PATH, text);
  }
  async function clearUsageEvents(host2) {
    await host2.writeFile(EXT_EVENTS_PATH, "");
    await host2.writeFile(BACKFILL_EVENTS_PATH, "");
    await host2.writeFile(PLUGIN_EVENTS_PATH, "");
  }
  async function requestHistoryImport(host2, bankPath) {
    return host2.serviceRequest({
      method: "POST",
      path: "/backfill",
      body: JSON.stringify({ bankPath })
    });
  }

  // src/ui/i18n.js
  var MESSAGES = {
    es: {
      "lang.aria": "Idioma",
      "lang.auto": "Auto",
      "lang.es": "Espa\xF1ol",
      "lang.en": "English",
      "project.none": "Sin proyecto abierto",
      "common.confirm": "Confirmar",
      "common.cancel": "Cancelar",
      "common.retry": "Reintentar",
      "common.undo": "Deshacer",
      "common.active": "Activa",
      "common.inactive": "Inactiva",
      "common.loading": "Cargando\u2026",
      "category.others": "otros",
      "budget.ok": "\xD3ptimo",
      "budget.warn": "Cerca del l\xEDmite",
      "budget.bad": "Alto",
      "time.never": "nunca",
      "time.justNow": "hace un momento",
      "time.minutesAgo": "hace {count} min",
      "time.hoursAgo": "hace {count} h",
      "time.daysAgo": "hace {count} d",
      "topbar.refresh": "Recargar banco, proyecto y uso",
      "help.title": "\xBFC\xF3mo funciona?",
      "help.close": "Cerrar ayuda",
      "help.active.title": "Activa",
      "help.active.text": "OpenCode la anuncia al modelo; cuesta solo nombre + descripci\xF3n por sesi\xF3n y puede invocarse autom\xE1ticamente.",
      "help.inactive.title": "Inactiva",
      "help.inactive.text": "Se oculta al modelo con una regla <code>deny</code> para su ID: 0 tokens de sesi\xF3n.",
      "help.invoke.title": "Invocar",
      "help.invoke.text": "Lectura manual bajo demanda: coloca las instrucciones de la skill en el cuadro de chat sin enviarlas.",
      "help.note": "La extensi\xF3n escribe reglas expl\xEDcitas por ID para las skills gestionadas en <code>.opencode/opencode.json(c)</code>; conserva el resto de la configuraci\xF3n y no toca skills externas sin permiso. Archivo actual:",
      "bank.title": "Ruta del banco",
      "bank.close": "Cerrar ruta del banco",
      "bank.pathAria": "Ruta del banco de skills",
      "bank.save": "Guardar ruta",
      "bank.reload": "Recargar banco",
      "bank.hint": "Rutas soportadas: <code>~/Documents/opencode-skills</code> o <code>~/opencode-skills</code>. Debe contener <code>skills/</code>, <code>packages.json</code> y <code>catalog.json</code>.",
      "error.defaultTitle": "No se pudo completar la acci\xF3n",
      "error.technical": "Detalle t\xE9cnico",
      "projectNotice.title": "Sin proyecto abierto.",
      "projectNotice.body": "Abre un proyecto en OpenChamber para activar skills y guardar la configuraci\xF3n. Puedes explorar el banco y el uso de todos los proyectos.",
      "summary.aria": "Resumen de tokens",
      "summary.of": "de",
      "summary.active": "activas",
      "budget.aria": "Presupuesto de tokens por sesi\xF3n",
      "kpi.bankSummary": "Resumen del banco",
      "kpi.active": "Skills activas",
      "kpi.tokens": "Tokens por sesi\xF3n",
      "kpi.savings": "Ahorro estimado",
      "kpi.packages": "Paquetes",
      "tabs.sections": "Secciones",
      "tabs.views": "Vistas",
      "tabs.skills": "Skills",
      "tabs.packages": "Paquetes",
      "tabs.project": "Proyecto",
      "tabs.usage": "Uso",
      "packages.title": "Paquetes",
      "packages.hint": "Reemplazar cambia las skills del banco activas \xB7 A\xF1adir suma sin quitar \xB7 Quitar desvincula solo lo a\xF1adido por el paquete.",
      "list.aria": "Lista de skills",
      "list.ariaBank": "Skills del banco",
      "undo.title": "Restaura la activaci\xF3n y gesti\xF3n anteriores",
      "bulk.aria": "Acciones masivas",
      "bulk.menu": "Acciones masivas \u25BE",
      "bulk.activateVisible": "Activar visibles",
      "bulk.deactivateVisible": "Desactivar visibles",
      "bulk.deactivateAll": "Desactivar todas las activas",
      "search.placeholder": "Buscar por nombre, categor\xEDa o descripci\xF3n",
      "filter.categoryAria": "Filtrar por categor\xEDa",
      "sort.aria": "Ordenar skills",
      "sort.name": "ID (A\u2013Z)",
      "sort.tokens": "Tokens (mayor a menor)",
      "sort.active": "Activadas primero",
      "detail.aria": "Detalle de la skill",
      "detail.backAria": "Volver al listado",
      "detail.backTitle": "Volver",
      "detail.title": "Detalle",
      "confirm.title": "Confirmar",
      "toast.closeAria": "Cerrar notificaci\xF3n",
      "project.noneShort": "Sin proyecto abierto",
      "settings.applied": {
        one: "Configuraci\xF3n aplicada: {count} skill activa.",
        other: "Configuraci\xF3n aplicada: {count} skills activas."
      },
      "error.saveConfig": "No se pudo guardar la configuraci\xF3n del proyecto. No se aplic\xF3 ning\xFAn cambio.",
      "error.noProjectTitle": "Sin proyecto abierto",
      "error.noProjectBody": "Abre un proyecto para activar skills.",
      "bank.saved": "Ruta del banco guardada.",
      "bank.missingSkills": "No existe la carpeta {path}/skills. Cr\xE9ala con tus skills (packages.json y catalog.json son opcionales) o elige un banco existente.",
      "error.loadTitle": "No se pudo cargar el banco o la configuraci\xF3n",
      "history.imported": "Historial importado: {imported} eventos de {allowed} skills del banco.",
      "history.allSkills": "todas las",
      "history.noService": "El servicio local no est\xE1 aprobado o no est\xE1 disponible. Activa el permiso \xABEjecutar un servicio local\xBB en Configuraci\xF3n \u2192 Extensiones.",
      "history.importFailed": "No se pudo importar el historial: {error}",
      "usage.clearTitle": "\xBFBorrar el historial de uso?",
      "usage.clearBody": "Se eliminar\xE1n los registros locales de uso, incluido el historial importado.\nNo afecta a tus skills ni a su configuraci\xF3n.",
      "usage.clearConfirm": "Borrar historial",
      "usage.cleared": "Historial de uso borrado.",
      "usage.clearErrorTitle": "No se pudo borrar el historial de uso",
      "visible.alreadyActive": "Todas las skills visibles ya est\xE1n activas.",
      "visible.alreadyInactive": "Todas las skills visibles ya est\xE1n inactivas.",
      "visible.activated": {
        one: "{count} skill visible activada.",
        other: "{count} skills visibles activadas."
      },
      "visible.deactivated": {
        one: "{count} skill visible desactivada.",
        other: "{count} skills visibles desactivadas."
      },
      "allDeactivate.title": "\xBFDesactivar todas las skills activas?",
      "allDeactivate.body": {
        one: "Se desactivar\xE1 {count} skill (incluidas las externas gestionadas).\nCoste actual: {tokens} tok/sesi\xF3n.",
        other: "Se desactivar\xE1n {count} skills (incluidas las externas gestionadas).\nCoste actual: {tokens} tok/sesi\xF3n."
      },
      "allDeactivate.confirm": "Desactivar todas",
      "allDeactivate.success": "Todas las skills quedaron inactivas.",
      "undo.success": "Cambios deshechos.",
      "pkg.alreadyComplete": "El paquete \xAB{name}\xBB ya est\xE1 activo completo.",
      "pkg.replace.title": "\xBFReemplazar las skills activas del banco por \xAB{name}\xBB?",
      "pkg.replace.body": ({ removed, added, tokens: tokens2, before, delta, absDelta }) => `Se desactivar\xE1${removed === 1 ? "" : "n"} ${removed} skill${removed === 1 ? "" : "s"} del banco y se activar\xE1${added === 1 ? "" : "n"} ${added}.
Coste estimado: ${tokens2} tok/sesi\xF3n (antes ${before}; ${delta >= 0 ? "+" : "\u2212"}${absDelta}).
Las skills externas gestionadas no se modifican.`,
      "pkg.replace.confirm": "Reemplazar",
      "pkg.applied": "Paquete \xAB{name}\xBB aplicado.",
      "pkg.added": "Paquete \xAB{name}\xBB sumado.",
      "pkg.viewSkills": "Ver skills ({count})",
      "pkg.remove": "Quitar paquete",
      "pkg.removeHint": "Desvincula las skills a\xF1adidas por este paquete y conserva las que ya estaban activas antes de aplicarlo.",
      "pkg.remove.title": "\xBFQuitar el paquete \xAB{name}\xBB?",
      "pkg.remove.body": "Se desactivar\xE1n las skills vinculadas a este paquete que no estaban activas antes: {deactivated}.\nSe conservar\xE1n las skills que ya ten\xEDas antes de aplicar el paquete: {preserved}.",
      "pkg.remove.confirm": "Quitar paquete",
      "pkg.removed": "Paquete \xAB{name}\xBB quitado.",
      "pkg.noneItems": "ninguna",
      "external.permitToast": "Gesti\xF3n permitida para \xAB{id}\xBB. Queda inactiva (0 tokens); act\xEDvala con el switch.",
      "external.revoke.title": "\xBFDejar de gestionar \xAB{id}\xBB?",
      "external.revoke.body": "Se quitar\xE1n sus reglas allow/deny y dejar\xE1 de estar activa desde Skills Bank. La skill volver\xE1 a quedar disponible por defecto fuera del control del banco.\nNo se borra ning\xFAn archivo de la skill.",
      "external.revoke.confirm": "Dejar de gestionar",
      "external.revoke.success": "\xAB{id}\xBB ya no es gestionada por Skills Bank.",
      "invoke.noProject": "Abre un proyecto y una sesi\xF3n para invocar una skill.",
      "invoke.header": '[Skill "{id}" invocada bajo demanda desde el banco personal]\nDirectorio base de esta skill: {dir}\nUsa ese directorio como base para cualquier archivo relativo referenciado por la skill.\n\n',
      "invoke.tooLong": "Lee y aplica las instrucciones completas de la skill desde:\n{file}\n\nResumen/descripci\xF3n: {description}",
      "invoke.toast": "Invocaci\xF3n de \xAB{id}\xBB colocada en el chat. Pulsa enviar para aplicarla.",
      "invoke.errorTitle": "No se pudo invocar la skill",
      "copy.idSuccess": "ID copiado: {id}",
      "copy.idError": "No se pudo copiar: {error}",
      "usage.skillMissing": "\xAB{id}\xBB ya no est\xE1 en el banco actual.",
      "report.title": "Skills Bank \u2014 Informe de uso",
      "report.period": "Periodo: \xFAltimos {days} d\xEDas",
      "report.scope": "Alcance: {scope}",
      "report.filter": "Filtro: {filter}",
      "report.none": "ninguno",
      "report.invocations": "Invocaciones: {total} ({auto} auto \xB7 {manual} manual)",
      "report.tokens": "Tokens estimados por uso: {tokens}",
      "report.ranking": "Ranking de uso:",
      "report.empty": "  (sin registros en el periodo)",
      "report.line": ({ index, id, total, auto, manual, tokens: tokens2, last }) => `${index}. ${id} \u2014 ${total} uso${total === 1 ? "" : "s"} (${auto} auto, ${manual} manual) \xB7 ${tokens2} tok est. \xB7 \xFAltima ${last}`,
      "report.more": "\u2026 y {count} skills m\xE1s.",
      "report.copied": "Informe de uso copiado al portapapeles.",
      "report.copyError": "No se pudo copiar el informe: {error}",
      "scope.project": "Proyecto actual",
      "scope.all": "Todos los proyectos",
      "import.title": "Importar skill al banco",
      "import.desc": "Copia la carpeta completa de la skill (SKILL.md, referencias, scripts, assets y licencias) al banco y la registra en <code>catalog.json</code>. El original no se toca si eliges \u201CSolo copiar\u201D.",
      "import.sourceLabel": "Ruta de la skill (carpeta o <code>SKILL.md</code>)",
      "import.sourcePlaceholder": ".opencode/skills/mi-skill o C:\\ruta\\mi-skill",
      "import.idLabel": 'ID en el banco <span class="muted">(opcional)</span>',
      "import.idPlaceholder": "se detecta del nombre de la carpeta",
      "import.modeLabel": "Modo de importaci\xF3n",
      "import.modeCopy": "Solo copiar (recomendado)",
      "import.modeMove": "Mover y quitar del proyecto",
      "import.cancel": "Cancelar",
      "import.review": "Revisar",
      "import.reviewing": "Revisando\u2026",
      "import.confirm": "Importar al banco",
      "import.importing": "Importando\u2026",
      "import.sourceRequired": "Indica la ruta de la carpeta de la skill o de su SKILL.md.",
      "import.relativeNeedsProject": "Sin proyecto abierto indica una ruta absoluta o que empiece por ~/ (no se pueden resolver rutas relativas).",
      "import.moveUnavailable": "No se puede mover esta skill; usa Solo copiar.",
      "import.moveReasonLink": "El origen es o pasa por un enlace/junction; solo se permite copiar.",
      "import.moveReasonRoot": "No se puede mover una ra\xEDz de disco.",
      "import.moveReasonUnverified": "No se pudo verificar la ruta real del origen; usa Solo copiar.",
      "import.confirmOrigin": "Origen: {value}",
      "import.confirmTarget": "Destino: {value}",
      "import.confirmMode": "Modo: {value}",
      "import.modeCopyLong": "Solo copiar (el origen se conserva)",
      "import.modeMoveLong": "Mover y quitar el origen tras verificar la copia",
      "import.confirmContent": {
        one: "Contenido: {count} archivo \xB7 {size}",
        other: "Contenido: {count} archivos \xB7 {size}"
      },
      "import.confirmLicense": "Licencia detectada: {value}",
      "import.existingBackup": "Ya existe una skill con ese ID: se guardar\xE1 un backup en .backups antes de reemplazarla.",
      "import.outsideProject": "El origen est\xE1 fuera del proyecto actual: la carpeta original se eliminar\xE1 tras verificar la copia.",
      "import.replaceTitle": "\xBFReemplazar \xAB{id}\xBB en el banco?",
      "import.importTitle": "\xBFImportar \xAB{id}\xBB al banco?",
      "import.actionReplace": "Reemplazar",
      "import.actionMove": "Mover al banco",
      "import.actionImport": "Importar al banco",
      "import.conflictTitle": "\xBFReemplazar \xAB{id}\xBB?",
      "import.conflictBody": "Ya existe una skill \xAB{id}\xBB en el banco.\nSe guardar\xE1 una copia de seguridad en .backups antes de reemplazarla y no se puede deshacer desde el panel.",
      "import.failed": "No se pudo importar la skill al banco.",
      "import.rollbackReason": "No se pudo quitar el origen.",
      "import.catalogRollback": "No se pudo registrar la skill en catalog.json; se revirti\xF3 la copia en el banco: {error}",
      "import.moveWarning": " La skill qued\xF3 en el banco, pero no se pudo quitar el origen: {error}",
      "import.successCopied": "Skill \xAB{id}\xBB copiada al banco{backup}.",
      "import.successMoved": "Skill \xAB{id}\xBB movida al banco{backup}.",
      "import.backupSuffix": " (con backup de la versi\xF3n anterior)",
      "import.successWarning": "Skill \xAB{id}\xBB copiada al banco.{warning}",
      "import.previewId": "ID destino",
      "import.previewOrigin": "Origen",
      "import.previewTarget": "Destino",
      "import.previewContent": "Contenido",
      "import.previewLicense": "Licencia",
      "import.previewDescription": "Descripci\xF3n",
      "import.previewCost": "Coste estimado",
      "import.previewConflict": "Conflicto",
      "import.previewConflictText": "Ya existe una skill con ese ID; se pedir\xE1 confirmaci\xF3n para reemplazarla con backup.",
      "import.previewMove": "Mover y quitar",
      "import.previewMoveOutside": "Disponible: el origen est\xE1 fuera del proyecto y se eliminar\xE1 la carpeta original tras verificar la copia.",
      "import.previewMoveInside": "Disponible: se copiar\xE1 y se eliminar\xE1 la carpeta original del proyecto tras verificar la copia.",
      "import.previewMoveUnavailable": "No disponible: {reason}",
      "import.filesCount": {
        one: "{count} archivo \xB7 {size}",
        other: "{count} archivos \xB7 {size}"
      },
      "import.previewFiles": "Archivos: {files}{more}",
      "loading.bank": "Cargando banco\u2026",
      "loading.short": "Cargando\u2026",
      "kpi.activeOf": "{active} de {total}",
      "kpi.inProject": "en este proyecto",
      "kpi.inProjectExternal": {
        one: "en este proyecto \xB7 {count} externa gestionada",
        other: "en este proyecto \xB7 {count} externas gestionadas"
      },
      "kpi.noProject": "sin proyecto abierto",
      "kpi.tokensTarget": "Objetivo: \u22641.000 tok/sesi\xF3n (m\xE1x. 2.000)",
      "meter.ariaValue": "{tokens} de {budget} tok/sesi\xF3n ({label})",
      "kpi.savingsSub": {
        one: "frente a {total} del banco \xB7 {count} inactiva",
        other: "frente a {total} del banco \xB7 {count} inactivas"
      },
      "kpi.packagesSub": "{inUse} de {total} con skills activas",
      "compact.tokens": "{tokens} tok/sesi\xF3n",
      "compact.savings": "ahorro estimado {savings} \xB7 frente a {total}",
      "bankBtnTitle": "Ruta del banco: {path}",
      "filters.all": "Todas {count}",
      "filters.active": "Activas {count}",
      "filters.inactive": "Inactivas {count}",
      "category.all": "Todas las categor\xEDas",
      "controls.activateVisible": "Activar visibles ({count})",
      "controls.deactivateVisible": "Desactivar visibles ({count})",
      "controls.deactivateAll": "Desactivar todas las activas ({count})",
      "pkg.appliedStatus": "Aplicado",
      "pkg.noValidStatus": "Sin skills v\xE1lidas",
      "pkg.noValidDesc": "Este paquete no contiene IDs presentes en el banco.",
      "pkg.noDescription": "Sin descripci\xF3n.",
      "pkg.coverageAria": "Cobertura de {name}",
      "pkg.replace": "Reemplazar",
      "pkg.replaceTitle": "Este paquete ya est\xE1 activo completo",
      "pkg.replaceUnavailable": "Sin skills v\xE1lidas",
      "pkg.replaceHint": "Reemplaza las skills del banco activas por las de este paquete",
      "pkg.add": "A\xF1adir",
      "pkg.addHint": "Suma las skills de este paquete a las activas",
      "pkg.none": "Sin packages.json en el banco.",
      "list.countSame": "{total} skills",
      "list.countFiltered": "{filtered} de {total} skills",
      "list.noResults": "Sin resultados",
      "list.noResultsFor": " para \xAB{query}\xBB",
      "list.noMatches": "Ninguna skill coincide{forQuery} con los filtros actuales.",
      "list.clearFilters": "Limpiar b\xFAsqueda y filtros",
      "list.emptyTitle": "Este banco a\xFAn no tiene skills",
      "list.emptyText": "Revisa que la ruta contenga skills/, packages.json y catalog.json.",
      "list.reviewBank": "Revisar ruta del banco",
      "badge.noDescription": "sin descripci\xF3n",
      "badge.checkFrontmatter": "Revisa el frontmatter de esta skill",
      "list.noDescription": "(sin descripci\xF3n)",
      "switch.activateAria": "Activar {id}",
      "switch.deactivateAria": "Desactivar {id}",
      "switch.activeTitle": "Activa: visible para el modelo",
      "switch.inactiveTitle": "Inactiva: oculta al modelo (0 tokens)",
      "detail.select": "Selecciona una skill para ver su detalle y su SKILL.md.",
      "detail.cost": "{desc}/sesi\xF3n \xB7 cuerpo {body}",
      "detail.costTitle": "Coste estimado de nombre + descripci\xF3n por sesi\xF3n y del cuerpo al invocarla",
      "detail.missingDescription": "Esta skill no tiene descripci\xF3n en el frontmatter; no se anunciar\xE1 correctamente al modelo.",
      "detail.longDescription": "La descripci\xF3n supera 1024 caracteres; OpenCode podr\xEDa omitirla o fallar al cargarla.",
      "detail.usage": {
        one: "1 invocaci\xF3n \xB7 {last}",
        other: "{count} invocaciones \xB7 {last}"
      },
      "detail.noUsage": "Sin registros de uso",
      "detail.category": "Categor\xEDa",
      "detail.license": "Licencia",
      "detail.origin": "Origen",
      "detail.tip": "Tip",
      "detail.path": "Ruta",
      "detail.invoking": "Invocando\u2026",
      "detail.invoke": "Invocar en el chat",
      "detail.invokeTitle": "Coloca las instrucciones de esta skill en el cuadro de chat sin enviarlas",
      "detail.copyId": "Copiar ID",
      "detail.hintActive": "Activa: el modelo puede cargarla sola (~{tokens} tok/sesi\xF3n). \xABInvocar\xBB la carga manualmente en el chat.",
      "detail.hintInactive": "Inactiva: 0 tokens y oculta al modelo. \xABInvocar\xBB coloca sus instrucciones en el cuadro de chat sin enviarlas.",
      "detail.preview": "Vista previa \xB7 SKILL.md",
      "detail.loadingPreview": "Cargando SKILL.md...",
      "project.importFromPath": "Importar desde ruta\u2026",
      "project.importFromPathTitle": "Copia o mueve una skill al banco desde una carpeta o SKILL.md",
      "project.noProject": "Abre un proyecto para detectar sus skills y cruzarlas con el banco.",
      "project.externalBanner": {
        one: "{count} skill del proyecto fuera de tu banco",
        other: "{count} skills del proyecto fuera de tu banco"
      },
      "project.allAuthorized": "Todas las skills externas detectadas est\xE1n autorizadas",
      "project.externalManageBody": "Puedes autorizar a Skills Bank para gestionar su visibilidad y consumo. Al permitirlo quedan inactivas (0 tokens) hasta que las actives con su switch. Gestionar solo a\xF1ade/quita reglas de permiso; no modifica archivos.",
      "project.externalManagedBody": "Cada skill gestionada se controla con su switch; las no gestionadas no se tocan.",
      "project.matchedBanner": {
        one: "{count} skill del proyecto ya est\xE1 en tu banco",
        other: "{count} skills del proyecto ya est\xE1n en tu banco"
      },
      "project.matchedBody": "Se detectaron en las fuentes del proyecto y est\xE1n cubiertas por Skills Bank. Su estado Activa/Inactiva se controla desde Skills o desde el detalle.",
      "project.noneTitle": "Sin skills del proyecto detectadas",
      "project.noneBody": "Se revisaron .opencode/skills, .claude/skills, .agents/skills y las rutas locales configuradas.",
      "project.externalSection": "Skills del proyecto fuera del banco ({count})",
      "project.managed": "Gestionada",
      "project.unmanaged": "Sin gestionar",
      "project.tokenPerSession": "{tokens} tok/sesi\xF3n",
      "project.sourceMeta": "{path} \xB7 {tokens} tok de cuerpo",
      "project.saveToBank": "Guardar en el banco",
      "project.saveToBankTitle": "Copia esta skill al banco personal y reg\xEDstrala en catalog.json",
      "project.revoke": "Dejar de gestionar",
      "project.revokeTitle": "Quita las reglas de permiso de esta skill y olvida el consentimiento",
      "project.untouchedNote": "No se toca hasta que lo permitas. Quedar\xE1 inactiva (0 tokens) al gestionarla.",
      "project.permit": "Permitir gesti\xF3n",
      "project.permitTitle": "Permite a Skills Bank gestionar {id}; no se activar\xE1 autom\xE1ticamente",
      "project.matchedSection": "Tambi\xE9n en tu banco ({count}) \xB7 mostrar/ocultar",
      "project.matchedNote": "Estas skills existen en el proyecto y en el banco; las reglas de Skills Bank controlan su ID desde el banco.",
      "project.inBank": "En banco",
      "project.unreadableSection": "Fuentes no legibles ({count})",
      "project.reasonUnreadable": "sin acceso o ruta no encontrada",
      "usage.periodAria": "Periodo de uso",
      "usage.lastDays": "\xDAltimos {days} d\xEDas",
      "usage.scopeAria": "Alcance de uso",
      "usage.import": "Importar historial",
      "usage.importTitle": "Lee la base local de OpenCode e importa las llamadas hist\xF3ricas a skills del banco",
      "usage.clear": "Borrar historial",
      "usage.clearTitleAttr": "Elimina el historial local de uso (no afecta a las skills)",
      "usage.copy": "Copiar informe",
      "usage.copyTitle": "Copia un resumen en texto del uso del periodo y filtro actuales",
      "usage.filterActive": "Filtro activo: {label}",
      "usage.removeFilter": "Quitar filtro",
      "usage.errors": "No se pudo leer parte del historial local: {errors}",
      "usage.dayFilter": "D\xEDa {day}",
      "day.0": "Lun",
      "day.1": "Mar",
      "day.2": "Mi\xE9",
      "day.3": "Jue",
      "day.4": "Vie",
      "day.5": "S\xE1b",
      "day.6": "Dom",
      "usage.cardInvocations": "Invocaciones",
      "usage.cardTopSkill": "Skill m\xE1s usada",
      "usage.cardUnused": "Activas sin uso",
      "usage.cardTopSub": {
        one: "{count} uso \xB7 {tokens} tok est.",
        other: "{count} usos \xB7 {tokens} tok est."
      },
      "usage.cardNoRecords": "sin registros en el periodo",
      "usage.cardUnusedSave": "ahorrar\xEDas {tokens}/sesi\xF3n",
      "usage.cardUnusedNone": "sin skills activas sin uso",
      "usage.noLoadsFiltered": "Sin invocaciones en {label}",
      "usage.noLoadsFilteredHint": "Prueba con otra celda o d\xEDa, o quita el filtro para ver todo el periodo.",
      "usage.noLoadsTitle": "A\xFAn no hay invocaciones en este periodo",
      "usage.step1": "Invoca una skill desde su detalle para registrarla siempre.",
      "usage.step2": "Instala el plugin (permiso \xABA\xF1adir un plugin a OpenCode\xBB) para registrar cargas autom\xE1ticas.",
      "usage.step3": "Importa el historial anterior si ya usabas skills.",
      "usage.suggestions": "Sugerencias",
      "usage.unusedInsightTitle": {
        one: "{count} skill activa sin uso en {days} d\xEDas: ",
        other: "{count} skills activas sin uso en {days} d\xEDas: "
      },
      "usage.unusedInsightBody": {
        one: "Podr\xEDas desactivarla para ahorrar ~{tokens} tokens/sesi\xF3n.",
        other: "Podr\xEDas desactivarlas para ahorrar ~{tokens} tokens/sesi\xF3n."
      },
      "usage.deactivateUnused": "Desactivar sin uso",
      "usage.deactivateUnusedTitle": "\xBFDesactivar las skills activas sin uso?",
      "usage.deactivateUnusedBody": {
        one: "Se desactivar\xE1 {count} skill activa sin uso: {ids}.\nAhorro estimado: {tokens} tok/sesi\xF3n.",
        other: "Se desactivar\xE1n {count} skills activas sin uso: {ids}.\nAhorro estimado: {tokens} tok/sesi\xF3n."
      },
      "usage.deactivateUnusedConfirm": "Desactivar",
      "usage.deactivatedUnused": {
        one: "Desactivada {count} skill sin uso.",
        other: "Desactivadas {count} skills sin uso."
      },
      "usage.manualInsightTitle": "Uso manual en skills inactivas: ",
      "usage.manualInsightBody": "Podr\xEDas activarlas si las usas con frecuencia.",
      "usage.activateThese": "Activar estas",
      "usage.activatedManual": {
        one: "Activada {count} skill con uso manual.",
        other: "Activadas {count} skills con uso manual."
      },
      "usage.rankingTitle": "Ranking de uso",
      "usage.rankingHint": "Toca una skill para abrir su detalle.",
      "usage.openDetailTitle": "Abrir detalle de {id}",
      "usage.rankMeta": {
        one: "{count} uso \xB7 {tokens} tok \xB7 {last}",
        other: "{count} usos \xB7 {tokens} tok \xB7 {last}"
      },
      "usage.moreRanking": "Mostrando {shown} de {total} skills usadas.",
      "usage.heatTitle": "\xBFEn qu\xE9 momentos? (hora local)",
      "usage.heatSummary": {
        one: "Mayor actividad: {day} {hour}:00 \xB7 {count} uso",
        other: "Mayor actividad: {day} {hour}:00 \xB7 {count} usos"
      },
      "usage.noActivity": "Sin actividad en el periodo",
      "usage.heatHint": "Toca una celda para filtrar el uso por d\xEDa y hora.",
      "usage.heatAria": "Mapa de calor de uso por d\xEDa y hora. {summary}",
      "usage.cellTitle": {
        one: "{slot} \xB7 {count} uso",
        other: "{slot} \xB7 {count} usos"
      },
      "usage.cellAria": {
        one: "{slot}: {count} uso. Toca para filtrar.",
        other: "{slot}: {count} usos. Toca para filtrar."
      },
      "usage.less": "Menos ",
      "usage.more": " M\xE1s",
      "usage.trendTitleLong": "Tendencia \xB7 \xFAltimos {shown} d\xEDas (del periodo de {days})",
      "usage.trendTitle": "Tendencia \xB7 \xFAltimos {days} d\xEDas",
      "usage.trendHint": "Toca un d\xEDa para filtrar el uso por fecha.",
      "usage.trendColTitle": {
        one: "{day} \xB7 {count} uso",
        other: "{day} \xB7 {count} usos"
      },
      "usage.trendColAria": {
        one: "{day}: {count} uso. Toca para filtrar por d\xEDa.",
        other: "{day}: {count} usos. Toca para filtrar por d\xEDa."
      },
      "usage.trendPeak": {
        one: "Pico: {day} ({count} uso) \xB7 Total: {total}",
        other: "Pico: {day} ({count} usos) \xB7 Total: {total}"
      },
      "usage.trendNone": "Sin uso en el periodo.",
      "usage.privacyTitle": "Privacidad y retenci\xF3n",
      "usage.privacyBody": "Historial local en ~/.opencode-skills-bank/usage: solo IDs de skill, hora, proyecto, sesi\xF3n y origen; nunca prompts ni contenido. Retenci\xF3n de eventos nuevos: 90 d\xEDas; el historial importado se conserva. El historial anterior se importa con \xABImportar historial\xBB."
    },
    en: {
      "lang.aria": "Language",
      "lang.auto": "Auto",
      "lang.es": "Espa\xF1ol",
      "lang.en": "English",
      "project.none": "No project open",
      "common.confirm": "Confirm",
      "common.cancel": "Cancel",
      "common.retry": "Retry",
      "common.undo": "Undo",
      "common.active": "Active",
      "common.inactive": "Inactive",
      "common.loading": "Loading\u2026",
      "category.others": "others",
      "budget.ok": "Optimal",
      "budget.warn": "Near limit",
      "budget.bad": "High",
      "time.never": "never",
      "time.justNow": "just now",
      "time.minutesAgo": "{count} min ago",
      "time.hoursAgo": "{count} h ago",
      "time.daysAgo": "{count} d ago",
      "topbar.refresh": "Reload bank, project and usage",
      "help.title": "How does it work?",
      "help.close": "Close help",
      "help.active.title": "Active",
      "help.active.text": "OpenCode advertises it to the model; it costs only name + description per session and can be invoked automatically.",
      "help.inactive.title": "Inactive",
      "help.inactive.text": "Hidden from the model with a <code>deny</code> rule for its ID: 0 session tokens.",
      "help.invoke.title": "Invoke",
      "help.invoke.text": "Manual on-demand read: puts the skill instructions into the chat box without sending them.",
      "help.note": "The extension writes explicit per-ID rules for managed skills in <code>.opencode/opencode.json(c)</code>; it keeps the rest of the configuration and never touches external skills without permission. Current file:",
      "bank.title": "Bank path",
      "bank.close": "Close bank path",
      "bank.pathAria": "Skills bank path",
      "bank.save": "Save path",
      "bank.reload": "Reload bank",
      "bank.hint": "Supported paths: <code>~/Documents/opencode-skills</code> or <code>~/opencode-skills</code>. It must contain <code>skills/</code>, <code>packages.json</code> and <code>catalog.json</code>.",
      "error.defaultTitle": "Could not complete the action",
      "error.technical": "Technical details",
      "projectNotice.title": "No project open.",
      "projectNotice.body": "Open a project in OpenChamber to activate skills and save configuration. You can still browse the bank and usage across all projects.",
      "summary.aria": "Token summary",
      "summary.of": "of",
      "summary.active": "active",
      "budget.aria": "Token budget per session",
      "kpi.bankSummary": "Bank summary",
      "kpi.active": "Active skills",
      "kpi.tokens": "Tokens per session",
      "kpi.savings": "Estimated savings",
      "kpi.packages": "Packages",
      "tabs.sections": "Sections",
      "tabs.views": "Views",
      "tabs.skills": "Skills",
      "tabs.packages": "Packages",
      "tabs.project": "Project",
      "tabs.usage": "Usage",
      "packages.title": "Packages",
      "packages.hint": "Replace swaps the active bank skills \xB7 Add includes them without removing any \xB7 Remove unlinks only what the package added.",
      "list.aria": "Skills list",
      "list.ariaBank": "Bank skills",
      "undo.title": "Restores the previous activation and management state",
      "bulk.aria": "Bulk actions",
      "bulk.menu": "Bulk actions \u25BE",
      "bulk.activateVisible": "Activate visible",
      "bulk.deactivateVisible": "Deactivate visible",
      "bulk.deactivateAll": "Deactivate all active",
      "search.placeholder": "Search by name, category or description",
      "filter.categoryAria": "Filter by category",
      "sort.aria": "Sort skills",
      "sort.name": "ID (A\u2013Z)",
      "sort.tokens": "Tokens (high to low)",
      "sort.active": "Active first",
      "detail.aria": "Skill details",
      "detail.backAria": "Back to list",
      "detail.backTitle": "Back",
      "detail.title": "Details",
      "confirm.title": "Confirm",
      "toast.closeAria": "Dismiss notification",
      "project.noneShort": "No project open",
      "settings.applied": {
        one: "Settings applied: {count} active skill.",
        other: "Settings applied: {count} active skills."
      },
      "error.saveConfig": "Could not save the project configuration. No changes were applied.",
      "error.noProjectTitle": "No project open",
      "error.noProjectBody": "Open a project to activate skills.",
      "bank.saved": "Bank path saved.",
      "bank.missingSkills": "Folder {path}/skills does not exist. Create it with your skills (packages.json and catalog.json are optional) or choose an existing bank.",
      "error.loadTitle": "Could not load the bank or configuration",
      "history.imported": "History imported: {imported} events from {allowed} bank skills.",
      "history.allSkills": "all",
      "history.noService": "The local service is not approved or unavailable. Enable the \u201CRun a local service\u201D permission in Settings \u2192 Extensions.",
      "history.importFailed": "Could not import history: {error}",
      "usage.clearTitle": "Clear usage history?",
      "usage.clearBody": "Local usage records will be deleted, including imported history.\nYour skills and their configuration are not affected.",
      "usage.clearConfirm": "Clear history",
      "usage.cleared": "Usage history cleared.",
      "usage.clearErrorTitle": "Could not clear usage history",
      "visible.alreadyActive": "All visible skills are already active.",
      "visible.alreadyInactive": "All visible skills are already inactive.",
      "visible.activated": {
        one: "{count} visible skill activated.",
        other: "{count} visible skills activated."
      },
      "visible.deactivated": {
        one: "{count} visible skill deactivated.",
        other: "{count} visible skills deactivated."
      },
      "allDeactivate.title": "Deactivate all active skills?",
      "allDeactivate.body": {
        one: "{count} skill will be deactivated (including managed external skills).\nCurrent cost: {tokens} tok/session.",
        other: "{count} skills will be deactivated (including managed external skills).\nCurrent cost: {tokens} tok/session."
      },
      "allDeactivate.confirm": "Deactivate all",
      "allDeactivate.success": "All skills are now inactive.",
      "undo.success": "Changes undone.",
      "pkg.alreadyComplete": "Package \u201C{name}\u201D is already fully active.",
      "pkg.replace.title": "Replace active bank skills with \u201C{name}\u201D?",
      "pkg.replace.body": ({ removed, added, tokens: tokens2, before, delta, absDelta }) => `${removed} bank skill${removed === 1 ? "" : "s"} will be deactivated and ${added} activated.
Estimated cost: ${tokens2} tok/session (before ${before}; ${delta >= 0 ? "+" : "\u2212"}${absDelta}).
Managed external skills are not modified.`,
      "pkg.replace.confirm": "Replace",
      "pkg.applied": "Package \u201C{name}\u201D applied.",
      "pkg.added": "Package \u201C{name}\u201D added.",
      "pkg.viewSkills": "View skills ({count})",
      "pkg.remove": "Remove package",
      "pkg.removeHint": "Unlinks the skills added by this package while keeping those already active before applying it.",
      "pkg.remove.title": "Remove package \u201C{name}\u201D?",
      "pkg.remove.body": "Skills linked to this package that were not active before will be deactivated: {deactivated}.\nSkills that were already active before applying the package will be preserved: {preserved}.",
      "pkg.remove.confirm": "Remove package",
      "pkg.removed": "Package \u201C{name}\u201D removed.",
      "pkg.noneItems": "none",
      "external.permitToast": "Management allowed for \u201C{id}\u201D. It stays inactive (0 tokens); turn it on with its switch.",
      "external.revoke.title": "Stop managing \u201C{id}\u201D?",
      "external.revoke.body": "Its allow/deny rules will be removed and it will no longer be active from Skills Bank. The skill will be available by default again, outside the bank's control.\nNo skill files are deleted.",
      "external.revoke.confirm": "Stop managing",
      "external.revoke.success": "\u201C{id}\u201D is no longer managed by Skills Bank.",
      "invoke.noProject": "Open a project and a session to invoke a skill.",
      "invoke.header": '[Skill "{id}" invoked on demand from the personal bank]\nBase directory for this skill: {dir}\nUse that directory as the base for any relative file referenced by the skill.\n\n',
      "invoke.tooLong": "Read and apply the full skill instructions from:\n{file}\n\nSummary/description: {description}",
      "invoke.toast": "\u201C{id}\u201D invocation placed in the chat. Press send to apply it.",
      "invoke.errorTitle": "Could not invoke the skill",
      "copy.idSuccess": "ID copied: {id}",
      "copy.idError": "Could not copy: {error}",
      "usage.skillMissing": "\u201C{id}\u201D is no longer in the current bank.",
      "report.title": "Skills Bank \u2014 Usage report",
      "report.period": "Period: last {days} days",
      "report.scope": "Scope: {scope}",
      "report.filter": "Filter: {filter}",
      "report.none": "none",
      "report.invocations": "Invocations: {total} ({auto} auto \xB7 {manual} manual)",
      "report.tokens": "Estimated tokens per use: {tokens}",
      "report.ranking": "Usage ranking:",
      "report.empty": "  (no records in the period)",
      "report.line": ({ index, id, total, auto, manual, tokens: tokens2, last }) => `${index}. ${id} \u2014 ${total} use${total === 1 ? "" : "s"} (${auto} auto, ${manual} manual) \xB7 ${tokens2} est. tok \xB7 last ${last}`,
      "report.more": "\u2026 and {count} more skills.",
      "report.copied": "Usage report copied to clipboard.",
      "report.copyError": "Could not copy the report: {error}",
      "scope.project": "Current project",
      "scope.all": "All projects",
      "import.title": "Import skill to bank",
      "import.desc": "Copies the full skill folder (SKILL.md, references, scripts, assets and licenses) to the bank and registers it in <code>catalog.json</code>. The original is untouched if you choose \u201CCopy only\u201D.",
      "import.sourceLabel": "Skill path (folder or <code>SKILL.md</code>)",
      "import.sourcePlaceholder": ".opencode/skills/my-skill or C:\\path\\my-skill",
      "import.idLabel": 'Bank ID <span class="muted">(optional)</span>',
      "import.idPlaceholder": "detected from the folder name",
      "import.modeLabel": "Import mode",
      "import.modeCopy": "Copy only (recommended)",
      "import.modeMove": "Move and remove from project",
      "import.cancel": "Cancel",
      "import.review": "Review",
      "import.reviewing": "Checking\u2026",
      "import.confirm": "Import to bank",
      "import.importing": "Importing\u2026",
      "import.sourceRequired": "Enter the path to the skill folder or its SKILL.md.",
      "import.relativeNeedsProject": "With no project open, enter an absolute path or one starting with ~/ (relative paths cannot be resolved).",
      "import.moveUnavailable": "This skill cannot be moved; use Copy only.",
      "import.moveReasonLink": "The source is or goes through a link/junction; only copying is allowed.",
      "import.moveReasonRoot": "A drive root cannot be moved.",
      "import.moveReasonUnverified": "Could not verify the source's real path; use Copy only.",
      "import.confirmOrigin": "Source: {value}",
      "import.confirmTarget": "Target: {value}",
      "import.confirmMode": "Mode: {value}",
      "import.modeCopyLong": "Copy only (the source is kept)",
      "import.modeMoveLong": "Move and remove the source after verifying the copy",
      "import.confirmContent": {
        one: "Content: {count} file \xB7 {size}",
        other: "Content: {count} files \xB7 {size}"
      },
      "import.confirmLicense": "Detected license: {value}",
      "import.existingBackup": "A skill with that ID already exists: a backup will be saved in .backups before replacing it.",
      "import.outsideProject": "The source is outside the current project: the original folder will be removed after verifying the copy.",
      "import.replaceTitle": "Replace \u201C{id}\u201D in the bank?",
      "import.importTitle": "Import \u201C{id}\u201D to the bank?",
      "import.actionReplace": "Replace",
      "import.actionMove": "Move to bank",
      "import.actionImport": "Import to bank",
      "import.conflictTitle": "Replace \u201C{id}\u201D?",
      "import.conflictBody": "A skill \u201C{id}\u201D already exists in the bank.\nA backup will be saved in .backups before replacing it and it cannot be undone from the panel.",
      "import.failed": "Could not import the skill to the bank.",
      "import.rollbackReason": "Could not remove the source.",
      "import.catalogRollback": "Could not register the skill in catalog.json; the bank copy was rolled back: {error}",
      "import.moveWarning": " The skill is in the bank, but the source could not be removed: {error}",
      "import.successCopied": "Skill \u201C{id}\u201D copied to the bank{backup}.",
      "import.successMoved": "Skill \u201C{id}\u201D moved to the bank{backup}.",
      "import.backupSuffix": " (with a backup of the previous version)",
      "import.successWarning": "Skill \u201C{id}\u201D copied to the bank.{warning}",
      "import.previewId": "Target ID",
      "import.previewOrigin": "Source",
      "import.previewTarget": "Target",
      "import.previewContent": "Content",
      "import.previewLicense": "License",
      "import.previewDescription": "Description",
      "import.previewCost": "Estimated cost",
      "import.previewConflict": "Conflict",
      "import.previewConflictText": "A skill with that ID already exists; you will be asked to confirm replacing it with a backup.",
      "import.previewMove": "Move and remove",
      "import.previewMoveOutside": "Available: the source is outside the project and the original folder will be deleted after verifying the copy.",
      "import.previewMoveInside": "Available: the folder will be copied and the original project folder deleted after verifying the copy.",
      "import.previewMoveUnavailable": "Unavailable: {reason}",
      "import.filesCount": {
        one: "{count} file \xB7 {size}",
        other: "{count} files \xB7 {size}"
      },
      "import.previewFiles": "Files: {files}{more}",
      "loading.bank": "Loading bank\u2026",
      "loading.short": "Loading\u2026",
      "kpi.activeOf": "{active} of {total}",
      "kpi.inProject": "in this project",
      "kpi.inProjectExternal": {
        one: "in this project \xB7 {count} managed external skill",
        other: "in this project \xB7 {count} managed external skills"
      },
      "kpi.noProject": "no project open",
      "kpi.tokensTarget": "Target: \u22641,000 tok/session (max 2,000)",
      "meter.ariaValue": "{tokens} of {budget} tok/session ({label})",
      "kpi.savingsSub": {
        one: "vs {total} in the bank \xB7 {count} inactive",
        other: "vs {total} in the bank \xB7 {count} inactive"
      },
      "kpi.packagesSub": "{inUse} of {total} with active skills",
      "compact.tokens": "{tokens} tok/session",
      "compact.savings": "estimated savings {savings} \xB7 vs {total}",
      "bankBtnTitle": "Bank path: {path}",
      "filters.all": "All {count}",
      "filters.active": "Active {count}",
      "filters.inactive": "Inactive {count}",
      "category.all": "All categories",
      "controls.activateVisible": "Activate visible ({count})",
      "controls.deactivateVisible": "Deactivate visible ({count})",
      "controls.deactivateAll": "Deactivate all active ({count})",
      "pkg.appliedStatus": "Applied",
      "pkg.noValidStatus": "No valid skills",
      "pkg.noValidDesc": "This package has no IDs present in the bank.",
      "pkg.noDescription": "No description.",
      "pkg.coverageAria": "Coverage of {name}",
      "pkg.replace": "Replace",
      "pkg.replaceTitle": "This package is already fully active",
      "pkg.replaceUnavailable": "No valid skills",
      "pkg.replaceHint": "Replace the active bank skills with this package's",
      "pkg.add": "Add",
      "pkg.addHint": "Add this package's skills to the active ones",
      "pkg.none": "No packages.json in the bank.",
      "list.countSame": "{total} skills",
      "list.countFiltered": "{filtered} of {total} skills",
      "list.noResults": "No results",
      "list.noResultsFor": " for \u201C{query}\u201D",
      "list.noMatches": "No skills match{forQuery} the current filters.",
      "list.clearFilters": "Clear search and filters",
      "list.emptyTitle": "This bank has no skills yet",
      "list.emptyText": "Check that the path contains skills/, packages.json and catalog.json.",
      "list.reviewBank": "Review bank path",
      "badge.noDescription": "no description",
      "badge.checkFrontmatter": "Check this skill's frontmatter",
      "list.noDescription": "(no description)",
      "switch.activateAria": "Activate {id}",
      "switch.deactivateAria": "Deactivate {id}",
      "switch.activeTitle": "Active: visible to the model",
      "switch.inactiveTitle": "Inactive: hidden from the model (0 tokens)",
      "detail.select": "Select a skill to see its details and SKILL.md.",
      "detail.cost": "{desc}/session \xB7 body {body}",
      "detail.costTitle": "Estimated cost of name + description per session and of the body when invoked",
      "detail.missingDescription": "This skill has no description in its frontmatter; it will not be advertised correctly to the model.",
      "detail.longDescription": "The description exceeds 1024 characters; OpenCode may skip it or fail to load it.",
      "detail.usage": {
        one: "1 invocation \xB7 {last}",
        other: "{count} invocations \xB7 {last}"
      },
      "detail.noUsage": "No usage records",
      "detail.category": "Category",
      "detail.license": "License",
      "detail.origin": "Origin",
      "detail.tip": "Tip",
      "detail.path": "Path",
      "detail.invoking": "Invoking\u2026",
      "detail.invoke": "Invoke in chat",
      "detail.invokeTitle": "Puts this skill's instructions into the chat box without sending them",
      "detail.copyId": "Copy ID",
      "detail.hintActive": "Active: the model can load it on its own (~{tokens} tok/session). \u201CInvoke\u201D loads it manually into the chat.",
      "detail.hintInactive": "Inactive: 0 tokens and hidden from the model. \u201CInvoke\u201D puts its instructions into the chat box without sending them.",
      "detail.preview": "Preview \xB7 SKILL.md",
      "detail.loadingPreview": "Loading SKILL.md...",
      "project.importFromPath": "Import from path\u2026",
      "project.importFromPathTitle": "Copy or move a skill to the bank from a folder or SKILL.md",
      "project.noProject": "Open a project to detect its skills and cross-check them with the bank.",
      "project.externalBanner": {
        one: "{count} project skill outside your bank",
        other: "{count} project skills outside your bank"
      },
      "project.allAuthorized": "All detected external skills are authorized",
      "project.externalManageBody": "You can allow Skills Bank to manage their visibility and token cost. Once allowed they stay inactive (0 tokens) until you turn them on with their switch. Managing only adds/removes permission rules; it does not modify files.",
      "project.externalManagedBody": "Each managed skill is controlled by its switch; unmanaged skills are left untouched.",
      "project.matchedBanner": {
        one: "{count} project skill is already in your bank",
        other: "{count} project skills are already in your bank"
      },
      "project.matchedBody": "They were detected in the project sources and are covered by Skills Bank. Their Active/Inactive state is controlled from Skills or the details pane.",
      "project.noneTitle": "No project skills detected",
      "project.noneBody": "Checked .opencode/skills, .claude/skills, .agents/skills and configured local paths.",
      "project.externalSection": "Project skills outside the bank ({count})",
      "project.managed": "Managed",
      "project.unmanaged": "Not managed",
      "project.tokenPerSession": "{tokens} tok/session",
      "project.sourceMeta": "{path} \xB7 {tokens} tok body",
      "project.saveToBank": "Save to bank",
      "project.saveToBankTitle": "Copy this skill to the personal bank and register it in catalog.json",
      "project.revoke": "Stop managing",
      "project.revokeTitle": "Removes this skill's permission rules and forgets consent",
      "project.untouchedNote": "Untouched until you allow it. It will be inactive (0 tokens) once managed.",
      "project.permit": "Allow management",
      "project.permitTitle": "Allows Skills Bank to manage {id}; it will not be activated automatically",
      "project.matchedSection": "Also in your bank ({count}) \xB7 show/hide",
      "project.matchedNote": "These skills exist in the project and in the bank; Skills Bank rules control their ID from the bank.",
      "project.inBank": "In bank",
      "project.unreadableSection": "Unreadable sources ({count})",
      "project.reasonUnreadable": "no access or path not found",
      "usage.periodAria": "Usage period",
      "usage.lastDays": "Last {days} days",
      "usage.scopeAria": "Usage scope",
      "usage.import": "Import history",
      "usage.importTitle": "Reads the local OpenCode database and imports historical calls to bank skills",
      "usage.clear": "Clear history",
      "usage.clearTitleAttr": "Deletes local usage history (skills are not affected)",
      "usage.copy": "Copy report",
      "usage.copyTitle": "Copies a text summary of usage for the current period and filter",
      "usage.filterActive": "Active filter: {label}",
      "usage.removeFilter": "Clear filter",
      "usage.errors": "Could not read part of the local history: {errors}",
      "usage.dayFilter": "Day {day}",
      "day.0": "Mon",
      "day.1": "Tue",
      "day.2": "Wed",
      "day.3": "Thu",
      "day.4": "Fri",
      "day.5": "Sat",
      "day.6": "Sun",
      "usage.cardInvocations": "Invocations",
      "usage.cardTopSkill": "Most used skill",
      "usage.cardUnused": "Active but unused",
      "usage.cardTopSub": {
        one: "{count} use \xB7 {tokens} est. tok",
        other: "{count} uses \xB7 {tokens} est. tok"
      },
      "usage.cardNoRecords": "no records in the period",
      "usage.cardUnusedSave": "you would save {tokens}/session",
      "usage.cardUnusedNone": "no active skills are unused",
      "usage.noLoadsFiltered": "No invocations in {label}",
      "usage.noLoadsFilteredHint": "Try another cell or day, or clear the filter to see the whole period.",
      "usage.noLoadsTitle": "No invocations in this period yet",
      "usage.step1": "Invoke a skill from its details to always record it.",
      "usage.step2": "Install the plugin (\u201CAdd a plugin to OpenCode\u201D permission) to record automatic loads.",
      "usage.step3": "Import previous history if you already used skills.",
      "usage.suggestions": "Suggestions",
      "usage.unusedInsightTitle": {
        one: "{count} active skill unused in {days} days: ",
        other: "{count} active skills unused in {days} days: "
      },
      "usage.unusedInsightBody": {
        one: "You could deactivate it to save ~{tokens} tokens/session.",
        other: "You could deactivate them to save ~{tokens} tokens/session."
      },
      "usage.deactivateUnused": "Deactivate unused",
      "usage.deactivateUnusedTitle": "Deactivate active skills without usage?",
      "usage.deactivateUnusedBody": {
        one: "{count} active skill without usage will be deactivated: {ids}.\nEstimated savings: {tokens} tok/session.",
        other: "{count} active skills without usage will be deactivated: {ids}.\nEstimated savings: {tokens} tok/session."
      },
      "usage.deactivateUnusedConfirm": "Deactivate",
      "usage.deactivatedUnused": {
        one: "Deactivated {count} unused skill.",
        other: "Deactivated {count} unused skills."
      },
      "usage.manualInsightTitle": "Manual use on inactive skills: ",
      "usage.manualInsightBody": "You could activate them if you use them often.",
      "usage.activateThese": "Activate these",
      "usage.activatedManual": {
        one: "Activated {count} skill with manual use.",
        other: "Activated {count} skills with manual use."
      },
      "usage.rankingTitle": "Usage ranking",
      "usage.rankingHint": "Tap a skill to open its details.",
      "usage.openDetailTitle": "Open details for {id}",
      "usage.rankMeta": {
        one: "{count} use \xB7 {tokens} tok \xB7 {last}",
        other: "{count} uses \xB7 {tokens} tok \xB7 {last}"
      },
      "usage.moreRanking": "Showing {shown} of {total} used skills.",
      "usage.heatTitle": "When? (local time)",
      "usage.heatSummary": {
        one: "Peak activity: {day} {hour}:00 \xB7 {count} use",
        other: "Peak activity: {day} {hour}:00 \xB7 {count} uses"
      },
      "usage.noActivity": "No activity in the period",
      "usage.heatHint": "Tap a cell to filter usage by day and hour.",
      "usage.heatAria": "Usage heatmap by day and hour. {summary}",
      "usage.cellTitle": {
        one: "{slot} \xB7 {count} use",
        other: "{slot} \xB7 {count} uses"
      },
      "usage.cellAria": {
        one: "{slot}: {count} use. Tap to filter.",
        other: "{slot}: {count} uses. Tap to filter."
      },
      "usage.less": "Less ",
      "usage.more": " More",
      "usage.trendTitleLong": "Trend \xB7 last {shown} days (of the {days}-day period)",
      "usage.trendTitle": "Trend \xB7 last {days} days",
      "usage.trendHint": "Tap a day to filter usage by date.",
      "usage.trendColTitle": {
        one: "{day} \xB7 {count} use",
        other: "{day} \xB7 {count} uses"
      },
      "usage.trendColAria": {
        one: "{day}: {count} use. Tap to filter by day.",
        other: "{day}: {count} uses. Tap to filter by day."
      },
      "usage.trendPeak": {
        one: "Peak: {day} ({count} use) \xB7 Total: {total}",
        other: "Peak: {day} ({count} uses) \xB7 Total: {total}"
      },
      "usage.trendNone": "No usage in the period.",
      "usage.privacyTitle": "Privacy and retention",
      "usage.privacyBody": "Local history in ~/.opencode-skills-bank/usage: only skill IDs, time, project, session and trigger; never prompts or content. New events are retained for 90 days; imported history is preserved. Previous history is imported with \u201CImport history\u201D."
    }
  };
  var currentLanguage = "es";
  function resolveLanguage(preference) {
    if (preference === "es" || preference === "en") return preference;
    const navigatorLanguage = typeof navigator !== "undefined" && typeof navigator.language === "string" ? navigator.language : "es";
    return navigatorLanguage.toLowerCase().startsWith("es") ? "es" : "en";
  }
  function setLanguage(preference) {
    currentLanguage = resolveLanguage(preference);
    if (typeof document !== "undefined" && document.documentElement) {
      document.documentElement.lang = currentLanguage;
    }
    return currentLanguage;
  }
  function getLanguage() {
    return currentLanguage;
  }
  function interpolate(template, vars) {
    return String(template).replace(
      /\{(\w+)\}/g,
      (match, name) => vars && Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match
    );
  }
  function t(key, vars = {}) {
    const table = MESSAGES[currentLanguage] || MESSAGES.es;
    let entry = table[key];
    if (entry === void 0) entry = MESSAGES.es[key];
    if (entry === void 0) entry = key;
    if (typeof entry === "function") return String(entry(vars));
    if (entry && typeof entry === "object") {
      const count = Number(vars.count);
      const category = new Intl.PluralRules(currentLanguage).select(Number.isFinite(count) ? count : 0);
      entry = entry[category] !== void 0 ? entry[category] : entry.other;
    }
    return interpolate(entry, vars);
  }
  function applyStaticTranslations(root = document) {
    if (!root || typeof root.querySelectorAll !== "function") return;
    for (const node of root.querySelectorAll("[data-i18n]")) {
      const key = node.getAttribute("data-i18n");
      if (key) node.textContent = t(key);
    }
    for (const node of root.querySelectorAll("[data-i18n-html]")) {
      const key = node.getAttribute("data-i18n-html");
      if (key) node.innerHTML = t(key);
    }
    for (const node of root.querySelectorAll("[data-i18n-placeholder]")) {
      const key = node.getAttribute("data-i18n-placeholder");
      if (key) node.setAttribute("placeholder", t(key));
    }
    for (const node of root.querySelectorAll("[data-i18n-title]")) {
      const key = node.getAttribute("data-i18n-title");
      if (key) node.setAttribute("title", t(key));
    }
    for (const node of root.querySelectorAll("[data-i18n-aria-label]")) {
      const key = node.getAttribute("data-i18n-aria-label");
      if (key) node.setAttribute("aria-label", t(key));
    }
  }

  // src/ui/format.js
  function locale() {
    return getLanguage() === "en" ? "en" : "es";
  }
  function formatTokens(n) {
    const value = Math.max(0, Number(n) || 0);
    if (value >= 1e3) return `~${new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(value / 1e3)}k`;
    return `~${value}`;
  }
  function formatLastUsed(ts) {
    if (!ts) return t("time.never");
    const date = new Date(ts);
    if (Number.isNaN(date.getTime())) return "\u2014";
    const diff = Date.now() - ts;
    const minutes = Math.floor(diff / 6e4);
    if (minutes < 1) return t("time.justNow");
    if (minutes < 60) return t("time.minutesAgo", { count: minutes });
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return t("time.hoursAgo", { count: hours });
    const days = Math.floor(hours / 24);
    if (days < 30) return t("time.daysAgo", { count: days });
    return date.toLocaleDateString(locale());
  }
  function formatBytes(bytes) {
    const value = Math.max(0, Number(bytes) || 0);
    if (value >= 1024 * 1024) {
      return `${new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(value / (1024 * 1024))} MB`;
    }
    if (value >= 1024) return `${new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(value / 1024)} KB`;
    return `${value} B`;
  }
  function errorText2(error) {
    if (error && typeof error === "object" && typeof error.code === "string" && typeof error.message === "string") {
      return `${error.code}: ${error.message}`;
    }
    return error?.message || String(error);
  }

  // src/ui/feedback.js
  function setError(app2, message, options = {}) {
    const { state: state2 } = app2;
    state2.error = message || "";
    state2.errorTitle = options.title || "";
    state2.errorRetry = typeof options.onRetry === "function" ? options.onRetry : null;
  }
  function hideToast(app2) {
    const { els: els2, state: state2 } = app2;
    if (state2.toastTimer) clearTimeout(state2.toastTimer);
    state2.toastTimer = null;
    state2.toastActionHandler = null;
    els2.toast.hidden = true;
    els2.toastAction.hidden = true;
  }
  function showToast(app2, message, kind = "info", options = {}) {
    const { els: els2, state: state2 } = app2;
    if (state2.toastTimer) clearTimeout(state2.toastTimer);
    els2.toastMsg.textContent = message;
    els2.toast.dataset.kind = kind;
    els2.toast.setAttribute("role", kind === "error" ? "alert" : "status");
    state2.toastActionHandler = typeof options.onAction === "function" ? options.onAction : null;
    if (options.actionLabel && state2.toastActionHandler) {
      els2.toastAction.textContent = options.actionLabel;
      els2.toastAction.hidden = false;
    } else {
      els2.toastAction.hidden = true;
    }
    els2.toast.hidden = false;
    const duration = options.duration || (kind === "error" ? 8e3 : 5e3);
    state2.toastTimer = setTimeout(() => hideToast(app2), duration);
  }
  function confirmAction(app2, { title, body, confirmLabel = t("common.confirm"), danger = false }) {
    const { els: els2 } = app2;
    const dialog = els2.confirmDialog;
    return new Promise((resolve) => {
      if (typeof dialog.showModal !== "function") {
        resolve(false);
        return;
      }
      if (dialog.open) dialog.close("cancel");
      els2.confirmTitle.textContent = title;
      els2.confirmBody.textContent = body;
      els2.confirmOk.textContent = confirmLabel;
      els2.confirmOk.className = `btn ${danger ? "danger-solid" : "primary"}`;
      dialog.returnValue = "cancel";
      let settled = false;
      const cleanup = () => {
        els2.confirmOk.removeEventListener("click", onConfirm);
        els2.confirmCancel.removeEventListener("click", onCancelClick);
        dialog.removeEventListener("cancel", onCancelEvent);
        dialog.removeEventListener("close", onClose);
      };
      const finish = (confirmed) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (dialog.open) dialog.close(confirmed ? "confirm" : "cancel");
        resolve(confirmed);
      };
      const onConfirm = () => finish(true);
      const onCancelClick = () => finish(false);
      const onCancelEvent = (event) => {
        event.preventDefault();
        finish(false);
      };
      const onClose = () => finish(dialog.returnValue === "confirm");
      els2.confirmOk.addEventListener("click", onConfirm);
      els2.confirmCancel.addEventListener("click", onCancelClick);
      dialog.addEventListener("cancel", onCancelEvent);
      dialog.addEventListener("close", onClose);
      dialog.showModal();
    });
  }
  function renderError(app2) {
    const { els: els2, state: state2 } = app2;
    if (state2.error) {
      els2.error.hidden = false;
      els2.errorTitle.textContent = state2.errorTitle || t("error.defaultTitle");
      const match = /^([A-Z_]+):\s*(.*)$/.exec(state2.error);
      if (match) {
        els2.errorText.textContent = match[2];
        els2.errorDetails.hidden = false;
        els2.errorCode.textContent = match[1];
      } else {
        els2.errorText.textContent = state2.error;
        els2.errorDetails.hidden = true;
        els2.errorCode.textContent = "";
      }
      els2.errorRetry.hidden = !state2.errorRetry;
      els2.errorRetry.onclick = state2.errorRetry || null;
    } else {
      els2.error.hidden = true;
      els2.errorRetry.hidden = true;
      els2.errorRetry.onclick = null;
    }
  }
  function openPanel(app2, name) {
    const { els: els2 } = app2;
    const isBank = name === "bank";
    const open = isBank ? els2.bankPanel.hidden : els2.helpPanel.hidden;
    closePanels(app2, false);
    if (!open) return;
    if (isBank) {
      els2.bankPanel.hidden = false;
      els2.bankBtn.setAttribute("aria-expanded", "true");
      els2.bankError.hidden = true;
      els2.bankPath.focus();
      els2.bankPath.select();
    } else {
      els2.helpPanel.hidden = false;
      els2.helpBtn.setAttribute("aria-expanded", "true");
      els2.helpClose.focus();
    }
  }
  function closePanels(app2, restoreFocus = true) {
    const { els: els2 } = app2;
    const wasBank = !els2.bankPanel.hidden;
    const wasHelp = !els2.helpPanel.hidden;
    els2.bankPanel.hidden = true;
    els2.helpPanel.hidden = true;
    els2.bankBtn.setAttribute("aria-expanded", "false");
    els2.helpBtn.setAttribute("aria-expanded", "false");
    if (restoreFocus) {
      if (wasBank) els2.bankBtn.focus();
      else if (wasHelp) els2.helpBtn.focus();
    }
  }
  function closeTransient(app2) {
    const { state: state2, els: els2 } = app2;
    if (els2.bulkMenu.open) {
      els2.bulkMenu.open = false;
      return true;
    }
    if (!els2.bankPanel.hidden || !els2.helpPanel.hidden) {
      closePanels(app2, true);
      return true;
    }
    if (state2.layout === "compact" && state2.detailOpen) {
      app2.actions.closeDetail();
      return true;
    }
    if (!els2.toast.hidden) {
      hideToast(app2);
      return true;
    }
    return false;
  }
  function initStaticFocusKeys(app2) {
    const { els: els2 } = app2;
    const pairs2 = [
      [els2.search, "search"],
      [els2.categorySelect, "category"],
      [els2.sortSelect, "sort"],
      [els2.bankPath, "bank-path"],
      [els2.saveBank, "bank-save"],
      [els2.reloadBank, "bank-reload"],
      [els2.refreshBtn, "refresh"],
      [els2.bankBtn, "bank-btn"],
      [els2.helpBtn, "help-btn"],
      [els2.bankClose, "bank-close"],
      [els2.helpClose, "help-close"],
      [els2.closeDetail, "close-detail"],
      [els2.undoBtn, "undo"],
      [els2.activateVisible, "bulk-activate"],
      [els2.deactivateVisible, "bulk-deactivate"],
      [els2.deactivateAll, "bulk-deactivate-all"],
      [els2.importSource, "import-source"],
      [els2.importId, "import-id"],
      [els2.importMode, "import-mode"],
      [els2.importCancelBtn, "import-cancel"],
      [els2.importInspectBtn, "import-inspect"],
      [els2.importConfirmBtn, "import-confirm"]
    ];
    for (const [el2, key] of pairs2) if (el2) el2.dataset.focusKey = key;
  }

  // src/ui/render-overview.js
  var BUDGET_BAD = 2e3;
  function categoryLabel(category) {
    const value = category || "otros";
    return value === "otros" ? t("category.others") : value;
  }
  function renderKpis(app2) {
    const { state: state2, els: els2 } = app2;
    const loadingInitial = state2.loading && !state2.loadedOnce;
    const all = allProjectSkills(state2);
    const total = all.length;
    const activeSkills = activeEntries(state2);
    const activeCount = activeSkills.length;
    const activeTokens = activeTokensFor(activeSkills);
    const totalTokens = activeTokensFor(all);
    const savings = Math.max(0, totalTokens - activeTokens);
    const hiddenCount = Math.max(0, total - activeCount);
    const budget = budgetInfo(activeTokens);
    const budgetLabel = t(budget.labelKey);
    if (loadingInitial) {
      els2.kpiActive.textContent = "\u2014";
      els2.kpiActiveSub.textContent = t("loading.bank");
      els2.kpiTokens.textContent = "\u2014";
      els2.kpiTokensSub.textContent = t("loading.bank");
      els2.kpiSavings.textContent = "\u2014";
      els2.kpiSavingsSub.textContent = "";
      els2.kpiPackages.textContent = "\u2014";
      els2.kpiPackagesSub.textContent = t("loading.bank");
      els2.cActive.textContent = "\u2014";
      els2.cTotal.textContent = "\u2014";
      els2.cTokens.textContent = t("loading.bank");
      els2.cSavings.textContent = "\u2014";
      els2.cBudget.textContent = t("loading.short");
      els2.cBudget.className = "status-pill neutral";
      els2.cMeter.style.width = "0%";
      els2.kpiBudgetBadge.textContent = t("loading.short");
      els2.kpiBudgetBadge.className = "status-pill neutral";
      els2.kpiMeter.style.width = "0%";
      return;
    }
    els2.kpiActive.textContent = t("kpi.activeOf", { active: activeCount, total });
    const externalActive = managedExternalSkills(state2).filter((s) => state2.active.has(s.id)).length;
    els2.kpiActiveSub.textContent = state2.directory ? externalActive ? t("kpi.inProjectExternal", { count: externalActive }) : t("kpi.inProject") : t("kpi.noProject");
    els2.kpiTokens.textContent = formatTokens(activeTokens);
    els2.kpiTokensSub.textContent = t("kpi.tokensTarget");
    els2.kpiTokensCard.classList.remove("budget-ok", "budget-warn", "budget-bad");
    els2.kpiTokensCard.classList.add(`budget-${budget.key}`);
    els2.kpiBudgetBadge.textContent = budgetLabel;
    els2.kpiBudgetBadge.className = `status-pill ${budget.key}`;
    const pct = Math.min(100, Math.round(activeTokens / BUDGET_BAD * 100));
    els2.kpiMeter.style.width = `${pct}%`;
    els2.kpiMeterWrap.className = `meter ${budget.key === "ok" ? "" : budget.key}`;
    els2.kpiMeterWrap.setAttribute("aria-valuenow", String(activeTokens));
    els2.kpiMeterWrap.setAttribute(
      "aria-valuetext",
      t("meter.ariaValue", { tokens: formatTokens(activeTokens), budget: BUDGET_BAD, label: budgetLabel })
    );
    els2.kpiSavings.textContent = formatTokens(savings);
    els2.kpiSavingsSub.textContent = t("kpi.savingsSub", {
      count: hiddenCount,
      total: formatTokens(totalTokens)
    });
    const packageNames = Object.keys(state2.packages);
    const inUse = packageNames.filter((name) => packageCoverage(state2, name).active > 0).length;
    els2.kpiPackages.textContent = String(packageNames.length);
    els2.kpiPackagesSub.textContent = t("kpi.packagesSub", { inUse, total: packageNames.length });
    els2.cActive.textContent = String(activeCount);
    els2.cTotal.textContent = String(total);
    els2.cTokens.textContent = t("compact.tokens", { tokens: formatTokens(activeTokens) });
    els2.cSavings.textContent = t("compact.savings", { savings: formatTokens(savings), total: formatTokens(totalTokens) });
    els2.cBudget.textContent = budgetLabel;
    els2.cBudget.className = `status-pill ${budget.key}`;
    els2.cMeter.style.width = `${pct}%`;
    els2.cMeter.className = budget.key === "ok" ? "" : budget.key;
    els2.cMeterWrap.className = `meter ${budget.key === "ok" ? "" : budget.key}`;
    els2.cMeterWrap.setAttribute("aria-valuenow", String(activeTokens));
    els2.cMeterWrap.setAttribute(
      "aria-valuetext",
      t("meter.ariaValue", { tokens: formatTokens(activeTokens), budget: BUDGET_BAD, label: budgetLabel })
    );
    els2.ctabSkills.textContent = String(total);
    els2.ctabPackages.textContent = String(packageNames.length);
    const externalCount = state2.discovered.external.length;
    els2.ctabProject.textContent = externalCount ? String(externalCount) : "";
    els2.etabProject.textContent = externalCount ? String(externalCount) : "";
    els2.configPathLabel.textContent = state2.configPath;
    els2.bankBtn.title = t("bankBtnTitle", { path: state2.bankPath });
    els2.bankBtn.setAttribute("aria-label", t("bankBtnTitle", { path: state2.bankPath }));
  }
  function renderStateFilters(app2) {
    const { state: state2, els: els2 } = app2;
    const total = state2.skills.length;
    const active2 = activeSkillList(state2).length;
    const options = [
      { id: "all", label: t("filters.all", { count: total }) },
      { id: "active", label: t("filters.active", { count: active2 }) },
      { id: "inactive", label: t("filters.inactive", { count: Math.max(0, total - active2) }) }
    ];
    els2.stateFilters.innerHTML = "";
    for (const option of options) {
      const btn = document.createElement("button");
      btn.type = "button";
      const isActive = state2.stateFilter === option.id;
      btn.className = "chip-btn";
      btn.setAttribute("aria-pressed", String(isActive));
      btn.dataset.focusKey = `state:${option.id}`;
      btn.textContent = option.label;
      btn.addEventListener("click", () => {
        state2.stateFilter = option.id;
        app2.actions.saveUiState();
        app2.actions.renderAll();
      });
      els2.stateFilters.appendChild(btn);
    }
  }
  function renderCategoryOptions(app2) {
    const { state: state2, els: els2 } = app2;
    const list = categories(state2.skills);
    els2.categorySelect.innerHTML = "";
    const all = document.createElement("option");
    all.value = "all";
    all.textContent = t("category.all");
    els2.categorySelect.appendChild(all);
    for (const [cat, count] of list) {
      const opt = document.createElement("option");
      opt.value = cat;
      opt.textContent = `${categoryLabel(cat)} (${count})`;
      els2.categorySelect.appendChild(opt);
    }
    if (!list.some(([cat]) => cat === state2.categoryFilter)) state2.categoryFilter = "all";
    els2.categorySelect.value = state2.categoryFilter;
  }
  function renderControls(app2) {
    const { state: state2, els: els2 } = app2;
    const noProject = !state2.directory;
    const busy = state2.saving || state2.loading;
    const visible = filteredSkills(state2);
    const visibleAnyActive = visible.some((skill) => state2.active.has(skill.id));
    const visibleAnyInactive = visible.some((skill) => !state2.active.has(skill.id));
    const activeAll = activeEntries(state2);
    els2.activateVisible.textContent = t("controls.activateVisible", { count: visible.length });
    els2.activateVisible.disabled = busy || noProject || visible.length === 0 || !visibleAnyInactive;
    els2.deactivateVisible.textContent = t("controls.deactivateVisible", { count: visible.length });
    els2.deactivateVisible.disabled = busy || noProject || visible.length === 0 || !visibleAnyActive;
    els2.deactivateAll.textContent = t("controls.deactivateAll", { count: activeAll.length });
    els2.deactivateAll.disabled = busy || noProject || activeAll.length === 0;
    els2.undoBtn.hidden = !state2.undo;
    els2.undoBtn.disabled = busy || noProject;
    if (els2.undoBtn.hidden && els2.bulkMenu.open) els2.bulkMenu.open = false;
    els2.saveBank.disabled = state2.saving;
    els2.reloadBank.disabled = state2.loading;
    els2.refreshBtn.disabled = busy;
    els2.refreshBtn.classList.toggle("is-loading", state2.loading);
    els2.refreshBtn.setAttribute("aria-busy", String(state2.loading));
    els2.sortSelect.value = state2.sort;
    els2.categorySelect.value = state2.categoryFilter;
    if (document.activeElement !== els2.search) els2.search.value = state2.query;
  }

  // src/ui/render-skills.js
  function renderList(app2) {
    const { state: state2, els: els2 } = app2;
    const filtered = filteredSkills(state2);
    const total = state2.skills.length;
    els2.resultCount.textContent = filtered.length === total ? t("list.countSame", { total }) : t("list.countFiltered", { filtered: filtered.length, total });
    els2.list.innerHTML = "";
    if (state2.loading) {
      els2.list.setAttribute("aria-busy", "true");
      for (let i = 0; i < 5; i++) {
        const sk = document.createElement("div");
        sk.className = "skeleton skeleton-row";
        els2.list.appendChild(sk);
      }
      return;
    }
    els2.list.removeAttribute("aria-busy");
    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.className = "list-empty";
      const strong = document.createElement("strong");
      const text = document.createElement("span");
      if (total) {
        strong.textContent = t("list.noResults");
        const q = state2.query.trim() ? t("list.noResultsFor", { query: state2.query.trim() }) : "";
        text.textContent = t("list.noMatches", { forQuery: q });
        const clear = document.createElement("button");
        clear.type = "button";
        clear.className = "btn small";
        clear.textContent = t("list.clearFilters");
        clear.addEventListener("click", () => app2.actions.clearFilters());
        empty.append(strong, text, clear);
      } else {
        strong.textContent = t("list.emptyTitle");
        text.textContent = t("list.emptyText");
        const review = document.createElement("button");
        review.type = "button";
        review.className = "btn small";
        review.textContent = t("list.reviewBank");
        review.addEventListener("click", () => app2.actions.openPanel("bank"));
        empty.append(strong, text, review);
      }
      els2.list.appendChild(empty);
      return;
    }
    const frag = document.createDocumentFragment();
    for (const skill of filtered) {
      const active2 = state2.active.has(skill.id);
      const selected = state2.selectedId === skill.id;
      const row = document.createElement("div");
      row.className = `skill-row${active2 ? " is-active" : " is-inactive"}${selected ? " is-selected" : ""}`;
      row.setAttribute("role", "listitem");
      row.dataset.skillId = skill.id;
      const main = document.createElement("button");
      main.type = "button";
      main.className = "skill-main";
      main.dataset.focusKey = `row:${skill.id}`;
      if (selected) main.setAttribute("aria-current", "true");
      main.addEventListener("click", () => app2.actions.selectSkill(skill.id));
      const top = document.createElement("span");
      top.className = "skill-top";
      const idEl = document.createElement("span");
      idEl.className = "skill-id";
      idEl.textContent = skill.id;
      const catBadge = document.createElement("span");
      catBadge.className = "badge cat";
      catBadge.textContent = categoryLabel(skill.category);
      const tokenBadge = document.createElement("span");
      tokenBadge.className = "badge tok";
      tokenBadge.textContent = formatTokens(skill.descriptionTokens);
      tokenBadge.title = t("detail.costTitle");
      top.append(idEl, catBadge, tokenBadge);
      if (skill.broken) {
        const warn2 = document.createElement("span");
        warn2.className = "badge warn";
        warn2.textContent = skill.missingDescription ? t("badge.noDescription") : ">1024";
        warn2.title = t("badge.checkFrontmatter");
        top.appendChild(warn2);
      }
      const desc = document.createElement("span");
      desc.className = "skill-desc";
      desc.textContent = skill.description || t("list.noDescription");
      main.append(top, desc);
      const side = document.createElement("div");
      side.className = "skill-side";
      const switchBtn = document.createElement("button");
      switchBtn.type = "button";
      switchBtn.className = `switch${active2 ? " on" : ""}`;
      switchBtn.setAttribute("role", "switch");
      switchBtn.setAttribute("aria-checked", String(active2));
      switchBtn.setAttribute("aria-label", t(active2 ? "switch.deactivateAria" : "switch.activateAria", { id: skill.id }));
      switchBtn.title = active2 ? t("switch.activeTitle") : t("switch.inactiveTitle");
      switchBtn.dataset.focusKey = `switch:${skill.id}`;
      switchBtn.disabled = state2.saving || !state2.directory;
      switchBtn.addEventListener("click", () => app2.actions.toggleSkill(skill.id, !active2));
      const tag = document.createElement("span");
      tag.className = `state-tag${active2 ? " on" : ""}`;
      tag.textContent = active2 ? t("common.active") : t("common.inactive");
      side.append(switchBtn, tag);
      row.append(main, side);
      frag.appendChild(row);
    }
    els2.list.appendChild(frag);
  }
  function renderDetail(app2) {
    const { state: state2, els: els2 } = app2;
    els2.detailBody.innerHTML = "";
    const skill = selectedSkill(state2);
    if (!skill) {
      const empty = document.createElement("div");
      empty.className = "detail-empty";
      empty.textContent = t("detail.select");
      els2.detailBody.appendChild(empty);
      return;
    }
    const active2 = state2.active.has(skill.id);
    const hero = document.createElement("header");
    hero.className = "detail-hero";
    const title = document.createElement("h2");
    title.id = "detailTitle";
    title.className = "detail-title";
    title.textContent = skill.id;
    const stateRow = document.createElement("div");
    stateRow.className = "detail-state";
    const statePill = document.createElement("span");
    statePill.className = `status-pill ${active2 ? "ok" : "neutral"}`;
    statePill.textContent = active2 ? t("common.active") : t("common.inactive");
    const cost = document.createElement("span");
    cost.className = "detail-cost";
    cost.textContent = t("detail.cost", {
      desc: formatTokens(skill.descriptionTokens),
      body: formatTokens(skill.bodyTokens)
    });
    cost.title = t("detail.costTitle");
    const sw = document.createElement("button");
    sw.type = "button";
    sw.id = "detailSwitch";
    sw.className = `switch${active2 ? " on" : ""}`;
    sw.setAttribute("role", "switch");
    sw.setAttribute("aria-checked", String(active2));
    sw.setAttribute("aria-label", t(active2 ? "switch.deactivateAria" : "switch.activateAria", { id: skill.id }));
    sw.dataset.focusKey = "detail-switch";
    sw.disabled = state2.saving || !state2.directory;
    sw.addEventListener("click", () => app2.actions.toggleSkill(skill.id, !active2));
    stateRow.append(statePill, cost, sw);
    hero.append(title, stateRow);
    els2.detailBody.appendChild(hero);
    const desc = document.createElement("p");
    desc.className = "detail-desc";
    desc.textContent = skill.description || t("list.noDescription");
    els2.detailBody.appendChild(desc);
    if (skill.broken) {
      const warn2 = document.createElement("div");
      warn2.className = "banner error";
      warn2.textContent = skill.missingDescription ? t("detail.missingDescription") : t("detail.longDescription");
      els2.detailBody.appendChild(warn2);
    }
    const usage = skillUsageAllTime(state2.usageEvents, skill.id);
    const dl = document.createElement("dl");
    dl.className = "meta-grid";
    const rows = [
      [
        t("tabs.usage"),
        usage.count ? t("detail.usage", { count: usage.count, last: formatLastUsed(usage.last) }) : t("detail.noUsage")
      ],
      [t("detail.category"), categoryLabel(skill.category)],
      [t("detail.license"), skill.license || "\u2014"],
      [t("detail.origin"), skill.origin || "\u2014"]
    ];
    if (skill.tip) rows.push([t("detail.tip"), skill.tip]);
    rows.push([t("detail.path"), `${state2.bankPath}/skills/${skill.id}`]);
    for (const [label, value] of rows) {
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      if (label === t("detail.path")) dd.className = "mono";
      dd.textContent = value;
      dl.append(dt, dd);
    }
    els2.detailBody.appendChild(dl);
    const actions2 = document.createElement("div");
    actions2.className = "detail-actions";
    const invokeBtn = document.createElement("button");
    invokeBtn.type = "button";
    invokeBtn.className = "btn primary";
    invokeBtn.textContent = state2.invoking ? t("detail.invoking") : t("detail.invoke");
    invokeBtn.disabled = !state2.directory || state2.invoking;
    invokeBtn.title = t("detail.invokeTitle");
    invokeBtn.addEventListener("click", () => app2.actions.invokeSkill(skill));
    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "btn";
    copyBtn.textContent = t("detail.copyId");
    copyBtn.addEventListener("click", () => app2.actions.copyId(skill));
    actions2.append(invokeBtn, copyBtn);
    els2.detailBody.appendChild(actions2);
    const hint = document.createElement("p");
    hint.className = "detail-hint";
    hint.textContent = active2 ? t("detail.hintActive", { tokens: Math.max(0, skill.descriptionTokens) }) : t("detail.hintInactive");
    els2.detailBody.appendChild(hint);
    const previewBlock = document.createElement("details");
    previewBlock.className = "preview-block";
    previewBlock.open = true;
    const summary = document.createElement("summary");
    summary.className = "section-label";
    summary.textContent = t("detail.preview");
    previewBlock.appendChild(summary);
    if (state2.previewLoading && state2.previewId === skill.id) {
      const loading = document.createElement("div");
      loading.className = "hint";
      loading.textContent = t("detail.loadingPreview");
      previewBlock.appendChild(loading);
    } else if (state2.previewError && state2.previewId === skill.id) {
      const err = document.createElement("div");
      err.className = "banner error";
      err.textContent = state2.previewError;
      previewBlock.appendChild(err);
    } else if (state2.previewId === skill.id) {
      const pre = document.createElement("pre");
      pre.className = "preview";
      pre.textContent = state2.previewContent;
      previewBlock.appendChild(pre);
    }
    els2.detailBody.appendChild(previewBlock);
  }

  // src/ui/import-dialog.js
  var MOVE_REASON_KEYS = /* @__PURE__ */ new Map([
    ["El origen es o pasa por un enlace/junction; solo se permite copiar.", "import.moveReasonLink"],
    ["No se puede mover una ra\xEDz de disco.", "import.moveReasonRoot"],
    ["No se pudo verificar la ruta real del origen; usa Solo copiar.", "import.moveReasonUnverified"]
  ]);
  function importMoveReason(reason) {
    return MOVE_REASON_KEYS.get(reason) ? t(MOVE_REASON_KEYS.get(reason)) : reason;
  }
  function syncImportControls(app2) {
    const { els: els2, state: state2 } = app2;
    const busy = Boolean(state2.importBusy);
    const phase = state2.importBusyAction || "";
    const preview = state2.importPreview;
    const moveBlocked = Boolean(preview && els2.importMode.value === "move" && !preview.canMove);
    els2.importCancelBtn.disabled = busy;
    els2.importSource.disabled = busy;
    els2.importId.disabled = busy;
    els2.importMode.disabled = busy;
    els2.importInspectBtn.disabled = busy;
    els2.importInspectBtn.textContent = busy && phase === "inspect" ? t("import.reviewing") : t("import.review");
    els2.importConfirmBtn.disabled = busy || !preview || moveBlocked;
    els2.importConfirmBtn.textContent = busy && phase === "import" ? t("import.importing") : t("import.confirm");
  }
  function resetImportForm(app2, prefill = {}) {
    const { els: els2, state: state2 } = app2;
    state2.importPreview = null;
    state2.importBusy = false;
    state2.importBusyAction = null;
    els2.importSource.value = prefill.sourcePath || "";
    els2.importId.value = prefill.id || "";
    els2.importMode.value = prefill.mode === "move" ? "move" : "copy";
    els2.importPreview.hidden = true;
    els2.importPreview.innerHTML = "";
    els2.importError.hidden = true;
    els2.importError.textContent = "";
    syncImportControls(app2);
  }
  function showImportError(app2, message) {
    const { els: els2 } = app2;
    els2.importError.hidden = !message;
    els2.importError.textContent = message || "";
  }
  function renderImportPreview(app2, preview) {
    const { els: els2 } = app2;
    els2.importPreview.innerHTML = "";
    els2.importPreview.hidden = false;
    const dl = document.createElement("dl");
    const addRow = (label, value, mono2 = false) => {
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      if (mono2) dd.className = "mono";
      dd.textContent = value;
      dl.append(dt, dd);
    };
    addRow(t("import.previewId"), preview.id, true);
    addRow(t("import.previewOrigin"), preview.sourceDir || preview.sourceInput, true);
    addRow(t("import.previewTarget"), preview.targetPath, true);
    addRow(
      t("import.previewContent"),
      t("import.filesCount", { count: preview.filesCount, size: formatBytes(preview.totalBytes) })
    );
    addRow(
      t("import.previewLicense"),
      `${preview.license}${preview.licenseFiles.length ? ` \xB7 ${preview.licenseFiles.join(", ")}` : ""}`
    );
    if (preview.description) addRow(t("import.previewDescription"), preview.description);
    addRow(t("import.previewCost"), t("project.tokenPerSession", { tokens: formatTokens(preview.descriptionTokens) }));
    if (preview.targetExists) addRow(t("import.previewConflict"), t("import.previewConflictText"));
    if (preview.canMove) {
      addRow(
        t("import.previewMove"),
        preview.outsideProject ? t("import.previewMoveOutside") : t("import.previewMoveInside")
      );
    } else {
      addRow(t("import.previewMove"), t("import.previewMoveUnavailable", { reason: importMoveReason(preview.moveReason) }));
    }
    els2.importPreview.appendChild(dl);
    if (preview.fileSample.length) {
      const sample = document.createElement("div");
      sample.className = "hint";
      sample.style.marginTop = "6px";
      sample.textContent = t("import.previewFiles", {
        files: preview.fileSample.join(", "),
        more: preview.filesCount > preview.fileSample.length ? "\u2026" : ""
      });
      els2.importPreview.appendChild(sample);
    }
  }

  // src/ui/shell.js
  function renderVisibility(app2) {
    const { state: state2, els: els2 } = app2;
    const compact = state2.layout === "compact";
    document.body.dataset.layout = state2.layout;
    els2.compactSummary.hidden = !compact;
    els2.compactTabs.hidden = !compact;
    els2.kpis.hidden = compact;
    els2.expandedTabs.hidden = compact;
    els2.projectNotice.hidden = Boolean(state2.directory);
    const showManage = compact ? state2.compactTab === "skills" : state2.expandedTab === "manage";
    els2.managePane.hidden = !showManage;
    els2.packagesPane.hidden = !(compact && state2.compactTab === "packages");
    const showProject = compact ? state2.compactTab === "project" : state2.expandedTab === "project";
    els2.projectPane.hidden = !showProject;
    const showUsage = compact ? state2.compactTab === "usage" : state2.expandedTab === "usage";
    els2.usagePane.hidden = !showUsage;
    const detailOpen = compact && showManage && state2.detailOpen;
    els2.detailPane.classList.toggle("open", detailOpen);
    const content = els2.managePane.querySelector(".content");
    if (detailOpen) {
      els2.detailPane.setAttribute("role", "dialog");
      els2.detailPane.setAttribute("aria-modal", "true");
      els2.detailPane.setAttribute("aria-labelledby", "detailTitle");
      content.inert = true;
      els2.sidebar.inert = true;
    } else {
      els2.detailPane.removeAttribute("role");
      els2.detailPane.removeAttribute("aria-modal");
      els2.detailPane.removeAttribute("aria-labelledby");
      content.inert = false;
      els2.sidebar.inert = false;
    }
    for (const btn of els2.compactTabs.querySelectorAll("[data-ctab]")) {
      const active2 = btn.dataset.ctab === state2.compactTab;
      btn.classList.toggle("active", active2);
      if (active2) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    }
    for (const btn of els2.expandedTabs.querySelectorAll("[data-etab]")) {
      const active2 = btn.dataset.etab === state2.expandedTab;
      btn.classList.toggle("active", active2);
      if (active2) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    }
  }

  // src/ui/render-packages.js
  function buildPackageCard(app2, name) {
    const { state: state2 } = app2;
    const pkg = state2.packages[name];
    const coverage = packageCoverage(state2, name);
    const isComplete = coverage.total > 0 && coverage.active === coverage.total;
    const isApplied = Boolean(state2.appliedPackages && state2.appliedPackages[name]);
    const isEmpty2 = coverage.total === 0;
    const canApply = Boolean(state2.directory) && !isEmpty2 && !isComplete;
    const canRemove = Boolean(state2.directory) && !isEmpty2 && (isApplied || isComplete);
    const card = document.createElement("article");
    card.className = `pkg-card${isComplete || isApplied ? " is-complete" : coverage.active > 0 ? " is-partial" : ""}${isEmpty2 ? " is-empty" : ""}`;
    card.dataset.package = name;
    if (state2.saving) card.setAttribute("aria-busy", "true");
    const top = document.createElement("div");
    top.className = "pkg-top";
    const pkgName = document.createElement("h3");
    pkgName.className = "pkg-name";
    pkgName.textContent = name;
    pkgName.title = name;
    const right = document.createElement("div");
    right.className = "skill-top";
    if (isApplied || isComplete) {
      const done = document.createElement("span");
      done.className = "status-pill ok";
      done.textContent = t("pkg.appliedStatus");
      right.appendChild(done);
    } else if (isEmpty2) {
      const empty = document.createElement("span");
      empty.className = "status-pill warn";
      empty.textContent = t("pkg.noValidStatus");
      right.appendChild(empty);
    }
    const pkgCount = document.createElement("span");
    pkgCount.className = "pkg-count";
    pkgCount.textContent = `${coverage.active}/${coverage.total}`;
    right.appendChild(pkgCount);
    top.append(pkgName, right);
    const desc = document.createElement("p");
    desc.className = "pkg-desc";
    desc.textContent = isEmpty2 ? t("pkg.noValidDesc") : pkg?.description || t("pkg.noDescription");
    card.append(top, desc);
    const bar = document.createElement("div");
    bar.className = "pkg-bar";
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-label", t("pkg.coverageAria", { name }));
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", String(coverage.total));
    bar.setAttribute("aria-valuenow", String(coverage.active));
    const fill = document.createElement("i");
    fill.style.width = `${coverage.total ? Math.round(coverage.active / coverage.total * 100) : 0}%`;
    bar.appendChild(fill);
    card.appendChild(bar);
    if (coverage.total > 0) {
      const details = document.createElement("details");
      details.className = "pkg-skills";
      const summary = document.createElement("summary");
      summary.textContent = t("pkg.viewSkills", { count: coverage.total });
      const list = document.createElement("ul");
      list.className = "pkg-skill-list";
      for (const id of coverage.ids) {
        const active2 = state2.active.has(id);
        const item = document.createElement("li");
        item.className = `pkg-skill-item${active2 ? " on" : " off"}`;
        const dot = document.createElement("i");
        dot.className = `pkg-skill-dot${active2 ? " on" : ""}`;
        dot.setAttribute("aria-hidden", "true");
        const code = document.createElement("span");
        code.className = "pkg-skill-id";
        code.textContent = id;
        code.title = `${id} \xB7 ${active2 ? t("common.active") : t("common.inactive")}`;
        item.append(dot, code);
        list.appendChild(item);
      }
      details.append(summary, list);
      card.appendChild(details);
    }
    if (canApply || canRemove) {
      const actions2 = document.createElement("div");
      actions2.className = "pkg-actions";
      if (canApply) {
        const replaceBtn = document.createElement("button");
        replaceBtn.type = "button";
        replaceBtn.className = "btn primary";
        replaceBtn.textContent = t("pkg.replace");
        replaceBtn.title = t("pkg.replaceHint");
        replaceBtn.dataset.focusKey = `pkg-replace:${name}`;
        replaceBtn.disabled = state2.saving;
        replaceBtn.addEventListener("click", () => app2.actions.applyPackage(name, "replace"));
        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "btn";
        addBtn.textContent = t("pkg.add");
        addBtn.title = t("pkg.addHint");
        addBtn.dataset.focusKey = `pkg-add:${name}`;
        addBtn.disabled = state2.saving;
        addBtn.addEventListener("click", () => app2.actions.applyPackage(name, "add"));
        actions2.append(replaceBtn, addBtn);
      }
      if (canRemove) {
        const removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.className = "btn danger-ghost";
        removeBtn.textContent = t("pkg.remove");
        removeBtn.title = t("pkg.removeHint");
        removeBtn.dataset.focusKey = `pkg-remove:${name}`;
        removeBtn.disabled = state2.saving;
        removeBtn.addEventListener("click", () => app2.actions.removePackage(name));
        actions2.appendChild(removeBtn);
      }
      card.appendChild(actions2);
    }
    return card;
  }
  function packageIsActive(state2, name) {
    if (state2.appliedPackages && state2.appliedPackages[name]) return true;
    const pkg = state2.packages[name];
    if (!pkg || !Array.isArray(pkg.skills)) return false;
    const valid = new Set(state2.skills.map((skill) => skill.id));
    const ids = pkg.skills.filter((id) => typeof id === "string" && valid.has(id));
    return ids.length > 0 && ids.every((id) => state2.active.has(id));
  }
  function renderPackages(app2) {
    const { state: state2, els: els2 } = app2;
    const names = Object.keys(state2.packages).sort((a, b) => {
      const activeDiff = Number(packageIsActive(state2, b)) - Number(packageIsActive(state2, a));
      return activeDiff || a.localeCompare(b);
    });
    els2.packages.innerHTML = "";
    els2.packagesCompact.innerHTML = "";
    els2.packageCount.textContent = names.length ? `(${names.length})` : "";
    if (!names.length) {
      const span = document.createElement("span");
      span.className = "hint";
      span.textContent = t("pkg.none");
      els2.packages.appendChild(span);
      els2.packagesCompact.appendChild(span.cloneNode(true));
      return;
    }
    for (const name of names) {
      els2.packages.appendChild(buildPackageCard(app2, name));
      els2.packagesCompact.appendChild(buildPackageCard(app2, name));
    }
  }

  // src/ui/render-project.js
  function translateReason(reason) {
    if (getLanguage() === "es") return reason;
    if (reason === "sin acceso o ruta no encontrada") return t("project.reasonUnreadable");
    return reason;
  }
  function renderProject(app2) {
    const { state: state2, els: els2 } = app2;
    els2.projectContent.innerHTML = "";
    const toolbar = document.createElement("div");
    toolbar.className = "proj-toolbar";
    const importBtn = document.createElement("button");
    importBtn.type = "button";
    importBtn.className = "btn small primary";
    importBtn.textContent = t("project.importFromPath");
    importBtn.title = t("project.importFromPathTitle");
    importBtn.dataset.focusKey = "import-from-path";
    importBtn.disabled = state2.importBusy;
    importBtn.addEventListener("click", () => app2.actions.openImportDialog({}));
    toolbar.appendChild(importBtn);
    els2.projectContent.appendChild(toolbar);
    if (!state2.directory) {
      const empty = document.createElement("div");
      empty.className = "detail-empty";
      empty.textContent = t("project.noProject");
      els2.projectContent.appendChild(empty);
      return;
    }
    if (state2.loading && !state2.loadedOnce) {
      for (let i = 0; i < 2; i++) {
        const sk = document.createElement("div");
        sk.className = "skeleton";
        sk.style.height = "72px";
        els2.projectContent.appendChild(sk);
      }
      return;
    }
    const { external, matched, unreadable } = state2.discovered;
    const unmanaged = external.filter((s) => !state2.managedExternal.has(s.id));
    if (external.length) {
      const banner = document.createElement("div");
      banner.className = `proj-banner${unmanaged.length ? "" : " success"}`;
      const b = document.createElement("b");
      b.textContent = unmanaged.length ? t("project.externalBanner", { count: unmanaged.length }) : t("project.allAuthorized");
      const span = document.createElement("span");
      span.textContent = unmanaged.length ? t("project.externalManageBody") : t("project.externalManagedBody");
      banner.append(b, span);
      els2.projectContent.appendChild(banner);
    } else if (matched.length) {
      const ok = document.createElement("div");
      ok.className = "proj-banner success";
      const b = document.createElement("b");
      b.textContent = t("project.matchedBanner", { count: matched.length });
      const span = document.createElement("span");
      span.textContent = t("project.matchedBody");
      ok.append(b, span);
      els2.projectContent.appendChild(ok);
    } else {
      const ok = document.createElement("div");
      ok.className = "proj-banner neutral";
      const b = document.createElement("b");
      b.textContent = t("project.noneTitle");
      const span = document.createElement("span");
      span.textContent = t("project.noneBody");
      ok.append(b, span);
      els2.projectContent.appendChild(ok);
    }
    if (external.length) {
      const label = document.createElement("div");
      label.className = "proj-section-title";
      label.textContent = t("project.externalSection", { count: external.length });
      els2.projectContent.appendChild(label);
      const list = document.createElement("div");
      list.className = "proj-list";
      for (const skill of external) {
        const managed = state2.managedExternal.has(skill.id);
        const active2 = state2.active.has(skill.id);
        const card = document.createElement("div");
        card.className = "proj-item";
        const head = document.createElement("div");
        head.className = "proj-head";
        const idEl = document.createElement("span");
        idEl.className = "skill-id";
        idEl.textContent = skill.id;
        const badges = document.createElement("div");
        badges.className = "skill-top";
        const stateBadge = document.createElement("span");
        stateBadge.className = `badge ${managed ? "ok" : "warn"}`;
        stateBadge.textContent = managed ? t("project.managed") : t("project.unmanaged");
        const tokenBadge = document.createElement("span");
        tokenBadge.className = "badge";
        tokenBadge.textContent = t("project.tokenPerSession", { tokens: formatTokens(skill.descriptionTokens) });
        badges.append(stateBadge, tokenBadge);
        head.append(idEl, badges);
        const source = document.createElement("div");
        source.className = "proj-source";
        source.textContent = t("project.sourceMeta", { path: skill.path, tokens: formatTokens(skill.bodyTokens) });
        const desc = document.createElement("div");
        desc.className = "pkg-desc";
        desc.textContent = skill.description || t("list.noDescription");
        const row = document.createElement("div");
        row.className = "proj-row";
        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.className = "btn small";
        saveBtn.textContent = t("project.saveToBank");
        saveBtn.title = t("project.saveToBankTitle");
        saveBtn.dataset.focusKey = `ext-save:${skill.id}`;
        saveBtn.disabled = state2.saving || state2.importBusy;
        saveBtn.addEventListener(
          "click",
          () => app2.actions.openImportDialog({ sourcePath: skill.path, id: skill.id, mode: "copy" })
        );
        if (managed) {
          const tag = document.createElement("span");
          tag.className = `state-tag${active2 ? " on" : ""}`;
          tag.textContent = active2 ? t("common.active") : t("common.inactive");
          const sw = document.createElement("button");
          sw.type = "button";
          sw.className = `switch${active2 ? " on" : ""}`;
          sw.setAttribute("role", "switch");
          sw.setAttribute("aria-checked", String(active2));
          sw.setAttribute("aria-label", t(active2 ? "switch.deactivateAria" : "switch.activateAria", { id: skill.id }));
          sw.dataset.focusKey = `ext-switch:${skill.id}`;
          sw.disabled = state2.saving;
          sw.addEventListener("click", () => app2.actions.toggleExternal(skill.id, !active2));
          const revoke = document.createElement("button");
          revoke.type = "button";
          revoke.className = "btn small danger-ghost";
          revoke.textContent = t("project.revoke");
          revoke.title = t("project.revokeTitle");
          revoke.dataset.focusKey = `ext-revoke:${skill.id}`;
          revoke.disabled = state2.saving;
          revoke.addEventListener("click", () => app2.actions.revokeExternal(skill.id));
          row.append(tag, sw, saveBtn, revoke);
        } else {
          const note = document.createElement("span");
          note.className = "proj-note";
          note.textContent = t("project.untouchedNote");
          const allow = document.createElement("button");
          allow.type = "button";
          allow.className = "btn small primary";
          allow.textContent = t("project.permit");
          allow.title = t("project.permitTitle", { id: skill.id });
          allow.dataset.focusKey = `ext-allow:${skill.id}`;
          allow.disabled = state2.saving;
          allow.addEventListener("click", () => app2.actions.permitExternal(skill.id));
          row.append(note, saveBtn, allow);
        }
        card.append(head, source, desc, row);
        list.appendChild(card);
      }
      els2.projectContent.appendChild(list);
    }
    if (matched.length) {
      const details = document.createElement("details");
      details.className = "proj-collapse";
      details.open = matched.length <= 4;
      const summary = document.createElement("summary");
      summary.textContent = t("project.matchedSection", { count: matched.length });
      details.appendChild(summary);
      const note = document.createElement("div");
      note.className = "proj-note";
      note.style.marginBottom = "8px";
      note.textContent = t("project.matchedNote");
      details.appendChild(note);
      const list = document.createElement("div");
      list.className = "proj-list";
      for (const skill of matched) {
        const card = document.createElement("div");
        card.className = "proj-item";
        const head = document.createElement("div");
        head.className = "proj-head";
        const idEl = document.createElement("span");
        idEl.className = "skill-id";
        idEl.textContent = skill.id;
        const coverageBadge = document.createElement("span");
        coverageBadge.className = "badge ok";
        coverageBadge.textContent = t("project.inBank");
        const stateBadge = document.createElement("span");
        const isActive = state2.active.has(skill.id);
        stateBadge.className = `badge ${isActive ? "ok" : ""}`;
        stateBadge.textContent = isActive ? t("common.active") : t("common.inactive");
        head.append(idEl, coverageBadge, stateBadge);
        const source = document.createElement("div");
        source.className = "proj-source";
        source.textContent = skill.path;
        card.append(head, source);
        list.appendChild(card);
      }
      details.appendChild(list);
      els2.projectContent.appendChild(details);
    }
    if (unreadable.length) {
      const label = document.createElement("div");
      label.className = "proj-section-title";
      label.textContent = t("project.unreadableSection", { count: unreadable.length });
      els2.projectContent.appendChild(label);
      const list = document.createElement("div");
      list.className = "proj-list";
      for (const item of unreadable) {
        const card = document.createElement("div");
        card.className = "proj-item";
        const source = document.createElement("div");
        source.className = "proj-source";
        source.textContent = item.source;
        const reason = document.createElement("div");
        reason.className = "proj-note";
        reason.textContent = translateReason(item.reason);
        card.append(source, reason);
        list.appendChild(card);
      }
      els2.projectContent.appendChild(list);
    }
  }

  // src/ui/render-usage.js
  function dayNames() {
    return [0, 1, 2, 3, 4, 5, 6].map((index) => t(`day.${index}`));
  }
  function renderUsage(app2) {
    const { state: state2, els: els2 } = app2;
    els2.usageContent.innerHTML = "";
    const compact = state2.layout === "compact";
    const effectiveScope = state2.directory ? state2.usageScope : "all";
    const skillsById = Object.fromEntries(allProjectSkills(state2).map((skill) => [skill.id, skill]));
    const now = Date.now();
    const names = dayNames();
    const baseAgg = aggregateUsage(state2.usageEvents, {
      skillsById,
      project: state2.directory,
      scope: effectiveScope,
      rangeDays: state2.usageRange,
      now
    });
    const hasSliceFilter = Boolean(state2.usageSlot || state2.usageDay);
    const filterLabel = state2.usageSlot ? `${names[state2.usageSlot.day]} ${String(state2.usageSlot.hour).padStart(2, "0")}:00` : state2.usageDay ? t("usage.dayFilter", { day: state2.usageDay }) : "";
    const agg = hasSliceFilter ? aggregateUsage(state2.usageEvents, {
      skillsById,
      project: state2.directory,
      scope: effectiveScope,
      rangeDays: state2.usageRange,
      now,
      slot: state2.usageSlot,
      day: state2.usageDay
    }) : baseAgg;
    const toolbar = document.createElement("div");
    toolbar.className = "usage-toolbar";
    const controls = document.createElement("div");
    controls.className = "usage-controls";
    const period = document.createElement("select");
    period.id = "usagePeriod";
    period.className = "text-input";
    period.dataset.focusKey = "usage-period";
    period.setAttribute("aria-label", t("usage.periodAria"));
    for (const days of [7, 30, 90, 180, 365]) {
      const opt = document.createElement("option");
      opt.value = String(days);
      opt.textContent = t("usage.lastDays", { days });
      opt.selected = state2.usageRange === days;
      period.appendChild(opt);
    }
    period.addEventListener("change", () => {
      state2.usageRange = Number(period.value);
      state2.usageSlot = null;
      state2.usageDay = null;
      app2.actions.saveUiState();
      app2.actions.renderAll();
    });
    const scope = document.createElement("select");
    scope.id = "usageScope";
    scope.className = "text-input";
    scope.dataset.focusKey = "usage-scope";
    scope.setAttribute("aria-label", t("usage.scopeAria"));
    const optProject = document.createElement("option");
    optProject.value = "project";
    optProject.textContent = t("scope.project");
    optProject.disabled = !state2.directory;
    optProject.selected = effectiveScope === "project";
    const optAll = document.createElement("option");
    optAll.value = "all";
    optAll.textContent = t("scope.all");
    optAll.selected = effectiveScope === "all";
    scope.append(optProject, optAll);
    scope.addEventListener("change", () => {
      state2.usageScope = scope.value;
      state2.usageSlot = null;
      state2.usageDay = null;
      app2.actions.saveUiState();
      app2.actions.renderAll();
    });
    controls.append(period, scope);
    const actions2 = document.createElement("div");
    actions2.className = "usage-actions";
    const importBtn = document.createElement("button");
    importBtn.type = "button";
    importBtn.className = "btn small";
    importBtn.dataset.focusKey = "usage-import";
    importBtn.textContent = state2.importing ? t("import.importing") : t("usage.import");
    importBtn.title = t("usage.importTitle");
    importBtn.disabled = state2.importing || state2.loading || state2.usageLoading;
    importBtn.addEventListener("click", () => void app2.actions.importHistory());
    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "btn small danger-ghost";
    clearBtn.dataset.focusKey = "usage-clear";
    clearBtn.textContent = t("usage.clear");
    clearBtn.disabled = state2.usageLoading || state2.importing;
    clearBtn.title = t("usage.clearTitleAttr");
    clearBtn.addEventListener("click", () => app2.actions.clearUsageHistory());
    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "btn small";
    copyBtn.dataset.focusKey = "usage-copy";
    copyBtn.textContent = t("usage.copy");
    copyBtn.title = t("usage.copyTitle");
    copyBtn.disabled = state2.usageLoading || state2.importing;
    copyBtn.addEventListener(
      "click",
      () => void app2.actions.copyUsageReport(
        agg,
        effectiveScope === "project" ? t("scope.project") : t("scope.all"),
        filterLabel
      )
    );
    actions2.append(copyBtn, importBtn, clearBtn);
    toolbar.append(controls, actions2);
    els2.usageContent.appendChild(toolbar);
    if (hasSliceFilter) {
      const filterBar = document.createElement("div");
      filterBar.className = "usage-filter-bar";
      const pill = document.createElement("span");
      pill.className = "usage-filter-pill";
      pill.textContent = t("usage.filterActive", { label: filterLabel });
      const clearFilter = document.createElement("button");
      clearFilter.type = "button";
      clearFilter.className = "btn small";
      clearFilter.dataset.focusKey = "usage-clear-filter";
      clearFilter.textContent = t("usage.removeFilter");
      clearFilter.addEventListener("click", () => {
        state2.usageSlot = null;
        state2.usageDay = null;
        app2.pendingFocusKey = "usage-period";
        app2.actions.renderAll();
      });
      filterBar.append(pill, clearFilter);
      els2.usageContent.appendChild(filterBar);
    }
    if (state2.usageErrors.length) {
      const warn2 = document.createElement("div");
      warn2.className = "banner error";
      warn2.textContent = t("usage.errors", { errors: state2.usageErrors.join(" \xB7 ") });
      els2.usageContent.appendChild(warn2);
    }
    if (state2.usageLoading) {
      const cards2 = document.createElement("div");
      cards2.className = "usage-cards";
      for (let i = 0; i < 3; i++) {
        const sk = document.createElement("div");
        sk.className = "skeleton";
        sk.style.height = "72px";
        cards2.appendChild(sk);
      }
      els2.usageContent.appendChild(cards2);
      const box = document.createElement("div");
      box.className = "skeleton";
      box.style.height = "160px";
      els2.usageContent.appendChild(box);
      return;
    }
    const activeSkills = activeEntries(state2);
    const unusedActive = activeSkills.filter((skill) => !baseAgg.bySkill.has(skill.id));
    const unusedTokens = activeTokensFor(unusedActive);
    const top = agg.topSkills[0];
    const cards = document.createElement("div");
    cards.className = "usage-cards";
    const makeCard = (label, value, sub) => {
      const card = document.createElement("div");
      card.className = "usage-card";
      const lbl = document.createElement("span");
      lbl.className = "label";
      lbl.textContent = label;
      const b = document.createElement("b");
      b.textContent = value;
      const small = document.createElement("small");
      small.textContent = sub;
      card.append(lbl, b, small);
      return card;
    };
    cards.append(
      makeCard(t("usage.cardInvocations"), String(agg.totalLoads), `${agg.autoCount} auto \xB7 ${agg.manualCount} manual`),
      makeCard(
        t("usage.cardTopSkill"),
        top ? top.id : "\u2014",
        top ? t("usage.cardTopSub", { count: top.total, tokens: formatTokens(top.estTokens) }) : t("usage.cardNoRecords")
      ),
      makeCard(
        t("usage.cardUnused"),
        String(unusedActive.length),
        unusedActive.length ? t("usage.cardUnusedSave", { tokens: formatTokens(unusedTokens) }) : t("usage.cardUnusedNone")
      )
    );
    els2.usageContent.appendChild(cards);
    if (!agg.totalLoads) {
      const box = document.createElement("div");
      box.className = "usage-box";
      const empty = document.createElement("div");
      empty.className = "empty-state";
      const strong = document.createElement("strong");
      if (hasSliceFilter) {
        strong.textContent = t("usage.noLoadsFiltered", { label: filterLabel });
        empty.appendChild(strong);
        const text = document.createElement("span");
        text.textContent = t("usage.noLoadsFilteredHint");
        empty.appendChild(text);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn small";
        btn.textContent = t("usage.removeFilter");
        btn.addEventListener("click", () => {
          state2.usageSlot = null;
          state2.usageDay = null;
          app2.pendingFocusKey = "usage-period";
          app2.actions.renderAll();
        });
        empty.appendChild(btn);
      } else {
        strong.textContent = t("usage.noLoadsTitle");
        empty.appendChild(strong);
        const steps = [t("usage.step1"), t("usage.step2"), t("usage.step3")];
        for (const text of steps) {
          const p2 = document.createElement("span");
          p2.textContent = text;
          empty.appendChild(p2);
        }
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn small primary";
        btn.textContent = state2.importing ? t("import.importing") : t("usage.import");
        btn.disabled = state2.importing;
        btn.addEventListener("click", () => void app2.actions.importHistory());
        empty.appendChild(btn);
      }
      box.appendChild(empty);
      els2.usageContent.appendChild(box);
    } else {
      const manualInactive = agg.ranking.filter((r) => r.manual > 0 && !state2.active.has(r.id));
      if (unusedActive.length || manualInactive.length) {
        const box = document.createElement("div");
        box.className = "usage-box";
        const title = document.createElement("h3");
        title.textContent = t("usage.suggestions");
        box.appendChild(title);
        const list = document.createElement("div");
        list.className = "insight-list";
        if (unusedActive.length) {
          const item = document.createElement("div");
          item.className = "insight-item";
          const text = document.createElement("p");
          text.className = "insight";
          const b = document.createElement("b");
          b.textContent = t("usage.unusedInsightTitle", { count: unusedActive.length, days: agg.rangeDays });
          text.append(
            b,
            document.createTextNode(
              `${unusedActive.slice(0, 5).map((s) => s.id).join(", ")}${unusedActive.length > 5 ? "\u2026" : ""}. ${t(
                "usage.unusedInsightBody",
                { count: unusedActive.length, tokens: unusedTokens }
              )}`
            )
          );
          item.appendChild(text);
          if (state2.directory) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn small";
            btn.textContent = t("usage.deactivateUnused");
            btn.dataset.focusKey = "insight-deactivate-unused";
            btn.disabled = state2.saving;
            btn.addEventListener("click", async () => {
              const active2 = activeEntries(state2);
              const target = new Set(unusedActive.map((s) => s.id));
              const next = new Set([...state2.active].filter((id) => !target.has(id)));
              const removed = active2.filter((s) => target.has(s.id));
              if (!removed.length) return;
              const ok = await confirmAction(app2, {
                title: t("usage.deactivateUnusedTitle"),
                body: t("usage.deactivateUnusedBody", {
                  count: removed.length,
                  ids: removed.map((s) => s.id).join(", "),
                  tokens: formatTokens(activeTokensFor(removed))
                }),
                confirmLabel: t("usage.deactivateUnusedConfirm"),
                danger: true
              });
              if (!ok) return;
              const saved = await app2.actions.persistActive(next, { silent: true });
              if (saved) {
                showToast(app2, t("usage.deactivatedUnused", { count: removed.length }), "success", {
                  actionLabel: t("common.undo"),
                  onAction: () => app2.actions.undoActive(),
                  duration: 7e3
                });
              }
            });
            item.appendChild(btn);
          }
          list.appendChild(item);
        }
        if (manualInactive.length) {
          const item = document.createElement("div");
          item.className = "insight-item";
          const text = document.createElement("p");
          text.className = "insight";
          const b = document.createElement("b");
          b.textContent = t("usage.manualInsightTitle");
          text.append(
            b,
            document.createTextNode(
              `${manualInactive.slice(0, 5).map((r) => r.id).join(", ")}. ${t("usage.manualInsightBody")}`
            )
          );
          item.appendChild(text);
          if (state2.directory) {
            const ids = manualInactive.map((r) => r.id).filter((id) => state2.skills.some((s) => s.id === id));
            if (ids.length) {
              const btn = document.createElement("button");
              btn.type = "button";
              btn.className = "btn small";
              btn.textContent = t("usage.activateThese");
              btn.dataset.focusKey = "insight-activate-manual";
              btn.disabled = state2.saving;
              btn.addEventListener("click", async () => {
                const next = /* @__PURE__ */ new Set([...state2.active, ...ids]);
                const saved = await app2.actions.persistActive(next, { silent: true });
                if (saved) {
                  showToast(app2, t("usage.activatedManual", { count: ids.length }), "success", {
                    actionLabel: t("common.undo"),
                    onAction: () => app2.actions.undoActive(),
                    duration: 7e3
                  });
                }
              });
              item.appendChild(btn);
            }
          }
          list.appendChild(item);
        }
        box.appendChild(list);
        els2.usageContent.appendChild(box);
      }
      const grid = document.createElement("div");
      grid.className = "usage-grid";
      const rankBox = document.createElement("div");
      rankBox.className = "usage-box";
      const rankTitle = document.createElement("h3");
      rankTitle.textContent = t("usage.rankingTitle");
      rankBox.appendChild(rankTitle);
      const rankHint = document.createElement("div");
      rankHint.className = "hint";
      rankHint.style.marginBottom = "4px";
      rankHint.textContent = t("usage.rankingHint");
      rankBox.appendChild(rankHint);
      const maxCount = Math.max(1, ...agg.ranking.map((r) => r.total));
      const rankLimit = compact ? 8 : 15;
      for (const [index, item] of agg.ranking.slice(0, rankLimit).entries()) {
        const row = document.createElement("button");
        row.type = "button";
        row.className = "rank-row";
        row.dataset.focusKey = `rank:${item.id}`;
        row.title = t("usage.openDetailTitle", { id: item.id });
        row.addEventListener("click", () => app2.actions.openSkillFromUsage(item.id));
        const pos = document.createElement("span");
        pos.className = "rank-pos";
        pos.textContent = `#${index + 1}`;
        const name = document.createElement("span");
        name.className = "rank-name";
        name.textContent = item.id;
        const meta = document.createElement("span");
        meta.className = "rank-meta";
        meta.textContent = t("usage.rankMeta", {
          count: item.total,
          tokens: formatTokens(item.estTokens),
          last: formatLastUsed(item.lastUsed)
        });
        const bar = document.createElement("div");
        bar.className = "rank-bar";
        const fill = document.createElement("i");
        fill.style.width = `${Math.max(4, Math.round(item.total / maxCount * 100))}%`;
        bar.appendChild(fill);
        row.append(pos, name, meta, bar);
        rankBox.appendChild(row);
      }
      if (agg.ranking.length > rankLimit) {
        const more = document.createElement("div");
        more.className = "hint";
        more.style.marginTop = "6px";
        more.textContent = t("usage.moreRanking", { shown: rankLimit, total: agg.ranking.length });
        rankBox.appendChild(more);
      }
      grid.appendChild(rankBox);
      const rightCol = document.createElement("div");
      rightCol.style.display = "flex";
      rightCol.style.flexDirection = "column";
      rightCol.style.gap = "8px";
      rightCol.style.minWidth = "0";
      const heatBox = document.createElement("div");
      heatBox.className = "usage-box";
      const heatTitle = document.createElement("h3");
      heatTitle.textContent = t("usage.heatTitle");
      heatBox.appendChild(heatTitle);
      let maxHeat = 0;
      let peakHeat = { day: 0, hour: 0, value: 0 };
      for (let d = 0; d < 7; d++) {
        for (let h = 0; h < 24; h++) {
          const v2 = baseAgg.heatmap[d][h];
          if (v2 > maxHeat) maxHeat = v2;
          if (v2 > peakHeat.value) peakHeat = { day: d, hour: h, value: v2 };
        }
      }
      const heatSummary = peakHeat.value ? t("usage.heatSummary", {
        day: names[peakHeat.day],
        hour: String(peakHeat.hour).padStart(2, "0"),
        count: peakHeat.value
      }) : t("usage.noActivity");
      const heatHint = document.createElement("div");
      heatHint.className = "hint";
      heatHint.style.marginBottom = "4px";
      heatHint.textContent = t("usage.heatHint");
      heatBox.appendChild(heatHint);
      const heatWrap = document.createElement("div");
      heatWrap.className = "heatmap-wrap";
      const heat = document.createElement("div");
      heat.className = "heatmap";
      heat.setAttribute("role", "group");
      heat.setAttribute("aria-label", t("usage.heatAria", { summary: heatSummary }));
      for (let d = 0; d < 7; d++) {
        const label = document.createElement("span");
        label.className = "heat-label";
        label.textContent = names[d];
        heat.appendChild(label);
        for (let h = 0; h < 24; h++) {
          const value = baseAgg.heatmap[d][h];
          const cell = document.createElement("button");
          cell.type = "button";
          const selected = state2.usageSlot && state2.usageSlot.day === d && state2.usageSlot.hour === h;
          cell.className = `heat-cell${value ? " has" : ""}${selected ? " selected" : ""}`;
          if (value) {
            const pct = Math.max(22, Math.round(value / Math.max(1, maxHeat) * 100));
            cell.style.background = `color-mix(in srgb, var(--accent) ${pct}%, transparent)`;
          }
          const slotLabel = `${names[d]} ${String(h).padStart(2, "0")}:00`;
          cell.dataset.focusKey = `heat:${d}:${h}`;
          cell.title = t("usage.cellTitle", { slot: slotLabel, count: value });
          cell.setAttribute("aria-label", t("usage.cellAria", { slot: slotLabel, count: value }));
          cell.setAttribute("aria-pressed", String(Boolean(selected)));
          if (value) {
            cell.addEventListener("click", () => {
              const same = state2.usageSlot && state2.usageSlot.day === d && state2.usageSlot.hour === h;
              state2.usageSlot = same ? null : { day: d, hour: h };
              state2.usageDay = null;
              app2.actions.renderAll();
            });
          } else {
            cell.disabled = true;
          }
          heat.appendChild(cell);
        }
      }
      heatWrap.appendChild(heat);
      const hours = document.createElement("div");
      hours.className = "heat-hours";
      hours.appendChild(document.createElement("span"));
      for (let h = 0; h < 24; h++) {
        const span = document.createElement("span");
        span.textContent = h % 6 === 0 ? String(h) : "";
        span.style.textAlign = "left";
        hours.appendChild(span);
      }
      heatWrap.appendChild(hours);
      heatBox.appendChild(heatWrap);
      const legend = document.createElement("div");
      legend.className = "heat-legend";
      legend.textContent = t("usage.less");
      for (const pct of [14, 40, 70, 100]) {
        const sw = document.createElement("i");
        sw.style.background = `color-mix(in srgb, var(--accent) ${pct}%, transparent)`;
        legend.appendChild(sw);
      }
      legend.append(document.createTextNode(t("usage.more")));
      heatBox.appendChild(legend);
      const heatFoot = document.createElement("div");
      heatFoot.className = "hint";
      heatFoot.style.marginTop = "4px";
      heatFoot.textContent = heatSummary;
      heatBox.appendChild(heatFoot);
      rightCol.appendChild(heatBox);
      const trendBox = document.createElement("div");
      trendBox.className = "usage-box";
      const trendTitle = document.createElement("h3");
      trendTitle.textContent = baseAgg.rangeDays > baseAgg.trend.length ? t("usage.trendTitleLong", { shown: baseAgg.trend.length, days: baseAgg.rangeDays }) : t("usage.trendTitle", { days: baseAgg.trend.length });
      trendBox.appendChild(trendTitle);
      const trendHint = document.createElement("div");
      trendHint.className = "hint";
      trendHint.style.marginBottom = "4px";
      trendHint.textContent = t("usage.trendHint");
      trendBox.appendChild(trendHint);
      const trend = document.createElement("div");
      trend.className = "trend";
      trend.style.setProperty("--days", String(baseAgg.trend.length));
      trend.setAttribute("role", "group");
      let maxTrend = 0;
      let peakTrend = { day: "", count: 0 };
      for (const point of baseAgg.trend) {
        if (point.count > maxTrend) maxTrend = point.count;
        if (point.count > peakTrend.count) peakTrend = point;
      }
      const trendTotal = baseAgg.trend.reduce((sum, point) => sum + point.count, 0);
      const maxTrendSafe = Math.max(1, maxTrend);
      for (const [index, point] of baseAgg.trend.entries()) {
        const col = document.createElement("button");
        col.type = "button";
        const selected = state2.usageDay === point.day;
        col.className = `trend-col${point.count === maxTrend && point.count > 0 ? " is-peak" : ""}${selected ? " selected" : ""}`;
        col.dataset.focusKey = `trend:${point.day}`;
        col.title = t("usage.trendColTitle", { day: point.day, count: point.count });
        col.setAttribute("aria-label", t("usage.trendColAria", { day: point.day, count: point.count }));
        col.setAttribute("aria-pressed", String(selected));
        if (point.count > 0) {
          col.addEventListener("click", () => {
            const same = state2.usageDay === point.day;
            state2.usageDay = same ? null : point.day;
            state2.usageSlot = null;
            app2.actions.renderAll();
          });
        } else {
          col.disabled = true;
        }
        const bar = document.createElement("div");
        bar.className = `trend-bar${point.count ? "" : " zero"}`;
        const pct = point.count ? Math.max(8, Math.round(point.count / maxTrendSafe * 100)) : 0;
        bar.style.height = `${Math.max(2, Math.round(pct / 100 * 78))}px`;
        col.append(bar);
        const day = document.createElement("span");
        day.className = "trend-day";
        day.textContent = index === 0 || index === baseAgg.trend.length - 1 || index % 5 === 0 ? point.day.slice(8) : "";
        col.appendChild(day);
        trend.appendChild(col);
      }
      trendBox.appendChild(trend);
      const trendFoot = document.createElement("div");
      trendFoot.className = "hint";
      trendFoot.style.marginTop = "6px";
      trendFoot.textContent = peakTrend.count ? t("usage.trendPeak", { day: peakTrend.day, count: peakTrend.count, total: trendTotal }) : t("usage.trendNone");
      trendBox.appendChild(trendFoot);
      rightCol.appendChild(trendBox);
      grid.appendChild(rightCol);
      els2.usageContent.appendChild(grid);
    }
    const privacy = document.createElement("details");
    privacy.className = "privacy-note";
    const summary = document.createElement("summary");
    summary.textContent = t("usage.privacyTitle");
    const p = document.createElement("p");
    p.textContent = t("usage.privacyBody");
    privacy.append(summary, p);
    els2.usageContent.appendChild(privacy);
  }

  // src/ui/render-all.js
  function captureUiState(app2) {
    const { els: els2 } = app2;
    const active2 = document.activeElement;
    return {
      focusKey: active2 && active2.dataset ? active2.dataset.focusKey || null : null,
      list: els2.list.scrollTop,
      sidebar: els2.sidebar.scrollTop,
      detail: els2.detailBody.scrollTop,
      usage: els2.usageContent.scrollTop,
      project: els2.projectContent.scrollTop
    };
  }
  function restoreUiState(app2, snap) {
    const { els: els2 } = app2;
    els2.list.scrollTop = snap.list;
    els2.sidebar.scrollTop = snap.sidebar;
    els2.detailBody.scrollTop = snap.detail;
    els2.usageContent.scrollTop = snap.usage;
    els2.projectContent.scrollTop = snap.project;
    const key = app2.pendingFocusKey || snap.focusKey;
    app2.pendingFocusKey = null;
    if (!key) return;
    if (key === "detail-close") {
      els2.closeDetail.focus({ preventScroll: true });
      return;
    }
    const selector = `[data-focus-key="${String(key).replace(/"/g, '\\"')}"]`;
    const target = document.querySelector(selector);
    if (target && typeof target.focus === "function") target.focus({ preventScroll: true });
  }
  function renderAll(app2) {
    const snap = captureUiState(app2);
    renderVisibility(app2);
    renderError(app2);
    renderKpis(app2);
    renderStateFilters(app2);
    renderCategoryOptions(app2);
    renderPackages(app2);
    renderList(app2);
    renderDetail(app2);
    renderProject(app2);
    if (!app2.els.usagePane.hidden) renderUsage(app2);
    renderControls(app2);
    restoreUiState(app2, snap);
  }

  // src/ui/elements.js
  function getElements() {
    return {
      project: document.querySelector("#project"),
      langSelect: document.querySelector("#langSelect"),
      helpBtn: document.querySelector("#helpBtn"),
      helpClose: document.querySelector("#helpClose"),
      bankBtn: document.querySelector("#bankBtn"),
      bankClose: document.querySelector("#bankClose"),
      refreshBtn: document.querySelector("#refreshBtn"),
      bankPanel: document.querySelector("#bankPanel"),
      bankPath: document.querySelector("#bankPath"),
      bankError: document.querySelector("#bankError"),
      saveBank: document.querySelector("#saveBank"),
      reloadBank: document.querySelector("#reloadBank"),
      helpPanel: document.querySelector("#helpPanel"),
      configPathLabel: document.querySelector("#configPathLabel"),
      error: document.querySelector("#error"),
      errorTitle: document.querySelector("#errorTitle"),
      errorText: document.querySelector("#errorText"),
      errorDetails: document.querySelector("#errorDetails"),
      errorCode: document.querySelector("#errorCode"),
      errorRetry: document.querySelector("#errorRetry"),
      errorDismiss: document.querySelector("#errorDismiss"),
      projectNotice: document.querySelector("#projectNotice"),
      compactSummary: document.querySelector("#compactSummary"),
      cActive: document.querySelector("#cActive"),
      cTotal: document.querySelector("#cTotal"),
      cTokens: document.querySelector("#cTokens"),
      cSavings: document.querySelector("#cSavings"),
      cBudget: document.querySelector("#cBudget"),
      cMeter: document.querySelector("#cMeter"),
      cMeterWrap: document.querySelector("#cMeterWrap"),
      kpis: document.querySelector("#kpis"),
      kpiActive: document.querySelector("#kpiActive"),
      kpiActiveSub: document.querySelector("#kpiActiveSub"),
      kpiTokensCard: document.querySelector("#kpiTokensCard"),
      kpiBudgetBadge: document.querySelector("#kpiBudgetBadge"),
      kpiTokens: document.querySelector("#kpiTokens"),
      kpiTokensSub: document.querySelector("#kpiTokensSub"),
      kpiMeter: document.querySelector("#kpiMeter"),
      kpiMeterWrap: document.querySelector("#kpiMeterWrap"),
      kpiSavings: document.querySelector("#kpiSavings"),
      kpiSavingsSub: document.querySelector("#kpiSavingsSub"),
      kpiPackages: document.querySelector("#kpiPackages"),
      kpiPackagesSub: document.querySelector("#kpiPackagesSub"),
      compactTabs: document.querySelector("#compactTabs"),
      expandedTabs: document.querySelector("#expandedTabs"),
      ctabSkills: document.querySelector("#ctabSkills"),
      ctabPackages: document.querySelector("#ctabPackages"),
      ctabProject: document.querySelector("#ctabProject"),
      etabProject: document.querySelector("#etabProject"),
      managePane: document.querySelector("#managePane"),
      sidebar: document.querySelector("#sidebar"),
      packages: document.querySelector("#packages"),
      packageCount: document.querySelector("#packageCount"),
      search: document.querySelector("#search"),
      stateFilters: document.querySelector("#stateFilters"),
      categorySelect: document.querySelector("#categorySelect"),
      sortSelect: document.querySelector("#sortSelect"),
      resultCount: document.querySelector("#resultCount"),
      bulkMenu: document.querySelector("#bulkMenu"),
      activateVisible: document.querySelector("#activateVisible"),
      deactivateVisible: document.querySelector("#deactivateVisible"),
      deactivateAll: document.querySelector("#deactivateAll"),
      undoBtn: document.querySelector("#undoBtn"),
      list: document.querySelector("#list"),
      detailPane: document.querySelector("#detailPane"),
      closeDetail: document.querySelector("#closeDetail"),
      detailBody: document.querySelector("#detailBody"),
      packagesPane: document.querySelector("#packagesPane"),
      packagesCompact: document.querySelector("#packagesCompact"),
      projectPane: document.querySelector("#projectPane"),
      projectContent: document.querySelector("#projectContent"),
      usagePane: document.querySelector("#usagePane"),
      usageContent: document.querySelector("#usageContent"),
      confirmDialog: document.querySelector("#confirmDialog"),
      confirmTitle: document.querySelector("#confirmTitle"),
      confirmBody: document.querySelector("#confirmBody"),
      confirmOk: document.querySelector("#confirmOk"),
      confirmCancel: document.querySelector("#confirmCancel"),
      toast: document.querySelector("#toast"),
      toastMsg: document.querySelector("#toastMsg"),
      toastAction: document.querySelector("#toastAction"),
      toastClose: document.querySelector("#toastClose"),
      importDialog: document.querySelector("#importDialog"),
      importSource: document.querySelector("#importSource"),
      importId: document.querySelector("#importId"),
      importMode: document.querySelector("#importMode"),
      importPreview: document.querySelector("#importPreview"),
      importError: document.querySelector("#importError"),
      importCancelBtn: document.querySelector("#importCancelBtn"),
      importInspectBtn: document.querySelector("#importInspectBtn"),
      importConfirmBtn: document.querySelector("#importConfirmBtn")
    };
  }

  // src/main.js
  var host = createOpenChamberHost();
  var els = getElements();
  var DEFAULT_BANK = "~/Documents/opencode-skills";
  var state = {
    directory: null,
    surface: "page",
    layout: "expanded",
    bankPath: DEFAULT_BANK,
    initialized: false,
    loadedOnce: false,
    uiLoaded: false,
    loading: false,
    saving: false,
    invoking: false,
    error: "",
    errorTitle: "",
    errorRetry: null,
    compactTab: "skills",
    expandedTab: "manage",
    query: "",
    stateFilter: "all",
    categoryFilter: "all",
    sort: "name",
    selectedId: null,
    detailOpen: false,
    skills: [],
    packages: {},
    appliedPackages: {},
    active: /* @__PURE__ */ new Set(),
    managedExternal: /* @__PURE__ */ new Set(),
    discovered: { external: [], matched: [], unreadable: [] },
    configPath: ".opencode/opencode.json",
    configText: "",
    config: {},
    previewCache: /* @__PURE__ */ new Map(),
    previewId: null,
    previewContent: "",
    previewLoading: false,
    previewError: "",
    usageEvents: [],
    usageErrors: [],
    usageRange: 30,
    usageScope: "project",
    usageSlot: null,
    usageDay: null,
    usageLoading: false,
    importing: false,
    importPreview: null,
    importBusy: false,
    importBusyAction: null,
    language: "auto",
    undo: null,
    toastTimer: null,
    toastActionHandler: null
  };
  var app = {
    host,
    state,
    els,
    actions: {},
    pendingFocusKey: null
  };
  var uiSaveTimer = null;
  function saveUiState() {
    if (uiSaveTimer) clearTimeout(uiSaveTimer);
    uiSaveTimer = setTimeout(() => {
      host.storage.set("uiState", {
        compactTab: state.compactTab,
        expandedTab: state.expandedTab,
        query: state.query,
        stateFilter: state.stateFilter,
        categoryFilter: state.categoryFilter,
        sort: state.sort,
        selectedId: state.selectedId,
        usageRange: state.usageRange,
        usageScope: state.usageScope,
        language: state.language
      }).catch(() => {
      });
    }, 250);
  }
  function clearFilters() {
    state.query = "";
    state.stateFilter = "all";
    state.categoryFilter = "all";
    els.search.value = "";
    saveUiState();
    renderAll(app);
    els.search.focus();
  }
  async function loadUsageRaw() {
    state.usageLoading = true;
    try {
      const res = await readUsageEvents(host);
      state.usageEvents = res.events;
      state.usageErrors = res.errors;
    } catch (error) {
      state.usageErrors = [errorText2(error)];
    } finally {
      state.usageLoading = false;
    }
  }
  async function importHistory() {
    if (state.importing) return;
    state.importing = true;
    renderAll(app);
    try {
      const response = await requestHistoryImport(host, state.bankPath);
      let data = null;
      try {
        data = JSON.parse(response.body);
      } catch {
        data = null;
      }
      if (!data || data.ok === false || response.status >= 400) {
        throw new Error(data?.error || `HTTP ${response.status}`);
      }
      await loadUsageRaw();
      showToast(
        app,
        t("history.imported", {
          imported: data.imported,
          allowed: data.allowedSkills ?? t("history.allSkills")
        }),
        "success"
      );
    } catch (error) {
      const code = error && typeof error === "object" ? error.code : "";
      if (code === "NO_SERVICE") {
        showToast(app, t("history.noService"), "error");
      } else {
        showToast(app, t("history.importFailed", { error: errorText2(error) }), "error");
      }
    } finally {
      state.importing = false;
      renderAll(app);
    }
  }
  async function clearUsageHistory() {
    const ok = await confirmAction(app, {
      title: t("usage.clearTitle"),
      body: t("usage.clearBody"),
      confirmLabel: t("usage.clearConfirm"),
      danger: true
    });
    if (!ok) return;
    try {
      await clearUsageEvents(host);
      await loadUsageRaw();
      showToast(app, t("usage.cleared"), "info");
    } catch (error) {
      setError(app, errorText2(error), { title: t("usage.clearErrorTitle") });
    }
    renderAll(app);
  }
  async function loadAll() {
    if (state.loading) return;
    state.loading = true;
    state.error = "";
    state.errorTitle = "";
    state.errorRetry = null;
    renderAll(app);
    try {
      const saved = await host.storage.get("bankPath");
      if (typeof saved === "string" && saved.trim()) {
        try {
          state.bankPath = normalizeBankPath(saved);
        } catch {
          state.bankPath = DEFAULT_BANK;
        }
      }
      els.bankPath.value = state.bankPath;
      const bank = await loadBank(host, state.bankPath);
      state.skills = bank.skills;
      state.packages = bank.packages;
      state.previewCache.clear();
      state.previewId = null;
      state.previewContent = "";
      state.previewError = "";
      if (state.directory) {
        const projectConfig = await readProjectConfig(host);
        state.configPath = projectConfig.path;
        state.configText = projectConfig.text;
        state.config = projectConfig.config;
        state.managedExternal = await loadConsent(host, state.directory);
        state.appliedPackages = await loadPackageState(host, state.directory);
        try {
          state.discovered = await discoverProjectSkills(host, {
            config: projectConfig.config,
            bankPath: state.bankPath,
            bankSkillIds: new Set(state.skills.map((s) => s.id)),
            directory: state.directory
          });
        } catch {
          state.discovered = { external: [], matched: [], unreadable: [] };
        }
        state.active = activeFromConfig(projectConfig.config, [
          ...state.skills.map((s) => s.id),
          ...state.managedExternal
        ]);
        for (const skill of state.discovered.matched) {
          if (skillEffect(projectConfig.config, skill.id) === null) state.active.add(skill.id);
        }
        for (const id of state.managedExternal) {
          if (skillEffect(projectConfig.config, id) === null) state.active.delete(id);
        }
      } else {
        state.active = /* @__PURE__ */ new Set();
        state.managedExternal = /* @__PURE__ */ new Set();
        state.appliedPackages = {};
        state.discovered = { external: [], matched: [], unreadable: [] };
        state.configPath = ".opencode/opencode.json";
        state.configText = "";
        state.config = {};
      }
      await loadUsageRaw();
      const cats = new Set(state.skills.map((s) => s.category || "otros"));
      if (state.categoryFilter !== "all" && !cats.has(state.categoryFilter)) state.categoryFilter = "all";
      const ids = new Set(state.skills.map((s) => s.id));
      if (!state.selectedId || !ids.has(state.selectedId)) {
        const firstActive = state.skills.find((skill) => state.active.has(skill.id));
        state.selectedId = firstActive?.id || state.skills[0]?.id || null;
      }
      if (state.selectedId) void loadPreview(state.selectedId);
    } catch (error) {
      setError(app, errorText2(error), {
        title: t("error.loadTitle"),
        onRetry: () => void loadAll()
      });
    } finally {
      state.loading = false;
      state.loadedOnce = true;
      renderAll(app);
    }
  }
  async function saveBankPath() {
    if (state.saving) return;
    state.saving = true;
    state.error = "";
    els.bankError.hidden = true;
    try {
      let next;
      try {
        next = normalizeBankPath(els.bankPath.value);
      } catch (error) {
        els.bankError.hidden = false;
        els.bankError.textContent = errorText2(error);
        els.bankPath.focus();
        return;
      }
      const info = await host.stat(`${next}/skills`).catch(() => null);
      if (!info || info.kind !== "directory") throw new Error(t("bank.missingSkills", { path: next }));
      await host.storage.set("bankPath", next);
      state.bankPath = next;
      showToast(app, t("bank.saved"), "success");
      closePanels(app, false);
      await loadAll();
    } catch (error) {
      els.bankError.hidden = false;
      els.bankError.textContent = errorText2(error);
      els.bankPath.focus();
    } finally {
      state.saving = false;
      renderAll(app);
    }
  }
  async function persistActive(nextActive, options = {}) {
    if (!state.directory) {
      setError(app, t("error.noProjectBody"), { title: t("error.noProjectTitle") });
      renderAll(app);
      return false;
    }
    if (state.saving) return false;
    state.saving = true;
    state.error = "";
    state.errorTitle = "";
    state.errorRetry = null;
    const previous = new Set(state.active);
    const previousManaged = new Set(state.managedExternal);
    const previousApplied = state.appliedPackages;
    const hasAppliedChange = Object.prototype.hasOwnProperty.call(options, "appliedPackages");
    if (hasAppliedChange) state.appliedPackages = options.appliedPackages;
    const managed = options.managedOverride || state.managedExternal;
    renderAll(app);
    try {
      const persisted = await persistProjectConfig(host, state, nextActive, managed, options.removeRuleIds || []);
      state.configPath = persisted.path;
      state.configText = persisted.text;
      state.config = persisted.config;
      state.active = activeFromConfig(persisted.config, [
        ...state.skills.map((s) => s.id),
        ...managed
      ]);
      if (options.managedOverride) {
        state.managedExternal = new Set(managed);
        await saveConsent(host, state.directory, state.managedExternal);
      }
      if (hasAppliedChange) await savePackageState(host, state.directory, state.appliedPackages);
      state.undo = options.clearUndo ? null : {
        active: previous,
        managed: previousManaged,
        appliedPackages: previousApplied,
        selectedId: state.selectedId
      };
      const count = activeEntries(state).length;
      if (!options.silent) {
        showToast(
          app,
          t("settings.applied", { count }),
          "success",
          {
            actionLabel: state.undo ? t("common.undo") : void 0,
            onAction: state.undo ? () => undoActive() : void 0,
            duration: 7e3
          }
        );
      }
      void appendExtensionEvent(host, {
        ts: (/* @__PURE__ */ new Date()).toISOString(),
        event: "active_changed",
        project: state.directory,
        activeIds: [...state.active]
      }).catch(() => {
      });
      return true;
    } catch (error) {
      state.active = previous;
      state.managedExternal = previousManaged;
      state.appliedPackages = previousApplied;
      setError(app, errorText2(error), {
        title: t("error.saveConfig")
      });
      return false;
    } finally {
      state.saving = false;
      renderAll(app);
    }
  }
  async function toggleSkill(id, checked) {
    const next = new Set(state.active);
    if (checked) next.add(id);
    else next.delete(id);
    await persistActive(next);
  }
  async function setVisibleActive(active2) {
    const visible = filteredSkills(state);
    const next = new Set(state.active);
    for (const skill of visible) {
      if (active2) next.add(skill.id);
      else next.delete(skill.id);
    }
    const changed = visible.some((skill) => state.active.has(skill.id) !== active2);
    if (!changed) {
      showToast(app, active2 ? t("visible.alreadyActive") : t("visible.alreadyInactive"), "info");
      return;
    }
    const ok = await persistActive(next, { silent: true });
    if (ok) {
      showToast(
        app,
        t(active2 ? "visible.activated" : "visible.deactivated", { count: visible.length }),
        "success",
        { actionLabel: t("common.undo"), onAction: () => undoActive(), duration: 7e3 }
      );
    }
  }
  async function deactivateAll() {
    const active2 = activeEntries(state);
    if (!active2.length) return;
    const okConfirm = await confirmAction(app, {
      title: t("allDeactivate.title"),
      body: t("allDeactivate.body", { count: active2.length, tokens: formatTokens(activeTokensFor(active2)) }),
      confirmLabel: t("allDeactivate.confirm"),
      danger: true
    });
    if (!okConfirm) return;
    const ok = await persistActive(/* @__PURE__ */ new Set(), { silent: true });
    if (ok) {
      showToast(app, t("allDeactivate.success"), "success", {
        actionLabel: t("common.undo"),
        onAction: () => undoActive(),
        duration: 7e3
      });
    }
  }
  async function undoActive() {
    if (!state.undo) return;
    const snapshot = state.undo;
    const ok = await persistActive(new Set(snapshot.active), {
      clearUndo: true,
      managedOverride: new Set(snapshot.managed),
      appliedPackages: snapshot.appliedPackages,
      silent: true
    });
    if (ok) showToast(app, t("undo.success"), "success");
  }
  async function applyPackage(name, mode) {
    const pkg = state.packages[name];
    if (!pkg || !Array.isArray(pkg.skills)) return;
    const validIds = new Set(state.skills.map((s) => s.id));
    const ids = pkg.skills.filter((id) => typeof id === "string" && validIds.has(id));
    if (!ids.length) return;
    const bankIds = new Set(state.skills.map((s) => s.id));
    const currentBankActive = state.skills.filter((s) => state.active.has(s.id));
    let next;
    if (mode === "replace") {
      const targetSet = new Set(ids);
      const removed = currentBankActive.filter((s) => !targetSet.has(s.id));
      const added = state.skills.filter((s) => targetSet.has(s.id) && !state.active.has(s.id));
      if (!removed.length && !added.length) {
        showToast(app, t("pkg.alreadyComplete", { name }), "info");
        return;
      }
      const externalActive = managedExternalSkills(state).filter((s) => state.active.has(s.id));
      const before = activeTokensFor([...currentBankActive, ...externalActive]);
      const after = activeTokensFor([...state.skills.filter((s) => targetSet.has(s.id)), ...externalActive]);
      const delta = after - before;
      const okConfirm = await confirmAction(app, {
        title: t("pkg.replace.title", { name }),
        body: t("pkg.replace.body", {
          removed: removed.length,
          added: added.length,
          tokens: formatTokens(after),
          before: formatTokens(before),
          delta,
          absDelta: formatTokens(Math.abs(delta))
        }),
        confirmLabel: t("pkg.replace.confirm")
      });
      if (!okConfirm) return;
      next = new Set([...state.active].filter((id) => !bankIds.has(id)));
      for (const id of ids) next.add(id);
    } else {
      next = /* @__PURE__ */ new Set([...state.active, ...ids]);
    }
    const plan = planApplyPackage({
      appliedPackages: state.appliedPackages,
      name,
      mode,
      ids,
      bankIds: [...bankIds],
      activeIds: state.active,
      now: (/* @__PURE__ */ new Date()).toISOString()
    });
    const ok = await persistActive(plan.nextActive, { silent: true, appliedPackages: plan.nextApplied });
    if (ok) {
      showToast(app, t(mode === "replace" ? "pkg.applied" : "pkg.added", { name }), "success", {
        actionLabel: t("common.undo"),
        onAction: () => undoActive(),
        duration: 7e3
      });
    }
  }
  async function removePackage(name) {
    if (state.saving) return;
    const pkg = state.packages[name];
    if (!pkg || !Array.isArray(pkg.skills)) return;
    const validIds = new Set(state.skills.map((s) => s.id));
    const packageIds = pkg.skills.filter((id) => typeof id === "string" && validIds.has(id));
    if (!packageIds.length) return;
    const bankIds = state.skills.map((s) => s.id);
    let appliedPackages = state.appliedPackages || {};
    if (!appliedPackages[name]) {
      const packageSet = new Set(packageIds);
      const beforeActive = bankIds.filter((id) => state.active.has(id) && !packageSet.has(id));
      appliedPackages = {
        ...appliedPackages,
        [name]: { mode: "add", ids: packageIds, beforeActive, appliedAt: "" }
      };
    }
    const plan = planRemovePackage({
      name,
      appliedPackages,
      activeIds: state.active,
      bankIds
    });
    const deactivatedLabel = plan.deactivated.length ? plan.deactivated.join(", ") : t("pkg.noneItems");
    const preservedLabel = plan.preserved.length ? plan.preserved.join(", ") : t("pkg.noneItems");
    const okConfirm = await confirmAction(app, {
      title: t("pkg.remove.title", { name }),
      body: t("pkg.remove.body", { deactivated: deactivatedLabel, preserved: preservedLabel }),
      confirmLabel: t("pkg.remove.confirm"),
      danger: true
    });
    if (!okConfirm) return;
    const ok = await persistActive(plan.nextActive, { silent: true, appliedPackages: plan.nextApplied });
    if (ok) {
      showToast(app, t("pkg.removed", { name }), "success", {
        actionLabel: t("common.undo"),
        onAction: () => undoActive(),
        duration: 7e3
      });
    }
  }
  async function permitExternal(id) {
    const nextManaged = new Set(state.managedExternal);
    nextManaged.add(id);
    const ok = await persistActive(new Set(state.active), { managedOverride: nextManaged, silent: true });
    if (ok) {
      showToast(app, t("external.permitToast", { id }), "success", {
        actionLabel: t("common.undo"),
        onAction: () => undoActive(),
        duration: 7e3
      });
    }
  }
  async function revokeExternal(id) {
    const okConfirm = await confirmAction(app, {
      title: t("external.revoke.title", { id }),
      body: t("external.revoke.body"),
      confirmLabel: t("external.revoke.confirm"),
      danger: true
    });
    if (!okConfirm) return;
    const nextManaged = new Set(state.managedExternal);
    nextManaged.delete(id);
    const nextActive = new Set(state.active);
    nextActive.delete(id);
    const ok = await persistActive(nextActive, {
      managedOverride: nextManaged,
      removeRuleIds: [id],
      silent: true
    });
    if (ok) {
      showToast(app, t("external.revoke.success", { id }), "success", {
        actionLabel: t("common.undo"),
        onAction: () => undoActive(),
        duration: 7e3
      });
    }
  }
  async function toggleExternal(id, checked) {
    const next = new Set(state.active);
    if (checked) next.add(id);
    else next.delete(id);
    await persistActive(next);
  }
  async function loadPreview(id) {
    if (state.previewCache.has(id)) {
      state.previewId = id;
      state.previewContent = state.previewCache.get(id);
      state.previewLoading = false;
      state.previewError = "";
      renderDetail(app);
      return;
    }
    state.previewId = id;
    state.previewContent = "";
    state.previewLoading = true;
    state.previewError = "";
    renderDetail(app);
    try {
      const content = await loadSkillContent(host, state.bankPath, id);
      state.previewCache.set(id, content);
      if (state.selectedId === id && state.previewId === id) {
        state.previewContent = content;
        state.previewLoading = false;
        state.previewError = "";
      }
    } catch (error) {
      if (state.selectedId === id && state.previewId === id) {
        state.previewLoading = false;
        state.previewError = errorText2(error);
      }
    }
    if (state.selectedId === id) renderDetail(app);
  }
  function selectSkill(id) {
    state.selectedId = id;
    state.detailOpen = true;
    state.previewId = id;
    state.previewContent = "";
    state.previewLoading = true;
    state.previewError = "";
    if (state.layout === "compact") app.pendingFocusKey = "detail-close";
    saveUiState();
    renderAll(app);
    void loadPreview(id);
  }
  function closeDetail() {
    state.detailOpen = false;
    els.detailPane.classList.remove("open");
    if (state.layout === "compact" && state.selectedId) app.pendingFocusKey = `row:${state.selectedId}`;
    renderAll(app);
  }
  async function invokeSkill(skill) {
    if (state.invoking) return;
    state.invoking = true;
    state.error = "";
    state.errorTitle = "";
    state.errorRetry = null;
    renderDetail(app);
    try {
      if (!state.directory) throw new Error(t("invoke.noProject"));
      const content = await loadSkillContent(host, state.bankPath, skill.id);
      const { body } = splitFrontmatter(content);
      const header = t("invoke.header", { id: skill.id, dir: `${state.bankPath}/skills/${skill.id}` });
      let text = header + body.trim();
      if (text.length > 14e3) {
        text = header + t("invoke.tooLong", {
          file: `${state.bankPath}/skills/${skill.id}/SKILL.md`,
          description: skill.description
        });
      }
      await host.compose({ text, mode: "replace" });
      try {
        await appendExtensionEvent(host, {
          ts: (/* @__PURE__ */ new Date()).toISOString(),
          event: "skill_loaded",
          project: state.directory,
          skillId: skill.id,
          trigger: "manual"
        });
        await loadUsageRaw();
      } catch {
      }
      showToast(app, t("invoke.toast", { id: skill.id }), "success");
    } catch (error) {
      setError(app, errorText2(error), { title: t("invoke.errorTitle") });
    } finally {
      state.invoking = false;
      renderAll(app);
    }
  }
  async function copyId(skill) {
    try {
      await host.writeClipboard(skill.id);
      showToast(app, t("copy.idSuccess", { id: skill.id }), "success");
    } catch (error) {
      showToast(app, t("copy.idError", { error: errorText2(error) }), "error");
    }
  }
  function openSkillFromUsage(id) {
    const exists = state.skills.some((skill) => skill.id === id);
    if (!exists) {
      showToast(app, t("usage.skillMissing", { id }), "info");
      return;
    }
    state.selectedId = id;
    state.detailOpen = true;
    if (state.layout === "compact") {
      state.compactTab = "skills";
      app.pendingFocusKey = "detail-close";
    } else {
      app.pendingFocusKey = `row:${id}`;
    }
    saveUiState();
    renderAll(app);
    if (!state.previewCache.has(id)) void loadPreview(id);
  }
  async function copyUsageReport(agg, scopeLabel, filterLabel) {
    const lines = [
      t("report.title"),
      t("report.period", { days: agg.rangeDays }),
      t("report.scope", { scope: scopeLabel }),
      t("report.filter", { filter: filterLabel || t("report.none") }),
      t("report.invocations", { total: agg.totalLoads, auto: agg.autoCount, manual: agg.manualCount }),
      t("report.tokens", {
        tokens: formatTokens(agg.ranking.reduce((sum, item) => sum + item.estTokens, 0))
      }),
      "",
      t("report.ranking")
    ];
    if (!agg.ranking.length) lines.push(t("report.empty"));
    for (const [index, item] of agg.ranking.slice(0, 30).entries()) {
      lines.push(
        t("report.line", {
          index: index + 1,
          id: item.id,
          total: item.total,
          auto: item.auto,
          manual: item.manual,
          tokens: formatTokens(item.estTokens),
          last: formatLastUsedForReport(item.lastUsed)
        })
      );
    }
    if (agg.ranking.length > 30) lines.push(t("report.more", { count: agg.ranking.length - 30 }));
    try {
      await host.writeClipboard(lines.join("\n"));
      showToast(app, t("report.copied"), "success");
    } catch (error) {
      showToast(app, t("report.copyError", { error: errorText2(error) }), "error");
    }
  }
  function formatLastUsedForReport(ts) {
    if (!ts) return t("time.never");
    const date = new Date(ts);
    return Number.isNaN(date.getTime()) ? "\u2014" : date.toLocaleString();
  }
  function openImportDialog(prefill = {}) {
    resetImportForm(app, prefill);
    if (typeof els.importDialog.showModal === "function") {
      if (!els.importDialog.open) els.importDialog.showModal();
    } else {
      els.importDialog.setAttribute("open", "");
    }
    if (prefill.sourcePath) void inspectImportPreview();
    else els.importSource.focus();
  }
  async function inspectImportPreview() {
    if (state.importBusy) return null;
    const sourcePath = els.importSource.value.trim();
    const id = els.importId.value.trim() || null;
    const mode = els.importMode.value;
    showImportError(app, "");
    if (!sourcePath) {
      showImportError(app, t("import.sourceRequired"));
      els.importSource.focus();
      state.importPreview = null;
      syncImportControls(app);
      return null;
    }
    const looksAbsolute = /^(?:[A-Za-z]:[\\/]|\\\\|\/|~[\\/])/.test(sourcePath);
    if (!state.directory && !looksAbsolute) {
      showImportError(app, t("import.relativeNeedsProject"));
      els.importSource.focus();
      state.importPreview = null;
      syncImportControls(app);
      return null;
    }
    state.importBusy = true;
    state.importBusyAction = "inspect";
    state.importPreview = null;
    syncImportControls(app);
    try {
      const preview = await inspectSkillViaService(host, {
        directory: state.directory,
        sourcePath,
        bankPath: state.bankPath,
        id
      });
      state.importPreview = preview;
      renderImportPreview(app, preview);
      if (mode === "move" && !preview.canMove) {
        showImportError(app, importMoveReason(preview.moveReason) || t("import.moveUnavailable"));
      }
      return preview;
    } catch (error) {
      state.importPreview = null;
      els.importPreview.hidden = true;
      showImportError(app, errorText2(error));
      return null;
    } finally {
      state.importBusy = false;
      state.importBusyAction = null;
      syncImportControls(app);
    }
  }
  async function importSkillFromBank() {
    if (state.importBusy) return;
    const sourcePath = els.importSource.value.trim();
    const mode = els.importMode.value === "move" ? "move" : "copy";
    const preview = await inspectImportPreview();
    if (!preview) return;
    if (mode === "move" && !preview.canMove) return;
    const wasActive = state.skills.some((skill) => skill.id === preview.id) ? state.active.has(preview.id) : state.discovered.external.some((skill) => skill.id === preview.id) ? state.managedExternal.has(preview.id) ? state.active.has(preview.id) : true : false;
    const actionLabel = preview.targetExists ? t("import.actionReplace") : mode === "move" ? t("import.actionMove") : t("import.actionImport");
    const lines = [
      t("import.confirmOrigin", { value: preview.sourceDir || sourcePath }),
      t("import.confirmTarget", { value: preview.targetPath }),
      t("import.confirmMode", { value: mode === "move" ? t("import.modeMoveLong") : t("import.modeCopyLong") }),
      t("import.confirmContent", { count: preview.filesCount, size: formatBytes(preview.totalBytes) }),
      t("import.confirmLicense", {
        value: `${preview.license}${preview.licenseFiles.length ? ` (${preview.licenseFiles.join(", ")})` : ""}`
      })
    ];
    if (preview.targetExists) lines.push(t("import.existingBackup"));
    if (mode === "move" && preview.outsideProject) lines.push(t("import.outsideProject"));
    const okConfirm = await confirmAction(app, {
      title: preview.targetExists ? t("import.replaceTitle", { id: preview.id }) : t("import.importTitle", { id: preview.id }),
      body: lines.join("\n"),
      confirmLabel: actionLabel,
      danger: mode === "move" || preview.targetExists
    });
    if (!okConfirm) return;
    state.importBusy = true;
    state.importBusyAction = "import";
    syncImportControls(app);
    try {
      let result = await importSkillViaService(host, {
        directory: state.directory,
        sourcePath,
        bankPath: state.bankPath,
        id: preview.id,
        mode,
        overwrite: false
      });
      if (!result.ok && result.code === "conflict") {
        const overwrite = await confirmAction(app, {
          title: t("import.conflictTitle", { id: preview.id }),
          body: t("import.conflictBody", { id: preview.id }),
          confirmLabel: t("import.actionReplace"),
          danger: true
        });
        if (!overwrite) return;
        result = await importSkillViaService(host, {
          directory: state.directory,
          sourcePath,
          bankPath: state.bankPath,
          id: preview.id,
          mode,
          overwrite: true
        });
      }
      if (!result.ok) throw new Error(result.error || t("import.failed"));
      try {
        await registerImportedSkill(host, state.bankPath, result);
      } catch (catalogError) {
        try {
          await rollbackImportedSkillViaService(host, {
            bankPath: state.bankPath,
            id: result.id,
            backupPath: result.backupPath || null
          });
        } catch {
        }
        throw new Error(t("import.catalogRollback", { error: errorText2(catalogError) }));
      }
      let moveWarning = "";
      if (mode === "move") {
        try {
          const removed = await finalizeSkillMoveViaService(host, {
            directory: state.directory,
            sourcePath,
            bankPath: state.bankPath,
            id: result.id,
            expectedChecksum: result.checksum
          });
          if (!removed.ok) throw new Error(removed.error || t("import.rollbackReason"));
          result.removedSource = true;
        } catch (removeError) {
          moveWarning = t("import.moveWarning", { error: errorText2(removeError) });
        }
      }
      if (els.importDialog.open) els.importDialog.close();
      await loadAll();
      if (wasActive && state.directory && state.skills.some((skill) => skill.id === result.id) && !state.active.has(result.id)) {
        await persistActive(new Set(state.active).add(result.id), { silent: true });
      }
      state.selectedId = result.id;
      saveUiState();
      renderAll(app);
      const backupSuffix = result.backupPath ? t("import.backupSuffix") : "";
      showToast(
        app,
        moveWarning ? t("import.successWarning", { id: result.id, warning: moveWarning }) : t(mode === "move" ? "import.successMoved" : "import.successCopied", {
          id: result.id,
          backup: backupSuffix
        }),
        moveWarning ? "info" : "success",
        moveWarning ? { duration: 9e3 } : void 0
      );
    } catch (error) {
      showImportError(app, errorText2(error));
    } finally {
      state.importBusy = false;
      state.importBusyAction = null;
      syncImportControls(app);
      renderAll(app);
    }
  }
  function refreshProjectLabel() {
    const directory = state.directory;
    els.project.title = directory || "";
    if (!directory) {
      els.project.textContent = t("project.none");
      return;
    }
    const parts = directory.replace(/[\\/]+$/, "").split(/[\\/]/);
    els.project.textContent = parts[parts.length - 1] || directory;
  }
  function updateLayout(surface) {
    state.surface = surface || state.surface;
    const compact = state.surface === "panel" || window.matchMedia("(max-width: 1024px)").matches;
    const next = compact ? "compact" : "expanded";
    const changed = state.layout !== next;
    state.layout = next;
    document.body.dataset.layout = next;
    return changed;
  }
  var actions = {
    renderAll: () => renderAll(app),
    saveUiState,
    loadAll,
    loadUsageRaw,
    importHistory,
    clearUsageHistory,
    saveBankPath,
    persistActive,
    toggleSkill,
    setVisibleActive,
    deactivateAll,
    undoActive,
    applyPackage,
    removePackage,
    permitExternal,
    revokeExternal,
    toggleExternal,
    loadPreview,
    selectSkill,
    closeDetail,
    invokeSkill,
    copyId,
    openSkillFromUsage,
    copyUsageReport,
    openImportDialog,
    openPanel: (name) => openPanel(app, name),
    clearFilters
  };
  app.actions = actions;
  function closePanelsAction(restoreFocus = true) {
    closePanels(app, restoreFocus);
  }
  function closeTransientAction() {
    return closeTransient(app);
  }
  els.saveBank.addEventListener("click", saveBankPath);
  els.reloadBank.addEventListener("click", () => void loadAll());
  els.refreshBtn.addEventListener("click", () => void loadAll());
  els.bankBtn.addEventListener("click", () => openPanel(app, "bank"));
  els.helpBtn.addEventListener("click", () => openPanel(app, "help"));
  els.bankClose.addEventListener("click", () => closePanelsAction(true));
  els.helpClose.addEventListener("click", () => closePanelsAction(true));
  els.errorDismiss.addEventListener("click", () => {
    setError(app, "");
    renderAll(app);
  });
  els.errorRetry.addEventListener("click", () => {
    const retry = state.errorRetry;
    setError(app, "");
    if (retry) retry();
    else renderAll(app);
  });
  els.toastClose.addEventListener("click", () => hideToast(app));
  els.toastAction.addEventListener("click", () => {
    const action = state.toastActionHandler;
    hideToast(app);
    if (action) action();
  });
  els.search.addEventListener("input", () => {
    state.query = els.search.value;
    saveUiState();
    renderAll(app);
  });
  els.categorySelect.addEventListener("change", () => {
    state.categoryFilter = els.categorySelect.value;
    saveUiState();
    renderAll(app);
  });
  els.sortSelect.addEventListener("change", () => {
    state.sort = els.sortSelect.value;
    saveUiState();
    renderAll(app);
  });
  els.activateVisible.addEventListener("click", () => {
    els.bulkMenu.open = false;
    void setVisibleActive(true);
  });
  els.deactivateVisible.addEventListener("click", () => {
    els.bulkMenu.open = false;
    void setVisibleActive(false);
  });
  els.deactivateAll.addEventListener("click", () => {
    els.bulkMenu.open = false;
    void deactivateAll();
  });
  els.undoBtn.addEventListener("click", () => void undoActive());
  els.closeDetail.addEventListener("click", closeDetail);
  els.langSelect.addEventListener("change", () => {
    state.language = ["auto", "es", "en"].includes(els.langSelect.value) ? els.langSelect.value : "auto";
    setLanguage(state.language);
    applyStaticTranslations();
    refreshProjectLabel();
    if (state.importPreview) renderImportPreview(app, state.importPreview);
    syncImportControls(app);
    saveUiState();
    renderAll(app);
  });
  els.importCancelBtn.addEventListener("click", () => {
    if (state.importBusy) return;
    els.importDialog.close();
  });
  els.importInspectBtn.addEventListener("click", () => void inspectImportPreview());
  els.importConfirmBtn.addEventListener("click", () => void importSkillFromBank());
  for (const el2 of [els.importSource, els.importId, els.importMode]) {
    const reset = () => {
      if (state.importBusy) return;
      state.importPreview = null;
      showImportError(app, "");
      syncImportControls(app);
    };
    el2.addEventListener("input", reset);
    el2.addEventListener("change", reset);
  }
  els.importDialog.addEventListener("cancel", (event) => {
    if (state.importBusy) event.preventDefault();
  });
  els.importDialog.addEventListener("close", () => {
    state.importPreview = null;
    showImportError(app, "");
    syncImportControls(app);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (els.confirmDialog.open) return;
      if (closeTransientAction()) event.preventDefault();
    }
  });
  document.addEventListener("click", (event) => {
    if (!els.bulkMenu.open) return;
    if (!els.bulkMenu.contains(event.target)) els.bulkMenu.open = false;
  });
  document.addEventListener("click", (event) => {
    if (els.bankPanel.hidden && els.helpPanel.hidden) return;
    if (els.bankPanel.contains(event.target) || els.helpPanel.contains(event.target)) return;
    if (event.target === els.bankBtn || event.target.closest("#bankBtn")) return;
    if (event.target === els.helpBtn || event.target.closest("#helpBtn")) return;
    closePanelsAction(false);
  });
  for (const btn of els.compactTabs.querySelectorAll("[data-ctab]")) {
    btn.dataset.focusKey = `ctab:${btn.dataset.ctab}`;
    btn.addEventListener("click", () => {
      state.compactTab = btn.dataset.ctab;
      state.detailOpen = false;
      saveUiState();
      if (state.compactTab === "usage") void loadUsageRaw().then(() => renderAll(app));
      else renderAll(app);
    });
  }
  for (const btn of els.expandedTabs.querySelectorAll("[data-etab]")) {
    btn.dataset.focusKey = `etab:${btn.dataset.etab}`;
    btn.addEventListener("click", () => {
      state.expandedTab = btn.dataset.etab;
      saveUiState();
      if (state.expandedTab === "usage") void loadUsageRaw().then(() => renderAll(app));
      else renderAll(app);
    });
  }
  window.addEventListener("resize", () => {
    const changed = updateLayout(state.surface);
    if (changed) renderAll(app);
  });
  initStaticFocusKeys(app);
  async function init() {
    if (!state.uiLoaded) {
      state.uiLoaded = true;
      try {
        const saved = await host.storage.get("uiState");
        if (saved && typeof saved === "object") {
          if (["skills", "packages", "project", "usage"].includes(saved.compactTab)) state.compactTab = saved.compactTab;
          if (["manage", "project", "usage"].includes(saved.expandedTab)) state.expandedTab = saved.expandedTab;
          if (typeof saved.query === "string") state.query = saved.query;
          if (["all", "active", "inactive"].includes(saved.stateFilter)) state.stateFilter = saved.stateFilter;
          if (typeof saved.categoryFilter === "string") state.categoryFilter = saved.categoryFilter;
          if (["name", "tokens", "active"].includes(saved.sort)) state.sort = saved.sort;
          if (typeof saved.selectedId === "string" || saved.selectedId === null) state.selectedId = saved.selectedId;
          if ([7, 30, 90, 180, 365].includes(Number(saved.usageRange))) state.usageRange = Number(saved.usageRange);
          if (["project", "all"].includes(saved.usageScope)) state.usageScope = saved.usageScope;
          if (["auto", "es", "en"].includes(saved.language)) state.language = saved.language;
          els.search.value = state.query;
        }
      } catch {
      }
      setLanguage(state.language);
      els.langSelect.value = state.language;
      applyStaticTranslations();
      refreshProjectLabel();
    }
    await loadAll();
  }
  host.onReady((ctx) => {
    applyHostReady(ctx, document.documentElement);
    updateLayout(ctx.surface);
    const changed = state.directory !== ctx.directory;
    state.directory = ctx.directory;
    refreshProjectLabel();
    if (changed || !state.initialized) {
      state.initialized = true;
      state.detailOpen = false;
      state.usageSlot = null;
      state.usageDay = null;
      state.selectedId = state.selectedId || null;
      void init();
    } else {
      renderAll(app);
    }
  });
  setInterval(async () => {
    if (document.hidden || els.usagePane.hidden || state.usageLoading || state.importing || state.loading || state.saving || els.confirmDialog.open || els.importDialog.open)
      return;
    const previousCount = state.usageEvents.length;
    const previousLast = state.usageEvents.length ? state.usageEvents[state.usageEvents.length - 1].ts : "";
    await loadUsageRaw();
    const last = state.usageEvents.length ? state.usageEvents[state.usageEvents.length - 1].ts : "";
    if (state.usageEvents.length !== previousCount || last !== previousLast) renderAll(app);
  }, 15e3);
  updateLayout("page");
  setLanguage(state.language);
  els.langSelect.value = state.language;
  applyStaticTranslations();
  renderAll(app);
})();
