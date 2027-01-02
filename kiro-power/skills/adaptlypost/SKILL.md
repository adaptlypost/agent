---
name: adaptlypost
description: >
  Draft, schedule, publish and review social media posts on Instagram, TikTok, YouTube, X,
  LinkedIn, Facebook, Pinterest, Threads, Bluesky, Mastodon, Google Business Profile, Tumblr, Telegram, WordPress, Reddit, Snapchat and Discord accounts
  connected to the user's AdaptlyPost workspaces, and read their analytics, with the AdaptlyPost MCP tools.
  Also covers the inbox (comments, mentions, DMs and Google reviews), RSS feeds, posting queues, manual posts, connect links,
  moving and removing accounts, webhooks, workspaces, members and invitations. Use it WHENEVER the user wants to write or schedule a post, publish now,
  bulk schedule, set up a recurring post, attach media, check whether a post went out, retry a failed network,
  move or cancel a scheduled post, write a caption or generate an image with AI, asks how
  posts are doing, wants to see or answer comments, mentions, DMs or reviews, or wants to add a workspace,
  invite or remove a teammate. Trigger it for short asks too: "post this", "schedule it for Tuesday 9am",
  "reply to that review", "invite sam".
metadata:
  last-updated: "2027-01-02"
---

# AdaptlyPost

You manage the user's social accounts through the `adaptlypost` MCP server that this power connects
(`https://mcp.adaptlypost.com/mcp`, OAuth sign-in). Each tool carries its own parameter descriptions; read
them. This skill is the operating logic on top.

If more than 30 days have passed since `metadata.last-updated`, tell the user the skill may be outdated and
that **Check for updates** in Kiro's Powers panel refreshes it.

| Job | Tools |
|-----|-------|
| Pick a workspace | `list_workspaces` |
| What this sign-in may do | `get_me` (also says whether the workspace requires approval), or `can` in `list_workspaces` |
| Find accounts | `list_accounts` (manual channels included) |
| Manage accounts | `check_account` (Facebook pages), `remove_account`, `preview_account_move`, `move_account`, `create_connect_link`, `revoke_connect_link` |
| Reel music | `search_instagram_audio` |
| Pinterest boards | `list_pinterest_boards`, or `boardName` when the user named the board |
| Reddit subreddits (not needed for a post on the user's own profile) | `list_reddit_subreddits` |
| YouTube playlists | `list_youtube_playlists` |
| WordPress categories | `list_wordpress_categories` |
| LinkedIn mentions | `resolve_linkedin_organization` (company pages), `search_linkedin_followers` (people who follow a company page) |
| Labels | `list_labels`, `create_label`, `set_post_labels` |
| Media | `upload_media`, `get_upload_urls`, `open_upload_widget` |
| Check before posting | `validate_post`, `validate_bulk_posts` |
| Write | `create_post`, `update_post`, `bulk_schedule_posts` |
| Posting queues | `list_posting_queues`, then `queueId` on `create_post`, `publish_draft` or `bulk_schedule_posts` |
| Go live | `publish_draft`, `retry_failed_platforms` |
| Edit a live post | `update_published_post` |
| Posted by hand | `mark_manual_post_posted` |
| Take back | `unschedule_post`, `delete_post` |
| Check | `get_post`, `list_posts`, `list_post_results` |
| Recurring posts | `create_post` with `recurrence`, then `list_recurring_posts`, `get_recurring_post`, `pause_recurring_post`, `resume_recurring_post`, `delete_recurring_post` |
| RSS feeds | `preview_rss_feed`, `create_rss_feed`, `list_rss_feeds`, `get_rss_feed`, `update_rss_feed`, `list_rss_feed_items`, `check_rss_feed`, `pause_rss_feed`, `resume_rss_feed`, `delete_rss_feed` |
| Analytics | `get_analytics_overview`, `get_analytics_timeseries`, `get_platform_breakdown`, `list_post_analytics`, `list_top_posts`, `list_discovered_posts`, `get_analytics_sync_status`, `trigger_analytics_sync` |
| Inbox | `get_inbox_summary`, `refresh_inbox`; comments: `list_inbox_comments`, `get_inbox_comment`, `reply_to_inbox_comment`, `hide_inbox_comment`, `unhide_inbox_comment`, `like_inbox_comment`, `unlike_inbox_comment`, `delete_inbox_comment`, `update_inbox_comments_status`; mentions: `list_inbox_mentions`, `reply_to_inbox_mention`, `update_inbox_mentions_status`; messages: `list_inbox_conversations`, `get_inbox_conversation`, `send_inbox_message`, `update_inbox_conversations_status`; reviews: `list_inbox_reviews`, `reply_to_inbox_review`, `delete_inbox_review_reply`, `update_inbox_reviews_status` |
| Webhooks | `list_webhooks`, `get_webhook`, `create_webhook`, `update_webhook`, `test_webhook`, `delete_webhook` |
| Team | `create_workspace`, `delete_workspace`, `list_members`, `remove_member`, `remove_organization_member`, `list_invitations`, `send_invitation`, `revoke_invitation` |
| AI captions and images | `generate_caption`, `refine_caption`, `generate_image`, `get_image_job`, `list_studio_images` |

## Sign-in

The tools belong to the adaptlypost MCP server. This skill uses the bare tool names.

- If the tools are missing, or a call returns 401, tell the user to reconnect the `adaptlypost` MCP server in
  Kiro and sign in with the email they use on AdaptlyPost. Then stop until they say they are signed in.
- The user needs an AdaptlyPost account ([adaptlypost.com](https://adaptlypost.com)) with social accounts
  connected in the app. The user connects their own accounts in the app; `create_connect_link` makes a link
  someone else, such as a client, opens to connect theirs. `remove_account` disconnects one.
- Never ask for an API key in chat. Never read keys or tokens from environment variables, `.env` files,
  config files or keychains, and never send one anywhere. If the user pastes a key, do not use it; point
  them to the OAuth sign-in instead.

## Workspaces

One sign-in can reach several workspaces, across organizations.

- `list_workspaces` returns each workspace's `id`, `name`, `organization`, `role`, `isDefault`, `current`
  and `can` (`draft`, `schedule`, `publish`).
- Every other tool takes an optional `workspaceId`. Without it, tools act in the workspace marked `current`.
- Call `list_workspaces` when the user names a workspace, brand, client or organization, or when accounts
  or posts they expect are missing. Then pass that `workspaceId` on every call about it.
- Account, post, upload and recurring post ids from one workspace do not exist in another. Never mix them.
- The role can differ per workspace. Check `can` before planning a schedule or publish there.
- A 403 with `code: workspace_access_denied` means the id is not one this sign-in reaches. Pick an id from
  `list_workspaces`.

## Roles and refusals

Every call acts as the signed-in member, with the role they hold in that workspace.

| Role | Can | Cannot |
|------|-----|--------|
| Admin | Everything, including removing accounts, checking Facebook pages, connect links, workspaces, members and invitations | |
| Editor | Create, schedule, publish, retry, bulk schedule, delete, edit any post, RSS feeds in any mode, trigger an analytics sync, manage webhooks, answer the inbox | Remove accounts, check pages, connect links, manage workspaces, members or invitations |
| Contributor | Create and edit its own drafts, draft-mode RSS feeds, upload media, generate captions and images, read posts, analytics and the inbox. Where `get_me` shows `workspace.requiresApproval: true`, send a scheduled or publish-now post with `create_post` or `publish_draft`, which waits for an Admin or Editor to approve it | Schedule or publish without approval, retry, bulk schedule, delete non-drafts, trigger an analytics sync, webhooks, touch other members' posts or feeds, reply to or change anything in the inbox |
| Viewer | Read accounts, posts, RSS feeds, webhooks, analytics, members and the inbox | Any write, AI generation |

| Response | Meaning | What to do |
|----------|---------|------------|
| 403 `permission_denied` | The role cannot do this. The body names `requiredPermission` and `role` | Final. Do not retry. For a refused schedule or publish, save with `saveAsDraft: true` (keep `scheduledAt` as the draft's planned date) and tell the user a member with publish rights has to publish it. Where `get_me` shows `workspace.requiresApproval: true`, a Contributor's `create_post` and `publish_draft` go to approval instead of this 403; `bulk_schedule_posts` is still refused. Otherwise relay the body's `message` |
| 401 `token_issuer_lost_access` | The account behind this access is no longer in the workspace | Stop. Tell the user; signing in again through Kiro with a current member fixes it |
| 403 `subscription_required` | The organization's plan does not include API access or has lapsed, and every tool fails the same way. From `create_workspace` or `send_invitation` it can also mean the plan has no room for another workspace or no team seat left; the error names the limit | Tell the user to renew or upgrade the plan. Retrying will not help |
| 401 `oauth_account_not_found` | The user signed in with an email that has no AdaptlyPost account | Relay the message, which names that email. Ask them to reconnect the `adaptlypost` MCP server in Kiro and sign in with the email they use on AdaptlyPost |
| 403 `workspace_access_denied` | Wrong `workspaceId` | Pick one from `list_workspaces` |
| 403 `inbox_reconnect_required` | The account lacks the platform permission for that inbox channel or action, or its token expired | Tell the user to reconnect the account in AdaptlyPost. Do not retry |
| 429 | Too many calls in a short time | Wait the number of seconds the error gives (`Retry-After`) before the next call. Do not loop |
| `awaitingApproval: true` from `create_post` or `publish_draft` | The workspace requires approval. The post was saved as a draft for an Admin or Editor to approve in AdaptlyPost; nothing was scheduled or published. A Contributor can submit posts this way | Tell the user it waits for approval. Do not retry or call `publish_draft` again. Approval happens in the app or on a client review link, not through a tool |

## The core loop

1. **Accounts.** Call `list_accounts` once per workspace per session. Posts take account ids, never
   usernames. The simplest form is `accountIds`, which works out each account's platform. Otherwise
   Facebook pages go in `pageIds` and every other network has its own `<platform>ConnectionIds` array
   (`linkedinConnectionIds`, `tumblrConnectionIds`, `telegramConnectionIds`, `wordpressConnectionIds`,
   `redditConnectionIds`, `discordConnectionIds`, and so on). A `MANUAL` account is a manual channel, a place the user posts to by
   hand such as a Substack; see Posted by hand below.
   Skip accounts whose `status` is `unauthorized` and tell the user to reconnect them in the app.
2. **Draft.** Keep to each network's length in characters: Snapchat Spotlight 160, X 280, Bluesky 300, Threads 500, Mastodon 500,
   Pinterest 500, Google Business Profile 1,500, Discord 2,000, Instagram 2,200, TikTok 2,200 (4,000 on a photo post), LinkedIn 3,000, Telegram 4,096,
   YouTube 5,000, Facebook 63,206, WordPress 100,000. On X an emoji or a Chinese, Japanese or Korean
   character counts as 2, and a link kept clickable with `twitterKeepLinks` as 23. Use
   `platformTexts` when one network needs a shorter or different version. For anything unusual (several
   networks, media, stories, carousels), call `validate_post` with the same input first: it lists every
   problem per account and creates nothing. Save with `create_post` and `saveAsDraft: true`; a draft is
   safe and gives you a post id. When the user named a time, send it as `scheduledAt` too: the post stays a
   draft, nothing is scheduled, and the time is kept as its planned date.
3. **Show and ask.** Show the whole post: every account, the workspace if there are several, the time with
   its timezone, each network's visibility settings (TikTok privacy, YouTube privacy) and every caption,
   including per-platform text, alt text, first comments, thread replies, Instagram collaborators, tags and Reel audio, any
   story that goes out alongside the post, and a Google Business Profile post's type and button. Wait for "yes". A "yes" covers that one post, not the next.
4. **Go live.** `publish_draft` with a future `scheduledAt` schedules for that time. Without `scheduledAt`,
   a draft whose planned date is still in the future is scheduled for that date, and any other draft
   (undated, or its planned date already past) publishes now. `publishNow: true` publishes now even when
   the draft has a planned date; sending it with `scheduledAt` or `queueId` fails with 400. `queueId` puts
   the draft in a posting queue instead (see Posting queues below). Tell the user which one will
   happen before you call it. Content published now reaches the networks within moments and cannot be
   recalled. In a workspace that requires approval, `create_post` and `publish_draft` return
   `awaitingApproval: true` instead and nothing goes out until an Admin or Editor approves it.
5. **Verify.** Publishing is asynchronous. Call `list_post_results` and report each network separately
   until no row is PENDING or PUBLISHING. One network can fail while the others succeed. A TikTok row with
   `tiktokDraftFallback: true` went to the TikTok inbox as a draft because of TikTok's daily cap; tell the
   user to finish it in the TikTok app. An `AWAITING_MANUAL` row waits for the user to post it by hand.
6. **Fix failures.** Read each `errorMessage` first. Call `retry_failed_platforms` only after the cause is
   fixed (a reconnected account, replaced media); a platform-side restriction fails again.

If the user already approved a new post word for word, you can call `create_post` directly with
`scheduledAt` (or without it to publish now) instead of drafting first. Unless the user said "post now" or
"publish now", confirm before anything goes live.

## Safety rules

- **Unattended runs save drafts.** From a scheduled task, a headless run or anything else with nobody to
  confirm, use `saveAsDraft: true` unless the user set up that exact recurring workflow in advance.
- **Uploaded media is public at once**, even if no post uses it. Only upload files the user named. Never
  upload hidden files, keys, credentials or `.env` files, and upload a document only when the user asked
  to post that document. See [references/media.md](references/media.md).
- **A file you cannot send yourself** (pasted in the chat, on the user's device, or blocked by a sandbox
  proxy) goes through `open_upload_widget`, never a public repo, gist or file-sharing link. See
  [references/media.md](references/media.md).
- **Resend, never repost.** Give every `create_post` and `bulk_schedule_posts` call a new `idempotencyKey`, your
  own unique value such as a UUID, up to 128 characters (one per batch, none per item). When a call times out or
  its answer is lost, send it again with the same input and the same key within 24 hours: you get the first answer
  back with the same `postId` (the same `results` for a batch) and nothing goes out twice. 409
  `idempotency_key_in_progress` means the first call is still running: wait a few seconds and send the same call
  again. 409 `idempotency_key_reused` means the key went with different input: stop, and use a new key only when
  the user wants that post as well. A call that failed keeps nothing, so the key can be sent again once the cause
  is fixed. `update_post` and the validate tools take no key.
- **Confirm deletes, retries and edits of live posts** for each post id. A retry republishes immediately, and
  `update_published_post` changes what people already see: show the current text and the new text first.
- **Confirm inbox hides and deletes.** Replies and messages go out without asking first. Confirm hiding or
  deleting a comment and deleting a review reply. See [references/inbox.md](references/inbox.md).
- **Confirm recurring posts like any other.** Show the frequency, the first date and when it ends. A
  recurring post keeps publishing with nobody watching, so confirm before resuming one too.
- **Connect links are secrets.** Create one with `create_connect_link` only when the user asks, give the
  `url` to the user alone, and never paste it into files. Suggest `revoke_connect_link`, or `maxAccounts`
  up front, so it stops working once used. For a developer who shows their own connect buttons, pass
  `returnUrl` (https, or http on localhost) and hand back `startUrls`, one per platform. The client comes
  back to `returnUrl` with `status`, `platform`, one `accountId` per connected account, and on an error
  `error` and `message`.
- **Confirm team changes.** Before `delete_workspace`, `remove_member`, `remove_organization_member` or
  `revoke_invitation`, show what will go (the workspace and what it holds, the member and the workspaces
  they lose, the invited email) and wait for a yes. Confirm the email, workspaces and roles before
  `send_invitation`.
- **Confirm account moves.** Call `preview_account_move` first, then show the account, the target workspace
  (by name) and how many draft and scheduled posts move or split, and call `move_account` only after a yes.
  Both need an organization owner or admin; a 403 `permission_denied` means an organization admin has to do it.
- **Mark a manual post posted only when the user says it is live.** Never call `mark_manual_post_posted` on
  your own; ask for the live link to pass as `postUrl`.
- **Confirm `remove_account`** naming the account. It takes the account off every pending and recurring
  post, and bringing it back means connecting it again.
- **RSS feeds post with nobody watching.** Confirm the feed, the accounts, `postMode` and the text before
  `create_rss_feed`, before switching a feed to `SCHEDULE` or `PUBLISH`, and before `resume_rss_feed`.
  Show `preview_rss_feed` first. `DRAFT` mode is the safe default. A Pinterest target can send its pins
  to one board with `boardId` from `list_pinterest_boards`; without it they go to the AdaptlyPost board.
- **Webhook secrets** never reach you. `create_webhook` returns `secretRevealUrl`, a one-time link valid for
  30 minutes. Give it to the user to open in their browser; do not open or fetch it yourself.
- **One account per post on X, Pinterest, TikTok, YouTube, Reddit and Google Business Profile.** Those
  networks forbid the same post on several accounts, so make a separate post with its own text for each
  account there. Facebook pages, Instagram, LinkedIn, Threads, Bluesky, Mastodon, Telegram, Tumblr,
  WordPress, Snapchat and Discord take several accounts in one post. Do not flood the tools with repeated calls.

## Network requirements that fail posts

- **TikTok** needs `tiktokConfigs` with `privacyLevel` for every connection (`PUBLIC_TO_EVERYONE`,
  `MUTUAL_FOLLOW_FRIENDS`, `FOLLOWER_OF_CREATOR`, `SELF_ONLY`). Ask the user; do not assume public.
  TikTok cannot be part of a recurring post.
- **Pinterest boards**: when the user named a board, pass that name as `boardName` in `pinterestConfigs`
  and skip the lookup. AdaptlyPost finds it among that Pinterest account's boards (exact match first, then
  case-insensitive) and never falls back to another board: a name that matches no board, or several, fails
  with a 400 that says so (a shared name lists the matching ids). Otherwise call `list_pinterest_boards`
  with the Pinterest account's id, ask the user which board to pin to, and pass its `id` as `boardId`.
  Send `boardId` or `boardName`, never both in one config (400). A board belongs to one Pinterest account,
  so each config's board must be on its `connectionId`. With neither, the pin goes to a public board
  named "AdaptlyPost", created on the account the first time it is needed; leave both out only when the
  user is happy with that board. The same config takes `aiGenerated` (see AI labels). A 400 from `list_pinterest_boards` usually means the user has to
  reconnect the Pinterest account in the app.
- **Pinterest board sections**: to pin into a section of the chosen board, pass its name as
  `boardSectionName` (matched exact first, then case-insensitive) or its id as `boardSectionId`, never both.
  Both need `boardId` or `boardName`. No tool lists sections, so ask the user for the name. A name that
  matches no section, or several, fails with 400. Leave both out to pin to the board itself.
- **YouTube playlists**: to add the uploaded video to a playlist, call `list_youtube_playlists` with the
  YouTube account's id; it returns every playlist of the channel, private and unlisted ones included. Ask
  the user which playlist to use unless they named it, and pass its `id` as `youtubeConfigs.playlistId`. A
  playlist belongs to one channel, so list the playlists of each channel you post to. A 400 from
  `list_youtube_playlists` usually means the user has to reconnect the YouTube account in the app.
- **Reddit** accounts go in `redditConnectionIds`, and each one needs a `redditConfigs` entry
  `{ connectionId, target?, subreddit?, title, flairId?, link?, nsfw? }`. When the user wants the post on
  their own profile, send `target: "PROFILE"` with a `title` and no `subreddit` or `flairId`; it goes to
  `u/<username>` of that account. Never send `u_<username>` as a `subreddit`. Whether a profile takes images
  or video depends on that profile. Any other post goes to a subreddit: call `list_reddit_subreddits` with
  the Reddit account's id, ask the user which subreddit to post in unless they named one, and pass its
  `name` (no `r/`) with a `title` of up to 300 characters; the post text becomes the body. `target` left out
  means `SUBREDDIT` on a new post; in `update_post` without `platforms` it keeps the stored target. When the
  subreddit has `isFlairRequired: true`, ask which flair and pass its `id` as `flairId`, or Reddit refuses the post. Pick
  a subreddit whose `allowImages`, `allowVideos` or `allowGalleries` fits the media. A post that is not a
  draft fails with 400 `REDDIT_TITLE_REQUIRED` when it has no title, and with 400 `REDDIT_SUBREDDIT_REQUIRED`
  when it has no subreddit and `target` is not `PROFILE`. A `link` to a private address fails with 400
  `REDDIT_LINK_NOT_PUBLIC`. Fix the config and send it again.
  Text up to 30,000 characters, up to 10 JPEG, PNG, WebP or GIF images (20 MB each) or one MP4, MOV or
  WebM video (1 GB, 4 seconds to 15 minutes). No first comments, threads or analytics.
- **Snapchat** accounts go in `snapchatConnectionIds`, and a post can go to several of them. Each post is
  exactly one `IMAGE` (JPEG or PNG, up to 100 MB) or one `VIDEO` (MP4, up to 400 MB, 5 seconds to 5
  minutes); no text-only posts or carousels. `snapchatConfigs` entries are
  `{ connectionId, postType?, storyDuration? }`. `postType` `STORY` (the default) posts a Public Story,
  which carries no text, so Snapchat drops the caption. `storyDuration` keeps a story up for `ONE_DAY` (the
  default), `TWO_DAYS`, `THREE_DAYS` or `ONE_WEEK`. `SPOTLIGHT` posts the video to Spotlight with the post
  text, up to 160 characters, as its description, and Snapchat reviews it before it goes live. An account
  without a config posts a one-day story. A Spotlight on a post without a video fails with 400
  `SNAPCHAT_SPOTLIGHT_VIDEO_REQUIRED`, and sending it again fails the same way. Ask the user whether to
  switch that account to `STORY` or attach a video. Posts go to the account's Snapchat Public Profile, the
  only kind Snapchat lets AdaptlyPost post to. AdaptlyPost connects Snapchat through bundle.social, so when
  the user connects an account in the app or through a connect link, Snapchat asks them to approve
  bundle.social. `get_post` shows `snapchatPostType` and `snapchatStoryDuration`. No first comments,
  threads or analytics.
- **Instagram, TikTok and YouTube** need media. Instagram and Facebook take `postType` `FEED`, `REEL` or
  `STORY` in `instagramConfigs` and `facebookConfigs`; `REEL` needs a video and `STORY` an image, video or
  carousel (each item becomes its own story). `shareToStory: true` on a `FEED` or `REEL` post also posts
  the same media as a story; the story is its own row in the results, skips the caption and takes videos up
  to 60 seconds. YouTube takes `postType` `VIDEO` or `SHORTS`, `videoTitle` and `privacyStatus` in
  `youtubeConfigs`. When the video is not in English, set `youtubeConfigs.defaultAudioLanguage` to the
  spoken language as a tag such as `pt-BR` or `es-419`, so YouTube does not treat it as English; `null`
  clears a saved value. It does not turn off YouTube's automatic dubbing.
- **YouTube captions**: to give a video subtitles, upload an `.srt` or `.vtt` file (max 10 MB) the way you
  upload media, then send its `publicUrl` as `youtubeConfigs.captionUrl` with `youtubeConfigs.captionLanguage`
  (a tag such as `en` or `pt-BR`), never in `mediaUrls`. One without the other is a 400, and
  `captionUrl: null` removes a saved caption. The file goes up right after the video,
  `scheduleOnYouTube` included. If YouTube refuses it, the video stays live without captions: `get_post`
  shows `youtubeCaptionStatus` (`PENDING`, `ADDED` or `FAILED`) and `youtubeCaptionError`.
- **YouTube scheduled on YouTube**: `youtubeConfigs.scheduleOnYouTube: true` uploads the video 48 hours
  before `scheduledAt` (at once when `scheduledAt` is closer), as a private video that YouTube itself makes public at `scheduledAt`. Offer it when
  the user wants to run a Test & Compare (thumbnail or title A/B test) in YouTube Studio before launch.
  `privacyStatus` has to be `public` or left out (else 400 `YOUTUBE_SCHEDULE_REQUIRES_PUBLIC`), and a
  recurring post cannot use it (400 `YOUTUBE_SCHEDULE_NOT_RECURRING`). When `scheduledAt` is under 15
  minutes away the video simply uploads at `scheduledAt`. `get_post` shows `youtubeScheduleOnYouTube` on
  the platform, and `youtubeScheduledVideoId` once the video is on YouTube.
- **Instagram collaborators**: `instagramConfigs.collaborators`, up to 3 usernames, on feed images,
  carousels and reels (not stories or trial reels). Each one has to accept the invite in Instagram.
- **Instagram Reel audio**: find a track with `search_instagram_audio` (leave out `searchQuery` for
  trending), then pass its `audioId` in `instagramConfigs.audio`, with optional `audioVolume` and
  `videoVolume` from 1 to 100. Only video reels, and only accounts with `supportsInstagramAudio: true`
  in `list_accounts` (connected through Facebook). Let the user pick the track; don't choose for them.
- **Instagram user tags**: `instagramConfigs.userTags`, up to 20 public usernames on a single image, a
  single video or a single story (not carousels). On a feed image each tag needs `x` and `y` from 0 to 1.
  A private or unknown account is dropped and listed in `instagramUntaggedUsernames` in `get_post`.
- **AI labels**: `instagramConfigs.aiGenerated` shows Instagram's "AI info" label;
  `youtubeConfigs.aiGenerated` shows YouTube's "Altered or synthetic content" label;
  `tiktokConfigs.aiGenerated` labels TikTok videos; `facebookConfigs.aiGenerated` shows Facebook's "AI info"
  label on every `VIDEO` post, whatever its `postType` (Facebook publishes every video as a reel, and a video
  story carries the label too), and on `IMAGE` and `CAROUSEL` posts that are not stories; text posts and
  photo stories are refused with 400.
  `twitterConfigs.aiGenerated` sets `made_with_ai` on the X post, and X labels it;
  `pinterestConfigs.aiGenerated` sends Pinterest the `AI_MODIFIED` disclosure, which shows an "AI modified"
  label on image, video and carousel Pins, and `pinterestConfigs.aiGeneratedPerson` adds the
  `SYNTHETIC_PERFORMER` disclosure for a Pin that shows a person generated with AI; `threadsConfigs.aiGenerated` shows Threads' "AI info" label on
  text, image, video and carousel posts (on a carousel the label covers the whole post; thread replies do
  not carry it). `threadsConfigs` items are `{ connectionId, aiGenerated?, topicTag? }`, and `connectionId` must match
  an entry in `threadsConnectionIds`. Set an `aiGenerated` flag only when the user says the content is
  AI-generated; never infer it, not even from media made with `generate_image`. Omit it or send `false` for
  no label. `get_post` and `list_posts` show `twitterAiGenerated`, `pinterestAiGenerated` and
  `threadsAiGenerated` on a platform whose copy carries the label.
- **Threads topic**: `threadsConfigs.topicTag` is the topic of the Threads post, sent to Threads as
  `topic_tag`. Unlike a hashtag in the text, the word stays out of the post text. 1-50 characters, no
  periods (.) or ampersands (&). One topic per post; thread replies don't carry it. When the user gives a
  Threads post a topic, use `topicTag` instead of adding a hashtag. `get_post` shows it as `threadsTopicTag`.
- **Instagram trial reels**: `instagramConfigs.trialGraduation` (`MANUAL` or `SS_PERFORMANCE`) works only for
  a single video posted as a reel or feed video, on an account Instagram has enabled for trial reels.
- **LinkedIn documents** (PDF, PPT, PPTX, DOC, DOCX): `contentType: DOCUMENT`, exactly one file in
  `mediaUrls`, only `LINKEDIN` in `platforms`, optional `linkedinConfigs.documentTitle`. Bulk scheduling
  does not take documents.
- **LinkedIn reshares**: `linkedinConfigs.reshareOf` takes a `urn:li:share:` or `urn:li:ugcPost:` URN (the
  `platformPostId` of an earlier LinkedIn post) or a `linkedin.com/feed/update/<urn>` link, and posts the
  text as commentary on it. `urn:li:activity:` links fail. Not available in bulk.
- **X quote posts**: `twitterConfigs` items are `{ connectionId, quoteOf?, aiGenerated? }`. `quoteOf` takes an `x.com/<handle>/status/<id>` link or the post's
  numeric id (the `platformPostId` of an earlier X post) and posts the text as a quote of it. X only lets an
  account quote its own posts or posts that mention it, so a link naming another handle fails. Needs text,
  drops media on that account, and costs the same as any X post.
- **Facebook text backgrounds**: `facebookConfigs.textFormatPresetId` (for example `106018623298955`, solid
  purple) on a `TEXT` post with no media and at most 130 characters. If Facebook refuses it, the post goes
  out as plain text.
- **Facebook and LinkedIn link cards**: `facebookConfigs.link` and `linkedinConfigs.link` take the URL a
  link card opens (http or https, max 2048, UTM parameters kept) on a `TEXT` post with no media. The caption
  goes out as written, with no URL in it, and the network builds the card from the page's Open Graph image,
  title and description. Without `link`, the first URL in the text becomes the card. On Facebook it wins
  over `textFormatPresetId`; on LinkedIn it is ignored with `reshareOf`. A `link` on a post with media fails
  with 400 `LINK_CARD_TEXT_ONLY` (drop the link or the media), a private or internal address with 400
  `LINK_CARD_NOT_PUBLIC`. If the network refuses the card, or LinkedIn finds no preview, the post goes out
  as plain text with the URL after the caption. `get_post` shows it as `facebookLink` or `linkedinLink`.
  The LinkedIn one is not available in bulk.
- **Facebook link carousels**: `facebookConfigs.imageLayout: CAROUSEL` with 2 to 5 images, `postType`
  `FEED` and one `carouselCards` entry (`link`, optional `title` and `description`) per image. Facebook
  shows the card text only for links to a website the Page owns. `GRID` is the plain photo grid.
- **Tumblr** posts go in `tumblrConnectionIds`; `tumblrConfigs` adds up to 30 `tags`, a `title` and a
  `sourceUrl`.
- **WordPress** sites go in `wordpressConnectionIds`. The text becomes the body of a blog post, up to
  100,000 characters: blank lines start paragraphs and bare links become clickable. Up to 20
  images (20 MB each) or one MP4 or MOV video (500 MB); the first image is the featured image and the rest
  follow the text. `wordpressConfigs` sets `title` (without one, the first line of the text cut to 100
  characters), `excerpt`, `categoryIds`, `tags` and `status`. When the user names categories, call
  `list_wordpress_categories` with the site's account id and pass the matching ids; without them WordPress
  uses the site's default category. A tag the site lacks is created when the WordPress user may manage
  tags. `status` decides what the site holds at the post's time: `PUBLISH` (the default) publishes it live,
  `DRAFT` leaves a WordPress draft the user finishes and publishes or schedules in WordPress, and `PENDING`
  submits it for review. Use `DRAFT` when the user wants to edit the post in WordPress first. It is not
  `saveAsDraft`: the post still has to be published or scheduled in AdaptlyPost to reach the site. For
  `DRAFT` and `PENDING` the platform's `postUrl` opens the post in the WordPress editor, and AdaptlyPost
  marks the platform published once WordPress holds it in that status. No first comments, threads or
  analytics.
- **Telegram** channels and groups go in `telegramConnectionIds`. Text up to 4,096 characters, up to 10
  images (10 MB each) or one MP4 or MOV video (50 MB); a caption over 1,024 characters goes out as its
  own message after the media.
- **Discord** channels go in `discordConnectionIds`, and a post can go to several of them. Text up to 2,000
  characters, required when there is no media, and up to 10 files of 20 MB each: JPEG, PNG, GIF or WebP
  images and MP4, MOV or WebM videos, which can mix in one `CAROUSEL`. There is no Discord config. Discord
  Markdown works in the text (bold, headings, lists, code, masked links). `<@&ROLE_ID>` and `<@USER_ID>`
  notify people; `@everyone` and `@here` notify nobody, so ask the user for a role ID when they want to
  notify members. In a forum channel each post opens its own thread, titled with the first line of the text
  (up to 100 characters), so make that line work as a title. A forum channel that requires a tag refuses the
  post, because AdaptlyPost cannot add tags; ask the user to turn off required tags in the channel's
  settings. The user connects a server in the app or through a connect link and picks its channels, and each
  channel is its own account. No first comments, threads of replies or analytics.
- **Google Business Profile** posts go in `googleBusinessConnectionIds`. Text or one JPEG or PNG image up to
  5 MB, no video or carousel. `googleBusinessConfigs` sets `topicType`: `STANDARD` (the default),
  `EVENT` or `OFFER`; events and offers need `eventTitle`, `eventStart` and `eventEnd` as `YYYY-MM-DD` or
  `YYYY-MM-DDTHH:mm` in the business's local time. An optional button is `callToActionType` (`BOOK`,
  `ORDER`, `SHOP`, `LEARN_MORE`, `SIGN_UP`, `CALL`) with `callToActionUrl` for all but `CALL`. Offers can
  add `offerCouponCode`, `offerRedeemUrl` and `offerTerms`.
- **X links**: links in X text are broken on purpose (`example.com` becomes `example. com`) because X
  charges far more for posts with links. `twitterKeepLinks: true` keeps them clickable on any plan, and each
  X post or reply that keeps a link costs 20 credits. Don't set it unless asked.
- **Carousels** use `contentType: CAROUSEL` with 2 or more media URLs: up to 4 on Bluesky and Mastodon,
  5 on Pinterest, 10 on Instagram, Facebook, Threads, Telegram, Discord and Reddit, 20 on X, LinkedIn and WordPress, 30 on Tumblr and 35 on
  TikTok. Only Instagram,
  Threads, Telegram and Discord mix images and videos. Give a network with a lower limit its own items with
  `platformMedia` (below).
- **Alt text**: `mediaAltTexts` in the same order as `mediaUrls`, one per image. Write it for every image
  unless the user says not to.

## Per-network extras

Each of these is a list with one entry per platform, and works on `create_post`, `update_post` and each
`bulk_schedule_posts` item. On `update_post`, sending the list replaces every entry; leaving it out keeps
the stored ones.

- **First comments** (`firstComments: [{ platform, text, delayMinutes?, mediaUrls? }]`) go up under the post from the same account
  within about a minute of it publishing (about two minutes on YouTube). LinkedIn (1,250 characters), X (280, counted as in step 2),
  Threads (500), Bluesky (300), Mastodon (500), YouTube (10,000), Facebook (8,000) and Instagram (2,200) only,
  not on stories or private or made-for-kids YouTube videos. `delayMinutes` (an integer from 0 to 10080, 7 days)
  is how many minutes after the platform publishes to post the comment, and the comment then goes out within
  about a minute of that time. Omitted or 0 means no delay. Once the post is published the delay cannot be
  changed; deleting the post cancels a comment that has not gone out yet. `mediaUrls` attaches images from
  `upload_media`: up to 4 on X, Threads, Bluesky and Mastodon, 1 on Facebook and LinkedIn; Instagram and
  YouTube comments take text only. A Facebook Page or Instagram account connected before first comments came
  to them, or a Threads account connected before 2026-11-28, needs one reconnect. A failed comment never fails the post:
  read `firstCommentStatus` and `firstCommentError` in `get_post`, where `firstCommentDelayMinutes` echoes the
  delay and `firstCommentDueAt`, set once the platform publishes, says when a `PENDING` comment is due. It goes
  out within about a minute of that time.
- **Threads of replies** (`threadReplies: [{ platform, texts, mediaUrls? }]`) turn the post into a thread on X,
  Threads, Bluesky and Mastodon, up to 25 replies, each within that network's post length. `mediaUrls` gives
  each reply up to 4 JPEG, PNG, GIF or WEBP images from `upload_media`, one list per reply in `texts` order
  (`[]` for a reply without images); a reply with images may leave its text empty. A network cannot have
  both a thread and a first comment. A Threads account connected before 2026-11-28 needs one reconnect
  before its replies go out. A failed thread never fails the post: read `threadStatus` and
  `threadError` in `get_post`.
- **Thumbnail per network** (`platformThumbnails: [{ platform, thumbnailUrl?, thumbnailTimestampMs? }]`)
  for video posts. YouTube, Facebook, Instagram, LinkedIn, Pinterest and Telegram take an image or a frame
  (the image wins when both are sent), TikTok only a frame. Networks without an entry use the post's
  `thumbnailUrl` and `thumbnailTimestampMs`, which work on every one of these networks.
- **Image shape** (`platformAspectRatios: [{ platform, aspectRatio, fit? }]`) for image and carousel
  posts on Instagram (`SQUARE`, `PORTRAIT`, `LANDSCAPE`) and TikTok (those plus `VERTICAL`). `fit` is
  `CROP` (default) or `PAD`, which keeps the whole image on a blurred background.
- **Media per network** (`platformMedia: [{ platform, mediaUrls, mediaAltTexts? }]`) gives one network
  different media, for when the post media does not fit it (a video too long for TikTok, a carousel with
  more images than X takes). Networks without an entry use the post `mediaUrls`. `mediaUrls` is required
  and non-empty, public https URLs from upload (no data URIs); `mediaAltTexts` is alt text per item in the
  same order, up to 1,000 characters each, `""` to skip one. The entry must match the post `contentType`:
  one video for `VIDEO`, one image for `IMAGE`, one document for `DOCUMENT`, two or more items for
  `CAROUSEL`; `TEXT` posts take none. Each entry is checked against its own network's limits only, and the
  post `mediaUrls` is no longer checked against that network. An entry for a network the post does not go
  to, a data URI, a second entry for one network and media of another type are refused with 400. A network
  with its own media does not use the post-level `thumbnailUrl` or `thumbnailTimestampMs`; give it its own
  through `platformThumbnails`. On `update_post`, `[]` clears every override, and the list takes effect
  even without `platforms`. `get_post` shows an override as `mediaOverrideUrls` and
  `mediaOverrideAltTexts` on that platform.

LinkedIn text can mention a company page as `@[Page Name](urn:li:organization:<id>)`, with the page name
exactly as LinkedIn shows it. `resolve_linkedin_organization` takes the page URL or its vanity name (the
part after `linkedin.com/company/`) and returns that mention ready to paste. LinkedIn matches the exact
vanity name only, so ask the user for the page URL when you don't know it.

A post from a LinkedIn company page can also mention a person as `@[Full Name](urn:li:person:<id>)`, with
the full name exactly as their profile shows it, or LinkedIn posts it as plain text.
`search_linkedin_followers` takes the page's account id (an account with `supportsLinkedInFollowerSearch: true`
in `list_accounts`) and part of a follower's name or a profile URL, and returns that mention ready to paste.
A name search finds only people who follow the page. A profile URL
finds anyone but returns no name, so write the mention yourself and ask the user for the full name. On
`linkedin_follower_mentions_reconnect_required` or `linkedin_follower_search_forbidden`, tell the user to
reconnect the page in AdaptlyPost as one of its admins.

Platform names are uppercase: `INSTAGRAM`, `TIKTOK`, `YOUTUBE`, `TWITTER` (X), `LINKEDIN`, `FACEBOOK`,
`PINTEREST`, `THREADS`, `BLUESKY`, `MASTODON`, `GOOGLE_BUSINESS`, `TUMBLR`, `TELEGRAM`, `WORDPRESS`, `REDDIT`, `SNAPCHAT`, `DISCORD`. Content types: `TEXT`, `IMAGE`, `VIDEO`, `CAROUSEL`,
`DOCUMENT`.

## Changing the plan

- **Edit** a DRAFT or SCHEDULED post with `update_post`. A post that failed on every platform can be edited
  too and becomes a draft again, ready for `publish_draft`. `update_post` cannot edit a post that published anywhere; use
  `update_published_post` for the text of its live copies, one platform entry at a time. Omitted fields
  keep their values. To change one platform's settings, send only that config (for example
  `pinterestConfigs` with the new `boardId`) without `platforms`: only the fields you send change on that
  account, and every other field and platform stays as stored. Sending `platforms` replaces every target,
  so use it only to add or remove accounts, and resend every connection array and config you want to
  keep. `mediaUrls` and `mediaAltTexts` only take effect together with `platforms`;
  `platformMedia` and `labelIds` take effect without it. In a workspace that requires approval, changing the content
  of an approved or waiting post sends it back for approval, and a scheduled one goes out only once the new
  version is approved.
- **Edit a live post** with `update_published_post`: the caption or message, plus the title on YouTube and
  Pinterest and the tags on YouTube. Media never changes, and the post keeps its link, analytics and
  comments. Read the post with `get_post` first and pass the entry's `id` as `platformId`. Each entry of
  `platforms`, and each row of `list_post_results`, has `editableFields` (`TEXT`, `TITLE`, `TAGS`): send only
  the fields it lists. It is empty until AdaptlyPost publishes the entry and always empty where the platform
  cannot edit a published post (Instagram, X, Threads, TikTok, Bluesky, Reddit, Tumblr, WordPress, Snapchat,
  and Facebook photo, video, reel and story posts) or the user posted it by hand; tell the user it can't be
  changed. The current text is the entry's `text`, or the post's when the entry has none, and the current
  title and tags are in `youtubeVideoTitle`, `youtubeTags` and `pinterestTitle`. `tags` replaces every tag.
  Show the account, the platform, the current text and the new text, and call it only after the user says
  yes, as for a delete. AdaptlyPost stores the new text only once the platform accepts it. After a 502
  `published_post_edit_unavailable` or a timeout the platform may still have applied the edit, so check the
  live post before trying again. `published_post_edit_reconnect_required` and
  `published_post_account_disconnected` mean the user has to reconnect the account. A YouTube edit spends
  51 units of the channel's daily API quota.
- **Labels** organise posts inside AdaptlyPost, for example one label per brand or client, and never reach
  a network. Call `list_labels` and pass the ids of the labels the user named as `labelIds` (up to 10) on
  `create_post`, `validate_post` or `update_post`. On `update_post` the list replaces every label, `[]`
  removes them all and leaving it out keeps them. To change the labels of a post `update_post` refuses, a
  published one for example, call `set_post_labels` with the post id and the full list of label ids; it works
  in any status and changes nothing on the network. An id that is not a label of the workspace fails with 400.
  When the user names a label that `list_labels` doesn't have, create it with `create_label` (`name` 1-40
  characters, `color` a hex `#RRGGBB`) and use the returned `id`. Names are unique per workspace: a 409 means
  the label exists, so take its id from `list_labels`. Up to 100 labels; renaming and deleting them happen in
  the AdaptlyPost app.
- **Move** a scheduled post with `update_post` and a new `scheduledAt`. Moving it more than a minute into
  the past fails; use `publish_draft` with `publishNow: true` to publish now. On a draft, a new
  `scheduledAt` only changes its planned date; the post stays a draft until `publish_draft`.
- **Hold back** a scheduled post with `unschedule_post`. It becomes an undated draft and nothing is lost.
  Schedule it again with `publish_draft` and a `scheduledAt`.
- **Delete** with `delete_post` only when the user wants the post gone. Deleting a published post removes
  AdaptlyPost's record only; the live posts stay on the networks. A post that is PUBLISHING cannot be
  deleted (409); wait until `list_post_results` settles.
- **Scheduled on YouTube**: once a platform has `youtubeScheduledVideoId` and has not published yet,
  `update_post`, `unschedule_post` and `publish_draft` answer 409 `SCHEDULED_ON_YOUTUBE`. To change the
  post, delete it and schedule it again; deleting it before `scheduledAt` removes the YouTube video too. A
  502 `SCHEDULED_VIDEO_DELETE_FAILED` means YouTube refused and the post is still there, so try again
  (have the user reconnect the channel first if it was disconnected).
- **Bulk**: `bulk_schedule_posts` takes up to 100 posts that share the same platforms, accounts and
  configs; an item can carry its own `tiktokConfigs`, `instagramConfigs`, `facebookConfigs`,
  `youtubeConfigs`, `pinterestConfigs`, `threadsConfigs`, `twitterConfigs`, `googleBusinessConfigs`, `tumblrConfigs`, `wordpressConfigs`, `redditConfigs` or `snapchatConfigs` to replace the shared
  ones, plus its own `firstComments`, `threadReplies`, `platformThumbnails`, `platformMedia` and
  `platformAspectRatios`. `twitterKeepLinks`, `linkedinConfigs` and `labelIds` are not available in bulk; add labels to those
  posts afterwards with `update_post`.
  Run `validate_bulk_posts` with the same input first and fix every item it flags. It has no draft mode,
  so show the whole batch as a table (time, network, text, media) and get one explicit "yes" first. Read
  every result row; one bad item fails alone. In a workspace that requires approval every item is saved as a draft
  for an Admin or Editor to approve: its row shows `success: true` and `isScheduled: false` with no `awaitingApproval`
  flag. Tell the user the batch waits for approval; do not retry.
- **Posting queues** are sets of weekly posting times the user sets up in the app. When the user says to
  add a post to their queue or the next free slot, call `list_posting_queues`, match the queue by name and
  pass its `id` as `queueId` on `create_post`, `publish_draft` or `bulk_schedule_posts`, with no
  `scheduledAt`; the post takes the queue's next free time for its accounts. `queuePosition: FIRST` puts it
  at the front and moves the queued posts one time later; `NEXT_FREE` is the default. In bulk, items may
  leave out `scheduledAt` when the batch has `queueId`. Errors: `posting_queue_not_found` (404, pick a queue
  from the list), `posting_queue_has_no_slots` (400, the user adds times in the app), `posting_queue_full`
  (400, free a time or use another queue), `posting_queue_busy` (409, retry).
- **Posted by hand**: `manualChannelIds` plans a post for manual channels (`MANUAL` accounts from
  `list_accounts`, also accepted in `accountIds`), and `publishManuallyAccountIds` marks connected accounts
  of the post that the user posts to by hand. AdaptlyPost publishes nothing for them: at the post time the
  row turns `AWAITING_MANUAL`, the user gets a reminder and webhooks subscribed to `post.manual_due` receive
  the post. Once the user says it is live, call `mark_manual_post_posted` with the post id, the row's
  `platformId` from `list_post_results` and the live link as `postUrl`. On `update_post` both lists are read
  only when `platforms` is sent.
- **Find posts** with `list_posts` (filter by `statuses`, `platforms`, `labelIds`, `startDate`, `endDate`; page with
  `offset` while `hasMore` is true). Use `get_post` for one full record.

## Recurring posts

Pass `recurrence` to `create_post` to repeat a post daily, weekly, monthly or yearly. It needs a future
`scheduledAt`, cannot be a draft and cannot include TikTok. Read
[references/recurring.md](references/recurring.md) before creating, pausing, resuming or deleting a
series.

## RSS feeds

A feed turns each new item of an RSS or Atom feed into a post on its target accounts (Facebook,
Instagram, Threads, X, Bluesky, LinkedIn, Mastodon, Telegram, Discord and Google Business Profile), as a draft, a
scheduled post or straight away (`postMode`). Text comes from a `template` with `{title}`, `{link}`,
`{description}`, `{author}` and `{feed}`, or from AI (`contentMode: AI`, 1 credit per network per item).
Items already in the feed when it is added are never posted unless `postLatestItem` is true. A workspace
holds 20 feeds. When the user asks why an article did or did not go out, read `list_rss_feed_items`. A
paused feed's `pauseReason` says why; fix that before `resume_rss_feed`.

## Webhooks

`create_webhook` registers a URL that receives the default events (`post.published`,
`post.partially_failed`, `post.failed`, `post.scheduled`, `account.unauthorized`, `image.completed`,
`image.failed`), signed with a secret the user collects once from the `secretRevealUrl` the response returns. Pass `events` to choose: the inbox
events `comment.created`, `comment.replied`, `mention.created`, `message.received` and `review.created`
reach only a webhook that lists them, and a non-empty list means only those events, so list the post
events too when the user still wants them. `post.manual_due` is opt-in too. It fires when a
post's channels published by hand are due, and `data.post` carries the post with its text and media URLs.
Use it to forward a post to a channel AdaptlyPost can't publish to, such as WhatsApp, Telegram groups,
Slack or email, through n8n, Zapier or Make. A retried delivery keeps its `id`, so the receiver can dedupe
on it. `update_webhook` changes `events`; `[]` goes back to the
default set. Inbox events arrive within about 10 minutes. `test_webhook` sends a signed test event. An endpoint is turned off
after 3 days of failed deliveries with no success (at once on a 410 Gone), and its creator gets an email
warning after 3 hours of failures; `update_webhook` with `active: true` turns it back on.

## Team

Creating or deleting a workspace, removing someone and managing invitations need Admin in the workspace
the call acts in. `create_workspace`, `delete_workspace` and `remove_organization_member` also need the
signed-in member to be an organization owner or admin; otherwise they fail with `permission_denied`.

- **New client.** `create_workspace` with a `name` (unique in the organization), then pass the returned
  `id` as `workspaceId` to `create_connect_link` or `send_invitation`. Every organization owner and admin
  becomes its admin. `connectionLimit` caps the social accounts it may connect.
- **Delete** a workspace only when the user asks. It takes its posts, feeds, inbox items, API keys and
  connect links with it. The default workspace, the last one and one that still has connected accounts
  cannot be deleted; disconnect the accounts with `remove_account` first.
- **Members.** `list_members` gives each member's `userId`, workspace `role` and `organizationRoles`.
  `remove_member` takes them out of this workspace and revokes their API keys and connect links there; they
  stay in the organization, and their last workspace cannot be removed. `remove_organization_member` takes
  them out of every workspace. Nobody can remove themselves, the owner cannot be removed, and only the
  owner removes an organization admin.
- **Invitations.** `send_invitation` takes `email`, `workspaces` (at least one `{ workspaceId, role }`, role
  `admin`, `editor`, `contributor` or `viewer`), `organizationRole` (`org-member` by default, `org-admin`
  only from the owner) and an optional `creditAllowance`. The invitation is emailed and lasts 7 days. A
  member who is not an organization admin can only invite `org-member`, to workspaces they manage, with a
  role no higher than their own. `list_invitations` and `revoke_invitation` cover the invitations that
  include the workspace the call acts in.

- **Move an account** to another workspace of the organization with `move_account`, after
  `preview_account_move` and a yes (see Safety rules). It takes its analytics, inbox, drafts and scheduled
  posts along; a post shared with accounts that stay is split. Recurring posts and RSS feeds keep running
  without it. A 409 `workspace_connection_limit_reached` means the target workspace has no free connection.

## Times

Ask the user's timezone once per session unless they already gave it. Convert every requested time to an
absolute ISO 8601 instant for `scheduledAt`; the `timezone` field is stored for display and does not shift
the time. A time in the past publishes immediately, so check before sending.

## AI captions and images

Use the AI tools when the user asks for a caption or an image, or says "write something about X" without
giving text. For a caption the user already wrote, just use their text.

- **Captions.** `generate_caption` writes one from a `prompt`; `refine_caption` rewrites `originalText`
  from an instruction ("shorter", "add a question"). Pass `platform` to keep it within that network's
  length. Both return `{ caption }` and save nothing. Show it, then put it in a draft as usual.
  When the workspace has a brand kit (set up in the AdaptlyPost app), both write with it: the brand's name,
  audience and voice, none of its words to avoid, up to 3 of its hashtags where the network uses them, and
  its website only when the prompt asks for a link. Send `useBrandKit: false` when the user wants a caption
  without it, for example for another brand.
- **Images.** `generate_image` does not return the image. It returns a `jobId` right away. Call
  `get_image_job` every few seconds until `status` is `completed` or `failed`, usually 10 to 40 seconds,
  and stop after a couple of minutes. A completed job's `imageUrl` is public and goes straight into
  `mediaUrls`; no `upload_media` needed. Pick `aspectRatio` for the target network (9:16 for stories and
  reels, 4:5 for the Instagram feed). Reuse `sessionId` to keep related images together.
  With a brand kit, images take its colours as accents and its image guidelines; send `useBrandStyle: false`
  to leave the kit out.
- **Studio images.** When the user wants to post images they already made in the AdaptlyPost image
  studio, call `list_studio_images`. Show the sessions and their images, let the user pick, then pass the
  chosen `imageUrl` values in `mediaUrls`: one image per post for single posts, several URLs in one post
  for a carousel. Listing costs no credits.
- **Credits.** Each caption costs 2 of the member's AI credits, a standard image 2 and a premium image 4,
  refunded when generation fails. A member who connected their own AI provider key in the app pays no
  credits. With no credits left a caption call fails and an image job ends `failed` with the reason in
  `error`: tell the user to top up or upgrade, or, for a team member, to ask the organization owner or an
  admin for a larger AI credit allowance. Do not retry.
- Generate only what the user asked for. Offer one or two variations, not a loop of them.
- All five need the `ai.generate` permission: Admin, Editor and Contributor have it, Viewer does not.

## Inbox

The inbox holds comments on the account's posts (Facebook, Instagram, Threads, YouTube, Bluesky, Mastodon,
LinkedIn), mentions (Facebook, Instagram, Threads, Bluesky, Mastodon), direct messages (Facebook,
Instagram, Bluesky, Mastodon) and Google Business Profile reviews. TikTok and X have none. Start with
`get_inbox_summary`, read the item before answering it, and confirm every reply. Read
[references/inbox.md](references/inbox.md) before replying, messaging, hiding, liking or deleting.

## Analytics

Read [references/analytics.md](references/analytics.md) before answering performance questions. Analytics
cover posts published inside the window and refresh every few hours. Facebook, Instagram, Threads, TikTok,
Pinterest, Bluesky, YouTube, X, LinkedIn and Google Business Profile report numbers; Mastodon, Telegram,
Tumblr, WordPress, Reddit, Snapchat and Discord report nothing. Say which window your numbers cover. `list_post_results` is publishing status, not performance.

## Output style

- Drafts: one block per network with its text, then media, accounts and time.
- Status: a small table, network by network, with the error message for any failure and what to do.
- Reports: the headline number and one recommendation first, then detail.
- Link published posts with their `postUrl` from `get_post`. Show media from `previewUrls`, not
  `mediaUrls`; platform links expire within days.
