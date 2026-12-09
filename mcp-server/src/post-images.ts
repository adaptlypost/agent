import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import sharp from "sharp";
import { z } from "zod";

import { apiResponses } from "./api-schemas.js";
import { formatBytes, openPublicMedia } from "./media.js";

export const MAX_POST_IMAGES = 12;
const IMAGE_LONG_SIDE_PX = 512;
const JPEG_QUALITY = 80;
const IMAGE_TIMEOUT_MS = 15_000;
const MAX_SOURCE_IMAGE_BYTES = 20 * 1024 * 1024;

export type PostImageSource = {
  postId: string;
  label: string;
  url: string | null;
};

type Post = z.infer<typeof apiResponses.getPost>;

const describePost = (parts: (string | null | undefined)[]) =>
  parts.filter(Boolean).join(", ");

export function analyticsPostImageSources(data: unknown): PostImageSource[] {
  const parsed = apiResponses.listPostAnalytics.safeParse(data);
  if (!parsed.success) return [];
  return (parsed.data.posts ?? []).flatMap((post) =>
    post.id
      ? [
          {
            postId: post.id,
            label: describePost([
              `Post ${post.id}`,
              post.postId
                ? `AdaptlyPost post ${post.postId}`
                : "discovered on the account",
              post.platform,
              post.publishedAt && `published ${post.publishedAt}`,
            ]),
            url: post.thumbnailUrl ?? null,
          },
        ]
      : [],
  );
}

export function discoveredPostImageSources(data: unknown): PostImageSource[] {
  const parsed = apiResponses.listDiscoveredPosts.safeParse(data);
  if (!parsed.success) return [];
  return (parsed.data.posts ?? []).flatMap((post) =>
    post.id
      ? [
          {
            postId: post.id,
            label: describePost([
              `Post ${post.id}`,
              post.platform,
              post.publishedAt && `published ${post.publishedAt}`,
            ]),
            url: post.thumbnailUrl ?? null,
          },
        ]
      : [],
  );
}

function previewUrlsOf(post: Post): string[] {
  const previews = (post.platforms ?? []).flatMap(
    (platform) => platform.previewUrls ?? [],
  );
  const urls =
    previews.length > 0
      ? previews
      : [post.thumbnailUrl, ...(post.mediaUrls ?? [])];
  return [...new Set(urls.filter((url): url is string => Boolean(url)))];
}

export function postListImageSources(data: unknown): PostImageSource[] {
  const parsed = apiResponses.listPosts.safeParse(data);
  if (!parsed.success) return [];
  return (parsed.data.posts ?? []).flatMap((post) =>
    post.id
      ? [
          {
            postId: post.id,
            label: describePost([
              `Post ${post.id}`,
              post.contentType,
              post.status,
            ]),
            url: previewUrlsOf(post)[0] ?? null,
          },
        ]
      : [],
  );
}

export function postImageSources(data: unknown): PostImageSource[] {
  const parsed = apiResponses.getPost.safeParse(data);
  if (!parsed.success || !parsed.data.id) return [];
  const postId = parsed.data.id;
  const urls = previewUrlsOf(parsed.data);
  if (urls.length === 0)
    return [{ postId, label: `Post ${postId}`, url: null }];
  return urls.map((url, index) => ({
    postId,
    label: `Post ${postId}, media item ${index + 1} of ${urls.length}`,
    url,
  }));
}

async function fetchAsJpeg(url: string): Promise<string> {
  const media = await openPublicMedia(url, undefined, IMAGE_TIMEOUT_MS);
  try {
    if (!media.mimeType.startsWith("image/")) {
      throw new Error(`it is ${media.mimeType}, not an image`);
    }
    if (media.contentLength > MAX_SOURCE_IMAGE_BYTES) {
      throw new Error(
        `it is ${formatBytes(media.contentLength)}, over ${formatBytes(MAX_SOURCE_IMAGE_BYTES)}`,
      );
    }
    const chunks: Buffer[] = [];
    for await (const chunk of media.body) chunks.push(chunk as Buffer);
    const jpeg = await sharp(Buffer.concat(chunks), { animated: false })
      .rotate()
      .resize(IMAGE_LONG_SIDE_PX, IMAGE_LONG_SIDE_PX, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: JPEG_QUALITY })
      .toBuffer();
    return jpeg.toString("base64");
  } finally {
    await media.dispose();
  }
}

export async function withPostImages(
  result: CallToolResult,
  sources: PostImageSource[],
): Promise<CallToolResult> {
  const withUrl = sources.filter(
    (source): source is PostImageSource & { url: string } =>
      source.url !== null,
  );
  const selected = withUrl.slice(0, MAX_POST_IMAGES);
  const fetched = await Promise.allSettled(
    selected.map((source) => fetchAsJpeg(source.url)),
  );

  const content: CallToolResult["content"] = [...result.content];
  const missing = sources
    .filter((source) => source.url === null)
    .map((source) => `${source.postId} (no image stored)`);
  let attached = 0;

  fetched.forEach((outcome, index) => {
    const source = selected[index];
    if (outcome.status === "fulfilled") {
      attached++;
      content.push(
        { type: "text", text: `Image ${attached}: ${source.label}` },
        { type: "image", data: outcome.value, mimeType: "image/jpeg" },
      );
      return;
    }
    const reason =
      outcome.reason instanceof Error
        ? outcome.reason.message
        : String(outcome.reason);
    missing.push(`${source.postId} (could not load the image: ${reason})`);
  });

  const notes = [
    attached > 0
      ? `Attached ${attached} image${attached === 1 ? "" : "s"}, each a JPEG at most ${IMAGE_LONG_SIDE_PX}px on its long side, right after a text line naming its post. Videos show their cover frame.`
      : "No images could be attached.",
  ];
  if (missing.length > 0) notes.push(`No image for: ${missing.join("; ")}.`);
  if (withUrl.length > selected.length) {
    notes.push(
      `Images stop at ${MAX_POST_IMAGES} per call, so ${withUrl.length - selected.length} more posts with an image were left out. Ask again with a smaller limit, the next page, or a narrower date range to see them.`,
    );
  }
  content.push({ type: "text", text: notes.join(" ") });

  return { ...result, content };
}
