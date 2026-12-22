# AdaptlyPost

AdaptlyPost schedules and publishes social posts across Instagram, TikTok, YouTube, X, LinkedIn, Facebook, Pinterest, Threads, Bluesky, Mastodon, Google Business Profile, Tumblr, Telegram, WordPress, Reddit, Snapchat and Discord. This extension connects Gemini CLI to an AdaptlyPost workspace
over MCP.

## Signing in

The server is at `https://mcp.adaptlypost.com/mcp`. It answers an unauthenticated call with a 401 and
points at its OAuth metadata, so Gemini CLI opens a browser the first time a tool
runs. Sign in with the AdaptlyPost account that owns the workspace. Nothing needs to be
configured by hand, and no API token is stored in this extension.

## What to ask for

- "list the accounts I have connected"
- "draft a post for LinkedIn and X about our new release, schedule it for tomorrow 09:00"
- "how did last month compare to the one before on engagement?"
- "show the unread comments and messages in my inbox"
- "post this to r/SideProject with the title 'We shipped dark mode'"
- "post this video to our Snapchat Spotlight"
- "post the release notes to our Discord announcements channel"
- "add this post to my Weekday mornings queue"
- "fix the typo in this morning's LinkedIn post"

## Notes

- A sign-in can reach several workspaces. `list_workspaces` lists them, and every other tool
  takes an optional `workspaceId`. In each workspace a tool acts with the account's own role
  there: Admin, Editor, Contributor or Viewer. A Contributor can draft and
  upload media but cannot schedule or publish; a Viewer only reads. Where `get_me` shows
  `workspace.requiresApproval: true`, a Contributor's scheduled or publish-now post from
  `create_post` or `publish_draft` goes to an Admin or Editor for approval instead of
  being refused; `bulk_schedule_posts` is still refused.
- A 403 with `code: permission_denied` is final. Do not retry it and do not look for
  another key. For scheduling or publishing, save the post as a draft
  (`saveAsDraft: true`, keeping `scheduledAt` as its planned date) and tell the user a
  workspace member has to publish it. `publish_draft` without a date schedules such a
  draft for its planned date when that is still in the future.
- Ask before anything that writes. Deletes cannot be undone.
- Inbox replies, direct messages and review replies go out without asking first. Confirm hides
  and deletes with the user. A 403 with
  `code: inbox_reconnect_required` means the account must be reconnected in AdaptlyPost;
  do not retry it.
- Editing a live post with `update_published_post` changes what people already see. Show the
  account, the platform, the current text and the new text, and call it only after the user
  confirms, the same as for a delete.
- Moving an account to another workspace: run `preview_account_move`, name the account and
  the target workspace, and call `move_account` only after the user confirms.
- Read the tool descriptions for the filters each one accepts rather than guessing
  parameter names.

https://adaptlypost.com
