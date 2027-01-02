#!/usr/bin/env node
/**
 * AdaptlyPost Agent Skill CLI
 * A zero-dependency Node.js script for managing social media via AdaptlyPost API.
 *
 * MIT Licensed — https://github.com/adaptlypost/agent
 */
const fs = require("fs");
const path = require("path");
const os = require("os");

const API_BASE = "https://post.adaptlypost.com/post";
const CONFIG_DIR = path.join(os.homedir(), ".config", "adaptlypost");
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");
const LOCAL_CONFIG = path.join(process.cwd(), ".adaptlypost", "config.json");

// ── Config ──────────────────────────────────────────────────────────────────

function getApiKey() {
  if (process.env.ADAPTLYPOST_API_KEY) return process.env.ADAPTLYPOST_API_KEY;
  if (fs.existsSync(LOCAL_CONFIG)) {
    try {
      return JSON.parse(fs.readFileSync(LOCAL_CONFIG, "utf8")).apiKey;
    } catch {}
  }
  if (fs.existsSync(CONFIG_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8")).apiKey;
    } catch {}
  }
  return null;
}

function saveApiKey(key, global = true) {
  const dir = global ? CONFIG_DIR : path.join(process.cwd(), ".adaptlypost");
  const file = global ? CONFIG_FILE : LOCAL_CONFIG;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ apiKey: key }, null, 2));
}

// ── HTTP ────────────────────────────────────────────────────────────────────

async function request(method, endpoint, body = null) {
  const apiKey = getApiKey();
  if (!apiKey) {
    error(
      "No API key found. Run: ./scripts/adaptlypost.js setup --key adaptly_xxxxx",
    );
    error("Get your API key at: https://adaptlypost.com/api-tokens");
    process.exit(1);
  }
  const url = `${API_BASE}${endpoint}`;
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
  const options = { method, headers };
  if (body) options.body = JSON.stringify(body);

  const res = await fetch(url, options);
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    explainDenial(res.status, data);
    error(`API error (${res.status}): ${JSON.stringify(data)}`);
    process.exit(1);
  }
  return data;
}

function explainDenial(status, data) {
  if (!data || typeof data !== "object") return;
  if (data.code === "post_validation_failed" && Array.isArray(data.issues)) {
    error("The post was refused for its content. Fix these and send it again:");
    for (const issue of data.issues) error(`  ${issueLine(issue)}`);
    return;
  }
  if (data.code === "permission_denied") {
    const role = data.role || "unknown";
    error(
      `Permission denied: the key's role "${role}" lacks ${data.requiredPermission || "the required permission"}.`,
    );
    if (
      data.requiredPermission === "posts.schedule" ||
      data.requiredPermission === "posts.publish"
    ) {
      error(
        "Save the post with --draft and ask a workspace member to publish it.",
      );
    } else if (data.message) {
      error(String(data.message));
    }
    error(
      "This is final for this key: do not retry, do not look for another key.",
    );
    return;
  }
  if (data.code === "token_issuer_lost_access") {
    error(
      "This key no longer works: the member who created it lost access to the workspace. Ask the user for a key created by a current member.",
    );
    return;
  }
  if (data.code === "subscription_required") {
    if (data.limitKey) {
      error(
        `The plan has no room left under ${data.limitKey}${data.limit !== undefined ? ` (limit ${data.limit}, in use ${data.currentUsage})` : ""}. Ask the user to upgrade the plan; retrying will not help.`,
      );
      return;
    }
    error(
      "The workspace's plan is not active. Ask the user to renew it; retrying will not help.",
    );
    return;
  }
  if (INBOX_ADVICE[data.code]) error(INBOX_ADVICE[data.code]);
  if (IDEMPOTENCY_ADVICE[data.code]) error(IDEMPOTENCY_ADVICE[data.code]);
}

const IDEMPOTENCY_ADVICE = {
  idempotency_key_reused:
    "This --idempotency-key was already used with a different body. Stop; use a new key only when the user wants this post created as well.",
  idempotency_key_in_progress:
    "The first call with this --idempotency-key is still running. Wait a few seconds and run the same command again to get its answer.",
};

const INBOX_ADVICE = {
  inbox_reconnect_required:
    "The account lacks the platform permission for this inbox channel or action, or its token expired. Tell the user to reconnect it in AdaptlyPost; do not retry.",
  inbox_item_not_found: "No inbox item with this id in the workspace. Stop.",
  inbox_action_unsupported:
    "The platform does not allow this on this item (see its capabilities). Stop.",
  inbox_reply_invalid: "The text is empty or over the limit the message names. Fix the text.",
  inbox_messaging_window_closed:
    "The 24-hour Facebook or Instagram reply window has passed. Stop and tell the user.",
  inbox_rate_limited: "The platform rate limited the call. Wait a while before trying again.",
  inbox_platform_error: "The platform failed. Try again later.",
};

function issueLine(issue) {
  const where = [issue.platform, issue.connectionId].filter(Boolean).join(" ");
  return `${issue.severity} ${issue.code}${where ? ` (${where})` : ""}: ${issue.message}`;
}

function summarizeReport(report) {
  if (!report || typeof report !== "object") return;
  if (Array.isArray(report.results)) {
    info(
      `Dry run, nothing was created: ${report.totalValid} of ${report.totalValid + report.totalInvalid} posts would go through`,
    );
    for (const { index, report: item } of report.results) {
      if (!item.valid) info(`Post at index ${index} would be refused`);
    }
    return;
  }
  info(
    report.valid
      ? `Dry run, nothing was created: the post would be accepted (${report.outcome})`
      : "Dry run, nothing was created: the post would be refused",
  );
}

function noteAwaitingApproval(data) {
  if (data && data.awaitingApproval) {
    info(
      "Waiting for an Admin or Editor to approve it in AdaptlyPost: nothing was scheduled or published. Do not retry or publish it again",
    );
  }
}

// ── Output ──────────────────────────────────────────────────────────────────

function output(data) {
  console.log(JSON.stringify(data, null, 2));
}

function error(msg) {
  console.error(`\x1b[31mError:\x1b[0m ${msg}`);
}

function info(msg) {
  console.error(`\x1b[36mInfo:\x1b[0m ${msg}`);
}

// ── Arg parsing ─────────────────────────────────────────────────────────────

function parseArgs(args) {
  const parsed = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith("--")) {
      const key = args[i].slice(2);
      const next = args[i + 1];
      if (!next || next.startsWith("--")) {
        parsed[key] = true;
      } else {
        parsed[key] = next;
        i++;
      }
    }
  }
  return parsed;
}

function parseRepeated(args, key) {
  const values = [];
  for (let i = 0; i < args.length; i++) {
    const next = args[i + 1];
    if (args[i] === `--${key}` && next && !next.startsWith("--")) {
      values.push(...next.split(",").map((v) => v.trim().toUpperCase()));
      i++;
    }
  }
  return values;
}

function parseRepeatedRaw(args, key) {
  const values = [];
  for (let i = 0; i < args.length; i++) {
    const next = args[i + 1];
    if (args[i] === `--${key}` && next !== undefined && !next.startsWith("--")) {
      values.push(next);
      i++;
    }
  }
  return values;
}

function splitPlatformPair(value, flag) {
  const at = value.indexOf("=");
  if (at <= 0) {
    error(`--${flag} takes PLATFORM=value, got: ${value}`);
    process.exit(1);
  }
  return [value.slice(0, at).trim().toUpperCase(), value.slice(at + 1).trim()];
}

function parseBoolean(value) {
  return value === true || String(value).toLowerCase() === "true";
}

function buildFirstComments(args) {
  const comments = parseRepeatedRaw(args, "first-comment").map((value) => {
    const [platform, text] = splitPlatformPair(value, "first-comment");
    return { platform, text };
  });
  for (const value of parseRepeatedRaw(args, "first-comment-delay")) {
    const [platform, minutes] = splitPlatformPair(value, "first-comment-delay");
    const comment = comments.find((entry) => entry.platform === platform);
    if (!comment) {
      error(`--first-comment-delay ${value} names a platform with no --first-comment`);
      process.exit(1);
    }
    if (!/^\d+$/.test(minutes) || Number(minutes) > 10080) {
      error(`--first-comment-delay ${value} takes a whole number of minutes from 0 to 10080 (7 days)`);
      process.exit(1);
    }
    comment.delayMinutes = Number(minutes);
  }
  for (const value of parseRepeatedRaw(args, "first-comment-media")) {
    const [platform, url] = splitPlatformPair(value, "first-comment-media");
    const comment = comments.find((entry) => entry.platform === platform);
    if (!comment) {
      error(`--first-comment-media ${value} names a platform with no --first-comment`);
      process.exit(1);
    }
    comment.mediaUrls = [...(comment.mediaUrls || []), url];
  }
  return comments;
}

function buildThreadReplies(args) {
  const threads = new Map();
  for (const value of parseRepeatedRaw(args, "thread-reply")) {
    const [platform, text] = splitPlatformPair(value, "thread-reply");
    if (!threads.has(platform)) threads.set(platform, { platform, texts: [], mediaUrls: [] });
    threads.get(platform).texts.push(text);
    threads.get(platform).mediaUrls.push([]);
  }
  for (const value of parseRepeatedRaw(args, "thread-media")) {
    const [target, url] = splitPlatformPair(value, "thread-media");
    const [platform, position] = target.split(":");
    const reply = Number(position) - 1;
    const thread = threads.get(platform);
    if (!thread || !Number.isInteger(reply) || reply < 0 || reply >= thread.texts.length) {
      error(`--thread-media ${value} names no reply; use PLATFORM:N=url with N counting that platform's --thread-reply flags from 1`);
      process.exit(1);
    }
    thread.mediaUrls[reply].push(url);
  }
  return [...threads.values()].map(({ platform, texts, mediaUrls }) =>
    mediaUrls.some((urls) => urls.length > 0) ? { platform, texts, mediaUrls } : { platform, texts },
  );
}

function buildPlatformThumbnails(args) {
  return parseRepeatedRaw(args, "platform-thumbnail").map((value) => {
    const [platform, source] = splitPlatformPair(value, "platform-thumbnail");
    return /^\d+$/.test(source)
      ? { platform, thumbnailTimestampMs: Number(source) }
      : { platform, thumbnailUrl: source };
  });
}

function buildPlatformMedia(args) {
  const entries = new Map();
  for (const value of parseRepeatedRaw(args, "platform-media")) {
    const [platform, url] = splitPlatformPair(value, "platform-media");
    if (!entries.has(platform)) entries.set(platform, { platform, mediaUrls: [] });
    entries.get(platform).mediaUrls.push(url);
  }
  for (const value of parseRepeatedRaw(args, "platform-alt-text")) {
    const [platform, alt] = splitPlatformPair(value, "platform-alt-text");
    const entry = entries.get(platform);
    if (!entry) {
      error(`--platform-alt-text ${value} names a platform with no --platform-media`);
      process.exit(1);
    }
    entry.mediaAltTexts = [...(entry.mediaAltTexts || []), alt];
  }
  return [...entries.values()];
}

function buildAspectRatios(args) {
  return parseRepeatedRaw(args, "aspect-ratio").map((value) => {
    const [platform, shape] = splitPlatformPair(value, "aspect-ratio");
    const [aspectRatio, fit] = shape.toUpperCase().split(":");
    return fit ? { platform, aspectRatio, fit } : { platform, aspectRatio };
  });
}

function buildLabelIds(args, parsed) {
  if (parsed.label === true) {
    error("--label needs a label id from labels");
    process.exit(1);
  }
  const labelIds = parseRepeatedRaw(args, "label").flatMap(splitList);
  if (parsed["clear-labels"]) {
    if (labelIds.length > 0) {
      error("--clear-labels cannot be combined with --label");
      process.exit(1);
    }
    return [];
  }
  return labelIds.length > 0 ? labelIds : undefined;
}

function applyPostExtras(args, parsed, body, { aspectRatios = true } = {}) {
  const labelIds = buildLabelIds(args, parsed);
  if (labelIds) body.labelIds = labelIds;
  const firstComments = buildFirstComments(args);
  if (firstComments.length > 0) body.firstComments = firstComments;
  const threadReplies = buildThreadReplies(args);
  if (threadReplies.length > 0) body.threadReplies = threadReplies;
  if (parsed["clear-threads"]) {
    if (threadReplies.length > 0) {
      error("--clear-threads cannot be combined with --thread-reply");
      process.exit(1);
    }
    body.threadReplies = [];
  }
  const thumbnails = buildPlatformThumbnails(args);
  if (thumbnails.length > 0) body.platformThumbnails = thumbnails;
  const platformMedia = buildPlatformMedia(args);
  if (platformMedia.length > 0) body.platformMedia = platformMedia;
  if (parsed["clear-platform-media"]) {
    if (platformMedia.length > 0) {
      error("--clear-platform-media cannot be combined with --platform-media");
      process.exit(1);
    }
    body.platformMedia = [];
  }
  if (aspectRatios) {
    const ratios = buildAspectRatios(args);
    if (ratios.length > 0) body.platformAspectRatios = ratios;
  }
  if (parsed["twitter-keep-links"] !== undefined) {
    body.twitterKeepLinks = parseBoolean(parsed["twitter-keep-links"]);
  }
}

function withoutEmpty(config) {
  return Object.fromEntries(
    Object.entries(config).filter(([, value]) => value !== undefined),
  );
}

function parseInstagramUserTag(value) {
  if (!value.trim().startsWith("{")) return { username: value.trim() };
  try {
    return JSON.parse(value);
  } catch {
    error(`Invalid JSON in --instagram-user-tag: ${value}`);
    process.exit(1);
  }
}

function buildInstagramConfig(args, parsed) {
  const collaborators = parseRepeatedRaw(args, "instagram-collaborator");
  const userTags = parseRepeatedRaw(args, "instagram-user-tag").map(parseInstagramUserTag);
  const audio = parsed["instagram-audio"]
    ? withoutEmpty({
        audioId: String(parsed["instagram-audio"]),
        title: parsed["instagram-audio-title"],
        artist: parsed["instagram-audio-artist"],
        audioVolume: parsed["instagram-audio-volume"] && Number(parsed["instagram-audio-volume"]),
        videoVolume: parsed["instagram-video-volume"] && Number(parsed["instagram-video-volume"]),
      })
    : undefined;
  return withoutEmpty({
    postType: parsed["instagram-type"] && String(parsed["instagram-type"]).toUpperCase(),
    shareToStory: parsed["instagram-story"] ? true : undefined,
    collaborators: collaborators.length > 0 ? collaborators : undefined,
    userTags: userTags.length > 0 ? userTags : undefined,
    aiGenerated: parsed["instagram-ai-generated"] ? true : undefined,
    audio,
  });
}

function parseFacebookCard(value) {
  if (!value.trim().startsWith("{")) return { link: value.trim() };
  try {
    return JSON.parse(value);
  } catch {
    error(`Invalid JSON in --facebook-card: ${value}`);
    process.exit(1);
  }
}

function buildFacebookConfig(args, parsed) {
  const carouselCards = parseRepeatedRaw(args, "facebook-card").map(parseFacebookCard);
  const layout = parsed["facebook-layout"] && String(parsed["facebook-layout"]).toUpperCase();
  return withoutEmpty({
    postType: parsed["facebook-type"] && String(parsed["facebook-type"]).toUpperCase(),
    shareToStory: parsed["facebook-story"] ? true : undefined,
    textFormatPresetId: parsed["facebook-background"] && String(parsed["facebook-background"]),
    imageLayout: layout || (carouselCards.length > 0 ? "CAROUSEL" : undefined),
    carouselCards: carouselCards.length > 0 ? carouselCards : undefined,
    aiGenerated: parsed["facebook-ai-generated"] ? true : undefined,
    link: parsed["facebook-link"] && String(parsed["facebook-link"]),
  });
}

function buildPinterestConfig(parsed) {
  if (parsed["pinterest-board"] && parsed["pinterest-board-name"]) {
    error("Pass --pinterest-board or --pinterest-board-name, not both");
    process.exit(1);
  }
  if (parsed["pinterest-board-name"] === true) {
    error("--pinterest-board-name needs a board name");
    process.exit(1);
  }
  if (parsed["pinterest-section"] && parsed["pinterest-section-name"]) {
    error("Pass --pinterest-section or --pinterest-section-name, not both");
    process.exit(1);
  }
  if (parsed["pinterest-section"] === true || parsed["pinterest-section-name"] === true) {
    error("--pinterest-section needs a section id and --pinterest-section-name a section name");
    process.exit(1);
  }
  return withoutEmpty({
    boardId: parsed["pinterest-board"] && String(parsed["pinterest-board"]),
    boardName: parsed["pinterest-board-name"] && String(parsed["pinterest-board-name"]),
    boardSectionId: parsed["pinterest-section"] && String(parsed["pinterest-section"]),
    boardSectionName: parsed["pinterest-section-name"] && String(parsed["pinterest-section-name"]),
    aiGenerated: parsed["pinterest-ai-generated"] ? true : undefined,
    aiGeneratedPerson: parsed["pinterest-ai-generated-person"] ? true : undefined,
  });
}

function buildTwitterConfig(parsed) {
  return withoutEmpty({
    aiGenerated: parsed["twitter-ai-generated"] ? true : undefined,
  });
}

function buildThreadsConfig(parsed) {
  if (parsed["threads-topic"] === true) {
    error('--threads-topic needs a topic such as "Book club"');
    process.exit(1);
  }
  return withoutEmpty({
    aiGenerated: parsed["threads-ai-generated"] ? true : undefined,
    topicTag: parsed["threads-topic"] && String(parsed["threads-topic"]),
  });
}

function buildYouTubeConfig(parsed) {
  if (parsed["youtube-audio-language"] === true) {
    error("--youtube-audio-language needs a language tag such as en or pt-BR");
    process.exit(1);
  }
  for (const flag of ["youtube-caption-url", "youtube-caption-language"]) {
    if (parsed[flag] === true) {
      error(`--${flag} needs a value`);
      process.exit(1);
    }
  }
  if (Boolean(parsed["youtube-caption-url"]) !== Boolean(parsed["youtube-caption-language"])) {
    error("Pass --youtube-caption-url and --youtube-caption-language together");
    process.exit(1);
  }
  if (parsed["youtube-playlist"] === true) {
    error("--youtube-playlist needs a playlist id from youtube:playlists");
    process.exit(1);
  }
  return withoutEmpty({
    aiGenerated: parsed["youtube-ai-generated"] ? true : undefined,
    defaultAudioLanguage: parsed["youtube-audio-language"] && String(parsed["youtube-audio-language"]),
    captionUrl: parsed["youtube-caption-url"] && String(parsed["youtube-caption-url"]),
    captionLanguage: parsed["youtube-caption-language"] && String(parsed["youtube-caption-language"]),
    scheduleOnYouTube: parsed["youtube-schedule-on-youtube"] ? true : undefined,
    playlistId: parsed["youtube-playlist"] && String(parsed["youtube-playlist"]),
  });
}

function buildGoogleBusinessConfig(parsed) {
  const config = withoutEmpty({
    topicType: parsed["google-topic"] && String(parsed["google-topic"]).toUpperCase(),
    callToActionType: parsed["google-cta"] && String(parsed["google-cta"]).toUpperCase(),
    callToActionUrl: parsed["google-cta-url"],
    eventTitle: parsed["google-event-title"],
    eventStart: parsed["google-event-start"],
    eventEnd: parsed["google-event-end"],
    offerCouponCode: parsed["google-offer-code"],
    offerRedeemUrl: parsed["google-offer-url"],
    offerTerms: parsed["google-offer-terms"],
  });
  if (Object.keys(config).length > 0 && !config.topicType) config.topicType = "STANDARD";
  return config;
}

function buildTumblrConfig(args, parsed) {
  const tags = parseRepeatedRaw(args, "tumblr-tag");
  const withComma = tags.find((tag) => tag.includes(","));
  if (withComma) {
    error(`Tumblr tags cannot contain commas; repeat --tumblr-tag for each tag, got: ${withComma}`);
    process.exit(1);
  }
  return withoutEmpty({
    tags: tags.length > 0 ? tags : undefined,
    title: parsed["tumblr-title"] && String(parsed["tumblr-title"]),
    sourceUrl: parsed["tumblr-source-url"] && String(parsed["tumblr-source-url"]),
  });
}

const REDDIT_TARGETS = ["SUBREDDIT", "PROFILE"];

function buildRedditConfig(parsed) {
  for (const flag of ["reddit-target", "reddit-subreddit", "reddit-title", "reddit-flair", "reddit-link"]) {
    if (parsed[flag] === true) {
      error(`--${flag} needs a value`);
      process.exit(1);
    }
  }
  const target = parsed["reddit-target"] && String(parsed["reddit-target"]).toUpperCase();
  if (target !== undefined && !REDDIT_TARGETS.includes(target)) {
    error(`--reddit-target takes ${REDDIT_TARGETS.join(", ")}, got: ${parsed["reddit-target"]}`);
    process.exit(1);
  }
  return withoutEmpty({
    target,
    subreddit: parsed["reddit-subreddit"] && String(parsed["reddit-subreddit"]).replace(/^\/?r\//i, ""),
    title: parsed["reddit-title"] && String(parsed["reddit-title"]),
    flairId: parsed["reddit-flair"] && String(parsed["reddit-flair"]),
    link: parsed["reddit-link"] && String(parsed["reddit-link"]),
    nsfw: parsed["reddit-nsfw"] ? true : undefined,
  });
}

const SNAPCHAT_POST_TYPES = ["STORY", "SPOTLIGHT"];
const SNAPCHAT_STORY_DURATIONS = ["ONE_DAY", "TWO_DAYS", "THREE_DAYS", "ONE_WEEK"];

function buildSnapchatConfig(parsed) {
  const postType = parsed["snapchat-type"] && String(parsed["snapchat-type"]).toUpperCase();
  if (postType !== undefined && !SNAPCHAT_POST_TYPES.includes(postType)) {
    error(`--snapchat-type takes ${SNAPCHAT_POST_TYPES.join(", ")}, got: ${parsed["snapchat-type"]}`);
    process.exit(1);
  }
  const storyDuration = parsed["snapchat-story-duration"] && String(parsed["snapchat-story-duration"]).toUpperCase();
  if (storyDuration !== undefined && !SNAPCHAT_STORY_DURATIONS.includes(storyDuration)) {
    error(`--snapchat-story-duration takes ${SNAPCHAT_STORY_DURATIONS.join(", ")}, got: ${parsed["snapchat-story-duration"]}`);
    process.exit(1);
  }
  return withoutEmpty({ postType, storyDuration });
}

function applyQueue(parsed, body) {
  if (parsed.queue === true) {
    error("--queue needs a posting queue id from queues");
    process.exit(1);
  }
  if (parsed["queue-first"] && !parsed.queue) {
    error("--queue-first needs --queue <queue_id>");
    process.exit(1);
  }
  if (!parsed.queue) return;
  if (parsed.schedule) {
    error("--queue picks the time from the posting queue; leave out --schedule");
    process.exit(1);
  }
  body.queueId = String(parsed.queue);
  if (parsed["queue-first"]) body.queuePosition = "FIRST";
}

function applyIdempotencyKey(parsed, body) {
  const key = parsed["idempotency-key"];
  if (key === undefined) return;
  if (key === true || String(key).length > 128) {
    error("--idempotency-key takes your own unique value, such as a UUID, 1 to 128 characters");
    process.exit(1);
  }
  body.idempotencyKey = String(key);
}

const WORDPRESS_STATUSES = ["PUBLISH", "DRAFT", "PENDING"];

function buildWordPressConfig(args, parsed) {
  const categoryIds = parseRepeatedRaw(args, "wordpress-category").map((value) => {
    const id = Number(value);
    if (!Number.isInteger(id) || id < 1) {
      error(`--wordpress-category takes a category id from wordpress:categories, got: ${value}`);
      process.exit(1);
    }
    return id;
  });
  const tags = parseRepeatedRaw(args, "wordpress-tag");
  const status = parsed["wordpress-status"] && String(parsed["wordpress-status"]).toUpperCase();
  if (status && !WORDPRESS_STATUSES.includes(status)) {
    error(`--wordpress-status takes ${WORDPRESS_STATUSES.join(", ")}, got: ${parsed["wordpress-status"]}`);
    process.exit(1);
  }
  return withoutEmpty({
    title: parsed["wordpress-title"] && String(parsed["wordpress-title"]),
    excerpt: parsed["wordpress-excerpt"] && String(parsed["wordpress-excerpt"]),
    categoryIds: categoryIds.length > 0 ? categoryIds : undefined,
    tags: tags.length > 0 ? tags : undefined,
    status,
  });
}

function attachConfigs(body, idsField, configsField, idKey, config) {
  const ids = body[idsField] || [];
  if (ids.length === 0 || Object.keys(config).length === 0) return;
  body[configsField] = ids.map((id) => ({ [idKey]: id, ...config }));
}

const REPEAT_FLAGS = ["repeat-every", "repeat-on", "repeat-until", "repeat-count"];

function buildRecurrence(args, parsed) {
  if (!parsed.repeat) {
    const stray = REPEAT_FLAGS.find((flag) => parsed[flag]);
    if (stray) {
      error(`--${stray} needs --repeat DAILY|WEEKLY|MONTHLY|YEARLY`);
      process.exit(1);
    }
    return undefined;
  }
  const recurrence = { frequency: String(parsed.repeat).toUpperCase() };
  if (parsed["repeat-every"]) recurrence.interval = Number(parsed["repeat-every"]);
  const weekdays = parseRepeated(args, "repeat-on");
  if (weekdays.length > 0) recurrence.weekdays = weekdays;
  if (parsed["repeat-until"]) recurrence.endsOn = parsed["repeat-until"];
  if (parsed["repeat-count"]) recurrence.maxOccurrences = Number(parsed["repeat-count"]);
  return recurrence;
}

// ── Commands ────────────────────────────────────────────────────────────────

const COMMANDS = {
  setup: async (args) => {
    const parsed = parseArgs(args);
    const key = parsed.key || parsed["api-key"];
    if (!key) {
      error("Usage: ./scripts/adaptlypost.js setup --key adaptly_xxxxx");
      error("Get your API key at: https://adaptlypost.com/api-tokens");
      process.exit(1);
    }
    const global = !parsed.local;
    saveApiKey(key, global);
    info(`API key saved ${global ? "globally" : "locally"}.`);
    output({ status: "configured", location: global ? "global" : "local" });
  },


  accounts: async () => {
    const data = await request("GET", "/api/v1/social-accounts");
    output(data);
  },

  "accounts:check": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id) {
      error("Usage: ./scripts/adaptlypost.js accounts:check --id <account_id>");
      process.exit(1);
    }
    const data = await request(
      "POST",
      `/api/v1/social-accounts/${encodeURIComponent(parsed.id)}/check`,
    );
    output(data);
  },

  "accounts:move-preview": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id || !parsed.workspace || parsed.workspace === true) {
      error("Usage: ./scripts/adaptlypost.js accounts:move-preview --id <account_id> --workspace <target_workspace_id>");
      process.exit(1);
    }
    const params = new URLSearchParams({ workspaceId: parsed.workspace });
    output(
      await request("GET", `/api/v1/social-accounts/${encodeURIComponent(parsed.id)}/move-preview?${params}`),
    );
  },

  "accounts:move": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id || !parsed.workspace || parsed.workspace === true) {
      error("Usage: ./scripts/adaptlypost.js accounts:move --id <account_id> --workspace <target_workspace_id>");
      process.exit(1);
    }
    output(
      await request("POST", `/api/v1/social-accounts/${encodeURIComponent(parsed.id)}/move`, {
        workspaceId: String(parsed.workspace),
      }),
    );
  },

  "accounts:remove": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id) {
      error("Usage: ./scripts/adaptlypost.js accounts:remove --id <account_id>");
      process.exit(1);
    }
    const data = await request(
      "DELETE",
      `/api/v1/social-accounts/${encodeURIComponent(parsed.id)}`,
    );
    output(data);
  },

  workspaces: async () => {
    output(await request("GET", "/api/v1/workspaces"));
  },

  "workspaces:create": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.name || parsed.name === true) {
      error(
        'Usage: ./scripts/adaptlypost.js workspaces:create --name "Client A" [--description "..."] [--connection-limit 10]',
      );
      process.exit(1);
    }
    const body = { name: String(parsed.name) };
    if (typeof parsed.description === "string") body.description = parsed.description;
    if (parsed["connection-limit"] !== undefined) {
      body.connectionLimit = Number(parsed["connection-limit"]);
    }
    output(await request("POST", "/api/v1/workspaces", body));
  },

  "workspaces:delete": async (args) => {
    const id = requireId(args, "workspaces:delete");
    output(await request("DELETE", `/api/v1/workspaces/${encodeURIComponent(id)}`));
  },

  members: async () => {
    output(await request("GET", "/api/v1/members"));
  },

  "members:remove": async (args) => {
    const id = requireId(args, "members:remove");
    output(await request("DELETE", `/api/v1/members/${encodeURIComponent(id)}`));
  },

  "organization:members:remove": async (args) => {
    const id = requireId(args, "organization:members:remove");
    output(await request("DELETE", `/api/v1/organization/members/${encodeURIComponent(id)}`));
  },

  invitations: async (args) => {
    const parsed = parseArgs(args);
    const params = new URLSearchParams();
    if (parsed.limit) params.set("limit", parsed.limit);
    if (parsed.offset) params.set("offset", parsed.offset);
    const qs = params.toString();
    output(await request("GET", `/api/v1/invitations${qs ? `?${qs}` : ""}`));
  },

  "invitations:send": async (args) => {
    const parsed = parseArgs(args);
    const usage =
      "Usage: ./scripts/adaptlypost.js invitations:send --email person@example.com (--role editor | --workspace <workspace_id>=<role> ...) [--organization-role org-member|org-admin] [--credit-monthly n | --credit-fixed n]";
    if (!parsed.email || parsed.email === true) {
      error(usage);
      process.exit(1);
    }
    const workspaces = parseRepeatedRaw(args, "workspace").map((value) => {
      const at = value.indexOf("=");
      if (at <= 0) {
        error(`--workspace takes <workspace_id>=<role>, got: ${value}`);
        process.exit(1);
      }
      return { workspaceId: value.slice(0, at).trim(), role: value.slice(at + 1).trim().toLowerCase() };
    });
    if (typeof parsed.role === "string") {
      const me = await request("GET", "/api/v1/me");
      workspaces.push({ workspaceId: me.workspace.id, role: parsed.role.toLowerCase() });
    }
    if (workspaces.length === 0) {
      error(usage);
      process.exit(1);
    }
    for (const { role } of workspaces) {
      if (!WORKSPACE_ROLES.includes(role)) {
        error(`A workspace role is one of ${WORKSPACE_ROLES.join(", ")}, got: ${role}`);
        process.exit(1);
      }
    }
    if (parsed["credit-monthly"] !== undefined && parsed["credit-fixed"] !== undefined) {
      error("Pass --credit-monthly or --credit-fixed, not both.");
      process.exit(1);
    }
    const body = { email: String(parsed.email), workspaces };
    if (typeof parsed["organization-role"] === "string") {
      body.organizationRole = parsed["organization-role"];
    }
    if (parsed["credit-monthly"] !== undefined) {
      body.creditAllowance = { mode: "MONTHLY", monthlyAmount: Number(parsed["credit-monthly"]) };
    }
    if (parsed["credit-fixed"] !== undefined) {
      body.creditAllowance = { mode: "FIXED", balance: Number(parsed["credit-fixed"]) };
    }
    output(await request("POST", "/api/v1/invitations", body));
  },

  "invitations:revoke": async (args) => {
    const id = requireId(args, "invitations:revoke");
    output(await request("DELETE", `/api/v1/invitations/${encodeURIComponent(id)}`));
  },

  "instagram:audio": async (args) => {
    const parsed = parseArgs(args);
    const audioType = parsed.type || "music";
    if (!parsed.id || !["music", "original_sound"].includes(audioType)) {
      error(
        'Usage: ./scripts/adaptlypost.js instagram:audio --id <instagram_account_id> [--type music|original_sound] [--search "keywords"]',
      );
      process.exit(1);
    }
    const params = new URLSearchParams({ audioType });
    if (parsed.search && parsed.search !== true) params.set("searchQuery", parsed.search);
    const data = await request(
      "GET",
      `/api/v1/social-accounts/${encodeURIComponent(parsed.id)}/instagram-audio?${params}`,
    );
    output(data);
  },

  "pinterest:boards": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id) {
      error("Usage: ./scripts/adaptlypost.js pinterest:boards --id <pinterest_account_id>");
      process.exit(1);
    }
    const data = await request(
      "GET",
      `/api/v1/social-accounts/${encodeURIComponent(parsed.id)}/pinterest-boards`,
    );
    output(data);
  },

  "reddit:subreddits": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id) {
      error("Usage: ./scripts/adaptlypost.js reddit:subreddits --id <reddit_account_id>");
      process.exit(1);
    }
    const data = await request(
      "GET",
      `/api/v1/social-accounts/${encodeURIComponent(parsed.id)}/reddit-subreddits`,
    );
    output(data);
  },

  queues: async (args) => {
    const parsed = parseArgs(args);
    const params = new URLSearchParams();
    if (parsed.upcoming !== undefined) params.set("upcomingSlotsLimit", String(parsed.upcoming));
    const qs = params.toString();
    output(await request("GET", `/api/v1/posting-queues${qs ? `?${qs}` : ""}`));
  },

  "youtube:playlists": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id) {
      error("Usage: ./scripts/adaptlypost.js youtube:playlists --id <youtube_account_id>");
      process.exit(1);
    }
    const data = await request(
      "GET",
      `/api/v1/social-accounts/${encodeURIComponent(parsed.id)}/youtube-playlists`,
    );
    output(data);
  },

  labels: async () => {
    const data = await request("GET", "/api/v1/labels");
    output(data);
  },

  "labels:create": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.name || parsed.name === true || !parsed.color || parsed.color === true) {
      error('Usage: ./scripts/adaptlypost.js labels:create --name "Brand A" --color "#3B82F6"');
      process.exit(1);
    }
    output(
      await request("POST", "/api/v1/labels", { name: String(parsed.name), color: String(parsed.color) }),
    );
  },

  "wordpress:categories": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id) {
      error("Usage: ./scripts/adaptlypost.js wordpress:categories --id <wordpress_account_id>");
      process.exit(1);
    }
    const data = await request(
      "GET",
      `/api/v1/social-accounts/${encodeURIComponent(parsed.id)}/wordpress-categories`,
    );
    output(data);
  },

  "linkedin:organization": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.query || parsed.query === true) {
      error(
        "Usage: ./scripts/adaptlypost.js linkedin:organization --query <company page URL or vanity name>",
      );
      process.exit(1);
    }
    const params = new URLSearchParams({ query: parsed.query });
    const data = await request("GET", `/api/v1/linkedin-organizations/lookup?${params}`);
    output(data);
  },

  "linkedin:followers": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id || parsed.id === true || !parsed.query || parsed.query === true) {
      error(
        "Usage: ./scripts/adaptlypost.js linkedin:followers --id <linkedin_company_page_account_id> --query <name or profile URL>",
      );
      process.exit(1);
    }
    const params = new URLSearchParams({ query: parsed.query });
    const data = await request(
      "GET",
      `/api/v1/social-accounts/${encodeURIComponent(parsed.id)}/linkedin-followers?${params}`,
    );
    output(data);
  },

  post: async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.caption && !parsed.text) {
      error(
        'Usage: ./scripts/adaptlypost.js post --caption "..." --accounts id1,id2 --platforms LINKEDIN,TWITTER [--dry-run]',
      );
      process.exit(1);
    }

    const accountIds = splitList(parsed.accounts);
    if (accountIds.length === 0) {
      error("--accounts is required: pass account ids from ./scripts/adaptlypost.js accounts");
      process.exit(1);
    }
    const accounts = await resolveAccounts(accountIds);
    const platforms = parsed.platforms
      ? splitList(parsed.platforms).map((p) => p.toUpperCase())
      : [...new Set(accounts.map((account) => account.platform))];

    const body = {
      text: parsed.caption || parsed.text,
      platforms,
      contentType: parsed.type || "TEXT",
      timezone: parsed.timezone || "UTC",
    };

    for (const account of accounts) {
      if (!platforms.includes(account.platform)) {
        error(
          `Account ${account.id} is a ${account.platform} account, which is not in --platforms ${platforms.join(",")}`,
        );
        process.exit(1);
      }
      const field = CONNECTION_FIELDS[account.platform];
      body[field] = [...(body[field] || []), account.id];
    }

    if (parsed["media-urls"]) {
      body.mediaUrls = parsed["media-urls"].split(",");
      if (!parsed.type) {
        body.contentType = inferContentType(body.mediaUrls);
      }
      if (parsed["alt-texts"]) {
        body.mediaAltTexts = parsed["alt-texts"].split("|").map((alt) => alt.trim());
      }
    }

    if (parsed.schedule) {
      body.scheduledAt = parsed.schedule;
    }

    if (parsed.draft) {
      body.saveAsDraft = true;
    }

    applyQueue(parsed, body);
    applyIdempotencyKey(parsed, body);

    const manualIds = parseRepeatedRaw(args, "publish-manually").flatMap(splitList);
    if (manualIds.length > 0) {
      body.publishManuallyAccountIds = manualIds;
    }

    const recurrence = buildRecurrence(args, parsed);
    if (recurrence) {
      body.recurrence = recurrence;
    }

    // LinkedIn document title
    if ((parsed["document-title"] || parsed["linkedin-link"]) && platforms.includes("LINKEDIN")) {
      body.linkedinConfigs = (body.linkedinConnectionIds || []).map((connectionId) =>
        withoutEmpty({
          connectionId,
          documentTitle: parsed["document-title"],
          link: parsed["linkedin-link"] && String(parsed["linkedin-link"]),
        }),
      );
    }

    // TikTok privacy
    if (platforms.includes("TIKTOK")) {
      const tiktokIds = body.tiktokConnectionIds || [];
      if (tiktokIds.length > 0) {
        body.tiktokConfigs = tiktokIds.map((connectionId) => ({
          connectionId,
          privacyLevel: parsed["tiktok-privacy"] || "PUBLIC_TO_EVERYONE",
        }));
      }
    }

    if (parsed["platform-text"]) {
      try {
        body.platformTexts = JSON.parse(parsed["platform-text"]);
      } catch {
        error("Invalid JSON in --platform-text");
        process.exit(1);
      }
    }

    applyPostExtras(args, parsed, body);
    attachConfigs(body, "instagramConnectionIds", "instagramConfigs", "connectionId", buildInstagramConfig(args, parsed));
    attachConfigs(body, "pageIds", "facebookConfigs", "pageId", buildFacebookConfig(args, parsed));
    attachConfigs(body, "pinterestConnectionIds", "pinterestConfigs", "connectionId", buildPinterestConfig(parsed));
    attachConfigs(body, "twitterConnectionIds", "twitterConfigs", "connectionId", buildTwitterConfig(parsed));
    attachConfigs(body, "threadsConnectionIds", "threadsConfigs", "connectionId", buildThreadsConfig(parsed));
    attachConfigs(body, "youtubeConnectionIds", "youtubeConfigs", "connectionId", buildYouTubeConfig(parsed));
    attachConfigs(body, "googleBusinessConnectionIds", "googleBusinessConfigs", "connectionId", buildGoogleBusinessConfig(parsed));
    attachConfigs(body, "tumblrConnectionIds", "tumblrConfigs", "connectionId", buildTumblrConfig(args, parsed));
    attachConfigs(body, "wordpressConnectionIds", "wordpressConfigs", "connectionId", buildWordPressConfig(args, parsed));
    attachConfigs(body, "redditConnectionIds", "redditConfigs", "connectionId", buildRedditConfig(parsed));
    attachConfigs(body, "snapchatConnectionIds", "snapchatConfigs", "connectionId", buildSnapchatConfig(parsed));

    if (parsed["dry-run"]) {
      const report = await request("POST", "/api/v1/social-posts/validate", body);
      summarizeReport(report);
      output(report);
      return;
    }
    const data = await request("POST", "/api/v1/social-posts", body);
    noteAwaitingApproval(data);
    output(data);
  },

  posts: async (args) => {
    const parsed = parseArgs(args);
    const params = new URLSearchParams();
    if (parsed.limit) params.set("limit", parsed.limit);
    if (parsed.offset) params.set("offset", parsed.offset);
    if (parsed.status)
      parsed.status.split(",").forEach((s) => params.append("statuses", s));
    if (parsed.platform)
      parsed.platform.split(",").forEach((p) => params.append("platforms", p));
    splitList(parsed.label).forEach((id) => params.append("labelIds", id));
    if (parsed.sort) params.set("sortOrder", String(parsed.sort).toUpperCase());
    if (parsed.from) params.set("startDate", parsed.from);
    if (parsed.to) params.set("endDate", parsed.to);
    const qs = params.toString();
    const data = await request(
      "GET",
      `/api/v1/social-posts${qs ? `?${qs}` : ""}`,
    );
    output(data);
  },

  "posts:get": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id) {
      error("Usage: ./scripts/adaptlypost.js posts:get --id <post_id>");
      process.exit(1);
    }
    const data = await request("GET", `/api/v1/social-posts/${parsed.id}`);
    output(data);
  },

  "posts:update": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id) {
      error(
        'Usage: ./scripts/adaptlypost.js posts:update --id <post_id> --caption "new text"',
      );
      process.exit(1);
    }
    const body = {};
    if (parsed.caption || parsed.text)
      body.text = parsed.caption || parsed.text;
    if (parsed.schedule) body.scheduledAt = parsed.schedule;
    if (parsed.timezone) body.timezone = parsed.timezone;
    applyPostExtras(args, parsed, body, { aspectRatios: false });

    const data = await request(
      "PATCH",
      `/api/v1/social-posts/${parsed.id}`,
      body,
    );
    output(data);
  },

  "posts:delete": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id) {
      error("Usage: ./scripts/adaptlypost.js posts:delete --id <post_id>");
      process.exit(1);
    }
    const data = await request("DELETE", `/api/v1/social-posts/${parsed.id}`);
    output(data);
  },

  "posts:unschedule": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id) {
      error("Usage: ./scripts/adaptlypost.js posts:unschedule --id <post_id>");
      process.exit(1);
    }
    const data = await request(
      "POST",
      `/api/v1/social-posts/${parsed.id}/unschedule`,
    );
    output(data);
  },

  "posts:labels": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id) {
      error("Usage: ./scripts/adaptlypost.js posts:labels --id <post_id> (--label <labelId> ... | --clear-labels)");
      process.exit(1);
    }
    const labelIds = buildLabelIds(args, parsed);
    if (!labelIds) {
      error("Pass --label <labelId> (repeatable) or --clear-labels");
      process.exit(1);
    }
    const data = await request(
      "PUT",
      `/api/v1/social-posts/${parsed.id}/labels`,
      { labelIds },
    );
    output(data);
  },

  "posts:publish": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id) {
      error("Usage: ./scripts/adaptlypost.js posts:publish --id <post_id>");
      process.exit(1);
    }
    const body = { timezone: parsed.timezone || "UTC" };
    if (parsed.schedule) body.scheduledAt = parsed.schedule;
    if (parsed.now) body.publishNow = true;
    applyQueue(parsed, body);

    const data = await request(
      "POST",
      `/api/v1/social-posts/${parsed.id}/publish`,
      body,
    );
    noteAwaitingApproval(data);
    output(data);
  },

  results: async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id) {
      error("Usage: ./scripts/adaptlypost.js results --id <post_id>");
      process.exit(1);
    }
    const data = await request(
      "GET",
      `/api/v1/social-posts/${parsed.id}/results`,
    );
    output(data);
  },

  "posts:mark-posted": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id || !parsed["platform-id"] || parsed["platform-id"] === true || parsed.url === true) {
      error(
        "Usage: ./scripts/adaptlypost.js posts:mark-posted --id <post_id> --platform-id <platformId> [--url <live post link>]",
      );
      process.exit(1);
    }
    const data = await request(
      "POST",
      `/api/v1/social-posts/${encodeURIComponent(parsed.id)}/platforms/${encodeURIComponent(parsed["platform-id"])}/mark-posted`,
      parsed.url ? { postUrl: String(parsed.url) } : {},
    );
    output(data);
  },

  "posts:edit-live": async (args) => {
    const parsed = parseArgs(args);
    const fields = ["text", "title", "tags"].filter((field) => parsed[field] !== undefined);
    if (
      !parsed.id ||
      !parsed["platform-id"] ||
      fields.length === 0 ||
      [parsed.id, parsed["platform-id"], ...fields.map((field) => parsed[field])].includes(true)
    ) {
      error(
        "Usage: ./scripts/adaptlypost.js posts:edit-live --id <post_id> --platform-id <platformId> [--text ...] [--title ...] [--tags a,b]",
      );
      process.exit(1);
    }
    const data = await request(
      "PATCH",
      `/api/v1/social-posts/${encodeURIComponent(parsed.id)}/platforms/${encodeURIComponent(parsed["platform-id"])}`,
      {
        ...(parsed.text !== undefined && { text: parsed.text }),
        ...(parsed.title !== undefined && { title: parsed.title }),
        ...(parsed.tags !== undefined && {
          tags: parsed.tags.split(",").map((tag) => tag.trim()),
        }),
      },
    );
    output(data);
  },

  "posts:retry": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id) {
      error(
        "Usage: ./scripts/adaptlypost.js posts:retry --id <post_id> [--platforms pid1,BLUESKY]",
      );
      process.exit(1);
    }
    const data = await request(
      "POST",
      `/api/v1/social-posts/${parsed.id}/retry`,
      parsed.platforms ? { platformIds: parsed.platforms.split(",") } : {},
    );
    output(data);
  },

  "posts:bulk": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.file) {
      error("Usage: ./scripts/adaptlypost.js posts:bulk --file posts.json [--idempotency-key <key>] [--dry-run]");
      error(
        "JSON format: { platforms, timezone, posts: [{ text, contentType, scheduledAt }], ...connectionIds }",
      );
      process.exit(1);
    }
    const filePath = path.resolve(parsed.file);
    if (!fs.existsSync(filePath)) {
      error(`File not found: ${filePath}`);
      process.exit(1);
    }
    const body = JSON.parse(fs.readFileSync(filePath, "utf8"));
    applyIdempotencyKey(parsed, body);
    if (parsed["dry-run"]) {
      const report = await request("POST", "/api/v1/social-posts/bulk/validate", body);
      summarizeReport(report);
      output(report);
      return;
    }
    const data = await request("POST", "/api/v1/social-posts/bulk", body);
    output(data);
  },

  recurring: async (args) => {
    const parsed = parseArgs(args);
    const params = new URLSearchParams();
    if (parsed.limit) params.set("limit", parsed.limit);
    if (parsed.offset) params.set("offset", parsed.offset);
    if (parsed.status)
      parsed.status.split(",").forEach((s) => params.append("statuses", s));
    const qs = params.toString();
    const data = await request(
      "GET",
      `/api/v1/recurring-posts${qs ? `?${qs}` : ""}`,
    );
    output(data);
  },

  "recurring:get": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id) {
      error("Usage: ./scripts/adaptlypost.js recurring:get --id <recurring_post_id>");
      process.exit(1);
    }
    const data = await request("GET", `/api/v1/recurring-posts/${parsed.id}`);
    output(data);
  },

  "recurring:pause": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id) {
      error("Usage: ./scripts/adaptlypost.js recurring:pause --id <recurring_post_id>");
      process.exit(1);
    }
    const data = await request(
      "POST",
      `/api/v1/recurring-posts/${parsed.id}/pause`,
    );
    output(data);
  },

  "recurring:resume": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id) {
      error("Usage: ./scripts/adaptlypost.js recurring:resume --id <recurring_post_id>");
      process.exit(1);
    }
    const data = await request(
      "POST",
      `/api/v1/recurring-posts/${parsed.id}/resume`,
    );
    output(data);
  },

  "recurring:delete": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.id) {
      error("Usage: ./scripts/adaptlypost.js recurring:delete --id <recurring_post_id>");
      process.exit(1);
    }
    const data = await request(
      "DELETE",
      `/api/v1/recurring-posts/${parsed.id}`,
    );
    output(data);
  },

  analytics: async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.from || !parsed.to) {
      error(
        "Usage: ./scripts/adaptlypost.js analytics --from 2026-08-01 --to 2026-08-31 [--platforms A,B]",
      );
      process.exit(1);
    }
    const data = await request(
      "GET",
      `/api/v1/analytics/overview?${analyticsQuery(parsed)}`,
    );
    output(data);
  },

  "analytics:posts": async (args) => {
    const parsed = parseArgs(args);
    if (!parsed.from || !parsed.to) {
      error(
        "Usage: ./scripts/adaptlypost.js analytics:posts --from 2026-08-01 --to 2026-08-31 [--sort VIEWS] [--limit 20] [--page 1] [--platforms A,B]",
      );
      process.exit(1);
    }
    const query = analyticsQuery(parsed, {
      sortBy: parsed.sort,
      limit: parsed.limit,
      page: parsed.page,
    });
    const data = await request("GET", `/api/v1/analytics/posts?${query}`);
    output(data);
  },

  "analytics:status": async () => {
    const data = await request("GET", "/api/v1/analytics/sync-status");
    output(data);
  },

  "analytics:sync": async () => {
    const data = await request("POST", "/api/v1/analytics/sync");
    if (data && data.queued === false && data.cooldownSecondsRemaining) {
      info(
        `Sync not queued: try again in ${data.cooldownSecondsRemaining} seconds`,
      );
    }
    output(data);
  },

  inbox: async () => {
    output(await request("GET", "/api/v1/inbox/summary"));
  },

  "inbox:refresh": async () => {
    output(await request("POST", "/api/v1/inbox/refresh"));
  },

  "inbox:comments": async (args) => {
    const parsed = parseArgs(args);
    const params = inboxQuery(parsed);
    if (parsed["post-id"]) params.set("postId", parsed["post-id"]);
    if (parsed["platform-post-id"]) params.set("platformPostId", parsed["platform-post-id"]);
    output(await request("GET", `/api/v1/inbox/comments?${params}`));
  },

  "inbox:comment": async (args) => {
    const id = requireId(args, "inbox:comment");
    const query = parseArgs(args)["post-video"] === undefined ? "" : "?includePostVideo=true";
    output(await request("GET", inboxPath("comments", id, query)));
  },

  "inbox:comments:reply": async (args) => {
    const { id, text } = requireIdAndText(args, "inbox:comments:reply");
    output(await request("POST", inboxPath("comments", id, "/reply"), { text }));
  },

  "inbox:comments:hide": async (args) => {
    const id = requireId(args, "inbox:comments:hide");
    output(await request("POST", inboxPath("comments", id, "/hide")));
  },

  "inbox:comments:unhide": async (args) => {
    const id = requireId(args, "inbox:comments:unhide");
    output(await request("POST", inboxPath("comments", id, "/unhide")));
  },

  "inbox:comments:like": async (args) => {
    const id = requireId(args, "inbox:comments:like");
    output(await request("POST", inboxPath("comments", id, "/like")));
  },

  "inbox:comments:unlike": async (args) => {
    const id = requireId(args, "inbox:comments:unlike");
    output(await request("DELETE", inboxPath("comments", id, "/like")));
  },

  "inbox:comments:delete": async (args) => {
    const id = requireId(args, "inbox:comments:delete");
    output(await request("DELETE", inboxPath("comments", id)));
  },

  "inbox:comments:status": async (args) => {
    output(await request("POST", "/api/v1/inbox/comments/status", inboxStatusBody(args, "inbox:comments:status")));
  },

  "inbox:mentions": async (args) => {
    output(await request("GET", `/api/v1/inbox/mentions?${inboxQuery(parseArgs(args))}`));
  },

  "inbox:mentions:reply": async (args) => {
    const { id, text } = requireIdAndText(args, "inbox:mentions:reply");
    output(await request("POST", inboxPath("mentions", id, "/reply"), { text }));
  },

  "inbox:mentions:status": async (args) => {
    output(await request("POST", "/api/v1/inbox/mentions/status", inboxStatusBody(args, "inbox:mentions:status")));
  },

  "inbox:conversations": async (args) => {
    output(await request("GET", `/api/v1/inbox/conversations?${inboxQuery(parseArgs(args))}`));
  },

  "inbox:conversation": async (args) => {
    const id = requireId(args, "inbox:conversation");
    output(await request("GET", inboxPath("conversations", id)));
  },

  "inbox:conversations:send": async (args) => {
    const { id, text } = requireIdAndText(args, "inbox:conversations:send");
    output(await request("POST", inboxPath("conversations", id, "/messages"), { text }));
  },

  "inbox:conversations:status": async (args) => {
    output(
      await request("POST", "/api/v1/inbox/conversations/status", inboxStatusBody(args, "inbox:conversations:status")),
    );
  },

  "inbox:reviews": async (args) => {
    const parsed = parseArgs(args);
    const params = inboxQuery(parsed);
    for (const rating of splitList(parsed.ratings)) params.append("ratings", rating);
    if (parsed.replied !== undefined) params.set("replied", String(parseBoolean(parsed.replied)));
    output(await request("GET", `/api/v1/inbox/reviews?${params}`));
  },

  "inbox:reviews:reply": async (args) => {
    const { id, text } = requireIdAndText(args, "inbox:reviews:reply");
    output(await request("PUT", inboxPath("reviews", id, "/reply"), { text }));
  },

  "inbox:reviews:delete-reply": async (args) => {
    const id = requireId(args, "inbox:reviews:delete-reply");
    output(await request("DELETE", inboxPath("reviews", id, "/reply")));
  },

  "inbox:reviews:status": async (args) => {
    output(await request("POST", "/api/v1/inbox/reviews/status", inboxStatusBody(args, "inbox:reviews:status")));
  },

  help: async () => {
    output({
      name: "AdaptlyPost Agent Skill",
      version: "1.1.0",
      commands: Object.keys(COMMANDS).filter((c) => c !== "help"),
      docs: "https://adaptlypost.com/features/agents",
      api_tokens: "https://adaptlypost.com/api-tokens",
    });
  },
};

function analyticsQuery(parsed, extra = {}) {
  const params = new URLSearchParams({ from: parsed.from, to: parsed.to });
  if (parsed.platforms) {
    for (const platform of parsed.platforms.split(",")) {
      params.append("platforms", platform.trim().toUpperCase());
    }
  }
  for (const [key, value] of Object.entries(extra)) {
    if (value !== undefined && value !== true) params.set(key, String(value));
  }
  return params.toString();
}

const INBOX_STATUSES = ["UNREAD", "READ", "DONE"];

const WORKSPACE_ROLES = ["admin", "editor", "contributor", "viewer"];

function inboxPath(collection, id, suffix = "") {
  return `/api/v1/inbox/${collection}/${encodeURIComponent(id)}${suffix}`;
}

function inboxQuery(parsed) {
  const params = new URLSearchParams();
  for (const id of splitList(parsed.accounts)) params.append("accountIds", id);
  for (const platform of splitList(parsed.platforms)) params.append("platforms", platform.toUpperCase());
  for (const status of splitList(parsed.status)) params.append("statuses", status.toUpperCase());
  for (const key of ["since", "search", "limit", "cursor"]) {
    if (parsed[key] !== undefined && parsed[key] !== true) params.set(key, String(parsed[key]));
  }
  return params;
}

function requireId(args, command) {
  const parsed = parseArgs(args);
  if (!parsed.id || parsed.id === true) {
    error(`Usage: ./scripts/adaptlypost.js ${command} --id <id>`);
    process.exit(1);
  }
  return String(parsed.id);
}

function requireIdAndText(args, command) {
  const parsed = parseArgs(args);
  if (!parsed.id || parsed.id === true || !parsed.text || parsed.text === true) {
    error(`Usage: ./scripts/adaptlypost.js ${command} --id <id> --text "..."`);
    process.exit(1);
  }
  return { id: String(parsed.id), text: String(parsed.text) };
}

function inboxStatusBody(args, command) {
  const parsed = parseArgs(args);
  const ids = splitList(parsed.ids);
  const status = typeof parsed.status === "string" ? parsed.status.toUpperCase() : "";
  if (ids.length === 0 || !INBOX_STATUSES.includes(status)) {
    error(`Usage: ./scripts/adaptlypost.js ${command} --ids id1,id2 --status UNREAD|READ|DONE`);
    process.exit(1);
  }
  return { ids, status };
}

const DOCUMENT_EXTENSIONS = [".pdf", ".ppt", ".pptx", ".doc", ".docx"];
const VIDEO_EXTENSIONS = [".mp4", ".mov"];

const CONNECTION_FIELDS = {
  LINKEDIN: "linkedinConnectionIds",
  TWITTER: "twitterConnectionIds",
  INSTAGRAM: "instagramConnectionIds",
  YOUTUBE: "youtubeConnectionIds",
  TIKTOK: "tiktokConnectionIds",
  THREADS: "threadsConnectionIds",
  BLUESKY: "blueskyConnectionIds",
  MASTODON: "mastodonConnectionIds",
  PINTEREST: "pinterestConnectionIds",
  GOOGLE_BUSINESS: "googleBusinessConnectionIds",
  TELEGRAM: "telegramConnectionIds",
  TUMBLR: "tumblrConnectionIds",
  WORDPRESS: "wordpressConnectionIds",
  REDDIT: "redditConnectionIds",
  SNAPCHAT: "snapchatConnectionIds",
  DISCORD: "discordConnectionIds",
  MANUAL: "manualChannelIds",
  FACEBOOK: "pageIds",
};

function splitList(value) {
  if (typeof value !== "string") return [];
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function hasExtension(url, extensions) {
  const pathname = url.split(/[?#]/)[0].toLowerCase();
  return extensions.some((ext) => pathname.endsWith(ext));
}

function inferContentType(mediaUrls) {
  if (mediaUrls.some((url) => hasExtension(url, DOCUMENT_EXTENSIONS))) return "DOCUMENT";
  if (mediaUrls.some((url) => hasExtension(url, VIDEO_EXTENSIONS))) return "VIDEO";
  return "IMAGE";
}

async function resolveAccounts(ids) {
  const { accounts = [] } = await request("GET", "/api/v1/social-accounts");
  return ids.map((id) => {
    const account = accounts.find(
      (candidate) => candidate.id === id || (candidate.pageId && candidate.pageId === id),
    );
    if (!account) {
      error(`Unknown account id: ${id}. Run ./scripts/adaptlypost.js accounts for the ids.`);
      process.exit(1);
    }
    return account;
  });
}

// ── Main ────────────────────────────────────────────────────────────────────

async function main() {
  const command = process.argv[2] || "help";
  const args = process.argv.slice(3);

  if (!COMMANDS[command]) {
    error(`Unknown command: ${command}`);
    error(`Available: ${Object.keys(COMMANDS).join(", ")}`);
    process.exit(1);
  }

  try {
    await COMMANDS[command](args);
  } catch (err) {
    error(err.message);
    process.exit(1);
  }
}

main();
